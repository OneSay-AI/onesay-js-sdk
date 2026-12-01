import { createSubscribedAgentStateObserver } from "./subscribed-agent-state.ts";
import type { AudioPublicationHandle, PlaybackHandle, RTCRuntime } from "./runtime.ts";
import type { RTCConnection, RTCOperationOptions } from "./client.ts";
import type { RTCAudioSubscriptions, RTCTrackSubscriptionPermissionsOptions } from "./subscription-types.ts";
import type { RTCPeerId } from "./stock-data-types.ts";
import { OneSayError } from "../errors/onesay-error.ts";
import { invalid, operation } from "./operation.ts";

type Context = {
  room: RTCRuntime;
  connection(): Pick<RTCConnection, "connectionId">;
  closed(): boolean;
};

const safeError = (error: unknown, resourceId: string): OneSayError => error instanceof OneSayError
  ? new OneSayError(error.code, error.message, { retryable: error.retryable, type: error.type, status: error.status, requestId: error.requestId, resourceId })
  : new OneSayError("client_network_unavailable", "RTC subscription or playback operation failed.", { retryable: true, type: "sdk.rtc_audio", resourceId });

function detachElement(track: PlaybackHandle, element: HTMLMediaElement): void {
  // One failing native cleanup must not prevent other media elements or Room handlers from releasing.
  try { element.pause(); } catch { /* continue local cleanup */ }
  try { track.detach(element); } catch { /* clear browser media independently */ }
  try { element.srcObject = null; } catch { /* continue local cleanup */ }
  try { element.remove(); } catch { /* continue local cleanup */ }
}

