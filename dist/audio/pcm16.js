import { BINARY_AUDIO_MAX_PAYLOAD_BYTES } from "../generated/spec-meta.js";
import { SDK_AUDIO_CONTRACT } from "../generated/sdk-contract.js";
import { OneSayError } from "../errors/onesay-error.js";
export function downsampleMonoFloat32(input, inputSampleRateHz) {
    if (!Number.isFinite(inputSampleRateHz) || inputSampleRateHz <= 0)
        throw new OneSayError("client_audio_capture_failed", "Input sample rate must be positive.", { retryable: false });
    if (input.length === 0)
        return new Float32Array();
    if (inputSampleRateHz === SDK_AUDIO_CONTRACT.sample_rate_hz)
        return new Float32Array(input);
    const ratio = inputSampleRateHz / SDK_AUDIO_CONTRACT.sample_rate_hz;
    const output = new Float32Array(Math.max(1, Math.floor(input.length / ratio)));
    for (let index = 0; index < output.length; index += 1) {
        const start = Math.floor(index * ratio);
        const end = Math.min(input.length, Math.max(start + 1, Math.floor((index + 1) * ratio)));
        let sum = 0;
        for (let source = start; source < end; source += 1)
            sum += input[source] ?? 0;
        output[index] = sum / (end - start);
    }
    return output;
}
export function float32ToPcm16Le(input) {
    const bytes = new Uint8Array(input.length * 2);
    const view = new DataView(bytes.buffer);
    for (let index = 0; index < input.length; index += 1) {
        const sample = Math.max(-1, Math.min(1, input[index] ?? 0));
        view.setInt16(index * 2, sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767), true);
    }
    return bytes;
}
export function normalizePcm16Input(input, inputSampleRateHz) {
    return float32ToPcm16Le(downsampleMonoFloat32(input, inputSampleRateHz));
}
export class PCM16AudioSource {
    sampleRate = 16000;
    channels = 1;
    sampleFormat = "pcm_s16le";
    bytes;
    constructor(bytes) {
        if (bytes.byteLength === 0 || bytes.byteLength % 2 !== 0 || bytes.byteLength > BINARY_AUDIO_MAX_PAYLOAD_BYTES) {
            throw new OneSayError(bytes.byteLength > BINARY_AUDIO_MAX_PAYLOAD_BYTES ? "frame_too_large" : "frame_invalid", "PCM16 input must be non-empty, sample-aligned and within the frame limit.", { retryable: false });
        }
        this.bytes = new Uint8Array(bytes);
    }
    get sampleCount() { return this.bytes.byteLength / 2; }
}
