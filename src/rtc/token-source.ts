import { resolveBrowserToken, type BrowserAuthConfig, type TokenProvider } from "../auth/token-provider.ts";
import { BrowserControlClient, executeControlRequest, ServerControlClient, type FetchTransport } from "../control/client.ts";
import { CONTRACT_PROTOCOL_HEADER, CONTRACT_PROTOCOL_IDENTITIES, type ContractProtocolVersion } from "../control/contract-protocol.ts";
import { resolveSdkRegionEndpoints, type SdkRegion } from "../control/region.ts";
import { buildBrowserControlRequest, resolveSdkEnvironment, type ControlRequestPlan } from "../control/request-plan.ts";
import { isPlainObject, parseStrictWireJSON } from "../control/strict-json.ts";
import { OneSayError, oneSayErrorFromEnvelope } from "../errors/onesay-error.ts";
import { DELEGATION_EXECUTION_SELECTION } from "../generated/delegation-execution.ts";
import { isValidHTTPIdempotencyKey } from "../generated/http-idempotency.ts";
import { BROWSER_FORBIDDEN_CREDENTIAL_PREFIXES, type SdkEnvironment } from "../generated/sdk-contract.ts";
import { validRealtimeTimestamp } from "../realtime/timestamp.ts";
import type { GuestVisitorContentConsent, VisitorContentConsentDecisionInput, VisitorContentConsentState } from "./guest-agent-call-types.ts";
import { requireID } from "./operation.ts";

const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;
const DIGEST_RE = /^[a-f0-9]{64}$/;
const JWT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const ROOM_ID_RE = /^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const CTRL_RE = /[\u0000-\u001f\u007f]/;
const PROFILE_RE = /^[a-z][a-z0-9._-]{0,63}$/;
// The Device mode's default Agent profile: call, the Environment's realtime Agent (the one profile OneSay offers).
const DEFAULT_DEVICE_AGENT_PROFILE = "call";
const CONSENT_STATES = new Set<VisitorContentConsentState>(["denied", "granted", "withdrawn"]);
const LEGACY_PROTOCOL_DIGESTS: ReadonlySet<string> = new Set(
  Object.entries(CONTRACT_PROTOCOL_IDENTITIES)
    .filter(([v]) => Number(v) <= 5)
    .map(([, d]) => d),
);
const CONSENT_ATTR_STATE = "onesay.consent.content_delivery";
const CONSENT_ATTR_EPOCH = "onesay.consent.epoch";
const MAX_WIRE_BYTES = 64 * 1024;
const JSON_LIMITS = Object.freeze({ maxBytes: MAX_WIRE_BYTES, tokens: 512, depth: 16 });
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_TIMEOUT_MS = 60_000;
const MAX_RETRY_AFTER_MS = 5_000;

/** Stock LiveKit TokenSourceResponse-compatible payload returned by createOneSayTokenSource(). */
export type OneSayTokenSourceResponse = Readonly<{ serverUrl: string; participantToken: string; participantName?: string; roomName?: string }>;

/**
 * The LiveKit TokenSourceFetchOptions fetch() accepts. OneSay decides the Room, the participant's identity and the Agent on the server
 * before the join, so roomName, participantIdentity, participantMetadata, participantAttributes, agentName, agentMetadata and
 * deployment are accepted for stock LiveKit compatibility and ignored. signal and idempotencyKey are read; participantName is a
 * guest's display name and is echoed in every mode's response. The three agent members shipped in 0.3.1 and stay declared, deprecated,
 * so code that writes them keeps compiling: an authenticated source asks for its Room's covered realtime
 * Agent with its `agent` option, never with agentName.
 */
export interface OneSayTokenSourceFetchOptions {
  readonly roomName?: string | undefined;
  readonly participantName?: string | undefined;
  readonly participantIdentity?: string | undefined;
  readonly participantMetadata?: string | undefined;
  readonly participantAttributes?: Readonly<Record<string, string>> | undefined;
  /** @deprecated Ignored: OneSay chooses the Agent on the server before the join; use the authenticated source's agent option. */
  readonly agentName?: string | undefined;
  /** @deprecated Ignored: OneSay chooses the Agent on the server before the join; use the authenticated source's agent option. */
  readonly agentMetadata?: string | undefined;
  /** @deprecated Ignored: OneSay chooses the Agent on the server before the join; use the authenticated source's agent option. */
  readonly deployment?: string | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly idempotencyKey?: string | undefined;
}

/** Non-secret metadata captured from the most recent OneSay pre-join admission. */
export type OneSayTokenSourceAdmission = Readonly<{
  mode: "guest" | "authenticated" | "device";
  roomId: string | null;
  connectionId: string | null;
  participantId: string | null;
  appSessionId: string | null;
  agentCallLinkId: string | null;
  publicationId: string | null;
  expiresAt: string | null;
  consent: GuestVisitorContentConsent | null;
  hasRejoinSecret: boolean;
}>;

