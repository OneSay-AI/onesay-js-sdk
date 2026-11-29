import { invalid } from "./operation.ts";
import type { RTCRuntime, RuntimePresenceEvent } from "./runtime.ts";

/**
 * Preview. Who is in this session's Room, as the native session observes it: counts and the local join order only. It is a local UI
 * observation, never permission, presence proof or authority, and it names no participant, identity or native id. Its shape may change
 * before it is stable.
 */
export type RTCRoomPresence = Readonly<{
  /** Participants in the Room, this one included; 0 while closed. */
  participants: number;
  /** Participants (this one included) with a published microphone track. */
  publishingAudio: number;
  /** This participant's 0-based place by join time (ties by an order the native session keeps stable); null before it is known. */
  localJoinOrder: number | null;
}>;
/** Preview. Why another participant left, in four classes; "other" also covers a leave without a reason that did not come back. */
export type RTCParticipantLeftReason = "left" | "removed" | "room_closed" | "other";

/**
 * Preview. The time a participant whose leave is not final has to come back with the same identity before it counts as gone: every
 * leave but CLIENT_INITIATED, ROOM_DELETED and USER_REJECTED, and a participant this session's own full reconnect unwound and did not
 * find again. A browser whose resume failed joins again with its identity, and a server restart reconnects everyone.
 */
export const RTC_PRESENCE_REJOIN_GRACE_MS = 5_000;

const ZERO: RTCRoomPresence = Object.freeze({ participants: 0, publishingAudio: 0, localJoinOrder: null });

/**
 * The session's room presence. The native runtime forwards the Room's participant and track events; this file keeps no participant
 * list of its own and reads counts from the runtime each time. Departure rule, as livekit-agents 1.8.11 RoomIO
 * (voice/room_io/room_io.py:457-478, types.py:17-21) treats its linked participant: a leave with a final reason (CLIENT_INITIATED,
 * ROOM_DELETED, USER_REJECTED) is a departure at once. Any other leave, with or without a reason, waits for the same identity and is
 * reported by its class only if that identity is still missing when the rejoin grace ends. After the native call that emitted it
 * (livekit-client 2.22.3 unwinds every remote participant without a reason in one call for its own full reconnect, src/room/Room.ts
 * lines 1784-1795, and for a room move, lines 672-688), it is no departure when the identity is in the Room again, when the session
 * is moving, or when it is reconnecting (then the identity is checked after Reconnected). Otherwise the identity has the rejoin
 * grace to come back. Native listeners are attached at the first listener and detached when the last one is removed.
 */
