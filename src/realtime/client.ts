import { AudioSignalBacklog, type AudioFrameInput } from "../audio/audio-signal-backlog.ts";
import { defaultAllowedRealtimeOrigins, resolveSdkRegionEndpoints, type SdkRegion } from "../control/region.ts";
import { resolveSdkEnvironment } from "../control/request-plan.ts";
import { OneSayError } from "../errors/onesay-error.ts";
import { SDK_ENVIRONMENTS, type SdkEnvironment } from "../generated/sdk-contract.ts";
import type { RealtimeConnectPlan } from "./connect-plan.ts";
import { isRealtimeServerEnvelope, isRealtimeClientEnvelope, type RealtimeEvent } from "./event-envelope.ts";
export type { RealtimeEvent } from "./event-envelope.ts";

export interface TranscriptProjection {
  taskId?: string;
  artifactId?: string;
  text: string;
  revision?: number;
  final: boolean;
}

interface MessageEventLike { data: unknown; }
interface CloseEventLike { code: number; reason: string; }

export interface WebSocketTransport {
  readonly protocol: string;
  readonly readyState: number;
  binaryType: string;
  send(data: string | ArrayBuffer | ArrayBufferView): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: "open", listener: () => void, options?: { once?: boolean }): void;
  addEventListener(type: "error", listener: (event: unknown) => void, options?: { once?: boolean }): void;
  addEventListener(type: "message", listener: (event: MessageEventLike) => void): void;
  addEventListener(type: "close", listener: (event: CloseEventLike) => void, options?: { once?: boolean }): void;
}

export type WebSocketTransportFactory = (url: string, protocols: readonly string[]) => WebSocketTransport;

export interface RealtimeClientOptions {
  webSocketFactory?: WebSocketTransportFactory;
  maxMessageBytes?: number;
  maxQueuedEvents?: number;
  maxQueuedEventBytes?: number;
  maxBufferedAudioBytes?: number;
  connectTimeoutMs?: number;
  environment?: SdkEnvironment | undefined;
  region?: SdkRegion | undefined;
  allowedRealtimeOrigins?: readonly string[];
  allowInsecureLoopback?: boolean;
  onTranscript?: (projection: TranscriptProjection) => void;
  /** Timer for the protocol heartbeat (default: the global interval timers).
   * Message ids starting msg_hb are reserved for the SDK heartbeat ping. */
  heartbeatTimer?: RealtimeHeartbeatTimer;
  /** Monotonic milliseconds for ping client_monotonic_ms (default: performance.now()). */
  monotonicNow?: () => number;
}

export interface RealtimeHeartbeatTimer {
  setInterval(callback: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

// The Gateway refreshes the participant lease only on the protocol ping and
// closes a connection that is silent for its connection timeout.
// This is the registered
// interval, used when the welcome's value is absent or out of bounds.
const DEFAULT_HEARTBEAT_INTERVAL_MS = 15_000;

const defaultHeartbeatTimer: RealtimeHeartbeatTimer = {
  setInterval(callback, ms) {
    const handle = globalThis.setInterval(callback, ms) as unknown as { unref?: () => void };
    handle.unref?.(); // A heartbeat alone never keeps a Node process alive.
    return handle;
  },
  clearInterval(handle) { globalThis.clearInterval(handle as ReturnType<typeof setInterval>); },
};

const OPEN = 1;
const DEFAULT_MAX_MESSAGE_BYTES = 1024 * 1024;
const DEFAULT_MAX_QUEUED_EVENT_BYTES = 8 * 1024 * 1024;
const MAX_CONTROL_BYTES = 32 * 1024;
const SIGNAL_STREAM_ID = /^sig_[0-9A-HJKMNP-TV-Z]{26}$/;
const TASK_ID = /^task_[0-9A-HJKMNP-TV-Z]{26}$/;
const ARTIFACT_ID = /^art_[0-9A-HJKMNP-TV-Z]{26}$/;
const TERMINAL_TASK_STATUSES: ReadonlySet<string> = new Set(["completed", "failed", "cancelled", "expired"]);

function acknowledgementSample(value: unknown): bigint {
  // JSON numbers must be exact before conversion to the binary sample clock.
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new OneSayError("message_invalid", "ACK sample is not an exact nonnegative JSON integer.", { retryable: false });
  return BigInt(value);
}

function defaultWebSocketFactory(url: string, protocols: readonly string[]): WebSocketTransport {
  if (typeof globalThis.WebSocket !== "function") {
    throw new OneSayError("client_network_unavailable", "No WebSocket transport is available.", { retryable: true });
  }
  return new globalThis.WebSocket(url, [...protocols]) as unknown as WebSocketTransport;
}

function utf8Text(value: unknown, maxMessageBytes: number): { text: string; byteLength: number } {
  let bytes: Uint8Array;
  if (typeof value === "string") bytes = new TextEncoder().encode(value);
  else if (value instanceof ArrayBuffer) bytes = new Uint8Array(value);
  else if (ArrayBuffer.isView(value)) bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  else throw new OneSayError("message_invalid", "Realtime message has an unsupported representation.", { retryable: false });
  if (bytes.byteLength > maxMessageBytes) throw new OneSayError("message_invalid", "Realtime message exceeds the configured byte limit.", { retryable: false, type: "sdk.response_too_large" });
  return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), byteLength: bytes.byteLength };
}

