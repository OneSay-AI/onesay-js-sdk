import { ERROR_CODES } from "../generated/spec-meta.js";
const knownErrorCodes = new Set(ERROR_CODES);
export class OneSayError extends Error {
    code;
    type;
    status;
    requestId;
    resourceId;
    /** The envelope's details object, a frozen copy (for example the revision a requirements 409 capability_registry_mismatch names). */
    details;
    retryable;
    cause;
    constructor(code, message, options) {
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
export function oneSayErrorFromEnvelope(envelope, status) {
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
function copyDetails(value) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
        return undefined;
    }
    return Object.freeze({ ...value });
}
