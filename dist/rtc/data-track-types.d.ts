import type { RTCMutationOptions, RTCOperationOptions } from "./client.ts";
import type { RTCPublication } from "./publication-types.ts";
import type { RTCSetSubscriptionsOptions, RTCSubscriptionPolicy } from "./subscription-types.ts";
/** Opaque application bytes. No schema/codec negotiation, E2EE or fragmentation.
 * userTimestamp is an optional positive uint64 sender tag, not UTC or a sampling clock. */
export type RTCDataTrackFrame = Readonly<{
    payload: Uint8Array;
    userTimestamp?: bigint;
}>;
export type RTCPublishDataTrackOptions = RTCMutationOptions & {
    sourceId: string;
};
export type RTCDataTrackReadOptions = {
    signal?: AbortSignal;
    bufferSize?: number;
};
export interface RTCDataTrackPublication {
    readonly publication: RTCPublication;
    readonly state: "publishing" | "stopped";
    /** One pending frame at a time; completion is native buffer handoff, not delivery.
     * Native drops reject. No SDK resend, queue or reassembly is introduced. */
    push(frame: RTCDataTrackFrame, options?: RTCOperationOptions): Promise<void>;
    flush(options?: RTCOperationOptions): Promise<void>;
    end(options?: RTCMutationOptions): Promise<RTCPublication>;
}
export interface RTCDataTracks {
    publish(options: RTCPublishDataTrackOptions): Promise<RTCDataTrackPublication>;
    readonly subscriptionPolicy: RTCSubscriptionPolicy | null;
    /** The same whole policy as audio.setSubscriptions, including mixed profiles. */
    setSubscriptions(options: RTCSetSubscriptionsOptions): Promise<RTCSubscriptionPolicy>;
    /** One reader per selected data publication, at most eight. The upstream
     * bounded buffer drops overflow; missing frames are not replayed or counted
     * as delivered. Reconnect, policy replacement and peer replacement close it. */
    frames(publicationId: string, options?: RTCDataTrackReadOptions): AsyncIterableIterator<RTCDataTrackFrame>;
}
