import type { ErrorCode } from "../generated/spec-meta.ts";
export interface ReconnectPolicy {
    enabled: boolean;
    maxAttempts: number;
    baseDelayMs: number;
    maxDelayMs: number;
    onResumeRejected: "fail" | "new-connection";
}
export declare const DEFAULT_RECONNECT_POLICY: Readonly<ReconnectPolicy>;
export declare function reconnectDecision(input: {
    attempt: number;
    errorCode?: ErrorCode;
    resumeRejected?: boolean;
    policy?: Partial<ReconnectPolicy>;
    jitterUnit?: number;
}): {
    action: "retry";
    delayMs: number;
} | {
    action: "fail";
} | {
    action: "new-connection";
};
