import { BINARY_AUDIO_FIELD_OFFSETS, BINARY_AUDIO_HEADER_BYTES, BINARY_AUDIO_MAX_PAYLOAD_BYTES } from "../generated/spec-meta.ts";
import { OneSayError } from "../errors/onesay-error.ts";

export interface AudioFrameInput {
  streamHandle: number;
  sequence: number;
  sampleStart: bigint;
  payload: Uint8Array;
  final?: boolean;
  retransmit?: boolean;
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.byteLength === right.byteLength && left.every((value, index) => value === right[index]);
}

export function encodeAudioFrame(input: AudioFrameInput): Uint8Array {
  if (!Number.isInteger(input.streamHandle) || input.streamHandle < 0 || input.streamHandle > 0xffff_ffff) throw new OneSayError("frame_invalid", "Stream handle must be an unsigned 32-bit integer.", { retryable: false });
  if (!Number.isInteger(input.sequence) || input.sequence < 0 || input.sequence > 0xffff_ffff) throw new OneSayError("frame_invalid", "Sequence must be an unsigned 32-bit integer.", { retryable: false });
  if (input.sampleStart < 0n || input.sampleStart > 0xffff_ffff_ffff_ffffn) throw new OneSayError("frame_invalid", "Sample cursor must be an unsigned 64-bit integer.", { retryable: false });
  if (input.payload.byteLength === 0 || input.payload.byteLength % 2 !== 0) throw new OneSayError("frame_invalid", "PCM payload must be non-empty and sample-aligned.", { retryable: false });
  if (input.payload.byteLength > BINARY_AUDIO_MAX_PAYLOAD_BYTES) throw new OneSayError("frame_too_large", "PCM payload exceeds the canonical frame limit.", { retryable: false });
  const output = new Uint8Array(BINARY_AUDIO_HEADER_BYTES + input.payload.byteLength);
  output.set([0x4f, 0x53, 0x41, 0x46], BINARY_AUDIO_FIELD_OFFSETS.magic);
  const view = new DataView(output.buffer);
  view.setUint8(BINARY_AUDIO_FIELD_OFFSETS.version, 1);
  view.setUint8(BINARY_AUDIO_FIELD_OFFSETS.frame_type, 1);
  view.setUint16(BINARY_AUDIO_FIELD_OFFSETS.flags, (input.final ? 1 : 0) | (input.retransmit ? 2 : 0), false);
  view.setUint32(BINARY_AUDIO_FIELD_OFFSETS.stream_handle, input.streamHandle, false);
  view.setUint32(BINARY_AUDIO_FIELD_OFFSETS.sequence, input.sequence, false);
  view.setBigUint64(BINARY_AUDIO_FIELD_OFFSETS.sample_start, input.sampleStart, false);
  view.setUint32(BINARY_AUDIO_FIELD_OFFSETS.sample_count, input.payload.byteLength / 2, false);
  view.setUint32(BINARY_AUDIO_FIELD_OFFSETS.payload_length, input.payload.byteLength, false);
  output.set(input.payload, BINARY_AUDIO_HEADER_BYTES);
  return output;
}

interface BacklogEntry extends AudioFrameInput { encoded: Uint8Array; }

export class AudioSignalBacklog {
  private readonly maxBufferedBytes: number;
  private entries: BacklogEntry[] = [];
  private lastAckSequences = new Map<number, number>();
  private lastAckSamples = new Map<number, bigint>();
  private bufferedBytes = 0;
  private retransmittedFrames = 0;

  constructor(maxBufferedBytes = BINARY_AUDIO_MAX_PAYLOAD_BYTES * 64) {
    if (!Number.isInteger(maxBufferedBytes) || maxBufferedBytes < BINARY_AUDIO_MAX_PAYLOAD_BYTES) throw new OneSayError("client_no_memory", "Backlog capacity is below one maximum frame.", { retryable: false });
    this.maxBufferedBytes = maxBufferedBytes;
  }

