import { projectSubscribedAgentState } from "./subscribed-agent-state.ts";
import type { Participant, RemoteParticipant, RemoteTrack, RemoteTrackPublication, RemoteDataTrack, Room, DataPacket_Kind } from "livekit-client";
import type { LocalTrack, SendBytesOptions } from "livekit-client";
import type { AudioPublicationHandle, PacketParticipantHandle, PlaybackHandle, RTCRuntime, RuntimeEvent, RuntimePacket, RuntimePresenceEvent,
  RuntimeRPCRequest, RuntimeStreamOptions, RuntimeStreamReader, RuntimeStreamWriter, DataPublicationHandle, RuntimeDataFrame } from "./runtime.ts";
import { OneSayError } from "../errors/onesay-error.ts";
import { projectConnectionQuality } from "./quality.ts";
import type { RTCPeerId } from "./stock-data-types.ts";

// Internal dependency adapter. The public SDK does not export a native Room;
// current OneSay admission and business projections belong to the RTC facade.
// Dynamic import keeps task-only consumers from initializing the media SDK.
export const MEDIA_KEY_ROTATION_TOPIC = "onesay.e2ee.rotate" as const;
const MAX_MEDIA_KEY_ROTATION_NOTICE_BYTES = 512;

export async function createNativeRoom(encryption?: NativeMediaKeys["options"]): Promise<Room> {
  const { Room } = await import("livekit-client");
  return new Room({
    adaptiveStream: false,
    dataStream: { maxPayloadByteLength: 64 * 1024 },
    ...(encryption ? { e2ee: encryption } : {}),
  });
}

export type NativeMediaKeys = Readonly<{
  options: Readonly<{ keyProvider: import("livekit-client").BaseKeyProvider; worker: Worker }>;
  install(identity: string, keyIndex: number, material: Uint8Array<ArrayBuffer>): Promise<void>;
  dispose(): void;
}>;

// Selected-mode media keys: the official per-participant KeyProvider with a
// 16-slot ring and no ratchet. Keys come only from the server issuance
// operation through media-keys.ts; this adapter never derives or stores them.
// Each installed 32-byte input is imported with the official HKDF helper and
// cleared. Disposal terminates the caller-owned worker after Room disconnect.
export async function prepareNativeMediaKeys(signal?: AbortSignal): Promise<NativeMediaKeys> {
  const unavailable = () => new OneSayError("resource_state_invalid", "RTC media encryption is unavailable.",
    { retryable: false, type: "sdk.rtc_encryption" });
  let worker: Worker | undefined;
  let closed = false;
  const release = () => {
    if (closed) return;
    closed = true;
    signal?.removeEventListener("abort", release);
    worker?.terminate();
  };
  try {
    if (signal?.aborted) throw unavailable();
    const sdk = await import("livekit-client");
    if (!sdk.isE2EESupported() || typeof Worker !== "function" || signal?.aborted) throw unavailable();
    class IssuedKeyProvider extends sdk.BaseKeyProvider {
      constructor() { super({ sharedKey: false, keyringSize: 16, ratchetWindowSize: 0 }); }
      installKey(key: CryptoKey, identity: string, keyIndex: number) { this.onSetEncryptionKey(key, identity, keyIndex); }
    }
    const keyProvider = new IssuedKeyProvider();
    worker = new Worker(new URL("./livekit-e2ee-worker.mjs", import.meta.url), { type: "module", name: "onesay-rtc-encryption" });
    signal?.addEventListener("abort", release, { once: true });
    const options = Object.freeze({ keyProvider, worker });
    return Object.freeze({
      get options() { if (closed) throw unavailable(); return options; },
      async install(identity: string, keyIndex: number, material: Uint8Array<ArrayBuffer>) {
        try {
          if (closed || typeof identity !== "string" || !identity || !Number.isInteger(keyIndex) || keyIndex < 0 || keyIndex >= 16 ||
              !(material instanceof Uint8Array) || !(material.buffer instanceof ArrayBuffer) || material.byteLength !== 32) throw unavailable();
          const owned = new Uint8Array(material);
          try { keyProvider.installKey(await sdk.createKeyMaterialFromBuffer(owned.buffer), identity, keyIndex); } finally { owned.fill(0); }
        } catch { throw unavailable(); } finally { if (material instanceof Uint8Array && material.buffer instanceof ArrayBuffer) material.fill(0); }
      },
      dispose: release,
    });
  } catch {
    release();
    throw unavailable();
  }
}

