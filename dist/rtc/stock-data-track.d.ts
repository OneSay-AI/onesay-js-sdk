import type { RTCDataTrackFrame, RTCLocalDataTrack, RTCPublishLocalDataTrackOptions, RTCRemoteDataTrackInfo, RTCSubscribeDataTrackOptions } from "./data-track-types.ts";
import type { RTCRuntime } from "./runtime.ts";
/** Token-authorized direct Room DataTracks (zero post-join Control requests). */
export declare function createStockDataTracks(context: {
    room: RTCRuntime;
    closed: () => boolean;
    publicationSlots: Set<string>;
}): {
    publishTrack: (input: RTCPublishLocalDataTrackOptions) => Promise<RTCLocalDataTrack>;
    listRemoteTracks: () => readonly RTCRemoteDataTrackInfo[];
    onRemoteTracksChanged: (listener: (tracks: readonly RTCRemoteDataTrackInfo[]) => void) => (() => void);
    subscribeTrack: (options: RTCSubscribeDataTrackOptions) => AsyncIterableIterator<RTCDataTrackFrame>;
    dispose(): void;
};
