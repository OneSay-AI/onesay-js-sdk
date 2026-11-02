import { ERROR_CODES, type ErrorCode, type ErrorEnvelope } from "../generated/spec-meta.ts";

const knownErrorCodes = new Set<string>(ERROR_CODES);

export interface OneSayErrorOptions {
  status?: number | undefined;
  requestId?: string | undefined;
  resourceId?: string | undefined;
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
    retryable: detail.retryable,
    type: detail.type,
  });
}
