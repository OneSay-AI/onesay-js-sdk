import type { RTCRuntime } from "./runtime.ts";
import type { RTCSessionData } from "./stock-data-types.ts";
/** Token-authorized direct Room data packets, streams and RPC (zero post-join Control requests). */
export declare function createStockSessionData(context: {
    room: RTCRuntime;
    closed: () => boolean;
}): {
    api: RTCSessionData;
    dispose(): void;
};