function parseEvent(value: unknown, maxMessageBytes: number): { event: RealtimeEvent; byteLength: number } {
  let parsed: unknown;
  let byteLength = 0;
  try {
    const decoded = utf8Text(value, maxMessageBytes);
    byteLength = decoded.byteLength;
    parsed = JSON.parse(decoded.text);
  } catch (cause) {
    if (cause instanceof OneSayError) throw cause;
    throw new OneSayError("message_invalid", "Realtime message is not canonical JSON.", { retryable: false, cause });
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new OneSayError("message_invalid", "Realtime event must be an object.", { retryable: false });
  if (!isRealtimeServerEnvelope(parsed as Record<string, unknown>)) {
    throw new OneSayError("message_invalid", "Realtime event does not match the canonical envelope.", { retryable: false });
  }
  return { event: parsed as RealtimeEvent, byteLength };
}

export class RealtimeClient {
  private socket?: WebSocketTransport;
  private readonly backlog: AudioSignalBacklog;
  private readonly maxMessageBytes: number;
  private readonly maxQueuedEvents: number;
  private readonly maxQueuedEventBytes: number;
  private readonly connectTimeoutMs: number;
  private readonly allowedRealtimeOrigins: ReadonlySet<string>;
  private readonly allowInsecureLoopback: boolean;
  private readonly factory: WebSocketTransportFactory;
  private readonly onTranscript?: ((projection: TranscriptProjection) => void) | undefined;
  private readonly signalStreamsByHandle = new Map<number, string>();
  private readonly signalStreamHandlesById = new Map<string, number>();
  private readonly signalTerminalStates = new Map<number, "ended" | "failed">();
  private taskCheckpoints = new Map<number, { taskId: string; status: string }>();
  private events: Array<{ event: RealtimeEvent; byteLength: number }> = [];
  private queuedEventBytes = 0;
  private waiters: Array<{ resolve: (event: RealtimeEvent) => void; reject: (error: unknown) => void; timer: ReturnType<typeof setTimeout> }> = [];
  private closed = false;
  private resumePending = false;
  private terminalFailure = false;
  private participantId?: string | undefined;
  private connectionScope?: string;
  private closeWaiter?: Promise<{ code: number; reason: string }>;
  private readonly heartbeatTimer: RealtimeHeartbeatTimer;
  private readonly monotonicNow: () => number;
  private heartbeatHandle?: unknown;
  private heartbeatIntervalMs?: number;
  private heartbeatCounter = 0;
  private pendingHeartbeatPings = 0;

  constructor(options: RealtimeClientOptions = {}) {
    this.factory = options.webSocketFactory ?? defaultWebSocketFactory;
    this.maxMessageBytes = options.maxMessageBytes ?? DEFAULT_MAX_MESSAGE_BYTES;
    if (!Number.isSafeInteger(this.maxMessageBytes) || this.maxMessageBytes < 1) throw new OneSayError("message_invalid", "maxMessageBytes must be a positive safe integer.", { retryable: false });
    this.maxQueuedEvents = options.maxQueuedEvents ?? 256;
    if (!Number.isSafeInteger(this.maxQueuedEvents) || this.maxQueuedEvents < 1) throw new OneSayError("message_invalid", "maxQueuedEvents must be a positive safe integer.", { retryable: false });
    this.maxQueuedEventBytes = options.maxQueuedEventBytes ?? DEFAULT_MAX_QUEUED_EVENT_BYTES;
    if (!Number.isSafeInteger(this.maxQueuedEventBytes) || this.maxQueuedEventBytes < 1) throw new OneSayError("message_invalid", "maxQueuedEventBytes must be a positive safe integer.", { retryable: false });
    this.connectTimeoutMs = options.connectTimeoutMs ?? 10_000;
    if (!Number.isSafeInteger(this.connectTimeoutMs) || this.connectTimeoutMs < 1) throw new OneSayError("message_invalid", "connectTimeoutMs must be a positive safe integer.", { retryable: false });
    const { environment, region, allowedRealtimeOrigins } = options;
    if ((environment !== undefined || region !== undefined) && allowedRealtimeOrigins !== undefined) {
      throw new OneSayError("message_invalid", "Cannot combine environment or region with allowedRealtimeOrigins.", { retryable: false });
    }
    let resolvedAllowedOrigins: readonly string[];
    if (allowedRealtimeOrigins !== undefined) {
      resolvedAllowedOrigins = allowedRealtimeOrigins;
    } else if (region !== undefined) {
      resolvedAllowedOrigins = [new URL(resolveSdkRegionEndpoints(resolveSdkEnvironment(environment), region).realtime).origin];
    } else if (environment !== undefined) {
      if (typeof environment !== "string" || !Object.hasOwn(SDK_ENVIRONMENTS, environment)) {
        throw new OneSayError("message_invalid", "Unknown OneSay environment.", { retryable: false });
      }
      resolvedAllowedOrigins = [new URL(SDK_ENVIRONMENTS[environment].realtime).origin];
    } else {
      resolvedAllowedOrigins = defaultAllowedRealtimeOrigins(Object.values(SDK_ENVIRONMENTS));
    }
    this.allowedRealtimeOrigins = new Set(resolvedAllowedOrigins);
    this.allowInsecureLoopback = options.allowInsecureLoopback ?? false;
    this.backlog = new AudioSignalBacklog(options.maxBufferedAudioBytes);
    this.onTranscript = options.onTranscript;
    this.heartbeatTimer = options.heartbeatTimer ?? defaultHeartbeatTimer;
    this.monotonicNow = options.monotonicNow ?? (() => globalThis.performance?.now() ?? Date.now());
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatHandle = this.heartbeatTimer.setInterval(() => this.sendHeartbeat(), this.heartbeatIntervalMs ?? DEFAULT_HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatHandle === undefined) return;
    const handle = this.heartbeatHandle;
    this.heartbeatHandle = undefined;
    this.heartbeatTimer.clearInterval(handle);
  }

  private sendHeartbeat(): void {
    if (!this.socket || this.socket.readyState !== OPEN || this.closed || this.resumePending || this.terminalFailure) return;
    const now = Math.floor(this.monotonicNow());
    try {
      this.heartbeatCounter += 1;
      this.sendControl("ping", `msg_hb${this.heartbeatCounter.toString(36)}`, { client_monotonic_ms: Number.isSafeInteger(now) && now >= 0 ? now : 0 });
      this.pendingHeartbeatPings += 1;
    } catch {
      // A failed write is the transport's close to report; the heartbeat never throws.
    }
  }

  async connect(plan: RealtimeConnectPlan): Promise<void> {
    if (this.socket) throw new OneSayError("resource_state_invalid", "Realtime ticket plans are single-use per client instance.", { retryable: false });
    return this.openTransport(plan, false);
  }

  async resume(plan: RealtimeConnectPlan): Promise<void> {
    if (!this.socket || !this.closed || !this.participantId || this.terminalFailure || this.events.length || this.waiters.length) {
      throw new OneSayError("resource_state_invalid", "Resume requires a closed resumable connection with drained events.", { retryable: false });
    }
    return this.openTransport(plan, true);
  }

  private async openTransport(plan: RealtimeConnectPlan, resuming: boolean): Promise<void> {
    const endpoint = new URL(plan.url);
    const scope = `${endpoint.origin}${endpoint.pathname}`;
    if (resuming && scope !== this.connectionScope) throw new OneSayError("project_environment_mismatch", "Resume endpoint must match the original connection.", { retryable: false });
    const loopback = endpoint.hostname === "127.0.0.1" || endpoint.hostname === "[::1]" || endpoint.hostname === "localhost";
    if (plan.protocols.length !== 1 || plan.protocols[0] !== "onesay.realtime.v1") throw new OneSayError("protocol_version_unsupported", "Realtime plan must request only onesay.realtime.v1.", { retryable: false });
    if (endpoint.username || endpoint.password || endpoint.searchParams.getAll("ticket").length !== 1 || !endpoint.searchParams.get("ticket")?.trim()) throw new OneSayError("ticket_invalid", "Realtime plan must contain exactly one non-empty ticket and no URL credentials.", { retryable: false });
    if (!this.allowedRealtimeOrigins.has(endpoint.origin)) throw new OneSayError("project_environment_mismatch", "Realtime endpoint origin is not allowlisted by the SDK client.", { retryable: false });
    if (endpoint.protocol !== "wss:" && !(this.allowInsecureLoopback && loopback && endpoint.protocol === "ws:")) throw new OneSayError("protocol_version_unsupported", "Realtime endpoint must use wss except for an explicit loopback fixture.", { retryable: false });
    const socket = this.factory(plan.url, plan.protocols);
    socket.binaryType = "arraybuffer";
    this.socket = socket;
    this.connectionScope = scope;
    this.closed = false;
    this.resumePending = resuming;
    this.stopHeartbeat();
    this.pendingHeartbeatPings = 0;
    this.closeWaiter = new Promise((resolve) => socket.addEventListener("close", (event) => resolve({ code: event.code, reason: event.reason }), { once: true }));
    socket.addEventListener("message", (event) => { if (this.socket === socket && !this.closed) this.receive(event.data); });
    socket.addEventListener("close", (event) => {
      if (this.socket !== socket) return;
      this.closed = true;
      this.stopHeartbeat();
      // Gateway inactivity is resumable; other policy/protocol closes remain
      // terminal. This never clears a failure already detected while decoding.
      if (event.code === 1002 || (event.code === 1008 && event.reason !== "heartbeat_timeout")) this.terminalFailure = true;
      const error = new OneSayError("client_network_unavailable", `Realtime connection closed (${event.code}).`, { retryable: event.code !== 1000 });
      while (this.waiters.length) {
        const waiter = this.waiters.shift()!;
        clearTimeout(waiter.timer);
        waiter.reject(error);
      }
    });
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const settle = (callback: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        callback();
      };
      const timer = setTimeout(() => {
        socket.close(1000, "connect_timeout");
        settle(() => reject(new OneSayError("client_network_unavailable", "Realtime connection timed out.", { retryable: true })));
      }, this.connectTimeoutMs);
      socket.addEventListener("open", () => settle(resolve), { once: true });
      socket.addEventListener("error", () => settle(() => reject(new OneSayError("client_network_unavailable", "Realtime connection failed.", { retryable: true }))), { once: true });
      socket.addEventListener("close", (event) => settle(() => reject(new OneSayError("client_network_unavailable", `Realtime connection closed before opening (${event.code}).`, { retryable: true }))), { once: true });
    });
    if (socket.protocol !== plan.protocols[0]) {
      this.terminalFailure = true;
      socket.close(1002, "subprotocol_mismatch");
      throw new OneSayError("protocol_version_unsupported", "Realtime server did not negotiate onesay.realtime.v1.", { retryable: false });
    }
  }

  private receive(value: unknown): void {
    try {
      const { event, byteLength } = parseEvent(value, this.maxMessageBytes);
      if (this.resumePending) {
        if (event.type === "connection.resume_rejected") {
          this.terminalFailure = true;
          this.closed = true;
        } else {
          if (event.type !== "connection.resumed") throw new OneSayError("message_invalid", "Resume did not return its canonical confirmation.", { retryable: false });
          this.acceptResume(event.data);
          this.resumePending = false;
        }
      }
      // The pongs of SDK heartbeat pings are consumed here; an application's
      // own ping still receives its pong event.
      if (event.type === "pong" && this.pendingHeartbeatPings > 0) {
        this.pendingHeartbeatPings -= 1;
        return;
      }
      // Protocol v1 has no reply id, so any error while an SDK ping is
      // outstanding is counted against it (rate_limited, or an authority
      // failure of the lease refresh). An unrelated error can at worst let one
      // SDK pong reach the caller; it never swallows the caller's own pong.
      // The error still reaches the caller.
      if (event.type === "error" && this.pendingHeartbeatPings > 0) {
        this.pendingHeartbeatPings -= 1;
      }
      if (event.type === "connection.welcome") {
        const interval = (event.data as Record<string, unknown>).heartbeat_interval_ms;
        this.heartbeatIntervalMs = typeof interval === "number" && Number.isSafeInteger(interval) && interval >= 100 && interval <= 300_000 ? interval : DEFAULT_HEARTBEAT_INTERVAL_MS;
        this.startHeartbeat();
      }
      if (event.type === "room.joined" && typeof event.data.participant_id === "string" && /^part_[0-9A-HJKMNP-TV-Z]{26}$/.test(event.data.participant_id)) this.participantId = event.data.participant_id;
      if (event.type === "room.left") this.participantId = undefined;
      if (event.type === "signal.opened") this.registerSignalStream(event.data as Record<string, unknown>);
      if (event.type === "task.created") this.acceptTaskCreated(event.data);
      if (event.type === "signal.ended" || event.type === "signal.failed") {
        this.acceptSignalTerminal(event.data, event.type === "signal.ended" ? "ended" : "failed");
      }
      if (event.type === "task.completed" || event.type === "task.failed" || event.type === "task.cancelled") {
        this.acceptTaskTerminal(event.data, event.type.slice("task.".length));
      }
      if (event.type === "connection.resumed") {
        if (typeof event.data.participant_id !== "string" || !/^part_[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(event.data.participant_id) ||
            (this.participantId !== undefined && this.participantId !== event.data.participant_id)) {
          throw new OneSayError("protocol_sequence_conflict", "Resume participant does not match connection authority.", { retryable: false });
        }
        const streams = (event.data as Record<string, unknown>).signalStreams;
        if (!Array.isArray(streams)) throw new OneSayError("message_invalid", "connection.resumed SignalStreams are invalid.", { retryable: false });
        const bindings = new Map<number, string>(), ids = new Set<string>();
        for (const stream of streams) {
          if (typeof stream !== "object" || stream === null || Array.isArray(stream)) throw new OneSayError("message_invalid", "connection.resumed SignalStream is invalid.", { retryable: false });
          const [handle, id] = this.signalStreamBinding(stream as Record<string, unknown>);
          if (bindings.has(handle) || ids.has(id)) throw new OneSayError("protocol_sequence_conflict", "Resume contains duplicate SignalStream bindings.", { retryable: false });
          bindings.set(handle, id); ids.add(id);
        }
        const tasks = this.prepareTaskCheckpoints(event.data, bindings);
        for (const stream of streams) this.registerSignalStream(stream as Record<string, unknown>);
        this.taskCheckpoints = tasks;
        this.participantId = event.data.participant_id;
        this.startHeartbeat();
      }
      if (event.type === "audio.ack") {
        const signalStreamId = (event.data as Record<string, unknown>).signal_stream_id;
        const streamHandle = (event.data as Record<string, unknown>).stream_handle;
        const sequence = (event.data as Record<string, unknown>).highest_contiguous_sequence;
        if (typeof signalStreamId !== "string" || !Number.isInteger(streamHandle) || (streamHandle as number) < 0 || (streamHandle as number) > 0xffff_ffff || !Number.isInteger(sequence) || (sequence as number) < 0 || (sequence as number) > 0xffff_ffff) throw new OneSayError("message_invalid", "audio.ack binding is invalid.", { retryable: false });
        if (this.signalStreamsByHandle.get(streamHandle as number) !== signalStreamId || this.signalStreamHandlesById.get(signalStreamId) !== streamHandle) throw new OneSayError("message_invalid", "audio.ack does not match a registered SignalStream.", { retryable: false });
        const sample = acknowledgementSample(event.data.highest_contiguous_sample);
        const milliseconds = event.data.received_audio_ms;
        if (Object.keys(event.data).some(field => !["signal_stream_id", "stream_handle", "highest_contiguous_sequence", "highest_contiguous_sample", "received_audio_ms"].includes(field)) ||
            typeof milliseconds !== "number" || !Number.isSafeInteger(milliseconds) || milliseconds !== Number(sample / 16n)) throw new OneSayError("message_invalid", "audio.ack duration or fields are invalid.", { retryable: false });
        this.backlog.acknowledge(streamHandle as number, sequence as number, sample);
      }
      if (event.type === "artifact.delta" || event.type === "artifact.finalized") {
        const data = event.data as Record<string, unknown>;
        if (typeof data.task_id !== "string" || !TASK_ID.test(data.task_id) || typeof data.artifact_id !== "string" || !ARTIFACT_ID.test(data.artifact_id) || typeof data.text !== "string" || data.text.length === 0 || !Number.isSafeInteger(data.revision) || (data.revision as number) < 1) throw new OneSayError("message_invalid", "Artifact transcript event is missing canonical correlation metadata.", { retryable: false });
        this.onTranscript?.({
          taskId: data.task_id,
          artifactId: data.artifact_id,
          text: data.text,
          revision: data.revision as number,
          final: event.type === "artifact.finalized",
        });
      }
      const waiter = this.waiters.shift();
      if (waiter) {
        clearTimeout(waiter.timer);
        waiter.resolve(event);
      } else {
        if (this.events.length >= this.maxQueuedEvents || this.queuedEventBytes + byteLength > this.maxQueuedEventBytes) throw new OneSayError("client_buffer_overflow", "Realtime event queue is full.", { retryable: false });
        this.events.push({ event, byteLength });
        this.queuedEventBytes += byteLength;
      }
      if (event.type === "connection.resume_rejected") this.socket?.close(1008, "resume_rejected");
    } catch (error) {
      this.terminalFailure = true;
      this.closed = true;
      this.stopHeartbeat();
      this.socket?.close(1002, "invalid_server_message");
      while (this.waiters.length) {
        const waiter = this.waiters.shift()!;
        clearTimeout(waiter.timer);
        waiter.reject(error);
      }
    }
  }

  nextEvent(timeoutMs = 5_000): Promise<RealtimeEvent> {
    if (this.events.length) {
      const item = this.events.shift()!;
      this.queuedEventBytes -= item.byteLength;
      return Promise.resolve(item.event);
    }
    if (this.closed) return Promise.reject(new OneSayError("client_network_unavailable", "Realtime connection is closed.", { retryable: true }));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((waiter) => waiter.timer !== timer);
        reject(new OneSayError("client_network_unavailable", "Timed out waiting for a Realtime event.", { retryable: true }));
      }, timeoutMs);
      this.waiters.push({ resolve, reject, timer });
    });
  }

  sendControl(type: string, id: string, data: Record<string, unknown>, sentAt = new Date().toISOString(), delegationId?: string): void {
    const envelope = { v: "1", type, id, sent_at: sentAt, data, ...(arguments.length >= 5 ? { delegation_id: delegationId } : {}) };
    if (!isRealtimeClientEnvelope(envelope)) throw new OneSayError("message_invalid", "The Realtime control envelope is invalid.", { retryable: false });
    const message = JSON.stringify(envelope);
    if (!isRealtimeClientEnvelope(JSON.parse(message) as Record<string, unknown>)) throw new OneSayError("message_invalid", "The serialized Realtime control envelope is invalid.", { retryable: false });
    if (new TextEncoder().encode(message).byteLength > MAX_CONTROL_BYTES) throw new OneSayError("message_invalid", "Realtime control message exceeds the canonical byte limit.", { retryable: false });
    this.requireOpen().send(message);
  }

  sendAudio(input: AudioFrameInput): "accepted" | "duplicate-exact" {
    const socket = this.requireOpen();
    if (!this.signalStreamsByHandle.has(input.streamHandle)) throw new OneSayError("message_invalid", "Audio frame does not match a registered SignalStream.", { retryable: false });
    if (!this.audioAllowed(input.streamHandle)) throw new OneSayError("resource_state_invalid", "Task checkpoint no longer admits audio for this SignalStream.", { retryable: false });
    const accepted = this.backlog.enqueue(input);
    try {
      socket.send(accepted.frame);
    } catch {
      // The frame entered the bounded replay backlog before transport I/O. Keep
      // it byte-exact for resume and expose only the canonical SDK error.
      throw new OneSayError("client_network_unavailable", "Realtime audio could not be sent.", { retryable: true });
    }
    return accepted.disposition;
  }

  replayUnacked(): number {
    const socket = this.requireOpen();
    const frames = this.backlog.replayUnacked(new Set([...this.signalStreamsByHandle.keys()].filter(handle => this.audioAllowed(handle))));
    try {
      for (const frame of frames) socket.send(frame);
    } catch {
      // As with sendAudio, retain the bounded unacknowledged backlog and stop
      // on the first failed write. Transport errors may contain ticket URLs.
      throw new OneSayError("client_network_unavailable", "Realtime audio could not be replayed.", { retryable: true });
    }
    return frames.length;
  }

  async close(code = 1000, reason = "client_closed"): Promise<{ code: number; reason: string }> {
    this.stopHeartbeat();
    if (!this.socket || !this.closeWaiter) return { code, reason };
    if (!this.closed) this.socket.close(code, reason);
    return this.closeWaiter;
  }

  get stats() { return this.backlog.stats; }

  private acceptResume(data: Record<string, unknown>): void {
    const invalid = () => new OneSayError("protocol_sequence_conflict", "Resume checkpoint does not match the retained client state.", { retryable: false });
    if (typeof data.participant_id !== "string" || !/^part_[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(data.participant_id) ||
        data.participant_id !== this.participantId || !Array.isArray(data.signalStreams) || data.signalStreams.length !== this.signalStreamsByHandle.size) throw invalid();
    const seen = new Set<number>();
    const acknowledgements: Array<[number, number, bigint]> = [];
    const lastAcks = this.backlog.stats.lastAckSequences;
    for (const value of data.signalStreams) {
      if (typeof value !== "object" || value === null || Array.isArray(value)) throw invalid();
      const stream = value as Record<string, unknown>;
      const handle = stream.stream_handle;
      const sequence = stream.highest_contiguous_sequence;
      if (typeof handle !== "number" || !Number.isInteger(handle) || seen.has(handle) || !this.signalStreamsByHandle.has(handle) ||
          this.signalStreamsByHandle.get(handle) !== stream.signal_stream_id || typeof stream.ack_available !== "boolean") throw invalid();
      seen.add(handle);
      const lastAck = lastAcks[handle] ?? -1;
      if (!stream.ack_available) { if (lastAck >= 0) throw invalid(); continue; }
      if (typeof sequence !== "number" || sequence < lastAck) throw invalid();
      const sample = acknowledgementSample(stream.highest_contiguous_sample);
      this.backlog.validateAcknowledgement(handle, sequence, sample);
      acknowledgements.push([handle, sequence, sample]);
    }
    const tasks = this.prepareTaskCheckpoints(data, this.signalStreamsByHandle);
    // Validate the entire response before releasing any retained PCM.
    for (const [handle, sequence, sample] of acknowledgements) this.backlog.acknowledge(handle, sequence, sample);
    this.taskCheckpoints = tasks;
  }

  private audioAllowed(handle: number): boolean {
    if (this.signalTerminalStates.has(handle)) return false;
    const checkpoint = this.taskCheckpoints.get(handle);
    return checkpoint === undefined || checkpoint.status === "waiting_input" || checkpoint.status === "running";
  }

  private acceptSignalTerminal(data: Record<string, unknown>, status: "ended" | "failed"): void {
    const handle = typeof data.signal_stream_id === "string" ? this.signalStreamHandlesById.get(data.signal_stream_id) : undefined;
    const previous = handle === undefined ? undefined : this.signalTerminalStates.get(handle);
    if (handle === undefined || (previous !== undefined && previous !== status)) {
      throw new OneSayError("protocol_sequence_conflict", "SignalStream terminal event does not match retained stream authority.", { retryable: false });
    }
    this.signalTerminalStates.set(handle, status);
  }

  private prepareTaskCheckpoints(data: Record<string, unknown>, bindings: ReadonlyMap<number, string>): Map<number, { taskId: string; status: string }> {
    const invalid = () => new OneSayError("protocol_sequence_conflict", "Task resume checkpoint does not match retained stream authority.", { retryable: false });
    const tasks = Object.hasOwn(data, "tasks") ? data.tasks : [];
    if (!Array.isArray(tasks)) throw invalid();
    const handles = new Map([...bindings].map(([handle, id]) => [id, handle]));
    const next = new Map<number, { taskId: string; status: string }>(), taskIds = new Set<string>();
    const terminal = TERMINAL_TASK_STATUSES;
    for (const value of tasks) {
      if (typeof value !== "object" || value === null || Array.isArray(value)) throw invalid();
      const task = value as Record<string, unknown>;
      if (Object.keys(task).length !== 3 || Object.keys(task).some(key => !["task_id", "signal_stream_id", "status"].includes(key)) ||
          typeof task.task_id !== "string" || !/^task_[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(task.task_id) ||
          typeof task.signal_stream_id !== "string" || typeof task.status !== "string" ||
          !["waiting_input", "running", "finalizing", ...terminal].includes(task.status)) throw invalid();
      const handle = handles.get(task.signal_stream_id);
      if (handle === undefined || next.has(handle) || taskIds.has(task.task_id)) throw invalid();
      const previous = this.taskCheckpoints.get(handle);
      if (previous && (previous.taskId !== task.task_id ||
          (terminal.has(previous.status) && previous.status !== task.status) ||
          (previous.status === "finalizing" && ["waiting_input", "running"].includes(task.status)) ||
          (previous.status === "running" && task.status === "waiting_input"))) throw invalid();
      for (const [priorHandle, prior] of this.taskCheckpoints) if (prior.taskId === task.task_id && priorHandle !== handle) throw invalid();
      next.set(handle, { taskId: task.task_id, status: task.status }); taskIds.add(task.task_id);
    }
    for (const handle of this.taskCheckpoints.keys()) if (!next.has(handle)) throw invalid();
    return next;
  }

  private acceptTaskCreated(data: Record<string, unknown>): void {
    const invalid = () => new OneSayError("protocol_sequence_conflict", "Task creation does not match retained stream authority.", { retryable: false });
    if (Object.keys(data).length !== 4 || Object.keys(data).some(key => !["task_id", "signal_stream_id", "status", "profile"].includes(key)) ||
        typeof data.task_id !== "string" || !/^task_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/.test(data.task_id) ||
        typeof data.signal_stream_id !== "string" || !/^sig_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/.test(data.signal_stream_id) ||
        data.status !== "waiting_input" || data.profile !== "dictation.v1") throw invalid();
    const handle = this.signalStreamHandlesById.get(data.signal_stream_id);
    if (handle === undefined) throw invalid();
    const previous = this.taskCheckpoints.get(handle);
    if (previous) {
      if (previous.taskId !== data.task_id) throw invalid();
      // A duplicate creation is historical, not a newer checkpoint. Preserve
      // any observed terminal/finalizing state instead of reopening audio.
      return;
    }
    const tasks = [...this.taskCheckpoints].map(([streamHandle, task]) => ({
      task_id: task.taskId, signal_stream_id: this.signalStreamsByHandle.get(streamHandle), status: task.status,
    }));
    tasks.push({ task_id: data.task_id, signal_stream_id: data.signal_stream_id, status: data.status });
    // Reuse the existing checkpoint validator and map; creation changes no ACK
    // and is never inferred from client commands or their response order.
    this.taskCheckpoints = this.prepareTaskCheckpoints({ tasks }, this.signalStreamsByHandle);
  }

  private acceptTaskTerminal(data: Record<string, unknown>, status: string): void {
    // Server creation or resume metadata establishes the Task/stream binding.
    // An unbound event is still delivered, never guessed onto a stream.
    const binding = [...this.taskCheckpoints].find(([, task]) => task.taskId === data.task_id);
    if (!binding) return;
    const [handle, previous] = binding;
    if (data.status !== status || (TERMINAL_TASK_STATUSES.has(previous.status) && previous.status !== status)) {
      throw new OneSayError("protocol_sequence_conflict", "Task terminal event conflicts with its retained checkpoint.", { retryable: false });
    }
    // Reuse audioAllowed and the absorbing resume check. PCM is released only
    // by genuine contiguous ACKs, never by the terminal observation itself.
    this.taskCheckpoints.set(handle, { taskId: previous.taskId, status });
  }

  private signalStreamBinding(data: Record<string, unknown>): [number, string] {
    const signalStreamId = data.signal_stream_id;
    const streamHandle = data.stream_handle;
    if (typeof signalStreamId !== "string" || !SIGNAL_STREAM_ID.test(signalStreamId) || !Number.isInteger(streamHandle) || (streamHandle as number) < 0 || (streamHandle as number) > 0xffff_ffff) throw new OneSayError("message_invalid", "SignalStream binding is invalid.", { retryable: false });
    const handle = streamHandle as number;
    const existingId = this.signalStreamsByHandle.get(handle);
    const existingHandle = this.signalStreamHandlesById.get(signalStreamId);
    if ((existingId !== undefined && existingId !== signalStreamId) || (existingHandle !== undefined && existingHandle !== handle)) throw new OneSayError("message_invalid", "SignalStream binding conflicts with an existing registration.", { retryable: false });
    return [handle, signalStreamId];
  }

  private registerSignalStream(data: Record<string, unknown>): void {
    const [handle, signalStreamId] = this.signalStreamBinding(data);
    this.signalStreamsByHandle.set(handle, signalStreamId);
    this.signalStreamHandlesById.set(signalStreamId, handle);
  }

  private requireOpen(): WebSocketTransport {
    if (this.resumePending || this.closed || this.terminalFailure) throw new OneSayError("resource_state_invalid", "Realtime connection is not admitted for sending.", { retryable: false });
    if (!this.socket || this.socket.readyState !== OPEN) throw new OneSayError("client_network_unavailable", "Realtime connection is not open.", { retryable: true });
    return this.socket;
  }
}
