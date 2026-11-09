import type { RTCRuntime } from "./runtime.ts";
import type { ControlRequestInput } from "../control/request-plan.ts";
import type { RTCConnection } from "./client.ts";
import type { RTCAudioSubscriptions, RTCSetSubscriptionsOptions } from "./subscription-types.ts";
import { operation } from "./operation.ts";
import type { RTCDataTracks } from "./data-track-types.ts";
type Context = {
    room: RTCRuntime;
    connection(): RTCConnection;
    closed(): boolean;
    update(input: Omit<ControlRequestInput, "environment">, scope: ReturnType<typeof operation>): Promise<unknown>;
    /** Selected mode: install the issued receiver keys before native subscription. */
    accepted?(scope: ReturnType<typeof operation>): Promise<void>;
};
export declare function copySubscriptionIntent(input: RTCSetSubscriptionsOptions): RTCSetSubscriptionsOptions;
/** Native track selection is convenience, not authority. The server must enforce
 * the same policy for clients bypassing this code and calling LiveKit directly. */
export declare function createAudioSubscriptions(context: Context): {
    api: RTCAudioSubscriptions;
    frames: RTCDataTracks["frames"];
    checkInitialUse(): void;
    reconcile(): void;
    dispose(): void;
};
export {};
