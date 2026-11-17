import { projectSubscribedAgentState } from "./subscribed-agent-state.js";
import { OneSayError } from "../errors/onesay-error.js";
import { projectConnectionQuality } from "./quality.js";
// Internal dependency adapter. The public SDK does not export a native Room;
// current OneSay admission and business projections belong to the RTC facade.
// Dynamic import keeps task-only consumers from initializing the media SDK.
export async function createNativeRoom(encryption) {
    const { Room } = await import("livekit-client");
    return new Room({
        adaptiveStream: false,
        dynacast: true,
        dataStream: { maxPayloadByteLength: 64 * 1024 },
        ...(encryption ? { e2ee: encryption } : {}),
    });
}
// Selected-mode media keys: the official per-participant KeyProvider with a
// 16-slot ring and no ratchet. Keys come only from the server issuance
// operation through media-keys.ts; this adapter never derives or stores them.
// Each installed 32-byte input is imported with the official HKDF helper and
// cleared. Disposal terminates the caller-owned worker after Room disconnect.
export async function prepareNativeMediaKeys(signal) {
    const unavailable = () => new OneSayError("resource_state_invalid", "RTC media encryption is unavailable.", { retryable: false, type: "sdk.rtc_encryption" });
    let worker;
    let closed = false;
    const release = () => {
        if (closed)
            return;
        closed = true;
        signal?.removeEventListener("abort", release);
        worker?.terminate();
    };
    try {
        if (signal?.aborted)
            throw unavailable();
        const sdk = await import("livekit-client");
        if (!sdk.isE2EESupported() || typeof Worker !== "function" || signal?.aborted)
            throw unavailable();
        class IssuedKeyProvider extends sdk.BaseKeyProvider {
            constructor() { super({ sharedKey: false, keyringSize: 16, ratchetWindowSize: 0 }); }
            installKey(key, identity, keyIndex) { this.onSetEncryptionKey(key, identity, keyIndex); }
        }
        const keyProvider = new IssuedKeyProvider();
        worker = new Worker(new URL("./livekit-e2ee-worker.mjs", import.meta.url), { type: "module", name: "onesay-rtc-encryption" });
        signal?.addEventListener("abort", release, { once: true });
        const options = Object.freeze({ keyProvider, worker });
        return Object.freeze({
            get options() { if (closed)
                throw unavailable(); return options; },
            async install(identity, keyIndex, material) {
                try {
                    if (closed || typeof identity !== "string" || !identity || !Number.isInteger(keyIndex) || keyIndex < 0 || keyIndex >= 16 ||
                        !(material instanceof Uint8Array) || !(material.buffer instanceof ArrayBuffer) || material.byteLength !== 32)
                        throw unavailable();
                    const owned = new Uint8Array(material);
                    try {
                        keyProvider.installKey(await sdk.createKeyMaterialFromBuffer(owned.buffer), identity, keyIndex);
                    }
                    finally {
                        owned.fill(0);
                    }
                }
                catch {
                    throw unavailable();
                }
                finally {
                    if (material instanceof Uint8Array && material.buffer instanceof ArrayBuffer)
                        material.fill(0);
                }
            },
            dispose: release,
        });
    }
    catch {
        release();
        throw unavailable();
    }
}
// Project only the locked upstream's finite reason enum. Server messages,
// native identifiers and nested causes never become part of a public error.
function dataPublicationFailure(error) {
    const reasons = [
        ["resource_state_invalid", "denied"],
        ["resource_state_invalid", "conflict"],
        ["client_network_unavailable", "timeout"],
        ["quota_exceeded", "capacity"],
        ["client_network_unavailable", "disconnected"],
        ["resource_state_invalid", "cancelled"],
        ["message_invalid", "invalid_binding"],
        ["client_network_unavailable", "unknown"],
    ];
    if (error && typeof error === "object" && "name" in error && error.name === "DataTrackPublishError" &&
        "reason" in error && typeof error.reason === "number" && Number.isInteger(error.reason) && error.reason >= 0 && error.reason < reasons.length) {
        const [code, kind] = reasons[error.reason];
        return new OneSayError(code, "RTC data publication did not complete.", { retryable: false, type: `sdk.rtc_data_publish_${kind}` });
    }
    return new OneSayError("client_network_unavailable", "RTC data publication did not complete.", { retryable: false, type: "sdk.rtc_data_publish_unknown" });
}
// The native entry above remains private. The SDK's clients receive only this
// small interface; all upstream types, event names and media operations stay here.
export function adaptNativeRoom(room, sdk) {
    const publications = new WeakMap();
    const playback = new WeakMap();
    const dataPublications = new WeakMap();
    const packetParticipants = new WeakMap();
    const packetHandle = (participant) => {
        let value = packetParticipants.get(participant);
        // Upstream may update an existing Participant object in place. A new SID
        // is still a new incarnation and must not inherit an SDK mapping.
        if (!value || value.sid !== participant.sid) {
            value = { sid: participant.sid, handle: Object.freeze({ packetParticipant: true }) };
            packetParticipants.set(participant, value);
        }
        return value.handle;
    };
    const eventName = (event) => sdk.RoomEvent[event];
    const streamOptions = (options) => ({ topic: options.topic,
        destinationIdentities: options.identities, totalSize: options.totalBytes,
        mimeType: options.mimeType, name: options.name, compress: false });
    const writerHandle = (writer) => Object.freeze({
        async write(value) { await writer.write(value); }, async close() { await writer.close(); },
    });
    const streamReader = (reader, identity) => {
        const participant = room.remoteParticipants.get(identity);
        if (!participant || participant.identity !== identity)
            return undefined;
        const info = reader.info;
        return Object.freeze({ sender: packetHandle(participant), info: Object.freeze({ id: info.id, topic: info.topic,
                mimeType: info.mimeType, ...(info.size === undefined ? {} : { totalBytes: info.size }),
                ...(info.name === undefined ? {} : { name: info.name }) }),
            iterate: (signal) => {
                const iterator = reader.withAbortSignal(signal)[Symbol.asyncIterator]();
                return { next: () => iterator.next(), return: () => iterator.return?.() ?? Promise.resolve({ done: true, value: undefined }) };
            },
        });
    };
    return Object.freeze({
        connect: (url, token) => room.connect(url, token, { autoSubscribe: false, maxRetries: 0, websocketTimeout: 5000, peerConnectionTimeout: 5000 }),
        disconnect: () => room.disconnect(),
        async enableMediaEncryption() {
            if (!room.hasE2EESetup)
                throw new OneSayError("resource_state_invalid", "RTC media encryption is unavailable.", { retryable: false, type: "sdk.rtc_encryption" });
            await room.setE2EEEnabled(true);
        },
        get connectionQuality() { return projectConnectionQuality(room.localParticipant.connectionQuality); },
        onConnectionQualityChanged(listener) {
            // Only the admitted Room's local participant snapshot is projected. A
            // peer's quality, attributes and metadata are never session authority.
            const changed = (_quality, participant) => {
                if (participant === room.localParticipant)
                    listener();
            };
            room.on(sdk.RoomEvent.ConnectionQualityChanged, changed);
            return () => { room.off(sdk.RoomEvent.ConnectionQualityChanged, changed); };
        },
        on(event, listener) { room.on(eventName(event), listener); },
        off(event, listener) { room.off(eventName(event), listener); },
        async captureMicrophone(deviceId) {
            const track = await sdk.createLocalAudioTrack(deviceId === undefined ? {} : { deviceId: { exact: deviceId } });
            return Object.freeze({
                stop: () => track.stop(),
                // Match the admitted audio/opus profile. Upstream RED defaults on, but
                // audio/red is not a declared OneSay publication codec.
                async publish(bindingName) { await room.localParticipant.publishTrack(track, { source: sdk.Track.Source.Microphone, name: bindingName, red: false }); },
                async unpublish() { await room.localParticipant.unpublishTrack(track, true); },
                async mute() { await track.mute(); },
                async unmute() { await track.unmute(); },
            });
        },
        onAgentStateChanged(listener) {
            const changed = (attributes, participant) => {
                if (participant && room.remoteParticipants.get(participant.identity) === participant &&
                    Object.hasOwn(attributes, "lk.agent.state"))
                    listener();
            };
            room.on(sdk.RoomEvent.ParticipantAttributesChanged, changed);
            return () => { room.off(sdk.RoomEvent.ParticipantAttributesChanged, changed); };
        },
        audioPublications(publisherIdentity) {
            const participant = room.remoteParticipants.get(publisherIdentity);
            if (!participant)
                return [];
            return [...participant.audioTrackPublications.values()].filter(item => item.kind === "audio").map(item => {
                const sender = packetHandle(participant);
                let existing = publications.get(item);
                if (!existing || existing.sender !== sender || existing.name !== item.trackName || existing.sid !== item.trackSid) {
                    const sid = participant.sid, publicationSid = item.trackSid, bindingName = item.trackName;
                    const handle = Object.freeze({
                        get bindingName() { return item.trackName; },
                        get agentState() {
                            // Native attributes are untrusted UI observations. Match the
                            // exact original participant and publication incarnation; never
                            // infer a public resource or Agent identity from metadata.
                            if (room.remoteParticipants.get(publisherIdentity) !== participant || participant.identity !== publisherIdentity ||
                                participant.sid !== sid || item.trackSid !== publicationSid || item.trackName !== bindingName ||
                                participant.audioTrackPublications.get(publicationSid) !== item ||
                                sdk.ParticipantKind?.AGENT === undefined || participant.kind !== sdk.ParticipantKind.AGENT)
                                return "unknown";
                            return projectSubscribedAgentState(participant.attributes["lk.agent.state"]);
                        },
                        subscribe(enabled) {
                            // LiveKit's RemoteParticipant keeps a torn-down publication's UpdateSubscription listener (unpublishTrack does not
                            // remove it), so an unsubscribe on an object a full reconnect or a republish replaced would still reach the signal
                            // channel for the same track SID and could unsubscribe its replacement. LiveKit already dropped the old one.
                            if (!enabled && (room.remoteParticipants.get(publisherIdentity) !== participant ||
                                ![...participant.audioTrackPublications.values()].includes(item)))
                                return;
                            item.setSubscribed(enabled);
                        },
                        get playback() {
                            const track = item.track;
                            if (!track)
                                return undefined;
                            let value = playback.get(track);
                            if (!value) {
                                value = Object.freeze({ attach: () => track.attach(), detach(element) { track.detach(element); } });
                                playback.set(track, value);
                            }
                            return value;
                        },
                    });
                    existing = { sender, name: bindingName, sid: publicationSid, value: handle };
                    publications.set(item, existing);
                }
                return existing.value;
            });
        },
        async publishDataTrack(bindingName) {
            const track = await room.localParticipant.publishDataTrack({ name: bindingName }).catch(error => { throw dataPublicationFailure(error); });
            return Object.freeze({
                async push(frame) {
                    try {
                        await track.tryPush(frame);
                    }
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
        dataPublications(publisherIdentity) {
            const participant = room.remoteParticipants.get(publisherIdentity);
            if (!participant)
                return [];
            return [...participant.dataTracks.values()].filter(track => !track.info.usesE2ee).map(track => {
                const sender = packetHandle(participant);
                let existing = dataPublications.get(track);
                if (!existing || existing.sender !== sender || existing.sid !== track.info.sid) {
                    const value = Object.freeze({
                        get bindingName() { return track.info.name; },
                        subscribe(signal, bufferSize) {
                            const reader = track.subscribe({ signal, bufferSize }).getReader();
                            let released = false;
                            return {
                                next: () => reader.read(),
                                async return() {
                                    if (!released) {
                                        released = true;
                                        try {
                                            await reader.cancel();
                                        }
                                        finally {
                                            reader.releaseLock();
                                        }
                                    }
                                    return { done: true, value: undefined };
                                },
                            };
                        },
                    });
                    existing = { sender, sid: track.info.sid, value };
                    dataPublications.set(track, existing);
                }
                return existing.value;
            });
        },
        startAudio: () => room.startAudio(),
        get canPlaybackAudio() { return room.canPlaybackAudio; },
        packetIdentity: () => room.localParticipant.identity,
        packetParticipant(identity) {
            const participant = identity === room.localParticipant.identity ? room.localParticipant : room.remoteParticipants.get(identity);
            return participant?.identity === identity ? packetHandle(participant) : undefined;
        },
        sendPacket(payload, topic, identities, reliable) {
            // Native reconnection buffering, serialization and reliable replay remain
            // upstream-owned. Promise completion is handoff, not delivery or receipt.
            return room.localParticipant.publishData(payload, { topic, destinationIdentities: identities, reliable });
        },
        onPacket(listener) {
            const receive = (payload, participant, kind, topic) => {
                // LiveKit supplies the actual participant from its normalized sender.
                // Never infer identity from payload bytes, metadata or a missing sender.
                if (!participant || room.remoteParticipants.get(participant.identity) !== participant ||
                    (kind !== sdk.DataPacket_Kind.RELIABLE && kind !== sdk.DataPacket_Kind.LOSSY))
                    return;
                listener({ payload, sender: packetHandle(participant), topic, reliable: kind === sdk.DataPacket_Kind.RELIABLE });
            };
            room.on(sdk.RoomEvent.DataReceived, receive);
            return () => { room.off(sdk.RoomEvent.DataReceived, receive); };
        },
        // One-shot APIs can compress by default; incremental APIs in pinned 2.22.3
        // are uncompressed. Pass false explicitly and retain native chunking.
        async sendText(text, options) {
            await room.localParticipant.sendText(text, streamOptions(options));
        },
        async sendBytes(bytes, options) {
            await room.localParticipant.sendBytes(bytes, streamOptions(options));
        },
        async streamText(options) {
            return writerHandle(await room.localParticipant.streamText(streamOptions(options)));
        },
        async streamBytes(options) {
            return writerHandle(await room.localParticipant.streamBytes(streamOptions(options)));
        },
        onTextStream(topic, listener) {
            room.registerTextStreamHandler(topic, (reader, participant) => {
                const value = streamReader(reader, participant.identity);
                if (value)
                    listener(value);
            });
            return () => { room.unregisterTextStreamHandler(topic); };
        },
        onByteStream(topic, listener) {
            room.registerByteStreamHandler(topic, (reader, participant) => {
                const value = streamReader(reader, participant.identity);
                if (value)
                    listener(value);
            });
            return () => { room.unregisterByteStreamHandler(topic); };
        },
        callRPC(method, identity, payload, timeoutMs) {
            // The official client chooses V1 or V2, creates request IDs, frames large
            // payloads and correlates responses. None of those objects escape here.
            return room.localParticipant.performRpc({ method, destinationIdentity: identity, payload, responseTimeout: timeoutMs });
        },
        registerRPC(method, handler) {
            room.registerRpcMethod(method, async (request) => {
                try {
                    const participant = room.remoteParticipants.get(request.callerIdentity);
                    if (!participant || participant.identity !== request.callerIdentity)
                        throw new Error("Unavailable caller");
                    return await handler({ sender: packetHandle(participant), payload: request.payload, timeoutMs: request.responseTimeout });
                }
                catch {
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
export function preloadRTCRuntime() {
    void import("livekit-client").catch(() => { });
}
export async function createRTCRuntime(encryption) {
    const sdk = await import("livekit-client");
    return adaptNativeRoom(await createNativeRoom(encryption), sdk);
}
