import type { RTCRuntime } from "./runtime.ts";
import type { RTCSessionState } from "./client.ts";
import { invalid } from "./operation.ts";

/** Advisory local connection quality, not permission, presence or health proof. */
export type RTCConnectionQuality = "excellent" | "good" | "poor" | "lost" | "unknown";

export function projectConnectionQuality(value: unknown): RTCConnectionQuality {
  return value === "excellent" || value === "good" || value === "poor" || value === "lost" ? value : "unknown";
}

// A bounded observer of native state, not a state sync protocol. No polling,
// Control mutation, reconnect action or media operation follows an observation.
export function createConnectionQuality(room: RTCRuntime, state: () => RTCSessionState) {
  let disposed = false, previous: RTCConnectionQuality = "unknown", revision = 0;
  let detach: (() => void) | undefined;
  const listeners = new Set<(quality: RTCConnectionQuality) => void>();
  const current = (): RTCConnectionQuality => disposed || state() !== "connected" ? "unknown" : projectConnectionQuality(room.connectionQuality);
  const changed = () => {
    const value = current();
    if (disposed || value === previous) return;
    previous = value;
    const observedRevision = ++revision;
    for (const listener of [...listeners]) {
      // A callback may close the session, unsubscribe, or synchronously cause
      // another native observation. Never deliver the old value afterward.
      if (disposed || revision !== observedRevision || current() !== value) break;
      if (!listeners.has(listener)) continue;
      try { listener(value); } catch { /* Application UI cannot disrupt native callbacks. */ }
    }
  };
  return {
    get current() { return current(); }, changed,
    subscribe(listener: (quality: RTCConnectionQuality) => void) {
      if (disposed || state() === "closed" || typeof listener !== "function" || listeners.has(listener) || listeners.size >= 32) {
        throw invalid("Connection quality listener is unavailable or exceeds the session limit.");
      }
      if (!detach) { previous = current(); detach = room.onConnectionQualityChanged(changed); }
      listeners.add(listener);
      let active = true;
      return () => {
        if (!active) return;
        active = false; listeners.delete(listener);
        if (listeners.size === 0) { detach?.(); detach = undefined; }
      };
    },
    dispose() { disposed = true; listeners.clear(); detach?.(); detach = undefined; },
  };
}
