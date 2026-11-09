export declare function downsampleMonoFloat32(input: Float32Array, inputSampleRateHz: number): Float32Array;
export declare function float32ToPcm16Le(input: Float32Array): Uint8Array;
export declare function normalizePcm16Input(input: Float32Array, inputSampleRateHz: number): Uint8Array;
export declare class PCM16AudioSource {
    readonly sampleRate: 16000;
    readonly channels: 1;
    readonly sampleFormat: "pcm_s16le";
    readonly bytes: Uint8Array;
    constructor(bytes: Uint8Array);
    get sampleCount(): number;
}
