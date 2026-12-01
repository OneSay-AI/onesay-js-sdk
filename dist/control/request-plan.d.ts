import { type SdkEnvironment, type SdkPublicApiOperationId } from "../generated/sdk-contract.ts";
import type { Grant } from "../generated/spec-meta.ts";
import { type BrowserAuthConfig, type ServerAuthConfig } from "../auth/token-provider.ts";
import { type ContractProtocolOptions } from "./contract-protocol.ts";
export interface ControlRequestPlan {
    operationId: SdkPublicApiOperationId;
    url: string;
    method: string;
    headers: Readonly<Record<string, string>>;
    body?: string | undefined;
    requiredGrants: readonly Grant[];
}
export interface ControlRequestInput extends ContractProtocolOptions {
    operationId: SdkPublicApiOperationId;
    environment: SdkEnvironment;
    path?: Readonly<Record<string, string>>;
    query?: Readonly<Record<string, string | number | boolean | undefined>>;
    body?: unknown;
    idempotencyKey?: string;
    delegationId?: string;
}
export declare function buildBrowserControlRequest(input: ControlRequestInput, auth: BrowserAuthConfig): Promise<ControlRequestPlan>;
export declare function buildServerControlRequest(input: ControlRequestInput, auth: ServerAuthConfig): Promise<ControlRequestPlan>;
export interface DeviceProvisioningExchangeInput {
    environment: SdkEnvironment;
    provisioningCode: string;
    idempotencyKey: string;
}
export interface DeviceAccessTokenExchangeInput {
    environment: SdkEnvironment;
    deviceSecret: string;
    idempotencyKey: string;
}
export declare function buildDeviceAccessTokenExchangeRequest(input: DeviceAccessTokenExchangeInput): Promise<ControlRequestPlan>;
export declare function buildDeviceProvisioningExchangeRequest(input: DeviceProvisioningExchangeInput): Promise<ControlRequestPlan>;
