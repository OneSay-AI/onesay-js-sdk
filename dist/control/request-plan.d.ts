import { type SdkEnvironment, type SdkPublicApiOperationId } from "../generated/sdk-contract.ts";
import { type SdkRegion } from "./region.ts";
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
/** The environment a call uses when it names none: Production. */
export declare const DEFAULT_SDK_ENVIRONMENT: SdkEnvironment;
/** The named environment, or Production when none is named. Each caller still refuses an environment the SDK does not know, as before
 *  (the release's "custom" environment is known only after setCustomEndpoints). */
export declare function resolveSdkEnvironment(environment?: SdkEnvironment): SdkEnvironment;
export interface ControlRequestInput extends ContractProtocolOptions {
    operationId: SdkPublicApiOperationId;
    /** Optional: Production when absent or undefined (a Consent context's absent environment is passed on as undefined; callers built with
     *  exactOptionalPropertyTypes, such as the Developer Portal, need the explicit undefined). */
    environment?: SdkEnvironment | undefined;
    /** Optional compiled region identifier for the selected environment (defaults to that environment's defaultRegion in SDK_REGIONS). */
    region?: SdkRegion | undefined;
    path?: Readonly<Record<string, string>>;
    query?: Readonly<Record<string, string | number | boolean | undefined>>;
    body?: unknown;
    idempotencyKey?: string | undefined;
    delegationId?: string;
}
export declare function buildBrowserControlRequest(input: ControlRequestInput, auth: BrowserAuthConfig): Promise<ControlRequestPlan>;
export declare function buildServerControlRequest(input: ControlRequestInput, auth: ServerAuthConfig): Promise<ControlRequestPlan>;
export interface DeviceProvisioningExchangeInput {
    /** Optional: Production when absent. */
    environment?: SdkEnvironment | undefined;
    /** Optional compiled region identifier for the selected environment. */
    region?: SdkRegion | undefined;
    provisioningCode: string;
    idempotencyKey: string;
}
export interface DeviceAccessTokenExchangeInput {
    /** Optional: Production when absent. */
    environment?: SdkEnvironment | undefined;
    /** Optional compiled region identifier for the selected environment. */
    region?: SdkRegion | undefined;
    deviceSecret: string;
    idempotencyKey: string;
}
export declare function buildDeviceAccessTokenExchangeRequest(input: DeviceAccessTokenExchangeInput): Promise<ControlRequestPlan>;
export declare function buildDeviceProvisioningExchangeRequest(input: DeviceProvisioningExchangeInput): Promise<ControlRequestPlan>;
