import { type RTCSubscriptionBinding } from "../generated/rtc-connections.ts";
import type { RTCDataTrackFrame, RTCDataTrackReadOptions } from "./data-track-types.ts";
import type { RTCRuntime } from "./runtime.ts";
type Context = {
    room: RTCRuntime;
    live(): boolean;
    canStart(): boolean;
    bindings(): readonly RTCSubscriptionBinding[];
};
/** Reads only original server-selected data bindings. Audio and data never share
 * native handles. The official stream owns buffering, drops and cancellation. */
export declare function createDataTrackReaders(context: Context): {
    frames(publicationId: string, options?: RTCDataTrackReadOptions): AsyncIterableIterator<RTCDataTrackFrame>;
    reconcile(): void;
    clear(): void;
};
export {};
