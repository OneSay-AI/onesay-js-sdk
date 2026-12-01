import type { RTCRuntime } from "./runtime.ts";
import type { RTCConnection } from "./client.ts";
import type { RTCAudioSubscriptions } from "./subscription-types.ts";
type Context = {
    room: RTCRuntime;
    connection(): Pick<RTCConnection, "connectionId">;
    closed(): boolean;
};
/** Local playback, per-peer subscription, track subscription permissions and Agent state observation over stock LiveKit subscriptions. */
export declare function createAudioSubscriptions(context: Context): {
    api: RTCAudioSubscriptions;
    dispose(): void;
};
export {};