export interface OneSayGuestTokenSourceOptions {
  readonly mode: "guest";
  readonly baseUrl: string;
  readonly joinSecret: string;
  readonly displayName: string;
  readonly rejoinSecret?: string | undefined;
  readonly visitorContentConsent?: VisitorContentConsentDecisionInput | undefined;
  readonly protocolDigest?: string | undefined;
  readonly idempotencyKey?: string | undefined;
  readonly timeoutMs?: number | undefined;
  readonly fetch?: FetchTransport | undefined;
}

/** createRTCConnection's agent member: Control starts the Room's covered realtime Agent in the same admission. */
export type OneSayRTCConnectionAgentOptions = Readonly<{ mode: "realtime" }>;

export interface OneSayAuthenticatedTokenSourceOptions {
  readonly mode: "authenticated";
  readonly roomId: string;
  readonly appSessionId: string;
  readonly control?: BrowserControlClient | undefined;
  readonly environment?: SdkEnvironment | undefined;
  readonly region?: SdkRegion | undefined;
  readonly baseUrl?: string | undefined;
  readonly token?: string | undefined;
  readonly tokenProvider?: TokenProvider | undefined;
  readonly microphoneSourceId?: string | undefined;
  /**
   * Asks Control to start the covered realtime Agent with this connection (createRTCConnection's agent member). It needs
   * microphoneSourceId, a direct user request (it is refused with delegationId) and the user's Consent for the same input.
   */
  readonly agent?: OneSayRTCConnectionAgentOptions | undefined;
  readonly mediaEncryption?: "e2ee" | undefined;
  readonly delegationId?: string | undefined;
  readonly protocolDigest?: string | undefined;
  readonly idempotencyKey?: string | undefined;
  readonly timeoutMs?: number | undefined;
  readonly maxPrepareAttempts?: number | undefined;
  readonly fetch?: FetchTransport | undefined;
}

export interface OneSayDeviceTokenSourceOptions {
  readonly mode: "device";
  readonly baseUrl: string;
  readonly deviceId: string;
  readonly token?: string | undefined;
  readonly tokenProvider?: TokenProvider | undefined;
  /** The Agent profile the call runs. Default `"call"`, the Environment's realtime Agent (the one profile OneSay offers). */
  readonly agentProfile?: string | undefined;
  readonly sourceId?: string | undefined;
  /** Device principals bind contract protocol via capability report and token exchange, never via header. */
  readonly protocolDigest?: never;
  readonly idempotencyKey?: string | undefined;
  readonly timeoutMs?: number | undefined;
  readonly maxPrepareAttempts?: number | undefined;
  readonly fetch?: FetchTransport | undefined;
}

export type OneSayTokenSourceOptions = OneSayGuestTokenSourceOptions | OneSayAuthenticatedTokenSourceOptions | OneSayDeviceTokenSourceOptions;

export interface OneSayTokenSource {
  fetch(requestOptions?: OneSayTokenSourceFetchOptions, force?: boolean): Promise<OneSayTokenSourceResponse>;
  clearSecrets(): void;
  getLastAdmission(): OneSayTokenSourceAdmission | null;
  getRejoinSecret(): string | null;
}

const badInput = (msg: string): OneSayError => new OneSayError("message_invalid", msg, { retryable: false, type: "sdk.token_source_invalid" });
const badResponse = (msg: string, status?: number): OneSayError =>
  new OneSayError("message_invalid", msg, { retryable: false, type: "sdk.response_invalid", ...(status === undefined ? {} : { status }) });
const isLoopback = (h: string): boolean => h === "127.0.0.1" || h === "localhost" || h === "[::1]" || h === "::1";
const optStr = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const isPlatformCred = (v: string): boolean => BROWSER_FORBIDDEN_CREDENTIAL_PREFIXES.some((p) => v.startsWith(p));

function normalizeUrl(raw: unknown, secure: "https:" | "wss:", loopback: "http:" | "ws:", label: string, errFn: (m: string) => OneSayError): string {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 2048) throw errFn(`Invalid ${label}.`);
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw errFn(`Invalid ${label}.`); }
  const ok = u.protocol === secure || (u.protocol === loopback && isLoopback(u.hostname));
  if (!ok || u.username || u.password || u.search || u.hash) throw errFn(`${label} must use ${secure} (or loopback ${loopback}) without credentials, query, or fragment.`);
  if (secure === "wss:") return raw.trim();
  const clean = u.toString().replace(/\/+$/, "");
  return /\/v1$/u.test(u.pathname.replace(/\/+$/, "")) ? clean : `${clean}/v1`;
}

