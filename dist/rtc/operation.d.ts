import { OneSayError } from "../errors/onesay-error.ts";
import type { RTCOperationOptions } from "./client.ts";
export declare const invalid: (message: string, resourceId?: string) => OneSayError;
export declare function requireID(prefix: string, value: unknown): asserts value is string;
export declare function mutationKey(value?: string, delegationId?: string): string;
export declare function operation(options: RTCOperationOptions): {
    signal: AbortSignal;
    cancel(): void;
    check(): void;
    race<T>(promise: Promise<T>): Promise<T>;
    native<T>(promise: Promise<T>): Promise<T>;
    dispose(): void;
};
