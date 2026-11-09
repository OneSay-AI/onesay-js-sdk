import { BROWSER_FORBIDDEN_CREDENTIAL_PREFIXES } from "../generated/sdk-contract.js";
import { OneSayError } from "../errors/onesay-error.js";
function isPlatformCredential(value) {
    return BROWSER_FORBIDDEN_CREDENTIAL_PREFIXES.some((prefix) => value.startsWith(prefix));
}
function requireNonEmpty(value, label) {
    const normalized = value.trim();
    if (!normalized)
        throw new OneSayError("authentication_required", `${label} returned no credential.`, { retryable: false });
    return normalized;
}
export function createBrowserAuth(config) {
    if (typeof config?.tokenProvider !== "function" || "apiKey" in config) {
        throw new OneSayError("authentication_required", "Browser clients require tokenProvider and reject apiKey.", { retryable: false });
    }
    return config;
}
export async function resolveBrowserToken(config) {
    const token = requireNonEmpty(await config.tokenProvider(), "tokenProvider");
    if (isPlatformCredential(token)) {
        throw new OneSayError("token_invalid", "Browser tokenProvider returned a Platform credential instead of a short-lived token.", { retryable: false });
    }
    return token;
}
export async function resolveServerCredential(config) {
    if ("apiKey" in config && config.apiKey !== undefined)
        return requireNonEmpty(config.apiKey, "apiKey");
    if (typeof config.tokenProvider === "function")
        return requireNonEmpty(await config.tokenProvider(), "tokenProvider");
    throw new OneSayError("authentication_required", "Server clients require apiKey or tokenProvider.", { retryable: false });
}
