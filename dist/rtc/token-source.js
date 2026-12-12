import { resolveBrowserToken } from "../auth/token-provider.js";
import { BrowserControlClient, executeControlRequest, ServerControlClient } from "../control/client.js";
import { CONTRACT_PROTOCOL_HEADER, CONTRACT_PROTOCOL_IDENTITIES } from "../control/contract-protocol.js";
import { resolveSdkRegionEndpoints } from "../control/region.js";
import { buildBrowserControlRequest, resolveSdkEnvironment } from "../control/request-plan.js";
import { isPlainObject, parseStrictWireJSON } from "../control/strict-json.js";
import { OneSayError, oneSayErrorFromEnvelope } from "../errors/onesay-error.js";
import { DELEGATION_EXECUTION_SELECTION } from "../generated/delegation-execution.js";
import { isValidHTTPIdempotencyKey } from "../generated/http-idempotency.js";
import { BROWSER_FORBIDDEN_CREDENTIAL_PREFIXES } from "../generated/sdk-contract.js";
import { validRealtimeTimestamp } from "../realtime/timestamp.js";
import { requireID } from "./operation.js";
const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;
const DIGEST_RE = /^[a-f0-9]{64}$/;
const JWT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const ROOM_ID_RE = /^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const CTRL_RE = /[\u0000-\u001f\u007f]/;
const PROFILE_RE = /^[a-z][a-z0-9._-]{0,63}$/;
// The Device mode's default Agent profile: call, the Environment's realtime Agent (the one profile OneSay offers).
const DEFAULT_DEVICE_AGENT_PROFILE = "call";
const CONSENT_STATES = new Set(["denied", "granted", "withdrawn"]);
const LEGACY_PROTOCOL_DIGESTS = new Set(Object.entries(CONTRACT_PROTOCOL_IDENTITIES)
    .filter(([v]) => Number(v) <= 5)
    .map(([, d]) => d));
