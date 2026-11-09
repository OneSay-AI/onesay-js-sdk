import type { RTCSessionState } from "./client.ts";
export declare function createSessionStateObserver(current: () => RTCSessionState): {
    changed: () => void;
    subscribe(listener: (state: RTCSessionState) => void): () => void;
    close(): void;
};
