import { OneSayError } from "../errors/onesay-error.js";
import { isValidHTTPIdempotencyKey } from "../generated/http-idempotency.js";
export const invalid = (message, resourceId) => new OneSayError("message_invalid", message, {
    retryable: false, type: "sdk.rtc_invalid", resourceId,
});
export function requireID(prefix, value) {
    if (typeof value !== "string" || !new RegExp(`^${prefix}_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])`).test(value))
        throw invalid(`Invalid ${prefix} identifier.`);
}
export function mutationKey(value, delegationId) {
    if (delegationId !== undefined) {
        requireID("dlg", delegationId);
        if (value === undefined)
            throw invalid("A delegated RTC mutation requires its original Consent-bound idempotency key.");
    }
    const key = value ?? globalThis.crypto?.randomUUID();
    if (!isValidHTTPIdempotencyKey(key))
        throw invalid("An RTC mutation requires a valid idempotency key.");
    return key;
}
// Deadlines cover OneSay phases: token lookup, HTTP response consumption,
// preparation waits and the dynamic import. Native phases (connect, media
// encryption, microphone capture, publish, mute) run through native(): the
// deadline pauses and livekit-client's own bounds apply, as in LiveKit's own
// clients. Late promises stay observed;
// cancellation never creates a second operation or implies durable server rollback.
export function operation(options) {
    const timeout = options.timeoutMs ?? 15000;
    if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 60000)
        throw invalid("RTC timeout must be between 1 and 60000 ms.");
    const controller = new AbortController();
    const abort = () => controller.abort();
    options.signal?.addEventListener("abort", abort, { once: true });
    if (options.signal?.aborted)
        abort();
    let timer = setTimeout(abort, timeout);
    let deadline = Date.now() + timeout, remaining = timeout, paused = 0, disposed = false;
    const stopped = new Promise((_, reject) => {
        const rejectAbort = () => reject(new OneSayError("client_network_unavailable", "RTC operation was cancelled or reached its deadline.", {
            retryable: false, type: "sdk.rtc_cancelled",
        }));
        if (controller.signal.aborted)
            rejectAbort();
        else
            controller.signal.addEventListener("abort", rejectAbort, { once: true });
    });
    // A pre-aborted request may fail before race() is reached.
    void stopped.catch(() => { });
    return {
        signal: controller.signal,
        cancel() { controller.abort(); },
        check() { if (controller.signal.aborted)
            throw new OneSayError("client_network_unavailable", "RTC operation was cancelled or reached its deadline.", { retryable: false, type: "sdk.rtc_cancelled" }); },
        race(promise) { return Promise.race([promise, stopped]); },
        // A native phase: the OneSay deadline pauses (its remaining time is kept) and only cancellation ends the wait early.
        native(promise) {
            if (paused++ === 0 && timer !== undefined) {
                clearTimeout(timer);
                timer = undefined;
                remaining = Math.max(0, deadline - Date.now());
            }
            return Promise.race([promise, stopped]).finally(() => {
                if (--paused === 0 && !disposed && !controller.signal.aborted) {
                    deadline = Date.now() + remaining;
                    timer = setTimeout(abort, remaining);
                }
            });
        },
        dispose() { disposed = true; if (timer !== undefined)
            clearTimeout(timer); timer = undefined; options.signal?.removeEventListener("abort", abort); },
    };
}