const CONSENT_ATTR_STATE = "onesay.consent.content_delivery";
const CONSENT_ATTR_EPOCH = "onesay.consent.epoch";
const MAX_WIRE_BYTES = 64 * 1024;
const JSON_LIMITS = Object.freeze({ maxBytes: MAX_WIRE_BYTES, tokens: 512, depth: 16 });
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_TIMEOUT_MS = 60_000;
const MAX_RETRY_AFTER_MS = 5_000;
const badInput = (msg) => new OneSayError("message_invalid", msg, { retryable: false, type: "sdk.token_source_invalid" });
const badResponse = (msg, status) => new OneSayError("message_invalid", msg, { retryable: false, type: "sdk.response_invalid", ...(status === undefined ? {} : { status }) });
const isLoopback = (h) => h === "127.0.0.1" || h === "localhost" || h === "[::1]" || h === "::1";
const optStr = (v) => (typeof v === "string" && v.length > 0 ? v : null);
const isPlatformCred = (v) => BROWSER_FORBIDDEN_CREDENTIAL_PREFIXES.some((p) => v.startsWith(p));
function normalizeUrl(raw, secure, loopback, label, errFn) {
    if (typeof raw !== "string" || !raw.trim() || raw.length > 2048)
        throw errFn(`Invalid ${label}.`);
    let u;
    try {
        u = new URL(raw.trim());
    }
    catch {
        throw errFn(`Invalid ${label}.`);
    }
    const ok = u.protocol === secure || (u.protocol === loopback && isLoopback(u.hostname));
    if (!ok || u.username || u.password || u.search || u.hash)
        throw errFn(`${label} must use ${secure} (or loopback ${loopback}) without credentials, query, or fragment.`);
    if (secure === "wss:")
        return raw.trim();
    const clean = u.toString().replace(/\/+$/, "");
    return /\/v1$/u.test(u.pathname.replace(/\/+$/, "")) ? clean : `${clean}/v1`;
}
const checkSecret = (v, label, errFn = badInput) => {
    if (typeof v !== "string" || !SECRET_RE.test(v))
        throw errFn(`Invalid ${label}.`);
    return v;
};
const checkText = (v, label) => {
    if (typeof v !== "string" || v.length < 1 || v.length > 64 || CTRL_RE.test(v) || !v.trim())
        throw badInput(`${label} must be 1 to 64 printable characters.`);
    return v;
};
const nextKey = (explicit) => {
    const key = explicit ?? globalThis.crypto?.randomUUID?.();
    if (!isValidHTTPIdempotencyKey(key))
        throw badInput("A valid idempotencyKey is required.");
    return key;
};
function parseConsent(state, epoch) {
    if (typeof state !== "string" || !CONSENT_STATES.has(state))
        return null;
    const num = typeof epoch === "number" ? epoch : typeof epoch === "string" && /^[1-9][0-9]{0,14}$/.test(epoch) ? Number(epoch) : NaN;
    return Number.isSafeInteger(num) && num >= 1 ? Object.freeze({ state: state, epoch: num }) : null;
}
function readConsentFromJwt(token) {
    const parts = token.split(".");
    if (parts.length !== 3 || typeof globalThis.atob !== "function")
        return null;
    try {
        const normalized = parts[1].replaceAll("-", "+").replaceAll("_", "/");
        const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
        const binary = globalThis.atob(normalized + pad);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++)
            bytes[i] = binary.charCodeAt(i);
        const claims = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
        return claims?.attributes ? parseConsent(claims.attributes[CONSENT_ATTR_STATE], claims.attributes[CONSENT_ATTR_EPOCH]) : null;
    }
    catch {
        return null;
    }
}
function combineSignals(...signals) {
    const controller = new AbortController();
    const active = signals.filter((s) => s !== undefined);
    const onAbort = () => controller.abort();
    for (const s of active) {
        if (s.aborted) {
            controller.abort();
            return { signal: controller.signal, dispose: () => { } };
        }
        s.addEventListener("abort", onAbort, { once: true });
    }
    return {
        signal: controller.signal,
        dispose: () => { for (const s of active)
            s.removeEventListener("abort", onAbort); },
    };
}
function sleepAbortable(ms, signal, isCleared) {
    if (isCleared())
        return Promise.reject(badInput("TokenSource secrets have been cleared."));
    if (signal.aborted)
        return Promise.reject(new OneSayError("client_network_unavailable", "Token fetch was cancelled.", { retryable: false, type: "sdk.request_aborted" }));
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { signal.removeEventListener("abort", onAbort); resolve(); }, ms);
        const onAbort = () => {
            clearTimeout(timer);
            reject(isCleared() ? badInput("TokenSource secrets have been cleared.") : new OneSayError("client_network_unavailable", "Token fetch was cancelled.", { retryable: false, type: "sdk.request_aborted" }));
        };
        signal.addEventListener("abort", onAbort, { once: true });
    });
}
function extractBrowserControlInternals(value) {
    if (!value || typeof value !== "object" || value instanceof ServerControlClient)
        return null;
    const rec = value;
    const auth = rec.auth;
    const hasBrowserAuth = Boolean(auth) && typeof auth === "object" && typeof auth.tokenProvider === "function" && !("apiKey" in auth);
    if (!hasBrowserAuth)
        return null;
    if (!(value instanceof BrowserControlClient)) {
        // Structural check for cross-bundle BrowserControlClient copies (survives minification without constructor.name).
        if (typeof rec.request !== "function" || !("options" in rec) || !("declaration" in rec))
            return null;
    }
    const opts = (rec.options && typeof rec.options === "object" ? rec.options : {});
    const decl = rec.declaration && typeof rec.declaration === "object" ? rec.declaration : null;
    if (rec.region !== undefined && typeof rec.region !== "string")
        return null;
    return {
        auth: auth,
        fetch: typeof opts.fetch === "function" ? opts.fetch : undefined,
        signal: opts.signal instanceof AbortSignal ? opts.signal : undefined,
        region: rec.region,
        declaration: decl,
    };
}
async function postBounded(input) {
    const controller = new AbortController();
    let timedOut = false;
    const onParent = () => controller.abort();
    input.signal.addEventListener("abort", onParent, { once: true });
    if (input.signal.aborted)
        controller.abort();
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, input.timeoutMs);
    try {
        return (await executeControlRequest({
            operationId: input.operationId, url: input.url, method: "POST",
            headers: { accept: "application/json", "content-type": "application/json", ...input.headers },
            body: JSON.stringify(input.body), requiredGrants: [],
        }, {
            fetch: input.fetch, signal: controller.signal, maxResponseBytes: MAX_WIRE_BYTES,
            decodeSuccessBody: (wire, status) => ({ status, payload: parseStrictWireJSON(wire, JSON_LIMITS) }),
        }));
    }
    catch (err) {
        if (input.isCleared())
            throw badInput("TokenSource secrets have been cleared.");
        if (input.signal.aborted)
            throw new OneSayError("client_network_unavailable", "Token request was cancelled.", { retryable: false, type: "sdk.request_aborted" });
        if (timedOut || controller.signal.aborted)
            throw new OneSayError("client_network_unavailable", "Token request timed out.", { retryable: true, type: "sdk.request_timeout" });
        if (err instanceof OneSayError && err.type === "sdk.response_invalid" && (err.status === 429 || (err.status !== undefined && err.status >= 500))) {
            throw new OneSayError("service_unavailable", "API returned a transient non-JSON error.", { status: err.status, retryable: true });
        }
        if (err instanceof OneSayError)
            throw err;
        throw oneSayErrorFromEnvelope(err, 500);
    }
    finally {
        if ("authorization" in input.headers)
            input.headers.authorization = "";
        clearTimeout(timer);
        input.signal.removeEventListener("abort", onParent);
    }
}
function extractMaterial(material) {
    if (!isPlainObject(material) || material.type !== "livekit.v1" || !validRealtimeTimestamp(material.expires_at))
        throw badResponse("Connection material is invalid.");
    const serverUrl = normalizeUrl(material.server_url, "wss:", "ws:", "realtime server_url", badResponse);
    const token = material.access_token;
    // Never validate JWT exp against local wall clock; LiveKit server validates JWT exp authoritatively.
    if (typeof token !== "string" || token.length < 1 || token.length > 8192 || !JWT_RE.test(token))
        throw badResponse("Connection material participant token is invalid.");
    const expiresAt = material.expires_at;
    material.access_token = "";
    return { serverUrl, participantToken: token, expiresAt };
}
async function withPrepRetry(opts, attemptFn) {
    for (let attempt = 0;; attempt++) {
        if (opts.isCleared())
            throw badInput("TokenSource secrets have been cleared.");
        const attemptKey = attempt === 0 ? opts.baseKey : `${opts.baseKey}:ready-${attempt}`;
        const { status, payload } = await attemptFn(attemptKey);
        if (opts.isCleared()) {
            if (isPlainObject(payload) && isPlainObject(payload.data)) {
                const d = payload.data;
                if (isPlainObject(d.connection_material))
                    d.connection_material.access_token = "";
                if (isPlainObject(d.connection) && isPlainObject(d.connection.connection_material))
                    d.connection.connection_material.access_token = "";
            }
            throw badInput("TokenSource secrets have been cleared.");
        }
        if (!isPlainObject(payload) || !isPlainObject(payload.data))
            throw badResponse("RTC admission response is invalid.", status);
        const data = payload.data;
        if (status === 202) {
            if (data.state !== "preparing" || typeof data.retry_after_ms !== "number" || !Number.isFinite(data.retry_after_ms) || data.retry_after_ms < 1) {
                throw badResponse("RTC preparation response is invalid.", 202);
            }
            if (typeof data.room_id !== "string" || !ROOM_ID_RE.test(data.room_id))
                throw badResponse("RTC preparation response is missing a valid room_id.", 202);
            if (opts.expectedRoomId && data.room_id !== opts.expectedRoomId)
                throw badResponse("RTC preparation targets another Room.", 202);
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
export function createOneSayTokenSource(options) {
    if (!isPlainObject(options) || (options.mode !== "guest" && options.mode !== "authenticated" && options.mode !== "device")) {
        throw badInput("Invalid OneSayTokenSource options.");
    }
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    if (typeof timeoutMs !== "number" || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMEOUT_MS)
        throw badInput("timeoutMs must be 1..60000.");
    if (options.idempotencyKey !== undefined && !isValidHTTPIdempotencyKey(options.idempotencyKey))
        throw badInput("A valid idempotencyKey is required.");
    const clearController = new AbortController();
    let lastAdmission = null;
    let cleared = false;
    const isCleared = () => cleared;
    if (options.mode === "guest") {
        if ("region" in options && options.region !== undefined) {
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
        let consentBody;
        if (options.visitorContentConsent !== undefined) {
            if (!isPlainObject(options.visitorContentConsent))
                throw badInput("Invalid visitorContentConsent.");
            if (protocolDigest !== undefined && LEGACY_PROTOCOL_DIGESTS.has(protocolDigest)) {
                throw badInput("Visitor content consent requires a contract protocol digest newer than protocols 1 through 5.");
            }
            const { decision, noticeVersion } = options.visitorContentConsent;
            if (decision !== "granted" && decision !== "denied")
                throw badInput("visitorContentConsent.decision must be granted or denied.");
            consentBody = noticeVersion === undefined ? { decision } : { decision, notice_version: checkText(noticeVersion, "noticeVersion") };
        }
        let usedInitialKey = false;
        return Object.freeze({
            async fetch(req) {
                if (cleared || !joinSecret)
                    throw badInput("TokenSource secrets have been cleared.");
                const name = req?.participantName ? checkText(req.participantName, "participantName") : displayName;
                const body = { join_secret: joinSecret, display_name: name };
                if (rejoinSecret)
                    body.rejoin_secret = rejoinSecret;
                else if (consentBody !== undefined)
                    body.visitor_content_consent = consentBody;
                const idempotencyKey = req?.idempotencyKey
                    ? nextKey(req.idempotencyKey)
                    : !usedInitialKey && options.idempotencyKey !== undefined
                        ? (usedInitialKey = true, nextKey(options.idempotencyKey))
                        : nextKey();
                const headers = { "idempotency-key": idempotencyKey, ...(protocolDigest ? { [CONTRACT_PROTOCOL_HEADER]: protocolDigest } : {}) };
                const combined = combineSignals(clearController.signal, req?.signal);
                try {
                    const { payload } = await postBounded({ operationId: "joinAgentCall", url: `${apiBase}/agent-calls/join`, body, headers, timeoutMs, signal: combined.signal, isCleared, fetch: options.fetch });
                    if (cleared) {
                        if (isPlainObject(payload) && isPlainObject(payload.data)) {
                            if (isPlainObject(payload.data.connection_material))
                                payload.data.connection_material.access_token = "";
                            if (typeof payload.data.rejoin_secret === "string")
                                payload.data.rejoin_secret = "";
                        }
                        throw badInput("TokenSource secrets have been cleared.");
                    }
                    if (!isPlainObject(payload) || !isPlainObject(payload.data))
                        throw badResponse("Guest join response is invalid.");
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
                }
                finally {
                    combined.dispose();
                }
            },
            clearSecrets() {
                cleared = true;
                joinSecret = "";
                rejoinSecret = "";
                if (!clearController.signal.aborted)
                    clearController.abort();
                if (lastAdmission)
                    lastAdmission = Object.freeze({ ...lastAdmission, hasRejoinSecret: false });
            },
            getLastAdmission() { return lastAdmission; },
            getRejoinSecret() { return rejoinSecret || null; },
        });
    }
    const maxAttempts = options.maxPrepareAttempts ?? 20;
    if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 0 || maxAttempts > 60)
        throw badInput("maxPrepareAttempts must be 0..60.");
    if ("apiKey" in options)
        throw new OneSayError("authentication_required", "TokenSource rejects apiKey.", { retryable: false });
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
        const agentOption = options.agent;
        requireID("room", roomId);
        requireID("appsess", appSessionId);
        if (microphoneSourceId !== undefined)
            requireID("src", microphoneSourceId);
        if (delegationId !== undefined)
            requireID("dlg", delegationId);
        if (mediaEncryption !== undefined && mediaEncryption !== "e2ee")
            throw badInput("mediaEncryption must be e2ee.");
        // createRTCConnection's agent member (public.yaml RtcConnectionCreateInput): the closed object { mode: "realtime" }, sent only with
        // microphone_source_id (the schema's if/then) and only on a direct user request, because the agent Consent's actor is the user
        // with no Delegation (consent-protocol.ts isAllowedAgentConsentActor). Each refusal happens here, before any network call.
        let agent = null;
        if (agentOption !== undefined) {
            if (!isPlainObject(agentOption) || Object.keys(agentOption).length !== 1 || agentOption.mode !== "realtime")
                throw badInput('agent must be { mode: "realtime" }.');
            if (microphoneSourceId === undefined)
                throw badInput("agent requires microphoneSourceId.");
            if (delegationId !== undefined)
                throw badInput("agent is only supported for direct user requests, never with delegationId.");
            agent = Object.freeze({ mode: "realtime" });
        }
        const controlInternals = options.control === undefined ? null : extractBrowserControlInternals(options.control);
        if (options.control !== undefined && !controlInternals)
            throw badInput("control must be a BrowserControlClient.");
        const explicitApiBase = baseUrl !== undefined ? normalizeUrl(baseUrl, "https:", "http:", "API baseUrl", badInput) : null;
        if ((region !== undefined || controlInternals?.region !== undefined) && explicitApiBase !== null) {
            throw badInput("Cannot combine region with an explicit baseUrl.");
        }
        if (region !== undefined && controlInternals?.region !== undefined && region !== controlInternals.region) {
            throw badInput("TokenSource region conflicts with control client region.");
        }
        const effectiveRegion = region ?? controlInternals?.region;
        let regionApiBase = null;
        if (effectiveRegion !== undefined) {
            try {
                regionApiBase = resolveSdkRegionEndpoints(resolveSdkEnvironment(environment), effectiveRegion).controlApi;
            }
            catch (error) {
                throw badInput(error instanceof OneSayError ? error.message : "Unknown OneSay region for the selected environment.");
            }
        }
        if (!controlInternals && !explicitApiBase && !regionApiBase)
            throw badInput("Invalid API baseUrl.");
        const provider = controlInternals ? null : options.tokenProvider ?? (options.token !== undefined ? async () => staticToken : null);
        if (!controlInternals && !provider)
            throw new OneSayError("authentication_required", "Provide control, tokenProvider, or token.", { retryable: false });
        const fetchTransport = options.fetch ?? controlInternals?.fetch;
        return Object.freeze({
            async fetch(req) {
                if (cleared)
                    throw badInput("TokenSource secrets have been cleared.");
                let rawKey;
                if (delegationId !== undefined) {
                    rawKey = req?.idempotencyKey ?? initialIdempotencyKey;
                    if (rawKey === undefined)
                        throw badInput("A delegated RTC admission requires its original Consent-bound idempotencyKey.");
                }
                else if (req?.idempotencyKey !== undefined) {
                    rawKey = req.idempotencyKey;
                }
                else if (!usedInitialKey && initialIdempotencyKey !== undefined) {
                    usedInitialKey = true;
                    rawKey = initialIdempotencyKey;
                }
                const body = {
                    room_id: roomId, app_session_id: appSessionId,
                    ...(mediaEncryption ? { media_encryption: mediaEncryption } : {}),
                    ...(microphoneSourceId ? { microphone_source_id: microphoneSourceId } : {}),
                    ...(agent ? { agent: { mode: agent.mode } } : {}),
                };
                const combined = combineSignals(clearController.signal, controlInternals?.signal, req?.signal);
                try {
                    const { status, data: d } = await withPrepRetry({ baseKey: nextKey(rawKey), maxAttempts, allowRetry: delegationId === undefined, expectedRoomId: roomId, signal: combined.signal, isCleared }, async (attemptKey) => {
                        let url;
                        let headers;
                        if (controlInternals) {
                            const plan = await buildBrowserControlRequest({
                                operationId: "createRTCConnection", idempotencyKey: attemptKey, body,
                                ...(environment !== undefined ? { environment } : {}),
                                ...(effectiveRegion !== undefined ? { region: effectiveRegion } : {}),
                                ...(delegationId !== undefined ? { delegationId } : {}),
                                ...(controlInternals.declaration && !protocolDigest ? { contractProtocol: controlInternals.declaration.protocol } : {}),
                            }, controlInternals.auth);
                            if (cleared)
                                throw badInput("TokenSource secrets have been cleared.");
                            url = explicitApiBase ? `${explicitApiBase}/rtc/connections` : plan.url;
                            headers = { ...plan.headers, ...(protocolDigest ? { [CONTRACT_PROTOCOL_HEADER]: protocolDigest } : {}) };
                        }
                        else {
                            let bearer = await resolveBrowserToken({ tokenProvider: provider });
                            if (cleared) {
                                bearer = "";
                                throw badInput("TokenSource secrets have been cleared.");
                            }
                            url = `${explicitApiBase ?? regionApiBase}/rtc/connections`;
                            headers = {
                                authorization: `Bearer ${bearer}`, "idempotency-key": attemptKey,
                                ...(delegationId ? { [DELEGATION_EXECUTION_SELECTION.rest.header]: delegationId } : {}),
                                ...(protocolDigest ? { [CONTRACT_PROTOCOL_HEADER]: protocolDigest } : {}),
                            };
                            bearer = "";
                        }
                        return postBounded({ operationId: "createRTCConnection", url, body, headers, timeoutMs, signal: combined.signal, isCleared, fetch: fetchTransport });
                    });
                    if (d.room_id !== roomId ||
                        d.app_session_id !== appSessionId ||
                        (d.state !== "prepared" && d.state !== "active") ||
                        d.revoked_at !== null) {
                        if (isPlainObject(d.connection_material))
                            d.connection_material.access_token = "";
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
                }
                finally {
                    combined.dispose();
                }
            },
            clearSecrets() { cleared = true; staticToken = ""; if (!clearController.signal.aborted)
                clearController.abort(); },
            getLastAdmission() { return lastAdmission; },
            getRejoinSecret() { return null; },
        });
    }
    // Device mode: POST {apiBase}/devices/{deviceId}/agent-calls (Device principals never send OneSay-Registry-Digest).
    if ("protocolDigest" in options) {
        throw badInput("Device TokenSource does not accept protocolDigest; a Device binds its protocol at token exchange.");
    }
    if ("region" in options && options.region !== undefined) {
        throw badInput("Device TokenSource does not accept region; supply baseUrl.");
    }
    const apiBase = normalizeUrl(options.baseUrl, "https:", "http:", "API baseUrl", badInput);
    requireID("dev", options.deviceId);
    const agentProfile = options.agentProfile ?? DEFAULT_DEVICE_AGENT_PROFILE;
    if (typeof agentProfile !== "string" || !PROFILE_RE.test(agentProfile))
        throw badInput("Invalid agentProfile.");
    if (options.sourceId !== undefined)
        requireID("src", options.sourceId);
    const provider = options.tokenProvider ?? (options.token !== undefined ? async () => staticToken : null);
    if (!provider)
        throw new OneSayError("authentication_required", "Device TokenSource requires token or tokenProvider.", { retryable: false });
    return Object.freeze({
        async fetch(req) {
            if (cleared)
                throw badInput("TokenSource secrets have been cleared.");
            let rawKey;
            if (req?.idempotencyKey !== undefined)
                rawKey = req.idempotencyKey;
            else if (!usedInitialKey && options.idempotencyKey !== undefined) {
                usedInitialKey = true;
                rawKey = options.idempotencyKey;
            }
            const body = { agent_profile: agentProfile, ...(options.sourceId ? { source_id: options.sourceId } : {}) };
            const combined = combineSignals(clearController.signal, req?.signal);
            try {
                const { data: d } = await withPrepRetry({ baseKey: nextKey(rawKey), maxAttempts, allowRetry: true, signal: combined.signal, isCleared }, async (attemptKey) => {
                    let bearer = await resolveBrowserToken({ tokenProvider: provider });
                    if (cleared) {
                        bearer = "";
                        throw badInput("TokenSource secrets have been cleared.");
                    }
                    const headers = { authorization: `Bearer ${bearer}`, "idempotency-key": attemptKey };
                    bearer = "";
                    return postBounded({
                        operationId: "startDeviceAgentCall", url: `${apiBase}/devices/${encodeURIComponent(options.deviceId)}/agent-calls`,
                        body, headers, timeoutMs, signal: combined.signal, isCleared, fetch: options.fetch,
                    });
                });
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
            }
            finally {
                combined.dispose();
            }
        },
        clearSecrets() { cleared = true; staticToken = ""; if (!clearController.signal.aborted)
            clearController.abort(); },
        getLastAdmission() { return lastAdmission; },
        getRejoinSecret() { return null; },
    });
}
