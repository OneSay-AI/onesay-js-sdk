import { OneSayError, oneSayErrorFromEnvelope } from "../errors/onesay-error.js";
import { validRealtimeTimestamp } from "../realtime/timestamp.js";
import { resolveContractProtocolDeclaration, } from "./contract-protocol.js";
import { isDeclaredSdkRegion } from "./region.js";
import { buildBrowserControlRequest, buildServerControlRequest, buildDeviceProvisioningExchangeRequest, buildDeviceAccessTokenExchangeRequest, } from "./request-plan.js";
const DEFAULT_MAX_RESPONSE_BYTES = 1024 * 1024;
async function boundedJson(response, maxResponseBytes, decodeSuccessBody, signal) {
    const declared = response.headers.get("content-length");
    if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > maxResponseBytes)) {
        throw new OneSayError("message_invalid", "Control API response exceeds the configured byte limit.", {
            status: response.status,
            retryable: false,
            type: "sdk.response_too_large",
        });
    }
    const chunks = [];
    let total = 0;
    if (response.body) {
        const reader = response.body.getReader();
        const abort = () => { void reader.cancel("request_aborted").catch(() => { }); };
        signal?.addEventListener("abort", abort, { once: true });
        if (signal?.aborted)
            abort();
        try {
            while (true) {
                const { done, value } = await reader.read();
                if (signal?.aborted)
                    throw new OneSayError("client_network_unavailable", "Control API response reading was cancelled.", {
                        status: response.status, retryable: false, type: "sdk.request_aborted",
                    });
                if (done)
                    break;
                total += value.byteLength;
                if (total > maxResponseBytes) {
                    void reader.cancel("response_too_large").catch(() => { });
                    throw new OneSayError("message_invalid", "Control API response exceeds the configured byte limit.", {
                        status: response.status,
                        retryable: false,
                        type: "sdk.response_too_large",
                    });
                }
                chunks.push(value);
            }
        }
        finally {
            signal?.removeEventListener("abort", abort);
            reader.releaseLock();
        }
    }
    else {
        const value = new Uint8Array(await response.arrayBuffer());
        total = value.byteLength;
        if (total > maxResponseBytes) {
            throw new OneSayError("message_invalid", "Control API response exceeds the configured byte limit.", {
                status: response.status,
                retryable: false,
                type: "sdk.response_too_large",
            });
        }
        chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
    }
    if (bytes.byteLength === 0)
        return undefined;
    try {
        if (decodeSuccessBody)
            return await decodeSuccessBody(bytes, response.status);
        return JSON.parse(new TextDecoder().decode(bytes));
    }
    catch (cause) {
        throw new OneSayError("message_invalid", "Control API response is not valid JSON.", {
            status: response.status,
            retryable: false,
            type: "sdk.response_invalid",
            cause,
        });
    }
}
export async function executeControlRequest(plan, options = {}) {
    const fetchTransport = options.fetch ?? globalThis.fetch?.bind(globalThis);
    if (!fetchTransport)
        throw new OneSayError("client_network_unavailable", "No Fetch transport is available.", { retryable: true });
    const maxResponseBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
    if (!Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 1) {
        throw new OneSayError("message_invalid", "maxResponseBytes must be a positive safe integer.", { retryable: false });
    }
    let response;
    try {
        const request = {
            cache: "no-store",
            credentials: "omit",
            method: plan.method,
            headers: plan.headers,
            redirect: "error",
            referrerPolicy: "no-referrer",
        };
        if (plan.body !== undefined)
            request.body = plan.body;
        if (options.signal !== undefined)
            request.signal = options.signal;
        response = await fetchTransport(plan.url, request);
    }
    catch (cause) {
        if (cause instanceof OneSayError)
            throw cause;
        throw new OneSayError("client_network_unavailable", "Control API request failed before a response was received.", {
            retryable: true,
            cause,
        });
    }
    let body;
    try {
        body = await boundedJson(response, maxResponseBytes, response.ok ? options.decodeSuccessBody : undefined, options.signal);
    }
    catch (cause) {
        if (cause instanceof OneSayError)
            throw cause;
        throw new OneSayError("client_network_unavailable", "Control API response body could not be read.", {
            status: response.status,
            retryable: true,
            cause,
        });
    }
    if (!response.ok) {
        if (typeof body !== "object" || body === null) {
            throw new OneSayError("message_invalid", "Control API error response is not canonical.", {
                status: response.status,
                retryable: false,
                type: "sdk.response_invalid",
            });
        }
        throw oneSayErrorFromEnvelope(body, response.status);
    }
    if (response.status !== 204 && (typeof body !== "object" || body === null || Array.isArray(body))) {
        throw new OneSayError("message_invalid", "Control API success response must be an object.", {
            status: response.status,
            retryable: false,
            type: "sdk.response_invalid",
        });
    }
    return body;
}
export async function exchangeDeviceProvisioning(input, options = {}) {
    return executeControlRequest(await buildDeviceProvisioningExchangeRequest(input), options);
}
export async function exchangeDeviceAccessToken(input, options = {}) {
    const response = await executeControlRequest(await buildDeviceAccessTokenExchangeRequest(input), options);
    const value = response?.data;
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        Object.keys(response).some(key => key !== "data") ||
        Object.keys(value).some(key => !["access_token", "token_type", "expires_at"].includes(key)) ||
        typeof value.access_token !== "string" || value.access_token.length > 8192 ||
        !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value.access_token) || value.token_type !== "Bearer" ||
        !validRealtimeTimestamp(value.expires_at)) {
        throw new OneSayError("message_invalid", "Device token exchange response is invalid.", { retryable: false, type: "sdk.response_invalid" });
    }
    return response;
}
export class BrowserControlClient {
    auth;
    options;
    declaration;
    region;
    constructor(auth, options = {}) {
        if (options.region !== undefined && !isDeclaredSdkRegion(options.region)) {
            throw new OneSayError("message_invalid", "Unknown OneSay region.", { retryable: false });
        }
        this.auth = auth;
        this.declaration = resolveContractProtocolDeclaration(options);
        this.region = options.region;
        this.options = options;
    }
    async request(input) {
        const withProtocol = input.contractProtocol === undefined && input.registryDigest === undefined && this.declaration !== null
            ? { ...input, contractProtocol: this.declaration.protocol }
            : input;
        const merged = withProtocol.region === undefined && this.region !== undefined
            ? { ...withProtocol, region: this.region }
            : withProtocol;
        return executeControlRequest(await buildBrowserControlRequest(merged, this.auth), this.options);
    }
}
export class ServerControlClient {
    auth;
    options;
    declaration;
    region;
    constructor(auth, options = {}) {
        if (options.region !== undefined && !isDeclaredSdkRegion(options.region)) {
            throw new OneSayError("message_invalid", "Unknown OneSay region.", { retryable: false });
        }
        this.auth = auth;
        this.declaration = resolveContractProtocolDeclaration(options);
        this.region = options.region;
        this.options = options;
    }
    async request(input) {
        const withProtocol = input.contractProtocol === undefined && input.registryDigest === undefined && this.declaration !== null
            ? { ...input, contractProtocol: this.declaration.protocol }
            : input;
        const merged = withProtocol.region === undefined && this.region !== undefined
            ? { ...withProtocol, region: this.region }
            : withProtocol;
        return executeControlRequest(await buildServerControlRequest(merged, this.auth), this.options);
    }
}