  enqueue(input: AudioFrameInput): { disposition: "accepted" | "duplicate-exact"; frame: Uint8Array } {
    const existing = this.entries.find((entry) => entry.streamHandle === input.streamHandle && entry.sequence === input.sequence);
    if (existing) {
      // Retransmit is transport metadata; final remains part of frame identity.
      if (existing.streamHandle === input.streamHandle && existing.sampleStart === input.sampleStart && Boolean(existing.final) === Boolean(input.final) && equalBytes(existing.payload, input.payload)) return { disposition: "duplicate-exact", frame: new Uint8Array(existing.encoded) };
      throw new OneSayError("protocol_sequence_conflict", "Conflicting duplicate audio sequence.", { retryable: false });
    }
    const streamEntries = this.entries.filter((entry) => entry.streamHandle === input.streamHandle);
    const expected = streamEntries.length ? streamEntries[streamEntries.length - 1].sequence + 1 : (this.lastAckSequences.get(input.streamHandle) ?? -1) + 1;
    if (input.sequence !== expected) throw new OneSayError("sequence_gap", `Expected sequence ${expected}.`, { retryable: false });
    const lastEntry = streamEntries[streamEntries.length - 1];
    const expectedSample = lastEntry
      ? lastEntry.sampleStart + BigInt(lastEntry.payload.byteLength / 2)
      : (this.lastAckSamples.get(input.streamHandle) ?? 0n);
    if (input.sampleStart !== expectedSample) throw new OneSayError("frame_invalid", "Sample cursor is not contiguous for this SignalStream.", { retryable: false });
    const encoded = encodeAudioFrame(input);
    if (this.bufferedBytes + encoded.byteLength > this.maxBufferedBytes) throw new OneSayError("client_buffer_overflow", "Audio backlog is full; no frame was dropped silently.", { retryable: false });
    this.entries.push({ ...input, payload: new Uint8Array(input.payload), encoded });
    this.bufferedBytes += encoded.byteLength;
    return { disposition: "accepted", frame: new Uint8Array(encoded) };
  }

  validateAcknowledgement(streamHandle: number, highestContiguousSequence: number, highestContiguousSample: bigint): void {
    if (!Number.isInteger(streamHandle) || streamHandle < 0 || streamHandle > 0xffff_ffff) throw new OneSayError("message_invalid", "ACK stream handle is invalid.", { retryable: false });
    if (!Number.isInteger(highestContiguousSequence) || highestContiguousSequence < 0 || highestContiguousSequence > 0xffff_ffff) throw new OneSayError("message_invalid", "ACK sequence is invalid.", { retryable: false });
    if (typeof highestContiguousSample !== "bigint" || highestContiguousSample < 0n || highestContiguousSample > 0xffff_ffff_ffff_ffffn) throw new OneSayError("message_invalid", "ACK sample is invalid.", { retryable: false });
    const lastAckSequence = this.lastAckSequences.get(streamHandle) ?? -1;
    if (highestContiguousSequence < lastAckSequence) return;
    const streamEntries = this.entries.filter((entry) => entry.streamHandle === streamHandle);
    const highestKnown = streamEntries.length ? streamEntries[streamEntries.length - 1].sequence : lastAckSequence;
    if (highestContiguousSequence > highestKnown) throw new OneSayError("protocol_sequence_conflict", "ACK exceeds the highest buffered sequence.", { retryable: false });
    const entry = streamEntries.find(entry => entry.sequence === highestContiguousSequence);
    const expectedSample = highestContiguousSequence === lastAckSequence
      ? this.lastAckSamples.get(streamHandle)
      : entry && entry.sampleStart + BigInt(entry.payload.byteLength / 2);
    if (expectedSample !== highestContiguousSample) throw new OneSayError("protocol_sequence_conflict", "ACK sample does not match its sequence checkpoint.", { retryable: false });
  }

  acknowledge(streamHandle: number, highestContiguousSequence: number, highestContiguousSample: bigint): void {
    this.validateAcknowledgement(streamHandle, highestContiguousSequence, highestContiguousSample);
    if (highestContiguousSequence < (this.lastAckSequences.get(streamHandle) ?? -1)) return;
    const released = this.entries.filter((entry) => entry.streamHandle === streamHandle && entry.sequence <= highestContiguousSequence);
    this.entries = this.entries.filter((entry) => entry.streamHandle !== streamHandle || entry.sequence > highestContiguousSequence);
    this.bufferedBytes -= released.reduce((sum, entry) => sum + entry.encoded.byteLength, 0);
    this.lastAckSequences.set(streamHandle, highestContiguousSequence);
    this.lastAckSamples.set(streamHandle, highestContiguousSample);
  }

  replayUnacked(eligibleStreams?: ReadonlySet<number>): Uint8Array[] {
    const entries = eligibleStreams === undefined ? this.entries : this.entries.filter(entry => eligibleStreams.has(entry.streamHandle));
    this.retransmittedFrames += entries.length;
    return entries.map((entry) => encodeAudioFrame({ ...entry, retransmit: true }));
  }

  get stats() {
    return {
      bufferedFrames: this.entries.length,
      bufferedBytes: this.bufferedBytes,
      retransmittedFrames: this.retransmittedFrames,
      droppedFrames: 0 as const,
      lastAckSequences: Object.fromEntries([...this.lastAckSequences].sort(([left], [right]) => left - right)),
    };
  }
}
