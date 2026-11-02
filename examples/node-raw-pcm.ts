import { AudioSignalBacklog, PCM16AudioSource } from "../src/index.js";

const source = new PCM16AudioSource(new Uint8Array(1_280));
const backlog = new AudioSignalBacklog();
backlog.enqueue({ streamHandle: 1, sequence: 0, sampleStart: 0n, payload: source.bytes });
backlog.acknowledge(1, 0, BigInt(source.sampleCount));
console.log({ sampleCount: source.sampleCount, droppedFrames: backlog.stats.droppedFrames });
