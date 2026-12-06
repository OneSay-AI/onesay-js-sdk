import type { BrowserAuthConfig, ServerAuthConfig } from "../auth/token-provider.ts";
import { type ContractProtocolOptions } from "./contract-protocol.ts";
import { type DeviceAccessTokenExchangeInput, type DeviceProvisioningExchangeInput, type ControlRequestInput, type ControlRequestPlan } from "./request-plan.ts";
export type FetchTransport = (input: string, init: RequestInit) => Promise<Response>;
export interface ControlExecutionOptions {
    fetch?: FetchTransport | undefined;
    maxResponseBytes?: number;
    signal?: AbortSignal;
    /** Validate success bytes (with their HTTP status) before any lossy JSON decoding. Error envelopes retain their canonical decoder. */
    decodeSuccessBody?: (wire: Uint8Array, status: number) => unknown | Promise<unknown>;
}
export type ControlClientOptions = ControlExecutionOptions & ContractProtocolOptions;
export declare function executeControlRequest(plan: ControlRequestPlan, options?: ControlExecutionOptions): Promise<unknown>;
export declare function exchangeDeviceProvisioning(input: DeviceProvisioningExchangeInput, options?: ControlExecutionOptions): Promise<unknown>;
export interface DeviceAccessTokenResponse {
    data: {
        access_token: string;
        token_type: "Bearer";
        expires_at: string;
    };
}
export declare function exchangeDeviceAccessToken(input: DeviceAccessTokenExchangeInput, options?: ControlExecutionOptions): Promise<DeviceAccessTokenResponse>;
export declare class BrowserControlClient {
    private readonly auth;
    private readonly options;
    private readonly declaration;
    constructor(auth: BrowserAuthConfig, options?: ControlClientOptions);
    request(input: ControlRequestInput): Promise<unknown>;
}
export declare class ServerControlClient {
    private readonly auth;
    private readonly options;
    private readonly declaration;
    constructor(auth: ServerAuthConfig, options?: ControlClientOptions);
    request(input: ControlRequestInput): Promise<unknown>;
}
