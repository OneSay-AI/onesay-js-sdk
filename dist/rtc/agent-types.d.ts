import type { RTCMutationOptions, RTCOperationOptions } from "./client.ts";
export type RTCCreateAgentOptions = Omit<RTCMutationOptions, "delegationId"> & {
    roomId: string;
    appSessionId: string;
    mode: "pipeline" | "realtime";
    /** An explicit input set, never an implicit whole-room subscription. */
    publicationIds: readonly string[];
    /** Optional, and it ends no call: a call ends only when someone hangs up or its money runs out. Omit it; when given it is sent as
     * before (a whole number of seconds) and the server ignores it. */
    maxDurationSeconds?: number;
    /** Explicit pipeline-only, metadata-only RTC transcript results. Omit to disable. */
    resultProfile?: "rtc.transcription.v1";
};
/** Trusted server observations of pipeline stages, not evidence of human hearing.
 * Null stays unknown; expiry is preserved and must not be treated as live playback. */
export type RTCAgentPlayback = Readonly<{
    sequence: number;
    observedAt: string;
    expiresAt: string;
    facts: Readonly<{
        outputPublicationId: string;
        outputSourceId: string;
        generatedAudioMs: number | null;
        speech: Readonly<{
            sequence: number;
            phase: "speech_created" | "speech_completed" | "speech_interrupted" | "speech_failed";
        }> | null;
        source: Readonly<{
            outputEpoch: number;
            sourceSegment: number;
            phase: "native_source_accepting" | "native_source_drained" | "native_source_interrupted";
            nativePositionMs: number | null;
        }> | null;
        detached: boolean;
        fault: "UNSUPPORTED_SPEECH_OBSERVATION" | null;
        remoteHearing: "UNKNOWN";
        speechSourceCorrelation: "UNKNOWN";
    }>;
}>;
/** A frozen response snapshot, never a client authorization or lifecycle cache. */
export type RTCAgentExecution = Readonly<{
    agentExecutionId: string;
    roomId: string;
    appSessionId: string;
    mode: "pipeline" | "realtime";
    publicationIds: readonly string[];
    desiredState: "active" | "stopped";
    observedState: "pending" | "running" | "unknown" | "stopped" | "failed";
    createdAt: string;
    updatedAt: string;
    expiresAt: string;
    stopRequestedAt: string | null;
    effectiveStoppedAt: string | null;
    playback: RTCAgentPlayback | null;
}>;
export interface RTCAgents {
    /** Uses current server Grant/Consent/Source/Quota authority. Supply and retain
     * the idempotency key to reconcile an indeterminate response. No SDK retries. */
    create(options: RTCCreateAgentOptions): Promise<RTCAgentExecution>;
    get(roomId: string, agentExecutionId: string, options?: RTCOperationOptions): Promise<RTCAgentExecution>;
    /** Accepted stop intent is not effective termination. Cancellation stops local
     * waiting; it cannot undo a server commit. Query the resource to reconcile. */
    stop(roomId: string, agentExecutionId: string, options?: Omit<RTCMutationOptions, "delegationId">): Promise<RTCAgentExecution>;
}