// Project only the locked upstream's finite reason enum. Server messages,
// native identifiers and nested causes never become part of a public error.
function dataPublicationFailure(error: unknown): OneSayError {
  const reasons = [
    ["resource_state_invalid", "denied"],
    ["resource_state_invalid", "conflict"],
    ["client_network_unavailable", "timeout"],
    ["quota_exceeded", "capacity"],
    ["client_network_unavailable", "disconnected"],
    ["resource_state_invalid", "cancelled"],
    ["message_invalid", "invalid_binding"],
    ["client_network_unavailable", "unknown"],
  ] as const;
  if (error && typeof error === "object" && "name" in error && error.name === "DataTrackPublishError" &&
      "reason" in error && typeof error.reason === "number" && Number.isInteger(error.reason) && error.reason >= 0 && error.reason < reasons.length) {
    const [code, kind] = reasons[error.reason];
    return new OneSayError(code, "RTC data publication did not complete.", { retryable: false, type: `sdk.rtc_data_publish_${kind}` });
  }
  return new OneSayError("client_network_unavailable", "RTC data publication did not complete.", { retryable: false, type: "sdk.rtc_data_publish_unknown" });
}

/**
 * A server's refusal of the join, read from livekit-client 2.22.3's own ConnectionError (src/room/errors.ts:39-48, 132-160), or
 * undefined for every other failure, which client.ts reports as client_network_unavailable, retryable.
 *
 * Refusals are reasons upstream's own join and resume never retry (src/room/RTCEngine.ts:421-439, src/api/SignalClient.ts:114-126,
 * src/room/Room.ts:909-913): NotAllowed, the validate answer 401 or 403 (SignalClient.ts:1296-1301) or 404 "requested room does not
 * exist" (1289-1292), and a LeaveRequest
 * whose protocol DisconnectReason (ConnectionError.leaveRequest's context, errors.ts:147) refuses this join: JOIN_FAILURE (the answer
 * of a join the server cannot accept, as OneSay's native policy refuses a denied join), PARTICIPANT_REMOVED, USER_REJECTED
 * (upstream's own DisconnectReason for NotAllowed, src/room/utils.ts:782-783), ROOM_DELETED and ROOM_CLOSED. Every other leave
 * reason (SERVER_SHUTDOWN, SIGNAL_CLOSE, MIGRATION, ...), ServerUnreachable, Timeout, WebSocket, InternalError, ServiceNotFound and
 * Cancelled stay retryable: a later attempt can pass. The upstream message is not passed on (it may carry the server URL).
 */
export function joinRefusal(error: unknown, sdk: Pick<typeof import("livekit-client"), "ConnectionError" | "ConnectionErrorReason"
  | "DisconnectReason">): OneSayError | undefined {
  if (typeof sdk.ConnectionError !== "function" || !(error instanceof sdk.ConnectionError)) return undefined;
  const { ConnectionErrorReason: reasons, DisconnectReason: leaves } = sdk;
  // The status is the one the error catalog gives the code (grant_missing 403, room_closed 409); LiveKit's validate status (401, 403,
  // 404) only selects the code and is not passed on.
  const refused = (code: "grant_missing" | "room_closed") => new OneSayError(code, code === "room_closed"
    ? "The RTC Room is closed; the server refused the join." : "The server refused the RTC join.",
  { retryable: false, type: "sdk.rtc_connect", status: code === "room_closed" ? 409 : 403 });
  if (error.reason === reasons.NotAllowed) return refused(error.status === 404 ? "room_closed" : "grant_missing");
  if (error.reason !== reasons.LeaveRequest) return undefined;
  const leave = error.context as number;
  if (leave === leaves.ROOM_DELETED || leave === leaves.ROOM_CLOSED) return refused("room_closed");
  if (leave === leaves.JOIN_FAILURE || leave === leaves.PARTICIPANT_REMOVED || leave === leaves.USER_REJECTED) return refused("grant_missing");
  return undefined;
}

