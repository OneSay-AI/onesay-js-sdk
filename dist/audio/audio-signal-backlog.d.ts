export interface AudioFrameInput {
    streamHandle: number;
    sequence: number;
    sampleStart: bigint;
    payload: Uint8Array;
    final?: boolean;
    retransmit?: boolean;
}
export declare function encodeAudioFrame(input: AudioFrameInput): Uint8Array;
export declare class AudioSignalBacklog {
    private readonly maxBufferedBytes;
    private entries;
    private lastAckSequences;
    private lastAckSamples;
    private bufferedBytes;
    private retransmittedFrames;
    constructor(maxBufferedBytes?: number);
    enqueue(input: AudioFrameInput): {
        disposition: "accepted" | "duplicate-exact";
        frame: Uint8Array;
    };
    validateAcknowledgement(streamHandle: number, highestContiguousSequence: number, highestContiguousSample: bigint): void;
    acknowledge(streamHandle: number, highestContiguousSequence: number, highestContiguousSample: bigint): void;
    replayUnacked(eligibleStreams?: ReadonlySet<number>): Uint8Array[];
    get stats(): {
        bufferedFrames: number;
        bufferedBytes: number;
        retransmittedFrames: number;
        droppedFrames: 0;
        lastAckSequences: {
            [k: string]: number;
        };
    };
}
