import { ERROR_CODES, type ErrorCode, type ErrorEnvelope } from "../generated/spec-meta.ts";

const knownErrorCodes = new Set<string>(ERROR_CODES);

export interface OneSayErrorOptions {
  status?: number | undefined;
  requestId?: string | undefined;
  resourceId?: string | undefined;
  details?: Readonly<Record<string, unknown>> | undefined;
  retryable: boolean;
  type?: string | undefined;
  cause?: unknown | undefined;
}

export class OneSayError extends Error {
  readonly code: ErrorCode;
  readonly type: string;
  readonly status: number | undefined;
  readonly requestId: string | undefined;
  readonly resourceId: string | undefined;
  /** The envelope's details object, a frozen copy (for example the revision a requirements 409 capability_registry_mismatch names). */
  readonly details: Readonly<Record<string, unknown>> | undefined;
  readonly retryable: boolean;
  override readonly cause: unknown | undefined;

  constructor(code: ErrorCode, message: string, options: OneSayErrorOptions) {
    super(message);
    this.name = "OneSayError";
    this.code = code;
    this.type = options.type ?? "sdk";
    this.status = options.status;
    this.requestId = options.requestId;
    this.resourceId = options.resourceId;
    this.details = options.details;
    this.retryable = options.retryable;
    this.cause = options.cause;
  }
}

export function oneSayErrorFromEnvelope(envelope: ErrorEnvelope, status?: number): OneSayError {
  const detail = envelope?.error;
  if (!detail || !knownErrorCodes.has(detail.code) || typeof detail.request_id !== "string" || typeof detail.retryable !== "boolean") {
    throw new OneSayError("message_invalid", "Response did not contain a canonical OneSay Error Envelope.", { retryable: false });
  }
  return new OneSayError(detail.code, detail.message, {
    status,
    requestId: detail.request_id,
    resourceId: typeof detail.details?.resource_id === "string" ? detail.details.resource_id : undefined,
    details: copyDetails(detail.details),
    retryable: detail.retryable,
    type: detail.type,
  });
}

// Only a plain object is kept, copied one level and frozen, so a caller cannot change the error.
function copyDetails(value: unknown): Readonly<Record<string, unknown>> | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  return Object.freeze({ ...(value as Record<string, unknown>) });
}
