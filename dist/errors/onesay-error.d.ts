import { type ErrorCode, type ErrorEnvelope } from "../generated/spec-meta.ts";
export interface OneSayErrorOptions {
    status?: number | undefined;
    requestId?: string | undefined;
    resourceId?: string | undefined;
    details?: Readonly<Record<string, unknown>> | undefined;
    retryable: boolean;
    type?: string | undefined;
    cause?: unknown | undefined;
}
export declare class OneSayError extends Error {
    readonly code: ErrorCode;
    readonly type: string;
    readonly status: number | undefined;
    readonly requestId: string | undefined;
    readonly resourceId: string | undefined;
    /** The envelope's details object, a frozen copy (for example the revision a requirements 409 capability_registry_mismatch names). */
    readonly details: Readonly<Record<string, unknown>> | undefined;
    readonly retryable: boolean;
    readonly cause: unknown | undefined;
    constructor(code: ErrorCode, message: string, options: OneSayErrorOptions);
}
export declare function oneSayErrorFromEnvelope(envelope: ErrorEnvelope, status?: number): OneSayError;
