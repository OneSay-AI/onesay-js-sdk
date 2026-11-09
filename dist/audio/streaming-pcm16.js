import { SDK_AUDIO_CONTRACT } from "../generated/sdk-contract.js";
import { OneSayError } from "../errors/onesay-error.js";
import { float32ToPcm16Le } from "./pcm16.js";
const DEFAULT_MAX_MESSAGE_SAMPLES = 4_096;
const MIN_INPUT_SAMPLE_RATE_HZ = 8_000;
const MAX_INPUT_SAMPLE_RATE_HZ = 192_000;
export class StreamingPcm16Normalizer {
    inputSampleRateHz;
    outputSampleRateHz = SDK_AUDIO_CONTRACT.sample_rate_hz;
    maxMessageSamples;
    pending = new Float32Array();
    pendingStart = 0;
    totalInput = 0;
    nextOutput = 0;
    constructor(inputSampleRateHz, maxMessageSamples = DEFAULT_MAX_MESSAGE_SAMPLES) {
        if (!Number.isInteger(inputSampleRateHz) || inputSampleRateHz < MIN_INPUT_SAMPLE_RATE_HZ || inputSampleRateHz > MAX_INPUT_SAMPLE_RATE_HZ) {
            throw new OneSayError("client_audio_capture_failed", "Audio input sample rate must be an integer between 8000 and 192000 Hz.", { retryable: false });
        }
        if (!Number.isInteger(maxMessageSamples) || maxMessageSamples <= 0 || maxMessageSamples > 65_536) {
            throw new OneSayError("client_audio_capture_failed", "AudioWorklet message bound is invalid.", { retryable: false });
        }
        this.inputSampleRateHz = inputSampleRateHz;
        this.maxMessageSamples = maxMessageSamples;
    }
    push(input) {
        if (input.length > this.maxMessageSamples) {
            throw new OneSayError("client_audio_capture_failed", "AudioWorklet message exceeds the bounded sample count.", { retryable: false });
        }
        for (const sample of input) {
            if (!Number.isFinite(sample))
                throw new OneSayError("client_audio_capture_failed", "AudioWorklet samples must be finite.", { retryable: false });
        }
        if (input.length === 0)
            return new Uint8Array();
        const appended = new Float32Array(this.pending.length + input.length);
        appended.set(this.pending);
        appended.set(input, this.pending.length);
        this.pending = appended;
        this.totalInput += input.length;
        const targetOutputs = Math.floor((this.totalInput * this.outputSampleRateHz) / this.inputSampleRateHz);
        const output = new Float32Array(targetOutputs - this.nextOutput);
        for (let offset = 0; this.nextOutput < targetOutputs; this.nextOutput += 1, offset += 1) {
            const start = (this.nextOutput * this.inputSampleRateHz) / this.outputSampleRateHz;
            const end = ((this.nextOutput + 1) * this.inputSampleRateHz) / this.outputSampleRateHz;
            const first = Math.floor(start);
            const last = Math.ceil(end);
            let weighted = 0;
            let weight = 0;
            for (let source = first; source < last; source += 1) {
                const overlap = Math.max(0, Math.min(end, source + 1) - Math.max(start, source));
                if (overlap === 0)
                    continue;
                const sample = this.pending[source - this.pendingStart];
                if (sample === undefined)
                    throw new OneSayError("client_audio_capture_failed", "AudioWorklet sample continuity was lost.", { retryable: false });
                weighted += sample * overlap;
                weight += overlap;
            }
            output[offset] = weight > 0 ? weighted / weight : 0;
        }
        const dropBefore = Math.floor((this.nextOutput * this.inputSampleRateHz) / this.outputSampleRateHz);
        const dropCount = Math.min(this.pending.length, Math.max(0, dropBefore - this.pendingStart));
        if (dropCount > 0) {
            this.pending = this.pending.slice(dropCount);
            this.pendingStart += dropCount;
        }
        return float32ToPcm16Le(output);
    }
    get stats() {
        return {
            inputSamples: this.totalInput,
            outputSamples: this.nextOutput,
            pendingInputSamples: this.pending.length,
        };
    }
}
