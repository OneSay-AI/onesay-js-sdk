import { SDK_RECONNECT_CONTRACT } from "../generated/sdk-contract.js";
export const DEFAULT_RECONNECT_POLICY = {
    enabled: true,
    maxAttempts: SDK_RECONNECT_CONTRACT.default_max_attempts,
    baseDelayMs: 250,
    maxDelayMs: 8_000,
    onResumeRejected: SDK_RECONNECT_CONTRACT.resume_rejected_default,
};
const nonRetryable = new Set([
    "authentication_required", "token_invalid", "token_expired", "token_audience_invalid",
    "credential_revoked", "credential_expired", "grant_missing", "resource_owner_mismatch",
    "project_environment_mismatch", "principal_suspended", "device_revoked",
    // The Device publishes a fresh capability report (or fixes its audio input) before retrying.
    "device_capability_report_missing", "device_capability_report_stale", "device_capability_unavailable",
]);
export function reconnectDecision(input) {
    const policy = { ...DEFAULT_RECONNECT_POLICY, ...input.policy };
    if (!policy.enabled || input.attempt >= policy.maxAttempts || (input.errorCode && nonRetryable.has(input.errorCode)))
        return { action: "fail" };
    if (input.resumeRejected)
        return policy.onResumeRejected === "new-connection" ? { action: "new-connection" } : { action: "fail" };
    const jitterUnit = Math.min(1, Math.max(0, input.jitterUnit ?? 0.5));
    const bounded = Math.min(policy.maxDelayMs, policy.baseDelayMs * (2 ** input.attempt));
    return { action: "retry", delayMs: Math.round(bounded * (0.75 + jitterUnit * 0.5)) };
}