/** Local playback, per-peer subscription, track subscription permissions and Agent state observation over stock LiveKit subscriptions. */
export function createAudioSubscriptions(context: Context): { api: RTCAudioSubscriptions; dispose(): void } {
  const { room } = context;
  let disposed = false, wantedPlayback = false;
  let playback: { scope: ReturnType<typeof operation>; promise: Promise<void> } | undefined;
  const mutedPeers = new Set<RTCPeerId>();
  const granted = new Map<AudioPublicationHandle, { track: PlaybackHandle; element: HTMLMediaElement }>();

  const agentStates = createSubscribedAgentStateObserver({
    closed: () => disposed || context.closed(),
    observe: listener => room.onAgentStateChanged(listener),
    read: () => {
      if (disposed || context.closed()) return [];
      return room.remoteAudioPublications()
        .filter(publication => publication.playback && publication.agentState !== "unknown")
        .slice(0, 8)
        .map(publication => ({ publicationId: "", generation: 0, sourceId: "", state: publication.agentState }));
    },
  });

  const releaseGranted = () => {
    const previous = [...granted.values()];
    granted.clear();
    for (const entry of previous) detachElement(entry.track, entry.element);
  };

  // Stock LiveKit subscribes remote audio under the join token's grants; render each subscribed remote
  // audio track (as livekit/components-js RoomAudioRenderer does) once playback is enabled by a user gesture.
  const reconcileGranted = () => {
    if (disposed || context.closed() || !wantedPlayback) { releaseGranted(); return; }
    const present = new Set<AudioPublicationHandle>();
    for (const publication of room.remoteAudioPublications()) {
      if (publication.peerId && mutedPeers.has(publication.peerId)) continue;
      const track = publication.playback;
      if (!track) continue;
      present.add(publication);
      const entry = granted.get(publication);
      if (entry && entry.track === track) continue;
      if (entry) { granted.delete(publication); detachElement(entry.track, entry.element); }
      try {
        granted.set(publication, { track, element: track.attach() });
      } catch {
        /* Isolate one failing remote track attach so other tracks (including Agent audio) keep playing and enablePlayback still unlocks audio. */
      }
    }
    for (const [publication, entry] of [...granted]) {
      if (present.has(publication)) continue;
      granted.delete(publication);
      detachElement(entry.track, entry.element);
    }
  };

  // Event callbacks never forward native exceptions or native objects to users.
  const changed = () => {
    try { reconcileGranted(); } catch { releaseGranted(); }
    try { agentStates.changed(); } catch { /* local UI observer cleanup */ }
  };

  const events = [
    "TrackPublished", "TrackUnpublished", "TrackSubscribed", "TrackUnsubscribed", "ParticipantDisconnected", "Reconnected",
  ] as const;
  for (const event of events) room.on(event, changed);

  const playbackFailed = () => {
    wantedPlayback = false;
    releaseGranted();
  };

  const api: RTCAudioSubscriptions = Object.freeze({
    get agentStates() { return agentStates.current; },
    onAgentStatesChanged: agentStates.subscribe,
    get playbackEnabled() { return !disposed && !context.closed() && wantedPlayback && room.canPlaybackAudio; },
    setPeerSubscribed(peer: RTCPeerId, subscribed: boolean) {
      if (disposed || context.closed()) throw invalid("RTC connection is closed.");
      if (typeof peer !== "string" || !peer.length || peer.length > 64 || typeof subscribed !== "boolean") {
        throw invalid("Invalid peer subscription options.");
      }
      const pubs = room.peerAudioPublications?.(peer) ?? [];
      if (pubs.length === 0 && room.resolvePeerIdentity?.(peer) === undefined) {
        throw invalid("Target peer is not connected to this Room.");
      }
      if (!subscribed) {
        mutedPeers.add(peer);
        for (const publication of pubs) {
          const entry = granted.get(publication);
          if (entry) {
            granted.delete(publication);
            detachElement(entry.track, entry.element);
          }
          publication.subscribe(false);
        }
      } else {
        mutedPeers.delete(peer);
        for (const publication of pubs) publication.subscribe(true);
        reconcileGranted();
      }
      agentStates.changed();
    },
    setTrackSubscriptionPermissions(options: RTCTrackSubscriptionPermissionsOptions) {
      if (disposed || context.closed()) throw invalid("RTC connection is closed.");
      if (!options || typeof options !== "object" || Array.isArray(options) || typeof options.allowAll !== "boolean" ||
          (options.allowedPeers !== undefined && (!Array.isArray(options.allowedPeers) || options.allowedPeers.length > 64 ||
            options.allowedPeers.some(peer => typeof peer !== "string" || !peer.length || peer.length > 64) ||
            new Set(options.allowedPeers).size !== options.allowedPeers.length))) {
        throw invalid("Invalid track subscription permission options.");
      }
      if (typeof room.setTrackSubscriptionPermissions !== "function") {
        throw invalid("Subscription permissions are unavailable.");
      }
      const ok = room.setTrackSubscriptionPermissions(options.allowAll, options.allowedPeers);
      if (!ok) throw invalid("One or more target peers are not connected to this Room.");
    },
    enablePlayback(settings: RTCOperationOptions = {}) {
      if (playback) return playback.promise;
      let scope: ReturnType<typeof operation> | undefined;
      try {
        if (disposed || context.closed()) throw invalid("RTC connection is closed.");
        scope = operation(settings); scope.check();
      } catch (error) { scope?.dispose(); return Promise.reject(safeError(error, context.connection().connectionId)); }
      const current = scope;
      wantedPlayback = true;
      // Keep the upstream call in the caller's user-gesture stack, before any await.
      let starting: Promise<void>;
      try { reconcileGranted(); starting = room.startAudio(); }
      catch (error) { current.dispose(); playbackFailed(); return Promise.reject(safeError(error, context.connection().connectionId)); }
      const promise = current.race(starting).then(() => {
        current.check(); if (disposed || context.closed()) throw invalid("RTC connection closed during playback activation.");
      }).catch(error => { playbackFailed(); throw safeError(error, context.connection().connectionId); })
        .finally(() => { current.dispose(); playback = undefined; });
      playback = { scope: current, promise }; return promise;
    },
  });

  return {
    api,
    dispose() {
      if (disposed) return;
      disposed = true;
      mutedPeers.clear();
      agentStates.dispose();
      wantedPlayback = false;
      playback?.scope.cancel();
      releaseGranted();
      for (const event of events) room.off(event, changed);
    },
  };
}
