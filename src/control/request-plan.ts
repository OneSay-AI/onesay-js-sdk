import { SDK_ENVIRONMENTS, SDK_PUBLIC_API_OPERATIONS, endpointsFor, type SdkEnvironment, type SdkPublicApiOperationId } from "../generated/sdk-contract.ts";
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

export interface ControlRequestInput extends ContractProtocolOptions {
  operationId: SdkPublicApiOperationId;
  environment: SdkEnvironment;
  path?: Readonly<Record<string, string>>;
  query?: Readonly<Record<string, string | number | boolean | undefined>>;
  body?: unknown;
  idempotencyKey?: string;
  delegationId?: string;
}

function buildUrl(input: ControlRequestInput, pathTemplate: string): string {
  const path = pathTemplate.replaceAll(/\{([^}]+)\}/g, (_, key: string) => {
    const value = input.path?.[key];
    if (!value) throw new OneSayError("message_invalid", `Missing path parameter ${key}.`, { retryable: false });
    return encodeURIComponent(value);
  });
  const url = new URL(`${endpointsFor(input.environment).controlApi}${path}`);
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
    url: buildUrl(input, operation.path),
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
  environment: SdkEnvironment;
  provisioningCode: string;
  idempotencyKey: string;
}

export interface DeviceAccessTokenExchangeInput {
  environment: SdkEnvironment;
  deviceSecret: string;
  idempotencyKey: string;
}

export async function buildDeviceAccessTokenExchangeRequest(input: DeviceAccessTokenExchangeInput): Promise<ControlRequestPlan> {
  if (typeof input !== "object" || input === null ||
      Object.keys(input).some(key => !["environment", "deviceSecret", "idempotencyKey"].includes(key)) ||
      !Object.hasOwn(SDK_ENVIRONMENTS, input.environment) ||
      typeof input.deviceSecret !== "string" || !/^[A-Za-z0-9_-]{32,512}$/.test(input.deviceSecret) ||
      !isValidHTTPIdempotencyKey(input.idempotencyKey)) {
    throw new OneSayError("message_invalid", "Device token exchange input is invalid.", { retryable: false });
  }
  return buildPlan({ operationId: "exchangeDeviceAccessToken", environment: input.environment,
    idempotencyKey: input.idempotencyKey, body: {} }, input.deviceSecret);
}

// The one-time code is the authenticator for this single canonical operation.
// It belongs only in the request body, never a Bearer header or URL.
export async function buildDeviceProvisioningExchangeRequest(input: DeviceProvisioningExchangeInput): Promise<ControlRequestPlan> {
  if (typeof input !== "object" || input === null ||
      Object.keys(input).some((key) => !["environment", "provisioningCode", "idempotencyKey"].includes(key)) ||
      !Object.hasOwn(SDK_ENVIRONMENTS, input.environment) ||
      typeof input.provisioningCode !== "string" || input.provisioningCode.length < 16 || input.provisioningCode.length > 512 ||
      !isValidHTTPIdempotencyKey(input.idempotencyKey)) {
    throw new OneSayError("message_invalid", "Device provisioning exchange input is invalid.", { retryable: false });
  }
  return buildPlan({ operationId: "exchangeDeviceProvisioningCode", environment: input.environment,
    idempotencyKey: input.idempotencyKey, body: { provisioning_code: input.provisioningCode } });
}