const checkSecret = (v: unknown, label: string, errFn: (m: string) => OneSayError = badInput): string => {
  if (typeof v !== "string" || !SECRET_RE.test(v)) throw errFn(`Invalid ${label}.`);
  return v;
};
const checkText = (v: unknown, label: string): string => {
  if (typeof v !== "string" || v.length < 1 || v.length > 64 || CTRL_RE.test(v) || !v.trim()) throw badInput(`${label} must be 1 to 64 printable characters.`);
  return v;
};
const nextKey = (explicit?: string): string => {
  const key = explicit ?? globalThis.crypto?.randomUUID?.();
  if (!isValidHTTPIdempotencyKey(key)) throw badInput("A valid idempotencyKey is required.");
  return key;
};

function parseConsent(state: unknown, epoch: unknown): GuestVisitorContentConsent | null {
  if (typeof state !== "string" || !CONSENT_STATES.has(state as VisitorContentConsentState)) return null;
  const num = typeof epoch === "number" ? epoch : typeof epoch === "string" && /^[1-9][0-9]{0,14}$/.test(epoch) ? Number(epoch) : NaN;
  return Number.isSafeInteger(num) && num >= 1 ? Object.freeze({ state: state as VisitorContentConsentState, epoch: num }) : null;
}

function readConsentFromJwt(token: string): GuestVisitorContentConsent | null {
  const parts = token.split(".");
  if (parts.length !== 3 || typeof globalThis.atob !== "function") return null;
  try {
    const normalized = parts[1].replaceAll("-", "+").replaceAll("_", "/");
    const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
    const binary = globalThis.atob(normalized + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const claims = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as { attributes?: Readonly<Record<string, string>> };
    return claims?.attributes ? parseConsent(claims.attributes[CONSENT_ATTR_STATE], claims.attributes[CONSENT_ATTR_EPOCH]) : null;
  } catch {
    return null;
  }
}

function combineSignals(...signals: Array<AbortSignal | undefined>): { signal: AbortSignal; dispose: () => void } {
  const controller = new AbortController();
  const active = signals.filter((s): s is AbortSignal => s !== undefined);
  const onAbort = () => controller.abort();
  for (const s of active) {
    if (s.aborted) { controller.abort(); return { signal: controller.signal, dispose: () => {} }; }
    s.addEventListener("abort", onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    dispose: () => { for (const s of active) s.removeEventListener("abort", onAbort); },
  };
}

function sleepAbortable(ms: number, signal: AbortSignal, isCleared: () => boolean): Promise<void> {
  if (isCleared()) return Promise.reject(badInput("TokenSource secrets have been cleared."));
  if (signal.aborted) return Promise.reject(new OneSayError("client_network_unavailable", "Token fetch was cancelled.", { retryable: false, type: "sdk.request_aborted" }));
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => { signal.removeEventListener("abort", onAbort); resolve(); }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(isCleared() ? badInput("TokenSource secrets have been cleared.") : new OneSayError("client_network_unavailable", "Token fetch was cancelled.", { retryable: false, type: "sdk.request_aborted" }));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

interface BrowserControlInternals {
  readonly auth: BrowserAuthConfig;
  readonly fetch?: FetchTransport | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly region?: SdkRegion | undefined;
  readonly declaration: { readonly protocol: ContractProtocolVersion; readonly registryDigest: string } | null;
}

function extractBrowserControlInternals(value: unknown): BrowserControlInternals | null {
  if (!value || typeof value !== "object" || value instanceof ServerControlClient) return null;
  const rec = value as Record<string, unknown>;
  const auth = rec.auth as Record<string, unknown> | undefined;
  const hasBrowserAuth = Boolean(auth) && typeof auth === "object" && typeof auth.tokenProvider === "function" && !("apiKey" in auth);
  if (!hasBrowserAuth) return null;
  if (!(value instanceof BrowserControlClient)) {
    // Structural check for cross-bundle BrowserControlClient copies (survives minification without constructor.name).
    if (typeof rec.request !== "function" || !("options" in rec) || !("declaration" in rec)) return null;
  }
  const opts = (rec.options && typeof rec.options === "object" ? rec.options : {}) as Record<string, unknown>;
  const decl = rec.declaration && typeof rec.declaration === "object" ? (rec.declaration as BrowserControlInternals["declaration"]) : null;
  if (rec.region !== undefined && typeof rec.region !== "string") return null;
  return {
    auth: auth as unknown as BrowserAuthConfig,
    fetch: typeof opts.fetch === "function" ? (opts.fetch as FetchTransport) : undefined,
    signal: opts.signal instanceof AbortSignal ? opts.signal : undefined,
    region: rec.region as SdkRegion | undefined,
    declaration: decl,
  };
}

async function postBounded(input: {
  operationId: string; url: string; body: Record<string, unknown>; headers: Record<string, string>;
  timeoutMs: number; signal: AbortSignal; isCleared: () => boolean; fetch?: FetchTransport | undefined;
}): Promise<{ status: number; payload: unknown }> {
  const controller = new AbortController();
  let timedOut = false;
  const onParent = () => controller.abort();
  input.signal.addEventListener("abort", onParent, { once: true });
  if (input.signal.aborted) controller.abort();
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, input.timeoutMs);
  try {
    return (await executeControlRequest(
      {
        operationId: input.operationId, url: input.url, method: "POST",
        headers: { accept: "application/json", "content-type": "application/json", ...input.headers },
        body: JSON.stringify(input.body), requiredGrants: [],
      } as unknown as ControlRequestPlan,
      {
        fetch: input.fetch, signal: controller.signal, maxResponseBytes: MAX_WIRE_BYTES,
        decodeSuccessBody: (wire, status) => ({ status, payload: parseStrictWireJSON(wire, JSON_LIMITS) }),
      },
    )) as { status: number; payload: unknown };
  } catch (err) {
    if (input.isCleared()) throw badInput("TokenSource secrets have been cleared.");
    if (input.signal.aborted) throw new OneSayError("client_network_unavailable", "Token request was cancelled.", { retryable: false, type: "sdk.request_aborted" });
    if (timedOut || controller.signal.aborted) throw new OneSayError("client_network_unavailable", "Token request timed out.", { retryable: true, type: "sdk.request_timeout" });
    if (err instanceof OneSayError && err.type === "sdk.response_invalid" && (err.status === 429 || (err.status !== undefined && err.status >= 500))) {
      throw new OneSayError("service_unavailable", "API returned a transient non-JSON error.", { status: err.status, retryable: true });
    }
    if (err instanceof OneSayError) throw err;
    throw oneSayErrorFromEnvelope(err as Parameters<typeof oneSayErrorFromEnvelope>[0], 500);
  } finally {
    if ("authorization" in input.headers) input.headers.authorization = "";
    clearTimeout(timer);
    input.signal.removeEventListener("abort", onParent);
  }
}

function extractMaterial(material: unknown): { serverUrl: string; participantToken: string; expiresAt: string } {
  if (!isPlainObject(material) || material.type !== "livekit.v1" || !validRealtimeTimestamp(material.expires_at)) throw badResponse("Connection material is invalid.");
  const serverUrl = normalizeUrl(material.server_url, "wss:", "ws:", "realtime server_url", badResponse);
  const token = material.access_token;
  // Never validate JWT exp against local wall clock; LiveKit server validates JWT exp authoritatively.
  if (typeof token !== "string" || token.length < 1 || token.length > 8192 || !JWT_RE.test(token)) throw badResponse("Connection material participant token is invalid.");
  const expiresAt = material.expires_at as string;
  material.access_token = "";
  return { serverUrl, participantToken: token, expiresAt };
}

async function withPrepRetry(
  opts: { baseKey: string; maxAttempts: number; allowRetry: boolean; expectedRoomId?: string; signal: AbortSignal; isCleared: () => boolean },
  attemptFn: (attemptKey: string) => Promise<{ status: number; payload: unknown }>,
): Promise<{ status: number; data: Record<string, unknown> }> {
  for (let attempt = 0; ; attempt++) {
    if (opts.isCleared()) throw badInput("TokenSource secrets have been cleared.");
    const attemptKey = attempt === 0 ? opts.baseKey : `${opts.baseKey}:ready-${attempt}`;
    const { status, payload } = await attemptFn(attemptKey);
    if (opts.isCleared()) {
      if (isPlainObject(payload) && isPlainObject(payload.data)) {
        const d = payload.data;
        if (isPlainObject(d.connection_material)) d.connection_material.access_token = "";
        if (isPlainObject(d.connection) && isPlainObject(d.connection.connection_material)) d.connection.connection_material.access_token = "";
      }
      throw badInput("TokenSource secrets have been cleared.");
    }
    if (!isPlainObject(payload) || !isPlainObject(payload.data)) throw badResponse("RTC admission response is invalid.", status);
    const data = payload.data;
    if (status === 202) {
      if (data.state !== "preparing" || typeof data.retry_after_ms !== "number" || !Number.isFinite(data.retry_after_ms) || data.retry_after_ms < 1) {
        throw badResponse("RTC preparation response is invalid.", 202);
      }
      if (typeof data.room_id !== "string" || !ROOM_ID_RE.test(data.room_id)) throw badResponse("RTC preparation response is missing a valid room_id.", 202);
      if (opts.expectedRoomId && data.room_id !== opts.expectedRoomId) throw badResponse("RTC preparation targets another Room.", 202);
      if (!opts.allowRetry || attempt >= opts.maxAttempts || `${opts.baseKey}:ready-${attempt + 1}`.length > 255) {
        throw new OneSayError("resource_state_invalid", "The RTC Room is still being prepared; retry with a new idempotency key.", { retryable: true, type: "sdk.rtc_connect" });
      }
      await sleepAbortable(Math.min(data.retry_after_ms, MAX_RETRY_AFTER_MS), opts.signal, opts.isCleared);
      continue;
    }
    return { status, data };
  }
}

/** Creates a stock LiveKit-compatible TokenSource backed by OneSay pre-join admission. */
export function createOneSayTokenSource(options: OneSayTokenSourceOptions): OneSayTokenSource {
  if (!isPlainObject(options) || (options.mode !== "guest" && options.mode !== "authenticated" && options.mode !== "device")) {
    throw badInput("Invalid OneSayTokenSource options.");
  }
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (typeof timeoutMs !== "number" || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMEOUT_MS) throw badInput("timeoutMs must be 1..60000.");
  if (options.idempotencyKey !== undefined && !isValidHTTPIdempotencyKey(options.idempotencyKey)) throw badInput("A valid idempotencyKey is required.");

  const clearController = new AbortController();
  let lastAdmission: OneSayTokenSourceAdmission | null = null;
  let cleared = false;
  const isCleared = (): boolean => cleared;

  if (options.mode === "guest") {
    if ("region" in options && (options as { region?: unknown }).region !== undefined) {
      throw badInput("Guest TokenSource does not accept region; supply baseUrl.");
    }
    if (options.protocolDigest !== undefined && (typeof options.protocolDigest !== "string" || !DIGEST_RE.test(options.protocolDigest))) {
      throw badInput("Invalid protocolDigest.");
    }
    const protocolDigest = options.protocolDigest;
    const apiBase = normalizeUrl(options.baseUrl, "https:", "http:", "API baseUrl", badInput);
    let joinSecret = checkSecret(options.joinSecret, "joinSecret");
    const displayName = checkText(options.displayName, "displayName");
    let rejoinSecret = options.rejoinSecret === undefined ? "" : checkSecret(options.rejoinSecret, "rejoinSecret");
    let consentBody: { decision: "granted" | "denied"; notice_version?: string } | undefined;
    if (options.visitorContentConsent !== undefined) {
      if (!isPlainObject(options.visitorContentConsent)) throw badInput("Invalid visitorContentConsent.");
      if (protocolDigest !== undefined && LEGACY_PROTOCOL_DIGESTS.has(protocolDigest)) {
        throw badInput("Visitor content consent requires a contract protocol digest newer than protocols 1 through 5.");
      }
      const { decision, noticeVersion } = options.visitorContentConsent;
      if (decision !== "granted" && decision !== "denied") throw badInput("visitorContentConsent.decision must be granted or denied.");
      consentBody = noticeVersion === undefined ? { decision } : { decision, notice_version: checkText(noticeVersion, "noticeVersion") };
    }
    let usedInitialKey = false;
    return Object.freeze({
      async fetch(req?: OneSayTokenSourceFetchOptions): Promise<OneSayTokenSourceResponse> {
        if (cleared || !joinSecret) throw badInput("TokenSource secrets have been cleared.");
        const name = req?.participantName ? checkText(req.participantName, "participantName") : displayName;
        const body: Record<string, unknown> = { join_secret: joinSecret, display_name: name };
        if (rejoinSecret) body.rejoin_secret = rejoinSecret;
        else if (consentBody !== undefined) body.visitor_content_consent = consentBody;
        const idempotencyKey = req?.idempotencyKey
          ? nextKey(req.idempotencyKey)
          : !usedInitialKey && options.idempotencyKey !== undefined
            ? (usedInitialKey = true, nextKey(options.idempotencyKey))
            : nextKey();
        const headers: Record<string, string> = { "idempotency-key": idempotencyKey, ...(protocolDigest ? { [CONTRACT_PROTOCOL_HEADER]: protocolDigest } : {}) };
        const combined = combineSignals(clearController.signal, req?.signal);
        try {
          const { payload } = await postBounded({ operationId: "joinAgentCall", url: `${apiBase}/agent-calls/join`, body, headers, timeoutMs, signal: combined.signal, isCleared, fetch: options.fetch });
          if (cleared) {
            if (isPlainObject(payload) && isPlainObject(payload.data)) {
              if (isPlainObject(payload.data.connection_material)) payload.data.connection_material.access_token = "";
              if (typeof payload.data.rejoin_secret === "string") payload.data.rejoin_secret = "";
            }
            throw badInput("TokenSource secrets have been cleared.");
          }
          if (!isPlainObject(payload) || !isPlainObject(payload.data)) throw badResponse("Guest join response is invalid.");
          const d = payload.data;
          const { serverUrl, participantToken, expiresAt } = extractMaterial(d.connection_material);
          if (d.rejoin_secret !== null && d.rejoin_secret !== undefined) {
            rejoinSecret = checkSecret(d.rejoin_secret, "rejoin_secret", badResponse);
          }
          const roomId = optStr(d.room_id);
          const consent = parseConsent(d.content_consent_state, d.content_consent_epoch) ?? readConsentFromJwt(participantToken);
          lastAdmission = Object.freeze({
            mode: "guest", roomId, connectionId: optStr(d.connection_id), participantId: optStr(d.participant_id), appSessionId: optStr(d.app_session_id),
            agentCallLinkId: optStr(d.agent_call_link_id), publicationId: isPlainObject(d.microphone_publication) ? optStr(d.microphone_publication.publication_id) : null,
            expiresAt, consent, hasRejoinSecret: Boolean(rejoinSecret),
          });
          return Object.freeze({ serverUrl, participantToken, participantName: name, ...(roomId ? { roomName: roomId } : {}) });
        } finally {
          combined.dispose();
        }
      },
      clearSecrets() {
        cleared = true; joinSecret = ""; rejoinSecret = "";
        if (!clearController.signal.aborted) clearController.abort();
        if (lastAdmission) lastAdmission = Object.freeze({ ...lastAdmission, hasRejoinSecret: false });
      },
      getLastAdmission() { return lastAdmission; },
      getRejoinSecret() { return rejoinSecret || null; },
    });
  }

  const maxAttempts = options.maxPrepareAttempts ?? 20;
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 0 || maxAttempts > 60) throw badInput("maxPrepareAttempts must be 0..60.");
  if ("apiKey" in options) throw new OneSayError("authentication_required", "TokenSource rejects apiKey.", { retryable: false });
  if (options.token !== undefined && (typeof options.token !== "string" || !options.token.trim())) {
    throw new OneSayError("authentication_required", "token must be a non-empty string.", { retryable: false });
  }
  if (typeof options.token === "string" && isPlatformCred(options.token.trim())) {
    throw new OneSayError("token_invalid", "TokenSource rejects Platform credentials; pass a short-lived token.", { retryable: false });
  }
  let staticToken = options.token ?? "";
  let usedInitialKey = false;

  if (options.mode === "authenticated") {
    if (options.protocolDigest !== undefined && (typeof options.protocolDigest !== "string" || !DIGEST_RE.test(options.protocolDigest))) {
      throw badInput("Invalid protocolDigest.");
    }
    const protocolDigest = options.protocolDigest;
    // Each member is read from the caller's options once, here, then checked, and every request uses these copies, so a later change
    // to the caller's object never reaches a request that was checked differently.
    const { roomId, appSessionId, microphoneSourceId, delegationId, mediaEncryption, environment, region, baseUrl, idempotencyKey: initialIdempotencyKey } = options;
    const agentOption: unknown = options.agent;
    requireID("room", roomId); requireID("appsess", appSessionId);
    if (microphoneSourceId !== undefined) requireID("src", microphoneSourceId);
    if (delegationId !== undefined) requireID("dlg", delegationId);
    if (mediaEncryption !== undefined && mediaEncryption !== "e2ee") throw badInput("mediaEncryption must be e2ee.");
    // createRTCConnection's agent member (public.yaml RtcConnectionCreateInput): the closed object { mode: "realtime" }, sent only with
    // microphone_source_id (the schema's if/then) and only on a direct user request, because the agent Consent's actor is the user
    // with no Delegation (consent-protocol.ts isAllowedAgentConsentActor). Each refusal happens here, before any network call.
    let agent: OneSayRTCConnectionAgentOptions | null = null;
    if (agentOption !== undefined) {
      if (!isPlainObject(agentOption) || Object.keys(agentOption).length !== 1 || agentOption.mode !== "realtime") throw badInput('agent must be { mode: "realtime" }.');
      if (microphoneSourceId === undefined) throw badInput("agent requires microphoneSourceId.");
      if (delegationId !== undefined) throw badInput("agent is only supported for direct user requests, never with delegationId.");
      agent = Object.freeze({ mode: "realtime" });
    }
    const controlInternals = options.control === undefined ? null : extractBrowserControlInternals(options.control);
    if (options.control !== undefined && !controlInternals) throw badInput("control must be a BrowserControlClient.");
    const explicitApiBase = baseUrl !== undefined ? normalizeUrl(baseUrl, "https:", "http:", "API baseUrl", badInput) : null;
    if ((region !== undefined || controlInternals?.region !== undefined) && explicitApiBase !== null) {
      throw badInput("Cannot combine region with an explicit baseUrl.");
    }
    if (region !== undefined && controlInternals?.region !== undefined && region !== controlInternals.region) {
      throw badInput("TokenSource region conflicts with control client region.");
    }
    const effectiveRegion = region ?? controlInternals?.region;
    let regionApiBase: string | null = null;
    if (effectiveRegion !== undefined) {
      try {
        regionApiBase = resolveSdkRegionEndpoints(resolveSdkEnvironment(environment), effectiveRegion).controlApi;
      } catch (error) {
        throw badInput(error instanceof OneSayError ? error.message : "Unknown OneSay region for the selected environment.");
      }
    }
    if (!controlInternals && !explicitApiBase && !regionApiBase) throw badInput("Invalid API baseUrl.");
    const provider: TokenProvider | null = controlInternals ? null : options.tokenProvider ?? (options.token !== undefined ? async () => staticToken : null);
    if (!controlInternals && !provider) throw new OneSayError("authentication_required", "Provide control, tokenProvider, or token.", { retryable: false });
    const fetchTransport = options.fetch ?? controlInternals?.fetch;
    return Object.freeze({
      async fetch(req?: OneSayTokenSourceFetchOptions): Promise<OneSayTokenSourceResponse> {
        if (cleared) throw badInput("TokenSource secrets have been cleared.");
        let rawKey: string | undefined;
        if (delegationId !== undefined) {
          rawKey = req?.idempotencyKey ?? initialIdempotencyKey;
          if (rawKey === undefined) throw badInput("A delegated RTC admission requires its original Consent-bound idempotencyKey.");
        } else if (req?.idempotencyKey !== undefined) {
          rawKey = req.idempotencyKey;
        } else if (!usedInitialKey && initialIdempotencyKey !== undefined) {
          usedInitialKey = true;
          rawKey = initialIdempotencyKey;
        }
        const body: Record<string, unknown> = {
          room_id: roomId, app_session_id: appSessionId,
          ...(mediaEncryption ? { media_encryption: mediaEncryption } : {}),
          ...(microphoneSourceId ? { microphone_source_id: microphoneSourceId } : {}),
          ...(agent ? { agent: { mode: agent.mode } } : {}),
        };
        const combined = combineSignals(clearController.signal, controlInternals?.signal, req?.signal);
        try {
          const { status, data: d } = await withPrepRetry(
            { baseKey: nextKey(rawKey), maxAttempts, allowRetry: delegationId === undefined, expectedRoomId: roomId, signal: combined.signal, isCleared },
            async (attemptKey) => {
              let url: string;
              let headers: Record<string, string>;
              if (controlInternals) {
                const plan = await buildBrowserControlRequest({
                  operationId: "createRTCConnection", idempotencyKey: attemptKey, body,
                  ...(environment !== undefined ? { environment } : {}),
                  ...(effectiveRegion !== undefined ? { region: effectiveRegion } : {}),
                  ...(delegationId !== undefined ? { delegationId } : {}),
                  ...(controlInternals.declaration && !protocolDigest ? { contractProtocol: controlInternals.declaration.protocol } : {}),
                }, controlInternals.auth);
                if (cleared) throw badInput("TokenSource secrets have been cleared.");
                url = explicitApiBase ? `${explicitApiBase}/rtc/connections` : plan.url;
                headers = { ...plan.headers, ...(protocolDigest ? { [CONTRACT_PROTOCOL_HEADER]: protocolDigest } : {}) };
              } else {
                let bearer = await resolveBrowserToken({ tokenProvider: provider! });
                if (cleared) { bearer = ""; throw badInput("TokenSource secrets have been cleared."); }
                url = `${explicitApiBase ?? regionApiBase}/rtc/connections`;
                headers = {
                  authorization: `Bearer ${bearer}`, "idempotency-key": attemptKey,
                  ...(delegationId ? { [DELEGATION_EXECUTION_SELECTION.rest.header]: delegationId } : {}),
                  ...(protocolDigest ? { [CONTRACT_PROTOCOL_HEADER]: protocolDigest } : {}),
                };
                bearer = "";
              }
              return postBounded({ operationId: "createRTCConnection", url, body, headers, timeoutMs, signal: combined.signal, isCleared, fetch: fetchTransport });
            },
          );
          if (
            d.room_id !== roomId ||
            d.app_session_id !== appSessionId ||
            (d.state !== "prepared" && d.state !== "active") ||
            d.revoked_at !== null
          ) {
            if (isPlainObject(d.connection_material)) d.connection_material.access_token = "";
            throw badResponse("RTC admission does not match the requested active scope.", status);
          }
          const { serverUrl, participantToken, expiresAt } = extractMaterial(d.connection_material);
          lastAdmission = Object.freeze({
            mode: "authenticated", roomId, connectionId: optStr(d.connection_id), participantId: optStr(d.participant_id),
            appSessionId, agentCallLinkId: null,
            publicationId: isPlainObject(d.microphone_publication) ? optStr(d.microphone_publication.publication_id) : null,
            expiresAt, consent: null, hasRejoinSecret: false,
          });
          return Object.freeze({ serverUrl, participantToken, roomName: roomId, ...(req?.participantName ? { participantName: req.participantName } : {}) });
        } finally {
          combined.dispose();
        }
      },
      clearSecrets() { cleared = true; staticToken = ""; if (!clearController.signal.aborted) clearController.abort(); },
      getLastAdmission() { return lastAdmission; },
      getRejoinSecret() { return null; },
    });
  }

  // Device mode: POST {apiBase}/devices/{deviceId}/agent-calls (Device principals never send OneSay-Registry-Digest).
  if ("protocolDigest" in options) {
    throw badInput("Device TokenSource does not accept protocolDigest; a Device binds its protocol at token exchange.");
  }
  if ("region" in options && (options as { region?: unknown }).region !== undefined) {
    throw badInput("Device TokenSource does not accept region; supply baseUrl.");
  }
  const apiBase = normalizeUrl(options.baseUrl, "https:", "http:", "API baseUrl", badInput);
  requireID("dev", options.deviceId);
  const agentProfile = options.agentProfile ?? DEFAULT_DEVICE_AGENT_PROFILE;
  if (typeof agentProfile !== "string" || !PROFILE_RE.test(agentProfile)) throw badInput("Invalid agentProfile.");
  if (options.sourceId !== undefined) requireID("src", options.sourceId);
  const provider: TokenProvider | null = options.tokenProvider ?? (options.token !== undefined ? async () => staticToken : null);
  if (!provider) throw new OneSayError("authentication_required", "Device TokenSource requires token or tokenProvider.", { retryable: false });
  return Object.freeze({
    async fetch(req?: OneSayTokenSourceFetchOptions): Promise<OneSayTokenSourceResponse> {
      if (cleared) throw badInput("TokenSource secrets have been cleared.");
      let rawKey: string | undefined;
      if (req?.idempotencyKey !== undefined) rawKey = req.idempotencyKey;
      else if (!usedInitialKey && options.idempotencyKey !== undefined) { usedInitialKey = true; rawKey = options.idempotencyKey; }
      const body: Record<string, unknown> = { agent_profile: agentProfile, ...(options.sourceId ? { source_id: options.sourceId } : {}) };
      const combined = combineSignals(clearController.signal, req?.signal);
      try {
        const { data: d } = await withPrepRetry(
          { baseKey: nextKey(rawKey), maxAttempts, allowRetry: true, signal: combined.signal, isCleared },
          async (attemptKey) => {
            let bearer = await resolveBrowserToken({ tokenProvider: provider });
            if (cleared) { bearer = ""; throw badInput("TokenSource secrets have been cleared."); }
            const headers: Record<string, string> = { authorization: `Bearer ${bearer}`, "idempotency-key": attemptKey };
            bearer = "";
            return postBounded({
              operationId: "startDeviceAgentCall", url: `${apiBase}/devices/${encodeURIComponent(options.deviceId)}/agent-calls`,
              body, headers, timeoutMs, signal: combined.signal, isCleared, fetch: options.fetch,
            });
          },
        );
        const conn = isPlainObject(d.connection) ? d.connection : d;
        const { serverUrl, participantToken, expiresAt } = extractMaterial(conn.connection_material);
        const roomId = optStr(d.room_id) ?? optStr(conn.room_id);
        lastAdmission = Object.freeze({
          mode: "device", roomId, connectionId: optStr(conn.connection_id), participantId: optStr(conn.participant_id),
          appSessionId: optStr(d.app_session_id) ?? optStr(conn.app_session_id), agentCallLinkId: null,
          publicationId: isPlainObject(d.publication) ? optStr(d.publication.publication_id) : null,
          expiresAt, consent: null, hasRejoinSecret: false,
        });
        return Object.freeze({ serverUrl, participantToken, ...(roomId ? { roomName: roomId } : {}), ...(req?.participantName ? { participantName: req.participantName } : {}) });
      } finally {
        combined.dispose();
      }
    },
    clearSecrets() { cleared = true; staticToken = ""; if (!clearController.signal.aborted) clearController.abort(); },
    getLastAdmission() { return lastAdmission; },
    getRejoinSecret() { return null; },
  });
}
