import { BROWSER_FORBIDDEN_CREDENTIAL_PREFIXES } from "../generated/sdk-contract.ts";
import { OneSayError } from "../errors/onesay-error.ts";

export type TokenProvider = () => Promise<string>;

export interface BrowserAuthConfig {
  tokenProvider: TokenProvider;
  apiKey?: never;
}

export type ServerAuthConfig =
  | { apiKey: string; tokenProvider?: never }
  | { apiKey?: never; tokenProvider: TokenProvider };

function isPlatformCredential(value: string): boolean {
  return BROWSER_FORBIDDEN_CREDENTIAL_PREFIXES.some((prefix) => value.startsWith(prefix));
}

function requireNonEmpty(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new OneSayError("authentication_required", `${label} returned no credential.`, { retryable: false });
  return normalized;
}

export function createBrowserAuth(config: BrowserAuthConfig): BrowserAuthConfig {
  if (typeof config?.tokenProvider !== "function" || "apiKey" in config) {
    throw new OneSayError("authentication_required", "Browser clients require tokenProvider and reject apiKey.", { retryable: false });
  }
  return config;
}

export async function resolveBrowserToken(config: BrowserAuthConfig): Promise<string> {
  const token = requireNonEmpty(await config.tokenProvider(), "tokenProvider");
  if (isPlatformCredential(token)) {
    throw new OneSayError("token_invalid", "Browser tokenProvider returned a Platform credential instead of a short-lived token.", { retryable: false });
  }
  return token;
}

export async function resolveServerCredential(config: ServerAuthConfig): Promise<string> {
  if ("apiKey" in config && config.apiKey !== undefined) return requireNonEmpty(config.apiKey, "apiKey");
  if (typeof config.tokenProvider === "function") return requireNonEmpty(await config.tokenProvider(), "tokenProvider");
  throw new OneSayError("authentication_required", "Server clients require apiKey or tokenProvider.", { retryable: false });
}