// The native entry above remains private. The SDK's clients receive only this
// small interface; all upstream types, event names and media operations stay here.
export function adaptNativeRoom(room: Room, sdk: typeof import("livekit-client")): RTCRuntime {
  const publications = new WeakMap<RemoteTrackPublication, { sender: PacketParticipantHandle; name: string; sid: string; value: AudioPublicationHandle }>();
  const playback = new WeakMap<RemoteTrack, PlaybackHandle>();
  const dataPublications = new WeakMap<RemoteDataTrack, { sender: PacketParticipantHandle; sid: string; value: DataPublicationHandle }>();
  const packetParticipants = new WeakMap<Participant, { sid: string; handle: PacketParticipantHandle }>();
  let nextPeerSeq = 0;
  const peerIds = new WeakMap<RemoteParticipant, { sid: string; id: RTCPeerId }>();
  const peersById = new Map<RTCPeerId, { participant: RemoteParticipant; sid: string; identity: string }>();
  const peerIdFor = (participant: RemoteParticipant, fallbackIdentity = ""): RTCPeerId => {
    const sid = typeof participant.sid === "string" ? participant.sid : "";
    const identity = typeof participant.identity === "string" ? participant.identity : fallbackIdentity;
    let entry = peerIds.get(participant);
    if (!entry || entry.sid !== sid) {
      if (entry) peersById.delete(entry.id);
      const id: RTCPeerId = `peer_${++nextPeerSeq}`;
      entry = { sid, id };
      peerIds.set(participant, entry);
      if (identity) peersById.set(id, { participant, sid, identity });
    } else if (identity && !peersById.has(entry.id)) {
      peersById.set(entry.id, { participant, sid, identity });
    }
    return entry.id;
  };
  const prunePeers = () => {
    for (const [id, entry] of peersById) {
      const current = room.remoteParticipants.get(entry.identity);
      const currentSid = typeof current?.sid === "string" ? current.sid : "";
      if (current !== entry.participant || currentSid !== entry.sid) peersById.delete(id);
    }
  };
  const resolvePeerIdentity = (peer: RTCPeerId): string | undefined => {
    const entry = peersById.get(peer);
    if (!entry) return undefined;
    const current = room.remoteParticipants.get(entry.identity);
    const currentSid = typeof current?.sid === "string" ? current.sid : "";
    if (current !== entry.participant || currentSid !== entry.sid) {
      peersById.delete(peer);
      return undefined;
    }
    return entry.identity;
  };
  const packetHandle = (participant: Participant): PacketParticipantHandle => {
    let value = packetParticipants.get(participant);
    // Upstream may update an existing Participant object in place. A new SID
    // is still a new incarnation and must not inherit an SDK mapping.
    if (!value || value.sid !== participant.sid) {
      value = { sid: participant.sid, handle: Object.freeze({ packetParticipant: true as const }) };
      packetParticipants.set(participant, value);
    }
    return value.handle;
  };
  const eventName = (event: RuntimeEvent) => sdk.RoomEvent[event];
  // LiveKit reads each stream option on its own (an absent name, MIME type or size takes its default), so a field left undefined here is
  // the same as one not given. Its option types list no undefined, hence the assertions at the calls below for callers that compile with
  // exactOptionalPropertyTypes; they emit no code. The two stream option types are not exported by livekit-client, so they are read
  // from its own method signatures.
  type StreamTextOptions = NonNullable<Parameters<Room["localParticipant"]["streamText"]>[0]>;
  type StreamBytesOptions = NonNullable<Parameters<Room["localParticipant"]["streamBytes"]>[0]>;
  const streamOptions = (options: RuntimeStreamOptions) => ({ topic: options.topic,
    ...(options.identities === undefined ? {} : { destinationIdentities: options.identities }), totalSize: options.totalBytes,
    mimeType: options.mimeType, name: options.name, compress: false });
  const writerHandle = <T>(writer: RuntimeStreamWriter<T>): RuntimeStreamWriter<T> => Object.freeze({
    async write(value: T) { await writer.write(value); }, async close() { await writer.close(); },
  });
  const streamReader = <T>(reader: { info: { id: string; topic: string; mimeType: string; size?: number; name?: string };
    withAbortSignal(signal: AbortSignal): AsyncIterable<T> }, identity: string): RuntimeStreamReader<T> | undefined => {
    const participant = room.remoteParticipants.get(identity);
    if (!participant || participant.identity !== identity) return undefined;
    const info = reader.info;
    return Object.freeze({ sender: packetHandle(participant), peerId: peerIdFor(participant, identity), info: Object.freeze({ id: info.id, topic: info.topic,
      mimeType: info.mimeType, ...(info.size === undefined ? {} : { totalBytes: info.size }),
      ...(info.name === undefined ? {} : { name: info.name }) }),
      iterate: (signal: AbortSignal) => {
        const iterator = reader.withAbortSignal(signal)[Symbol.asyncIterator]();
        return { next: () => iterator.next(), return: () => iterator.return?.() ?? Promise.resolve({ done: true as const, value: undefined }) };
      },
    });
  };
  return Object.freeze({
    // Always connect with LiveKit's own defaults (autoSubscribe true, maxRetries 1, 15 s timeouts);
    // server-side join token grants enforce every publish/subscribe/data permission.
    connect: (url: string, token: string) => room.connect(url, token)
      .catch((error: unknown) => { throw joinRefusal(error, sdk) ?? error; }),
    disconnect: () => room.disconnect(),
    async enableMediaEncryption() {
      if (!room.hasE2EESetup) throw new OneSayError("resource_state_invalid", "RTC media encryption is unavailable.", { retryable: false, type: "sdk.rtc_encryption" });
      await room.setE2EEEnabled(true);
    },
    onMediaKeyRotationNotice(listener: (payload: Uint8Array) => void) {
      if (!sdk.RoomEvent?.DataReceived || sdk.DataPacket_Kind?.RELIABLE === undefined) return () => {};
      const receive = (payload: Uint8Array, participant?: RemoteParticipant, kind?: DataPacket_Kind, topic?: string) => {
        // Server-origin verification: LiveKit server SendData delivers with
        // participant === undefined. Peer-origin publishData always sets participant !== undefined
        // and is dropped here with zero HTTP requests.
        if (participant !== undefined || kind !== sdk.DataPacket_Kind.RELIABLE || topic !== MEDIA_KEY_ROTATION_TOPIC ||
            !(payload instanceof Uint8Array) || payload.byteLength === 0 || payload.byteLength > MAX_MEDIA_KEY_ROTATION_NOTICE_BYTES) {
          return;
        }
        listener(new Uint8Array(payload));
      };
      room.on(sdk.RoomEvent.DataReceived, receive);
      return () => { room.off(sdk.RoomEvent.DataReceived, receive); };
    },
    onEncryptionError(listener: (participantIdentity: string | undefined) => void) {
      if (!sdk.RoomEvent?.EncryptionError) return () => {};
      const onError = (_error: Error, participant?: Participant) => {
        const identity = typeof participant?.identity === "string" && participant.identity ? participant.identity : undefined;
        listener(identity);
      };
      room.on(sdk.RoomEvent.EncryptionError, onError);
      return () => { room.off(sdk.RoomEvent.EncryptionError, onError); };
    },
    onTrackSubscribed(listener: (publisherIdentity: string) => void) {
      if (!sdk.RoomEvent?.TrackSubscribed) return () => {};
      const onSubscribed = (_track: RemoteTrack, _publication: RemoteTrackPublication, participant?: RemoteParticipant) => {
        if (participant && typeof participant.identity === "string" && participant.identity &&
            room.remoteParticipants.get(participant.identity) === participant) {
          listener(participant.identity);
        }
      };
      room.on(sdk.RoomEvent.TrackSubscribed, onSubscribed);
      return () => { room.off(sdk.RoomEvent.TrackSubscribed, onSubscribed); };
    },
    get connectionQuality() { return projectConnectionQuality(room.localParticipant.connectionQuality); },
    onConnectionQualityChanged(listener: () => void) {
      // Only the admitted Room's local participant snapshot is projected. A
      // peer's quality, attributes and metadata are never session authority.
      const changed = (_quality: unknown, participant: Participant) => {
        if (participant === room.localParticipant) listener();
      };
      room.on(sdk.RoomEvent.ConnectionQualityChanged, changed);
      return () => { room.off(sdk.RoomEvent.ConnectionQualityChanged, changed); };
    },
    on(event: RuntimeEvent, listener: () => void) { room.on(eventName(event), listener); },
    off(event: RuntimeEvent, listener: () => void) { room.off(eventName(event), listener); },
    async captureMicrophone(deviceId?: string) {
      // An explicit device choice never falls back to another microphone (upstream retries with `ideal`). A failure is classified
      // by upstream's own MediaDeviceFailure.getFailure; only that reason crosses.
      let track: Awaited<ReturnType<typeof sdk.createLocalAudioTrack>>;
      try { track = await sdk.createLocalAudioTrack(deviceId === undefined ? {} : { deviceId: { exact: deviceId } }); }
      catch (error) { throw Object.freeze({ failure: sdk.MediaDeviceFailure.getFailure(error) ?? "Other" }); }
      return Object.freeze({
        stop: () => track.stop(),
        // Match the audio/opus profile. Upstream RED defaults on, but
        // audio/red is not a declared OneSay publication codec.
        async publish(bindingName?: string) {
          // LiveKit declares LocalAudioTrack.processor with undefined and LocalTrack.processor without it; the assertion emits no code.
          await room.localParticipant.publishTrack(track as LocalTrack, {
            source: sdk.Track.Source.Microphone,
            ...(bindingName === undefined ? {} : { name: bindingName }),
            red: false,
          });
        },
        async unpublish() { await room.localParticipant.unpublishTrack(track as LocalTrack, true); },
        async mute() { await track.mute(); },
        async unmute() { await track.unmute(); },
      });
    },
    onAgentStateChanged(listener: () => void) {
      const changed = (attributes: Record<string, string>, participant: Participant) => {
        if (participant && room.remoteParticipants.get(participant.identity) === participant &&
            Object.hasOwn(attributes, "lk.agent.state")) listener();
      };
      room.on(sdk.RoomEvent.ParticipantAttributesChanged, changed);
      return () => { room.off(sdk.RoomEvent.ParticipantAttributesChanged, changed); };
    },
    presence() {
      // Counts and the local order only; the native participants never leave this adapter.
      if (room.state === sdk.ConnectionState.Disconnected) return { participants: 0, publishingAudio: 0, localJoinOrder: null };
      const local = room.localParticipant;
      const everyone: Participant[] = [local, ...room.remoteParticipants.values()];
      const microphone = (participant: Participant) => [...participant.audioTrackPublications.values()]
        .some(publication => publication.kind === "audio" && publication.source === sdk.Track.Source.Microphone);
      // Participant.joinedAt (livekit-client 2.22.3 src/room/participant/Participant.ts line 235) is the server's join time in whole
      // seconds; the participant sid breaks ties so every browser in the Room computes the same order.
      const joined = (participant: Participant) => participant.joinedAt?.getTime() ?? Number.POSITIVE_INFINITY;
      const order = local.sid ? [...everyone].sort((a, b) => joined(a) - joined(b) || (a.sid < b.sid ? -1 : a.sid > b.sid ? 1 : 0)).indexOf(local) : -1;
      return { participants: everyone.length, publishingAudio: everyone.filter(microphone).length, localJoinOrder: order < 0 ? null : order };
    },
    reconnecting: () => room.state === sdk.ConnectionState.Reconnecting,
    presentIdentity: (identity: string) => room.remoteParticipants.has(identity),
    onPresenceEvent(listener: (event: RuntimePresenceEvent) => void) {
      // The event set of @livekit/components-core 0.12.16 connectedParticipantsObserver (src/observables/participant.ts line 188):
      // ParticipantConnected, ParticipantDisconnected, ConnectionStateChanged and allParticipantRoomEvents
      // (src/helper/eventGroups.ts), plus RoomEvent.Moved (livekit-client 2.22.3 src/room/events.ts line 63), which follows the
      // reasonless unwind of a room move (src/room/Room.ts lines 672-688).
      const reasons = new Map<number, "left" | "removed" | "room_closed">([
        [sdk.DisconnectReason.CLIENT_INITIATED, "left"], [sdk.DisconnectReason.PARTICIPANT_REMOVED, "removed"],
        [sdk.DisconnectReason.ROOM_DELETED, "room_closed"], [sdk.DisconnectReason.ROOM_CLOSED, "room_closed"],
      ]);
      // Final as in livekit-agents 1.8.11 RoomIO, which ends on these and waits for its linked identity on every other reason
      // (voice/room_io/types.py:17-21, DEFAULT_CLOSE_ON_DISCONNECT_REASONS; room_io.py:457-478).
      const final = new Set<number>([sdk.DisconnectReason.CLIENT_INITIATED, sdk.DisconnectReason.ROOM_DELETED, sdk.DisconnectReason.USER_REJECTED]);
      const connected = (participant: RemoteParticipant) => listener({ kind: "joined", identity: participant.identity });
      // livekit-client 2.22.3 src/room/Room.ts lines 1951-1972 emit the server's reason; lines 1926-1932 turn UNKNOWN_REASON into
      // none, and handleRestarting (lines 1784-1795) unwinds every remote participant with none before Reconnecting.
      const disconnected = (participant: RemoteParticipant, reason?: number) => listener({ kind: "left", identity: participant.identity,
        reason: reason === undefined ? "other" : reasons.get(reason) ?? "other", final: reason !== undefined && final.has(reason) });
      const moved = () => listener({ kind: "moved" });
      const changed = () => listener({ kind: "changed" });
      const others = [
        sdk.RoomEvent.ConnectionStateChanged, sdk.RoomEvent.RoomMetadataChanged, sdk.RoomEvent.ActiveSpeakersChanged,
        sdk.RoomEvent.ConnectionQualityChanged, sdk.RoomEvent.ParticipantPermissionsChanged, sdk.RoomEvent.ParticipantMetadataChanged,
        sdk.RoomEvent.ParticipantNameChanged, sdk.RoomEvent.ParticipantAttributesChanged, sdk.RoomEvent.TrackMuted,
        sdk.RoomEvent.TrackUnmuted, sdk.RoomEvent.TrackPublished, sdk.RoomEvent.TrackUnpublished, sdk.RoomEvent.TrackStreamStateChanged,
        sdk.RoomEvent.TrackSubscriptionFailed, sdk.RoomEvent.TrackSubscriptionPermissionChanged,
        sdk.RoomEvent.TrackSubscriptionStatusChanged, sdk.RoomEvent.LocalTrackPublished, sdk.RoomEvent.LocalTrackUnpublished,
      ] as const;
      room.on(sdk.RoomEvent.ParticipantConnected, connected);
      room.on(sdk.RoomEvent.ParticipantDisconnected, disconnected);
      room.on(sdk.RoomEvent.Moved, moved);
      for (const event of others) room.on(event, changed);
      return () => {
        room.off(sdk.RoomEvent.ParticipantConnected, connected);
        room.off(sdk.RoomEvent.ParticipantDisconnected, disconnected);
        room.off(sdk.RoomEvent.Moved, moved);
        for (const event of others) room.off(event, changed);
      };
    },
    // LiveKit subscribes a canSubscribe join to every remote audio track; the renderer plays them all
    // (livekit/components-js RoomAudioRenderer over useTracks of the remote audio sources).
    remoteAudioPublications() {
      return [...room.remoteParticipants.keys()].flatMap(identity => this.audioPublications(identity));
    },
    listPeers() {
      if (sdk.ConnectionState?.Disconnected !== undefined && room.state === sdk.ConnectionState.Disconnected) return Object.freeze([]);
      prunePeers();
      return Object.freeze([...room.remoteParticipants.entries()].map(([identity, participant]) => peerIdFor(participant, identity)));
    },
    onPeersChanged(listener: () => void) {
      const changed = () => { prunePeers(); listener(); };
      const events = [
        sdk.RoomEvent?.ParticipantConnected,
        sdk.RoomEvent?.ParticipantDisconnected,
        sdk.RoomEvent?.Reconnected,
        sdk.RoomEvent?.Disconnected,
        sdk.RoomEvent?.Moved,
      ].filter((value): value is NonNullable<typeof value> => value !== undefined);
      for (const event of events) room.on(event, changed);
      return () => { for (const event of events) room.off(event, changed); };
    },
    resolvePeerIdentity,
    peerAudioPublications(peer: RTCPeerId) {
      const identity = resolvePeerIdentity(peer);
      return identity === undefined ? [] : this.audioPublications(identity);
    },
    setTrackSubscriptionPermissions(allParticipantsAllowed: boolean, allowedPeers?: readonly RTCPeerId[]) {
      const permissions: Array<{ participantIdentity: string; allowAll: boolean }> = [];
      if (allowedPeers !== undefined) {
        for (const peer of allowedPeers) {
          const identity = resolvePeerIdentity(peer);
          if (identity === undefined) return false;
          permissions.push({ participantIdentity: identity, allowAll: true });
        }
      }
      room.localParticipant.setTrackSubscriptionPermissions(allParticipantsAllowed, permissions);
      return true;
    },
    audioPublications(publisherIdentity: string) {
      const participant = room.remoteParticipants.get(publisherIdentity);
      if (!participant) return [];
      const peerId = peerIdFor(participant, publisherIdentity);
      return [...participant.audioTrackPublications.values()].filter(item => item.kind === "audio").map(item => {
        const sender = packetHandle(participant);
        let existing = publications.get(item);
        if (!existing || existing.sender !== sender || existing.name !== item.trackName || existing.sid !== item.trackSid) {
          const sid = participant.sid, publicationSid = item.trackSid, bindingName = item.trackName;
          const handle: AudioPublicationHandle = Object.freeze({
            get bindingName() { return item.trackName; },
            get peerId() { return peerId; },
            get fromAgent() { return sdk.ParticipantKind?.AGENT !== undefined && participant.kind === sdk.ParticipantKind.AGENT; },
            get agentState() {
              // Native attributes are untrusted UI observations. Match the
              // exact original participant and publication incarnation; never
              // infer a public resource or Agent identity from metadata.
              if (room.remoteParticipants.get(publisherIdentity) !== participant || participant.identity !== publisherIdentity ||
                  participant.sid !== sid || item.trackSid !== publicationSid || item.trackName !== bindingName ||
                  participant.audioTrackPublications.get(publicationSid) !== item ||
                  sdk.ParticipantKind?.AGENT === undefined || participant.kind !== sdk.ParticipantKind.AGENT) return "unknown";
              return projectSubscribedAgentState(participant.attributes["lk.agent.state"]);
            },
            subscribe(enabled: boolean) {
              // LiveKit's RemoteParticipant keeps a torn-down publication's UpdateSubscription listener (unpublishTrack does not
              // remove it), so an unsubscribe on an object a full reconnect or a republish replaced would still reach the signal
              // channel for the same track SID and could unsubscribe its replacement. LiveKit already dropped the old one.
              if (!enabled && (room.remoteParticipants.get(publisherIdentity) !== participant ||
                  ![...participant.audioTrackPublications.values()].includes(item))) return;
              item.setSubscribed(enabled);
            },
            get playback() {
              // livekit-client keeps the track after setSubscribed(false) until the server answers; isSubscribed (2.22.3
              // src/room/track/RemoteTrackPublication.ts line 100) is false at once, so what this session has released is not played or listed.
              const track = item.isSubscribed === false ? undefined : item.track;
              if (!track) return undefined;
              let value = playback.get(track);
              if (!value) {
                value = Object.freeze({ attach: () => track.attach(), detach(element: HTMLMediaElement) { track.detach(element); } });
                playback.set(track, value);
              }
              return value;
            },
          });
          existing = { sender, name: bindingName, sid: publicationSid, value: handle }; publications.set(item, existing);
        }
        return existing.value;
      });
    },
    async publishDataTrack(bindingName: string) {
      const track = await room.localParticipant.publishDataTrack({ name: bindingName }).catch(error => { throw dataPublicationFailure(error); });
      return Object.freeze({
        async push(frame: RuntimeDataFrame) {
          try { await track.tryPush(frame); }
          catch (error) {
            if (error && typeof error === "object" && "name" in error && error.name === "DataTrackPushFrameError" && "reason" in error && error.reason === 1) {
              throw new OneSayError("resource_state_invalid", "RTC data frame was dropped by the native pipeline.", { retryable: false, type: "sdk.rtc_data_dropped" });
            }
            throw new OneSayError("client_network_unavailable", "RTC data frame handoff failed.", { retryable: false, type: "sdk.rtc_data_track" });
          }
        },
        flush: () => track.flush(), unpublish: () => track.unpublish(),
      });
    },
    dataPublications(publisherIdentity: string) {
      const participant = room.remoteParticipants.get(publisherIdentity);
      if (!participant) return [];
      const peerId = peerIdFor(participant, publisherIdentity);
      return [...participant.dataTracks.values()].filter(track => !track.info.usesE2ee).map(track => {
        const sender = packetHandle(participant);
        let existing = dataPublications.get(track);
        if (!existing || existing.sender !== sender || existing.sid !== track.info.sid) {
          const value: DataPublicationHandle = Object.freeze({
            get bindingName() { return track.info.name; },
            get peerId() { return peerId; },
            subscribe(signal: AbortSignal, bufferSize: number) {
              const reader = track.subscribe({ signal, bufferSize }).getReader();
              let released = false;
              return {
                next: () => reader.read(),
                async return() {
                  if (!released) { released = true; try { await reader.cancel(); } finally { reader.releaseLock(); } }
                  return { done: true as const, value: undefined };
                },
              };
            },
          });
          existing = { sender, sid: track.info.sid, value }; dataPublications.set(track, existing);
        }
        return existing.value;
      });
    },
    remoteDataPublications() {
      return [...room.remoteParticipants.keys()].flatMap(identity => this.dataPublications(identity));
    },
    startAudio: () => room.startAudio(),
    get canPlaybackAudio() { return room.canPlaybackAudio; },
    packetIdentity: () => room.localParticipant.identity,
    packetParticipant(identity: string) {
      const participant = identity === room.localParticipant.identity ? room.localParticipant : room.remoteParticipants.get(identity);
      return participant?.identity === identity ? packetHandle(participant) : undefined;
    },
    sendPacket(payload: Uint8Array<ArrayBuffer>, topic: string, identities: string[], reliable: boolean) {
      // Native reconnection buffering, serialization and reliable replay remain
      // upstream-owned. Promise completion is handoff, not delivery or receipt.
      return room.localParticipant.publishData(payload, { topic, destinationIdentities: identities, reliable });
    },
    sendRoomPacket(payload: Uint8Array<ArrayBuffer>, topic: string, reliable: boolean, identities?: string[]) {
      return room.localParticipant.publishData(payload, {
        topic,
        reliable,
        ...(identities === undefined ? {} : { destinationIdentities: identities }),
      });
    },
    onPacket(listener: (packet: RuntimePacket) => void) {
      const receive = (payload: Uint8Array, participant?: RemoteParticipant, kind?: DataPacket_Kind, topic?: string) => {
        // LiveKit supplies the actual participant from its normalized sender.
        // Never infer identity from payload bytes, metadata or a missing sender.
        if (!participant || room.remoteParticipants.get(participant.identity) !== participant ||
            topic === MEDIA_KEY_ROTATION_TOPIC ||
            (kind !== sdk.DataPacket_Kind.RELIABLE && kind !== sdk.DataPacket_Kind.LOSSY)) return;
        listener({ payload, sender: packetHandle(participant), peerId: peerIdFor(participant, participant.identity), topic, reliable: kind === sdk.DataPacket_Kind.RELIABLE });
      };
      room.on(sdk.RoomEvent.DataReceived, receive);
      return () => { room.off(sdk.RoomEvent.DataReceived, receive); };
    },
    // One-shot APIs can compress by default; incremental APIs in pinned 2.22.3
    // are uncompressed. Pass false explicitly and retain native chunking.
    async sendText(text: string, options: RuntimeStreamOptions) {
      await room.localParticipant.sendText(text, streamOptions(options));
    },
    async sendBytes(bytes: Uint8Array<ArrayBuffer>, options: RuntimeStreamOptions) {
      await room.localParticipant.sendBytes(bytes, streamOptions(options) as SendBytesOptions);
    },
    async streamText(options: RuntimeStreamOptions) {
      return writerHandle(await room.localParticipant.streamText(streamOptions(options) as StreamTextOptions));
    },
    async streamBytes(options: RuntimeStreamOptions) {
      return writerHandle(await room.localParticipant.streamBytes(streamOptions(options) as StreamBytesOptions));
    },
    onTextStream(topic: string, listener: (reader: RuntimeStreamReader<string>) => void) {
      room.registerTextStreamHandler(topic, (reader, participant) => {
        const value = streamReader(reader, participant.identity);
        if (value) listener(value);
      });
      return () => { room.unregisterTextStreamHandler(topic); };
    },
    onByteStream(topic: string, listener: (reader: RuntimeStreamReader<Uint8Array>) => void) {
      room.registerByteStreamHandler(topic, (reader, participant) => {
        const value = streamReader(reader, participant.identity);
        if (value) listener(value);
      });
      return () => { room.unregisterByteStreamHandler(topic); };
    },
    callRPC(method: string, identity: string, payload: string, timeoutMs: number) {
      // The official client chooses V1 or V2, creates request IDs, frames large
      // payloads and correlates responses. None of those objects escape here.
      return room.localParticipant.performRpc({ method, destinationIdentity: identity, payload, responseTimeout: timeoutMs });
    },
    registerRPC(method: string, handler: (request: RuntimeRPCRequest) => Promise<string>) {
      room.registerRpcMethod(method, async request => {
        try {
          const participant = room.remoteParticipants.get(request.callerIdentity);
          if (!participant || participant.identity !== request.callerIdentity) throw new Error("Unavailable caller");
          return await handler({ sender: packetHandle(participant), peerId: peerIdFor(participant, request.callerIdentity), payload: request.payload, timeoutMs: request.responseTimeout });
        } catch {
          // Native error serialization must never carry application exceptions,
          // caller identities, request IDs or SDK private state back to a peer.
          throw new sdk.RpcError(1500, "RTC RPC handler unavailable.");
        }
      });
      return () => { room.unregisterRpcMethod(method); };
    },
  });
}

// LiveKit's useSession starts its connect work at the click; here the upstream module is fetched
// and evaluated while the admission request is in flight, so createRTCRuntime finds it loaded. No Room is created and nothing connects.
export function preloadRTCRuntime(): void {
  void import("livekit-client").catch(() => {});
}

export async function createRTCRuntime(encryption?: NativeMediaKeys["options"]): Promise<RTCRuntime> {
  const sdk = await import("livekit-client");
  return adaptNativeRoom(await createNativeRoom(encryption), sdk);
}
