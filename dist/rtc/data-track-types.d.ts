import type { RTCMutationOptions, RTCOperationOptions } from "./client.ts";
import type { RTCPublication } from "./publication-types.ts";
import type { RTCPeerId } from "./stock-data-types.ts";
import type { RTCSetSubscriptionsOptions, RTCSubscriptionPolicy } from "./subscription-types.ts";
/** Opaque application bytes. No schema/codec negotiation, E2EE or fragmentation.
 * userTimestamp is an optional positive uint64 sender tag, not UTC or a sampling clock. */
export type RTCDataTrackFrame = Readonly<{
    payload: Uint8Array;
    userTimestamp?: bigint;
}>;
export type RTCPublishLocalDataTrackOptions = RTCOperationOptions & {
    /** Local track name (1-64 printable UTF-8 bytes). */
    name: string;
};
export interface RTCLocalDataTrack {
    readonly name: string;
    readonly state: "publishing" | "stopped";
    push(frame: RTCDataTrackFrame, options?: RTCOperationOptions): Promise<void>;
    flush(options?: RTCOperationOptions): Promise<void>;
    /** Unpublishes the local data track directly on the media runtime with zero Control calls. */
    stop(options?: RTCOperationOptions): Promise<void>;
}
export type RTCRemoteDataTrackInfo = Readonly<{
    peer: RTCPeerId;
    name: string;
}>;
export type RTCSubscribeDataTrackOptions = RTCDataTrackReadOptions & {
    peer: RTCPeerId;
    name: string;
};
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
    /** Publishes a named local data track directly under the join token's data-publish grant (zero Control calls). */
    publishTrack(options: RTCPublishLocalDataTrackOptions): Promise<RTCLocalDataTrack>;
    /** Lists currently visible non-E2EE remote data tracks addressed by opaque peer handle and name. */
    listRemoteTracks(): readonly RTCRemoteDataTrackInfo[];
    /** Observes changes to visible remote data tracks (microtask-coalesced, max 32 listeners). */
    onRemoteTracksChanged(listener: (tracks: readonly RTCRemoteDataTrackInfo[]) => void): () => void;
    /** Subscribes directly to one remote peer's named data track (zero Control calls). */
    subscribeTrack(options: RTCSubscribeDataTrackOptions): AsyncIterableIterator<RTCDataTrackFrame>;
    /** @deprecated Use publishTrack({ name }) for zero-Control-call data track publishing. */
    publish(options: RTCPublishDataTrackOptions): Promise<RTCDataTrackPublication>;
    /** @deprecated Legacy server-admitted subscription policy; use subscribeTrack({ peer, name }) instead. */
    readonly subscriptionPolicy: RTCSubscriptionPolicy | null;
    /** @deprecated The same whole policy as audio.setSubscriptions; use subscribeTrack({ peer, name }) instead. */
    setSubscriptions(options: RTCSetSubscriptionsOptions): Promise<RTCSubscriptionPolicy>;
    /** @deprecated One reader per selected data publication; use subscribeTrack({ peer, name }) instead. */
    frames(publicationId: string, options?: RTCDataTrackReadOptions): AsyncIterableIterator<RTCDataTrackFrame>;
}
