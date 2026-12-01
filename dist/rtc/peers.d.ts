import type { RTCRuntime } from "./runtime.ts";
import type { RTCPeerId } from "./stock-data-types.ts";
/** Observes session-scoped opaque remote peer handles without exposing native participant objects or identities. */
export declare function createPeerObserver(context: {
    runtime: RTCRuntime;
    closed(): boolean;
}): {
    readonly current: readonly string[];
    subscribe(listener: (peers: readonly RTCPeerId[]) => void): () => void;
    dispose(): void;
};
