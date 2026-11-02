import { OneSayError } from "../errors/onesay-error.ts";
import { isValidHTTPIdempotencyKey } from "../generated/http-idempotency.ts";
import type { RTCOperationOptions } from "./client.ts";

export const invalid = (message: string, resourceId?: string): OneSayError => new OneSayError("message_invalid", message, {
  retryable: false, type: "sdk.rtc_invalid", resourceId,
});
export function requireID(prefix: string, value: unknown): asserts value is string {
  if (typeof value !== "string" || !new RegExp(`^${prefix}_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])`).test(value)) throw invalid(`Invalid ${prefix} identifier.`);
}
export function mutationKey(value?: string, delegationId?: string): string {
  if (delegationId !== undefined) {
    requireID("dlg", delegationId);
    if (value === undefined) throw invalid("A delegated RTC mutation requires its original Consent-bound idempotency key.");
  }
  const key = value ?? globalThis.crypto?.randomUUID();
  if (!isValidHTTPIdempotencyKey(key)) throw invalid("An RTC mutation requires a valid idempotency key.");
  return key;
}
// Deadlines cover token lookup, HTTP response consumption, dynamic import and
// native connect. Late promises stay observed; cancellation never creates a
// second operation or implies durable server rollback.
export function operation(options: RTCOperationOptions) {
  const timeout = options.timeoutMs ?? 15000;
  if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 60000) throw invalid("RTC timeout must be between 1 and 60000 ms.");
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  if (options.signal?.aborted) abort();
  const timer = setTimeout(abort, timeout);
  const stopped = new Promise<never>((_, reject) => {
    const rejectAbort = () => reject(new OneSayError("client_network_unavailable", "RTC operation was cancelled or reached its deadline.", {
      retryable: false, type: "sdk.rtc_cancelled",
    }));
    if (controller.signal.aborted) rejectAbort();
    else controller.signal.addEventListener("abort", rejectAbort, { once: true });
  });
  // A pre-aborted request may fail before race() is reached.
  void stopped.catch(() => {});
  return {
    signal: controller.signal,
    cancel() { controller.abort(); },
    check() { if (controller.signal.aborted) throw new OneSayError("client_network_unavailable", "RTC operation was cancelled or reached its deadline.", { retryable: false, type: "sdk.rtc_cancelled" }); },
    race<T>(promise: Promise<T>): Promise<T> { return Promise.race([promise, stopped]); },
    dispose() { clearTimeout(timer); options.signal?.removeEventListener("abort", abort); },
  };
}
