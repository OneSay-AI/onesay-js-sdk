import { type AudioFrameInput } from "../audio/audio-signal-backlog.ts";
import { type SdkRegion } from "../control/region.ts";
import { type SdkEnvironment } from "../generated/sdk-contract.ts";
import type { RealtimeConnectPlan } from "./connect-plan.ts";
import { type RealtimeEvent } from "./event-envelope.ts";
export type { RealtimeEvent } from "./event-envelope.ts";
export interface TranscriptProjection {
    taskId?: string;
    artifactId?: string;
    text: string;
    revision?: number;
    final: boolean;
}
interface MessageEventLike {
    data: unknown;
}
interface CloseEventLike {
    code: number;
    reason: string;
}
export interface WebSocketTransport {
    readonly protocol: string;
    readonly readyState: number;
    binaryType: string;
    send(data: string | ArrayBuffer | ArrayBufferView): void;
    close(code?: number, reason?: string): void;
    addEventListener(type: "open", listener: () => void, options?: {
        once?: boolean;
    }): void;
    addEventListener(type: "error", listener: (event: unknown) => void, options?: {
        once?: boolean;
    }): void;
    addEventListener(type: "message", listener: (event: MessageEventLike) => void): void;
    addEventListener(type: "close", listener: (event: CloseEventLike) => void, options?: {
        once?: boolean;
    }): void;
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
export declare class RealtimeClient {
    private socket?;
    private readonly backlog;
    private readonly maxMessageBytes;
    private readonly maxQueuedEvents;
    private readonly maxQueuedEventBytes;
    private readonly connectTimeoutMs;
    private readonly allowedRealtimeOrigins;
    private readonly allowInsecureLoopback;
    private readonly factory;
    private readonly onTranscript?;
    private readonly signalStreamsByHandle;
    private readonly signalStreamHandlesById;
    private readonly signalTerminalStates;
    private taskCheckpoints;
    private events;
    private queuedEventBytes;
    private waiters;
    private closed;
    private resumePending;
    private terminalFailure;
    private participantId?;
    private connectionScope?;
    private closeWaiter?;
    private readonly heartbeatTimer;
    private readonly monotonicNow;
    private heartbeatHandle?;
    private heartbeatIntervalMs?;
    private heartbeatCounter;
    private pendingHeartbeatPings;
    constructor(options?: RealtimeClientOptions);
    private startHeartbeat;
    private stopHeartbeat;
    private sendHeartbeat;
    connect(plan: RealtimeConnectPlan): Promise<void>;
    resume(plan: RealtimeConnectPlan): Promise<void>;
    private openTransport;
    private receive;
    nextEvent(timeoutMs?: number): Promise<RealtimeEvent>;
    sendControl(type: string, id: string, data: Record<string, unknown>, sentAt?: string, delegationId?: string): void;
    sendAudio(input: AudioFrameInput): "accepted" | "duplicate-exact";
    replayUnacked(): number;
    close(code?: number, reason?: string): Promise<{
        code: number;
        reason: string;
    }>;
    get stats(): {
        bufferedFrames: number;
        bufferedBytes: number;
        retransmittedFrames: number;
        droppedFrames: 0;
        lastAckSequences: {
            [k: string]: number;
        };
    };
    private acceptResume;
    private audioAllowed;
    private acceptSignalTerminal;
    private prepareTaskCheckpoints;
    private acceptTaskCreated;
    private acceptTaskTerminal;
    private signalStreamBinding;
    private registerSignalStream;
    private requireOpen;
}
