import { SDK_ENVIRONMENTS, SDK_PUBLIC_API_OPERATIONS, endpointsFor } from "../generated/sdk-contract.js";
import { isKnownSdkRegion, resolveSdkRegionEndpoints } from "./region.js";
import { resolveBrowserToken, resolveServerCredential } from "../auth/token-provider.js";
import { OneSayError } from "../errors/onesay-error.js";
import { requireDelegationSelection } from "../delegation/selection.js";
import { DELEGATION_EXECUTION_SELECTION } from "../generated/delegation-execution.js";
import { isValidHTTPIdempotencyKey } from "../generated/http-idempotency.js";
import { CONTRACT_PROTOCOL_DECLARATION_OPERATIONS, CONTRACT_PROTOCOL_HEADER, resolveContractProtocolDeclaration, } from "./contract-protocol.js";
/** The environment a call uses when it names none: Production. */
export const DEFAULT_SDK_ENVIRONMENT = "production";
/** The named environment, or Production when none is named. Each caller still refuses an environment the SDK does not know, as before
 *  (the release's "custom" environment is known only after setCustomEndpoints). */
export function resolveSdkEnvironment(environment) {
    return environment === undefined ? DEFAULT_SDK_ENVIRONMENT : environment;
}
function buildUrl(input, pathTemplate) {
    const path = pathTemplate.replaceAll(/\{([^}]+)\}/g, (_, key) => {
        const value = input.path?.[key];
        if (!value)
            throw new OneSayError("message_invalid", `Missing path parameter ${key}.`, { retryable: false });
        return encodeURIComponent(value);
    });
    const baseUrl = input.region === undefined
        ? `${endpointsFor(input.environment).controlApi}`
        : resolveSdkRegionEndpoints(input.environment, input.region).controlApi;
    const url = new URL(`${baseUrl}${path}`);
    for (const [key, value] of Object.entries(input.query ?? {}))
        if (value !== undefined)
            url.searchParams.set(key, String(value));
    return url.toString();
}
async function buildPlan(input, authorization) {
    const operation = SDK_PUBLIC_API_OPERATIONS[input.operationId];
    if (!operation)
        throw new OneSayError("message_invalid", `Unknown operation ${input.operationId}.`, { retryable: false });
    if (operation.idempotency === "required" && !isValidHTTPIdempotencyKey(input.idempotencyKey)) {
        throw new OneSayError("message_invalid", `${input.operationId} requires an idempotency key.`, { retryable: false });
    }
    const declaration = resolveContractProtocolDeclaration(input);
    const headers = { accept: "application/json" };
    if (declaration !== null && CONTRACT_PROTOCOL_DECLARATION_OPERATIONS.has(input.operationId)) {
        headers[CONTRACT_PROTOCOL_HEADER] = declaration.registryDigest;
    }
    if (Object.hasOwn(input, "delegationId"))
        headers[DELEGATION_EXECUTION_SELECTION.rest.header] = requireDelegationSelection("rest", input.operationId, input.delegationId);
    if (authorization !== undefined)
        headers.authorization = `Bearer ${authorization}`;
    if (operation.idempotency === "required")
        headers["idempotency-key"] = input.idempotencyKey;
    let body;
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
export async function buildBrowserControlRequest(input, auth) {
    return buildPlan(input, await resolveBrowserToken(auth));
}
export async function buildServerControlRequest(input, auth) {
    return buildPlan(input, await resolveServerCredential(auth));
}
const knownOrAbsent = (environment) => environment === undefined || (typeof environment === "string" && Object.hasOwn(SDK_ENVIRONMENTS, environment));
const knownRegionOrAbsent = (environment, region) => region === undefined || isKnownSdkRegion(resolveSdkEnvironment(environment), region);
export async function buildDeviceAccessTokenExchangeRequest(input) {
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
export async function buildDeviceProvisioningExchangeRequest(input) {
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
