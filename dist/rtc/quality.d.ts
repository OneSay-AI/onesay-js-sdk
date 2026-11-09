import type { RTCRuntime } from "./runtime.ts";
import type { RTCSessionState } from "./client.ts";
/** Advisory local connection quality, not permission, presence or health proof. */
export type RTCConnectionQuality = "excellent" | "good" | "poor" | "lost" | "unknown";
export declare function projectConnectionQuality(value: unknown): RTCConnectionQuality;
export declare function createConnectionQuality(room: RTCRuntime, state: () => RTCSessionState): {
    readonly current: RTCConnectionQuality;
    changed: () => void;
    subscribe(listener: (quality: RTCConnectionQuality) => void): () => void;
    dispose(): void;
};
