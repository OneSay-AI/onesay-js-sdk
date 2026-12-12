import { SDK_ENVIRONMENTS, SDK_PUBLIC_API_OPERATIONS, endpointsFor, type SdkEnvironment, type SdkPublicApiOperationId } from "../generated/sdk-contract.ts";
import { isKnownSdkRegion, resolveSdkRegionEndpoints, type SdkRegion } from "./region.ts";
import type { Grant } from "../generated/spec-meta.ts";
import { resolveBrowserToken, resolveServerCredential, type BrowserAuthConfig, type ServerAuthConfig } from "../auth/token-provider.ts";
import { OneSayError } from "../errors/onesay-error.ts";
import { requireDelegationSelection } from "../delegation/selection.ts";
import { DELEGATION_EXECUTION_SELECTION } from "../generated/delegation-execution.ts";
import { isValidHTTPIdempotencyKey } from "../generated/http-idempotency.ts";
import {
  CONTRACT_PROTOCOL_DECLARATION_OPERATIONS,
  CONTRACT_PROTOCOL_HEADER,
  resolveContractProtocolDeclaration,
  type ContractProtocolOptions,
} from "./contract-protocol.ts";

export interface ControlRequestPlan {
  operationId: SdkPublicApiOperationId;
  url: string;
  method: string;
  headers: Readonly<Record<string, string>>;
  body?: string | undefined;
  requiredGrants: readonly Grant[];
}

/** The environment a call uses when it names none: Production. */
export const DEFAULT_SDK_ENVIRONMENT: SdkEnvironment = "production";

/** The named environment, or Production when none is named. Each caller still refuses an environment the SDK does not know, as before
 *  (the release's "custom" environment is known only after setCustomEndpoints). */
export function resolveSdkEnvironment(environment?: SdkEnvironment): SdkEnvironment {
  return environment === undefined ? DEFAULT_SDK_ENVIRONMENT : environment;
}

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

function buildUrl(input: ControlRequestInput & { environment: SdkEnvironment }, pathTemplate: string): string {
  const path = pathTemplate.replaceAll(/\{([^}]+)\}/g, (_, key: string) => {
    const value = input.path?.[key];
    if (!value) throw new OneSayError("message_invalid", `Missing path parameter ${key}.`, { retryable: false });
    return encodeURIComponent(value);
  });
  const baseUrl = input.region === undefined
    ? `${endpointsFor(input.environment).controlApi}`
    : resolveSdkRegionEndpoints(input.environment, input.region).controlApi;
  const url = new URL(`${baseUrl}${path}`);
  for (const [key, value] of Object.entries(input.query ?? {})) if (value !== undefined) url.searchParams.set(key, String(value));
  return url.toString();
}

async function buildPlan(input: ControlRequestInput, authorization?: string): Promise<ControlRequestPlan> {
  const operation = SDK_PUBLIC_API_OPERATIONS[input.operationId];
  if (!operation) throw new OneSayError("message_invalid", `Unknown operation ${input.operationId}.`, { retryable: false });
  if (operation.idempotency === "required" && !isValidHTTPIdempotencyKey(input.idempotencyKey)) {
    throw new OneSayError("message_invalid", `${input.operationId} requires an idempotency key.`, { retryable: false });
  }
  const declaration = resolveContractProtocolDeclaration(input);
  const headers: Record<string, string> = { accept: "application/json" };
  if (declaration !== null && CONTRACT_PROTOCOL_DECLARATION_OPERATIONS.has(input.operationId)) {
    headers[CONTRACT_PROTOCOL_HEADER] = declaration.registryDigest;
  }
  if (Object.hasOwn(input, "delegationId")) headers[DELEGATION_EXECUTION_SELECTION.rest.header] = requireDelegationSelection("rest", input.operationId, input.delegationId);
  if (authorization !== undefined) headers.authorization = `Bearer ${authorization}`;
  if (operation.idempotency === "required") headers["idempotency-key"] = input.idempotencyKey!;
  let body: string | undefined;
  if (input.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(input.body);
  }
  return {
    operationId: input.operationId,
    url: buildUrl({ ...input, environment: resolveSdkEnvironment(input.environment) }, operation.path),
    method: operation.method,
    headers,
    body,
    requiredGrants: operation.grants,
  };
}

export async function buildBrowserControlRequest(input: ControlRequestInput, auth: BrowserAuthConfig): Promise<ControlRequestPlan> {
  return buildPlan(input, await resolveBrowserToken(auth));
}

export async function buildServerControlRequest(input: ControlRequestInput, auth: ServerAuthConfig): Promise<ControlRequestPlan> {
  return buildPlan(input, await resolveServerCredential(auth));
}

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

const knownOrAbsent = (environment: unknown): boolean =>
  environment === undefined || (typeof environment === "string" && Object.hasOwn(SDK_ENVIRONMENTS, environment));

const knownRegionOrAbsent = (environment: SdkEnvironment | undefined, region: unknown): boolean =>
  region === undefined || isKnownSdkRegion(resolveSdkEnvironment(environment), region);

export async function buildDeviceAccessTokenExchangeRequest(input: DeviceAccessTokenExchangeInput): Promise<ControlRequestPlan> {
  if (typeof input !== "object" || input === null ||
      Object.keys(input).some(key => !["environment", "region", "deviceSecret", "idempotencyKey"].includes(key)) ||
      !knownOrAbsent(input.environment) ||
      !knownRegionOrAbsent(input.environment, input.region) ||
      typeof input.deviceSecret !== "string" || !/^[A-Za-z0-9_-]{32,512}$/.test(input.deviceSecret) ||
      !isValidHTTPIdempotencyKey(input.idempotencyKey)) {
    throw new OneSayError("message_invalid", "Device token exchange input is invalid.", { retryable: false });
  }
  return buildPlan({ operationId: "exchangeDeviceAccessToken", environment: resolveSdkEnvironment(input.environment),
    ...(input.region === undefined ? {} : { region: input.region }),
    idempotencyKey: input.idempotencyKey, body: {} }, input.deviceSecret);
}

// The one-time code is the authenticator for this single canonical operation.
// It belongs only in the request body, never a Bearer header or URL.
export async function buildDeviceProvisioningExchangeRequest(input: DeviceProvisioningExchangeInput): Promise<ControlRequestPlan> {
  if (typeof input !== "object" || input === null ||
      Object.keys(input).some((key) => !["environment", "region", "provisioningCode", "idempotencyKey"].includes(key)) ||
      !knownOrAbsent(input.environment) ||
      !knownRegionOrAbsent(input.environment, input.region) ||
      typeof input.provisioningCode !== "string" || input.provisioningCode.length < 16 || input.provisioningCode.length > 512 ||
      !isValidHTTPIdempotencyKey(input.idempotencyKey)) {
    throw new OneSayError("message_invalid", "Device provisioning exchange input is invalid.", { retryable: false });
  }
  return buildPlan({ operationId: "exchangeDeviceProvisioningCode", environment: resolveSdkEnvironment(input.environment),
    ...(input.region === undefined ? {} : { region: input.region }),
    idempotencyKey: input.idempotencyKey, body: { provisioning_code: input.provisioningCode } });
}