export function createRoomPresence(context: {
  runtime: RTCRuntime;
  closed(): boolean;
  timers?: { setTimeout(callback: () => void, ms: number): unknown; clearTimeout(handle: unknown): void };
}) {
  const { runtime } = context;
  const timers = context.timers ?? { setTimeout: (callback: () => void, ms: number) => setTimeout(callback, ms), clearTimeout: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>) };
  type PresenceListener = (presence: RTCRoomPresence) => void;
  type LeftListener = (reason: RTCParticipantLeftReason) => void;
  const presenceListeners = new Map<PresenceListener, object>(), leftListeners = new Map<LeftListener, object>();
  let disposed = false, pending = false, moved = false;
  const unwound = new Set<string>(), grace = new Map<string, unknown>();
  const current = (): RTCRoomPresence => {
    if (disposed || context.closed()) return ZERO;
    const value = runtime.presence();
    return Object.freeze({ participants: value.participants, publishingAudio: value.publishingAudio, localJoinOrder: value.localJoinOrder });
  };
  const signature = (value: RTCRoomPresence) => `${value.participants}/${value.publishingAudio}/${value.localJoinOrder}`;
  let previous = "";
  const changed = () => {
    if (disposed || pending) return;
    pending = true;
    // One microtask lets the native call finish (a reconnect unwinds every participant before it reports Reconnecting).
    queueMicrotask(() => {
      pending = false;
      if (disposed || context.closed()) return;
      const value = current(), selected = signature(value);
      if (selected === previous) return;
      previous = selected;
      for (const [listener, entry] of [...presenceListeners]) {
        if (disposed || context.closed()) break;
        if (presenceListeners.get(listener) !== entry) continue;
        try { listener(value); } catch { /* UI callbacks cannot change authority or native cleanup. */ }
      }
    });
  };
  const left = (reason: RTCParticipantLeftReason) => {
    if (disposed || context.closed()) return;
    for (const [listener, entry] of [...leftListeners]) {
      if (disposed || context.closed()) break;
      if (leftListeners.get(listener) !== entry) continue;
      try { listener(reason); } catch { /* UI callbacks cannot change authority or native cleanup. */ }
    }
  };
  const forget = (identity: string) => {
    unwound.delete(identity);
    const handle = grace.get(identity);
    if (handle !== undefined) { timers.clearTimeout(handle); grace.delete(identity); }
  };
  const awaitReturn = (identity: string, reason: RTCParticipantLeftReason) => {
    if (grace.has(identity)) return;
    grace.set(identity, timers.setTimeout(() => {
      grace.delete(identity);
      if (!disposed && !context.closed() && !runtime.presentIdentity(identity)) left(reason);
    }, RTC_PRESENCE_REJOIN_GRACE_MS));
  };
  const onEvent = (event: RuntimePresenceEvent) => {
    if (disposed) return;
    if (event.kind === "joined") forget(event.identity);
    // Moved follows the move's unwind in the same native call; the flag outlives that call's checks (queued before it) by one microtask.
    if (event.kind === "moved") { moved = true; queueMicrotask(() => { moved = false; }); }
    if (event.kind === "left") {
      forget(event.identity);
      if (event.final) left(event.reason);
      else {
        const { identity, reason } = event;
        queueMicrotask(() => {
          if (disposed || context.closed() || runtime.presentIdentity(identity) || moved) return;
          if (runtime.reconnecting()) unwound.add(identity);
          else awaitReturn(identity, reason);
        });
      }
    }
    changed();
  };
  const onReconnected = () => {
    for (const identity of [...unwound]) {
      unwound.delete(identity);
      if (!runtime.presentIdentity(identity)) awaitReturn(identity, "other");
    }
    changed();
  };
  // Attached at the first listener, as components-core's observers attach on subscribe; a session nobody observes adds no listener.
  let detachEvents: (() => void) | undefined;
  const attach = () => {
    if (detachEvents) return;
    const detach = runtime.onPresenceEvent(onEvent);
    runtime.on("Reconnected", onReconnected);
    detachEvents = () => { detach(); runtime.off("Reconnected", onReconnected); };
  };
  const release = () => {
    if (presenceListeners.size || leftListeners.size || !detachEvents) return;
    detachEvents(); detachEvents = undefined;
    for (const handle of grace.values()) timers.clearTimeout(handle);
    grace.clear(); unwound.clear();
  };
  const subscribe = <L>(listeners: Map<L, object>, listener: L, name: string) => {
    if (disposed || context.closed() || typeof listener !== "function" || listeners.has(listener) || listeners.size >= 32) {
      throw invalid(`RTC ${name} listener is unavailable or exceeds the session limit.`);
    }
    attach();
    const entry = {}; listeners.set(listener, entry);
    return () => { if (listeners.get(listener) === entry) { listeners.delete(listener); release(); } };
  };
  return {
    get current() { return current(); },
    onPresenceChanged: (listener: PresenceListener) => {
      if (!presenceListeners.size) previous = signature(current());
      return subscribe(presenceListeners, listener, "presence");
    },
    onParticipantLeft: (listener: LeftListener) => subscribe(leftListeners, listener, "participant departure"),
    dispose() {
      if (disposed) return;
      disposed = true;
      presenceListeners.clear(); leftListeners.clear();
      for (const handle of grace.values()) timers.clearTimeout(handle);
      grace.clear(); unwound.clear();
      detachEvents?.(); detachEvents = undefined;
    },
  };
}
