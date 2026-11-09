export interface StreamingPcm16Stats {
    inputSamples: number;
    outputSamples: number;
    pendingInputSamples: number;
}
export declare class StreamingPcm16Normalizer {
    readonly inputSampleRateHz: number;
    readonly outputSampleRateHz: 16000;
    readonly maxMessageSamples: number;
    private pending;
    private pendingStart;
    private totalInput;
    private nextOutput;
    constructor(inputSampleRateHz: number, maxMessageSamples?: number);
    push(input: Float32Array): Uint8Array;
    get stats(): StreamingPcm16Stats;
}
