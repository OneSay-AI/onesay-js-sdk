import { CONTRACT_PROTOCOL_HEADER, CONTRACT_PROTOCOL_IDENTITIES } from "../control/contract-protocol.js";
import { isPlainObject, parseStrictWireJSON } from "../control/strict-json.js";
import { OneSayError, oneSayErrorFromEnvelope } from "../errors/onesay-error.js";
import { isValidHTTPIdempotencyKey } from "../generated/http-idempotency.js";
import { validRealtimeTimestamp } from "../realtime/timestamp.js";
import * as nativeRoom from "./native-room.js";
import { projectSubscribedAgentState } from "./subscribed-agent-state.js";
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const DIGEST_PATTERN = /^[a-f0-9]{64}$/;
const JWT_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;
const CONSENT_STATES = new Set(["denied", "granted", "withdrawn"]);
const LEGACY_CONTRACT_PROTOCOL_DIGESTS = new Set(Object.entries(CONTRACT_PROTOCOL_IDENTITIES)
    .filter(([version]) => Number(version) <= 5)
    .map(([, digest]) => digest));
const CONSENT_ATTR_STATE = "onesay.consent.content_delivery";
const CONSENT_ATTR_EPOCH = "onesay.consent.epoch";
const AGENT_ATTR_STATE = "lk.agent.state";
const MAX_LISTENERS = 32;
const DEFAULT_HTTP_TIMEOUT_MS = 15_000;
const MAX_HTTP_TIMEOUT_MS = 60_000;
const MAX_WIRE_JSON_BYTES = 64 * 1024;
const STRICT_JSON_LIMITS = Object.freeze({ maxBytes: MAX_WIRE_JSON_BYTES, tokens: 512, depth: 16 });
const DEFAULT_RECONNECT = Object.freeze({
    enabled: true,
    maxAttempts: 12,
    maxWindowMs: 90_000,
    initialDelayMs: 500,
    maxDelayMs: 5_000,
});
function invalid(message) {
    return new OneSayError("message_invalid", message, { retryable: false, type: "sdk.guest_invalid" });
}
function isLoopbackHost(hostname) {
    return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]" || hostname === "::1";
}
function normalizeHttpBaseUrl(raw) {
    if (typeof raw !== "string" || !raw.trim() || raw.length > 2048) {
        throw invalid("Invalid API baseUrl.");
    }
    let parsed;
    try {
        parsed = new URL(raw.trim());
    }
    catch {
        throw invalid("Invalid API baseUrl.");
    }
    const protocolOk = parsed.protocol === "https:" || (parsed.protocol === "http:" && isLoopbackHost(parsed.hostname));
    if (!protocolOk || parsed.username || parsed.password || parsed.search || parsed.hash) {
        throw invalid("API baseUrl must be https (or loopback http) with no credentials, query, or fragment.");
    }
    return parsed.toString().replace(/\/+$/, "");
}
function normalizeRtcServerUrl(raw) {
    if (typeof raw !== "string" || !raw.trim() || raw.length > 2048) {
        throw invalid("Invalid realtime serverUrl.");
    }
    const trimmed = raw.trim();
    let parsed;
    try {
        parsed = new URL(trimmed);
    }
    catch {
        throw invalid("Invalid realtime serverUrl.");
    }
    const protocolOk = parsed.protocol === "wss:" || (parsed.protocol === "ws:" && isLoopbackHost(parsed.hostname));
    if (!protocolOk || parsed.username || parsed.password || parsed.search || parsed.hash) {
        throw invalid("Realtime serverUrl must be wss (or loopback ws) with no credentials, query, or fragment.");
    }
    return trimmed;
}
function validateSecret(value, label) {
    if (typeof value !== "string" || !SECRET_PATTERN.test(value)) {
        throw invalid(`Invalid ${label}.`);
    }
    return value;
}
function validateDisplayName(value) {
    if (typeof value !== "string" || value.length < 1 || value.length > 64 || CONTROL_CHAR_PATTERN.test(value) || !value.trim()) {
        throw invalid("displayName must be 1 to 64 printable characters.");
    }
    return value;
}
function validateProtocolDigest(value) {
    if (value === undefined)
        return undefined;
    if (typeof value !== "string" || !DIGEST_PATTERN.test(value)) {
        throw invalid("protocolDigest must be a 64-character lowercase hexadecimal digest.");
    }
    return value;
}
function rejectLegacyProtocolDigestForConsent(protocolDigest) {
    if (protocolDigest !== undefined && LEGACY_CONTRACT_PROTOCOL_DIGESTS.has(protocolDigest)) {
        throw invalid("Visitor content consent requires a contract protocol digest newer than protocols 1 through 5.");
    }
}
function validateNoticeVersion(value) {
    if (value === undefined)
        return undefined;
    if (typeof value !== "string" || value.length < 1 || value.length > 64 || CONTROL_CHAR_PATTERN.test(value) || !value.trim()) {
        throw invalid("noticeVersion must be 1 to 64 printable characters.");
    }
    return value;
}
function validateVisitorContentConsentInput(value) {
    if (value === undefined)
        return undefined;
    if (!isPlainObject(value))
        throw invalid("Invalid visitorContentConsent option.");
    const input = value;
    if (input.decision !== "granted" && input.decision !== "denied") {
        throw invalid("visitorContentConsent.decision must be granted or denied.");
    }
    const noticeVersion = validateNoticeVersion(input.noticeVersion);
    return noticeVersion === undefined
        ? { decision: input.decision }
        : { decision: input.decision, notice_version: noticeVersion };
}
function validateTimeoutMs(value) {
    const resolved = value === undefined ? DEFAULT_HTTP_TIMEOUT_MS : value;
    if (typeof resolved !== "number" || !Number.isSafeInteger(resolved) || resolved < 1 || resolved > MAX_HTTP_TIMEOUT_MS) {
        throw invalid("timeoutMs must be an integer between 1 and 60000.");
    }
    return resolved;
}
function resolveIdempotencyKey(value) {
    const key = value === undefined ? globalThis.crypto?.randomUUID?.() : value;
    if (!isValidHTTPIdempotencyKey(key)) {
        throw invalid("A valid idempotencyKey is required.");
    }
    return key;
}
function normalizeReconnectOptions(input) {
    if (input === undefined)
        return DEFAULT_RECONNECT;
    if (!isPlainObject(input))
        throw invalid("Invalid reconnect options.");
    const opts = input;
    const enabled = opts.enabled ?? DEFAULT_RECONNECT.enabled;
    const maxAttempts = opts.maxAttempts ?? DEFAULT_RECONNECT.maxAttempts;
    const maxWindowMs = opts.maxWindowMs ?? DEFAULT_RECONNECT.maxWindowMs;
    const initialDelayMs = opts.initialDelayMs ?? DEFAULT_RECONNECT.initialDelayMs;
    const maxDelayMs = opts.maxDelayMs ?? DEFAULT_RECONNECT.maxDelayMs;
    if (typeof enabled !== "boolean")
        throw invalid("reconnect.enabled must be a boolean.");
    if (typeof maxAttempts !== "number" || !Number.isSafeInteger(maxAttempts) || maxAttempts < 0 || maxAttempts > 100) {
        throw invalid("reconnect.maxAttempts must be an integer between 0 and 100.");
    }
    if (typeof maxWindowMs !== "number" || !Number.isSafeInteger(maxWindowMs) || maxWindowMs < 1 || maxWindowMs > 600_000) {
        throw invalid("reconnect.maxWindowMs must be an integer between 1 and 600000.");
    }
    if (typeof initialDelayMs !== "number" || !Number.isSafeInteger(initialDelayMs) || initialDelayMs < 1 || initialDelayMs > 60_000) {
        throw invalid("reconnect.initialDelayMs must be an integer between 1 and 60000.");
    }
    if (typeof maxDelayMs !== "number" || !Number.isSafeInteger(maxDelayMs) || maxDelayMs < initialDelayMs || maxDelayMs > 60_000) {
        throw invalid("reconnect.maxDelayMs must be an integer between initialDelayMs and 60000.");
    }
    return Object.freeze({ enabled, maxAttempts, maxWindowMs, initialDelayMs, maxDelayMs });
}
function validateParticipantToken(raw) {
    if (typeof raw !== "string" || raw.length < 1 || raw.length > 8192 || !JWT_PATTERN.test(raw)) {
        throw invalid("Invalid participant token.");
    }
    return raw;
}
function decodeBase64UrlToUtf8(segment) {
    try {
        const normalized = segment.replaceAll("-", "+").replaceAll("_", "/");
        const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
        if (typeof globalThis.atob === "function") {
            const binary = globalThis.atob(normalized + pad);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++)
                bytes[i] = binary.charCodeAt(i);
            return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        }
        return null;
    }
    catch {
        return null;
    }
}
function parseConsentPair(rawState, rawEpoch) {
    if (typeof rawState !== "string" || !CONSENT_STATES.has(rawState))
        return null;
    let epoch;
    if (typeof rawEpoch === "number" && Number.isSafeInteger(rawEpoch) && rawEpoch >= 1) {
        epoch = rawEpoch;
    }
    else if (typeof rawEpoch === "string" && /^[1-9][0-9]{0,14}$/.test(rawEpoch)) {
        epoch = Number(rawEpoch);
    }
    else {
        return null;
    }
    return Object.freeze({ state: rawState, epoch });
}
function readConsentFromAttributes(attributes) {
    if (!attributes || typeof attributes !== "object")
        return null;
    return parseConsentPair(attributes[CONSENT_ATTR_STATE], attributes[CONSENT_ATTR_EPOCH]);
}
function readConsentFromJwt(token) {
    const parts = token.split(".");
    if (parts.length !== 3)
        return null;
    const decoded = decodeBase64UrlToUtf8(parts[1]);
    if (!decoded)
        return null;
    try {
        const claims = JSON.parse(decoded);
        return readConsentFromAttributes(claims?.attributes);
    }
    catch {
        return null;
    }
}
function optionalString(value) {
    return typeof value === "string" && value.length > 0 ? value : null;
}
function normalizeTokenResult(raw) {
    if (!isPlainObject(raw)) {
        throw invalid("Token provider must return an object.");
    }
    const obj = raw;
    const rawServerUrl = obj.serverUrl ?? obj.server_url ?? obj.livekitUrl ?? obj.livekit_url;
    const rawToken = obj.participantToken ?? obj.participant_token ?? obj.accessToken ?? obj.access_token;
    const serverUrl = normalizeRtcServerUrl(rawServerUrl);
    const participantToken = validateParticipantToken(rawToken);
    const explicitConsent = parseConsentPair(obj.contentConsentState ?? obj.content_consent_state, obj.contentConsentEpoch ?? obj.content_consent_epoch);
    const consent = explicitConsent ?? readConsentFromJwt(participantToken);
    return {
        serverUrl,
        participantToken,
        roomId: optionalString(obj.roomId ?? obj.room_id),
        connectionId: optionalString(obj.connectionId ?? obj.connection_id),
        participantId: optionalString(obj.participantId ?? obj.participant_id),
        agentCallLinkId: optionalString(obj.agentCallLinkId ?? obj.agent_call_link_id),
        rejoinSecret: null,
        consent,
    };
}
function parseJoinAgentCallResponse(body) {
    if (!isPlainObject(body) || !isPlainObject(body.data)) {
        throw new OneSayError("message_invalid", "Guest join response is invalid.", { retryable: false, type: "sdk.response_invalid" });
    }
    const data = body.data;
    const material = data.connection_material;
    if (!isPlainObject(material) || material.type !== "livekit.v1" || !validRealtimeTimestamp(material.expires_at)) {
        throw new OneSayError("message_invalid", "Guest join connection material is invalid.", { retryable: false, type: "sdk.response_invalid" });
    }
    const serverUrl = normalizeRtcServerUrl(material.server_url);
    const participantToken = validateParticipantToken(material.access_token);
    let rejoinSecret = null;
    if (data.rejoin_secret !== null && data.rejoin_secret !== undefined) {
        rejoinSecret = validateSecret(data.rejoin_secret, "rejoin_secret");
    }
    const explicitConsent = parseConsentPair(data.content_consent_state, data.content_consent_epoch);
    const consent = explicitConsent ?? readConsentFromJwt(participantToken);
    return {
        serverUrl,
        participantToken,
        roomId: optionalString(data.room_id),
        connectionId: optionalString(data.connection_id),
        participantId: optionalString(data.participant_id),
        agentCallLinkId: optionalString(data.agent_call_link_id),
        rejoinSecret,
        consent,
    };
}
function parseVisitorConsentResponse(body) {
    if (!isPlainObject(body) || !isPlainObject(body.data)) {
        throw new OneSayError("message_invalid", "Visitor content consent response is invalid.", { retryable: false, type: "sdk.response_invalid" });
    }
    const d = body.data;
    const epochValid = typeof d.consent_epoch === "number" && Number.isSafeInteger(d.consent_epoch) && d.consent_epoch >= 1;
    const consent = epochValid ? parseConsentPair(d.state, d.consent_epoch) : null;
    if (typeof d.visitor_content_consent_id !== "string" || !d.visitor_content_consent_id ||
        typeof d.room_id !== "string" || !d.room_id ||
        (d.agent_call_link_id !== null && (typeof d.agent_call_link_id !== "string" || !d.agent_call_link_id)) ||
        d.purpose !== "conversation.content_delivery" ||
        consent === null ||
        (d.notice_version !== null && (typeof d.notice_version !== "string" || !d.notice_version)) ||
        (d.granted_at !== null && !validRealtimeTimestamp(d.granted_at)) ||
        (d.withdrawn_at !== null && !validRealtimeTimestamp(d.withdrawn_at)) ||
        !validRealtimeTimestamp(d.updated_at)) {
        throw new OneSayError("message_invalid", "Visitor content consent response is invalid.", { retryable: false, type: "sdk.response_invalid" });
    }
    return Object.freeze({
        visitorContentConsentId: d.visitor_content_consent_id,
        roomId: d.room_id,
        agentCallLinkId: d.agent_call_link_id,
        purpose: "conversation.content_delivery",
        state: consent.state,
        consentEpoch: consent.epoch,
        noticeVersion: d.notice_version,
        grantedAt: d.granted_at,
        withdrawnAt: d.withdrawn_at,
        updatedAt: d.updated_at,
    });
}
async function readBoundedBytes(response, signal) {
    const declared = response.headers.get("content-length");
    if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > MAX_WIRE_JSON_BYTES)) {
        throw new OneSayError("message_invalid", "API response exceeds the configured byte limit.", {
            status: response.status,
            retryable: false,
            type: "sdk.response_too_large",
        });
    }
    if (!response.body) {
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.byteLength > MAX_WIRE_JSON_BYTES) {
            throw new OneSayError("message_invalid", "API response exceeds the configured byte limit.", {
                status: response.status,
                retryable: false,
                type: "sdk.response_too_large",
            });
        }
        return bytes;
    }
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    const onAbort = () => { void reader.cancel("request_aborted").catch(() => { }); };
    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted)
        onAbort();
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (signal?.aborted) {
                throw new OneSayError("client_network_unavailable", "API response reading was cancelled.", {
                    status: response.status,
                    retryable: false,
                    type: "sdk.request_aborted",
                });
            }
            if (done)
                break;
            total += value.byteLength;
            if (total > MAX_WIRE_JSON_BYTES) {
                void reader.cancel("response_too_large").catch(() => { });
                throw new OneSayError("message_invalid", "API response exceeds the configured byte limit.", {
                    status: response.status,
                    retryable: false,
                    type: "sdk.response_too_large",
                });
            }
            chunks.push(value);
        }
    }
    finally {
        signal?.removeEventListener("abort", onAbort);
        reader.releaseLock();
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return merged;
}
async function postGuestJson(input) {
    const fetchTransport = input.fetch ?? globalThis.fetch?.bind(globalThis);
    if (!fetchTransport) {
        throw new OneSayError("client_network_unavailable", "No Fetch transport is available.", { retryable: true });
    }
    const controller = new AbortController();
    let timedOut = false;
    const onParentAbort = () => controller.abort();
    input.signal?.addEventListener("abort", onParentAbort, { once: true });
    if (input.signal?.aborted)
        controller.abort();
    const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, input.timeoutMs);
    const headers = {
        accept: "application/json",
        "content-type": "application/json",
        "idempotency-key": input.idempotencyKey,
    };
    if (input.protocolDigest !== undefined) {
        headers[CONTRACT_PROTOCOL_HEADER] = input.protocolDigest;
    }
    try {
        let response;
        try {
            response = await fetchTransport(input.url, {
                method: "POST",
                cache: "no-store",
                credentials: "omit",
                redirect: "error",
                referrerPolicy: "no-referrer",
                headers,
                body: JSON.stringify(input.body),
                signal: controller.signal,
            });
        }
        catch (cause) {
            if (cause instanceof OneSayError)
                throw cause;
            if (input.signal?.aborted) {
                throw new OneSayError("client_network_unavailable", "Guest request was cancelled.", {
                    retryable: false,
                    type: "sdk.request_aborted",
                });
            }
            if (timedOut || controller.signal.aborted) {
                throw new OneSayError("client_network_unavailable", "Guest request timed out.", {
                    retryable: true,
                    type: "sdk.request_timeout",
                });
            }
            throw new OneSayError("client_network_unavailable", "Guest API request failed before a response was received.", {
                retryable: true,
                type: "sdk.guest_network",
            });
        }
        let bytes;
        try {
            bytes = await readBoundedBytes(response, controller.signal);
        }
        catch (cause) {
            if (input.signal?.aborted) {
                throw new OneSayError("client_network_unavailable", "Guest response reading was cancelled.", {
                    status: response.status,
                    retryable: false,
                    type: "sdk.request_aborted",
                });
            }
            if (timedOut || controller.signal.aborted) {
                throw new OneSayError("client_network_unavailable", "Guest response timed out.", {
                    status: response.status,
                    retryable: true,
                    type: "sdk.request_timeout",
                });
            }
            if (cause instanceof OneSayError)
                throw cause;
            throw new OneSayError("client_network_unavailable", "Guest response stream failed.", {
                status: response.status,
                retryable: true,
                type: "sdk.guest_network",
            });
        }
        if (!response.ok) {
            let decodedError;
            try {
                decodedError = bytes.byteLength > 0 ? JSON.parse(new TextDecoder("utf-8").decode(bytes)) : null;
            }
            catch {
                decodedError = null;
            }
            if (!isPlainObject(decodedError)) {
                if (response.status === 429 || response.status >= 500) {
                    throw new OneSayError("service_unavailable", "Guest API returned a transient non-JSON error.", {
                        status: response.status,
                        retryable: true,
                        type: "sdk.guest_http_transient",
                    });
                }
                throw new OneSayError("message_invalid", "API error response is not canonical.", {
                    status: response.status,
                    retryable: false,
                    type: "sdk.response_invalid",
                });
            }
            throw oneSayErrorFromEnvelope(decodedError, response.status);
        }
        return parseStrictWireJSON(bytes, STRICT_JSON_LIMITS);
    }
    finally {
        clearTimeout(timer);
        input.signal?.removeEventListener("abort", onParentAbort);
    }
}
async function invokeTokenSource(source, context, tokenSourceOptions) {
    try {
        let raw;
        if (typeof source === "function") {
            raw = await source(Object.freeze({ attempt: context.attempt, rejoin: context.rejoin, signal: context.signal }));
        }
        else if (source && typeof source === "object" && typeof source.fetch === "function") {
            raw = await source.fetch(tokenSourceOptions ? { ...tokenSourceOptions } : {}, context.rejoin);
        }
        else {
            throw invalid("tokenSource must be a function or a TokenSource-compatible object.");
        }
        return normalizeTokenResult(raw);
    }
    catch (error) {
        if (error instanceof OneSayError)
            throw error;
        throw new OneSayError("client_network_unavailable", "Guest token provider failed.", {
            retryable: !context.signal.aborted,
            type: "sdk.guest_token_source",
        });
    }
}
const STOCK_GUEST_SDK_SURFACE = Object.freeze({
    RoomEvent: Object.freeze({
        Reconnecting: "reconnecting",
        Reconnected: "reconnected",
        Disconnected: "disconnected",
        TrackSubscribed: "trackSubscribed",
        TrackUnsubscribed: "trackUnsubscribed",
        TrackUnmuted: "trackUnmuted",
        ParticipantDisconnected: "participantDisconnected",
        ParticipantAttributesChanged: "participantAttributesChanged",
    }),
    DisconnectReason: Object.freeze({
        CLIENT_INITIATED: 1,
        DUPLICATE_IDENTITY: 2,
        PARTICIPANT_REMOVED: 4,
        ROOM_DELETED: 5,
        JOIN_FAILURE: 7,
        ROOM_CLOSED: 10,
        USER_REJECTED: 12,
    }),
    ConnectionErrorReason: Object.freeze({
        NotAllowed: 0,
        LeaveRequest: 4,
    }),
});
async function defaultGuestRoomFactory() {
    const room = await nativeRoom.createNativeRoom();
    return { room, sdk: STOCK_GUEST_SDK_SURFACE };
}
function classifyGuestJoinRefusal(error, sdk) {
    const ConnectionErrorCtor = sdk.ConnectionError;
    const isConnError = (typeof ConnectionErrorCtor === "function" && error instanceof ConnectionErrorCtor) ||
        (error instanceof Error && error.name === "ConnectionError");
    const reasons = sdk.ConnectionErrorReason;
    if (!isConnError || !reasons) {
        return undefined;
    }
    const errObj = error;
    const leaves = sdk.DisconnectReason;
    const refused = (code) => new OneSayError(code, code === "room_closed" ? "The RTC Room is closed; the join was refused." : "The RTC join was refused.", { retryable: false, type: "sdk.rtc_connect", status: code === "room_closed" ? 409 : 403 });
    if (errObj.reason === reasons.NotAllowed)
        return refused(errObj.status === 404 ? "room_closed" : "grant_missing");
    if (errObj.reason !== reasons.LeaveRequest)
        return undefined;
    const leave = errObj.context;
    if (leave === leaves.ROOM_DELETED || leave === leaves.ROOM_CLOSED)
        return refused("room_closed");
    if (leave === leaves.JOIN_FAILURE || leave === leaves.PARTICIPANT_REMOVED || leave === leaves.USER_REJECTED)
        return refused("grant_missing");
    return undefined;
}
function cancelledError() {
    return new OneSayError("client_network_unavailable", "Guest connect was cancelled.", {
        retryable: false,
        type: "sdk.rtc_cancelled",
    });
}
function awaitWithAbort(promise, signal, onLateResolve) {
    if (!signal)
        return promise;
    if (signal.aborted) {
        void promise.then((value) => { onLateResolve?.(value); }).catch(() => { });
        return Promise.reject(cancelledError());
    }
    return new Promise((resolvePromise, rejectPromise) => {
        let settled = false;
        const onAbort = () => {
            if (settled)
                return;
            settled = true;
            rejectPromise(cancelledError());
            void promise.then((value) => { onLateResolve?.(value); }).catch(() => { });
        };
        signal.addEventListener("abort", onAbort, { once: true });
        promise.then((value) => {
            signal.removeEventListener("abort", onAbort);
            if (settled)
                return;
            settled = true;
            if (signal.aborted) {
                onLateResolve?.(value);
                rejectPromise(cancelledError());
            }
            else {
                resolvePromise(value);
            }
        }, (error) => {
            signal.removeEventListener("abort", onAbort);
            if (settled)
                return;
            settled = true;
            rejectPromise(signal.aborted ? cancelledError() : error);
        });
    });
}
function isNonRetryableReconnectError(error) {
    if (!(error instanceof OneSayError))
        return false;
    if (error.retryable)
        return false;
    return (error.code === "grant_missing" ||
        error.code === "room_closed" ||
        error.code === "authentication_required" ||
        error.code === "token_invalid" ||
        error.code === "resource_state_invalid" ||
        error.code === "capability_registry_mismatch" ||
        error.code === "message_invalid");
}
function abortableSleep(ms, signal) {
    if (signal.aborted)
        return Promise.resolve(false);
    return new Promise((resolve) => {
        const timer = setTimeout(() => {
            signal.removeEventListener("abort", onAbort);
            resolve(true);
        }, ms);
        const onAbort = () => {
            clearTimeout(timer);
            resolve(false);
        };
        signal.addEventListener("abort", onAbort, { once: true });
    });
}
function detachMediaElement(audio, element) {
    try {
        element.pause?.();
    }
    catch { /* continue cleanup */ }
    try {
        audio.detach?.(element);
    }
    catch { /* continue cleanup */ }
    try {
        element.srcObject = null;
    }
    catch { /* continue cleanup */ }
    try {
        element.remove?.();
    }
    catch { /* continue cleanup */ }
}
/**
 * Grant visitor conversation content delivery consent directly from the guest seat
 * using the link's joinSecret and in-memory rejoinSecret (zero API keys, zero Authorization header).
 */
export async function grantVisitorContentConsent(options) {
    if (!isPlainObject(options))
        throw invalid("Invalid grantVisitorContentConsent options.");
    const baseUrl = normalizeHttpBaseUrl(options.baseUrl);
    const joinSecret = validateSecret(options.joinSecret, "joinSecret");
    const rejoinSecret = validateSecret(options.rejoinSecret, "rejoinSecret");
    const noticeVersion = validateNoticeVersion(options.noticeVersion);
    const protocolDigest = validateProtocolDigest(options.protocolDigest);
    rejectLegacyProtocolDigestForConsent(protocolDigest);
    const timeoutMs = validateTimeoutMs(options.timeoutMs);
    const idempotencyKey = resolveIdempotencyKey(options.idempotencyKey);
    const body = {
        join_secret: joinSecret,
        rejoin_secret: rejoinSecret,
    };
    if (noticeVersion !== undefined)
        body.notice_version = noticeVersion;
    const response = await postGuestJson({
        url: `${baseUrl}/agent-calls/visitor-consent/grant`,
        body,
        idempotencyKey,
        protocolDigest,
        timeoutMs,
        signal: options.signal,
        fetch: options.fetch,
    });
    return parseVisitorConsentResponse(response);
}
/**
 * Immediately withdraw visitor conversation content delivery consent directly from the guest seat
 * using the link's joinSecret and in-memory rejoinSecret (zero API keys, zero Authorization header).
 */
export async function withdrawVisitorContentConsent(options) {
    if (!isPlainObject(options))
        throw invalid("Invalid withdrawVisitorContentConsent options.");
    const baseUrl = normalizeHttpBaseUrl(options.baseUrl);
    const joinSecret = validateSecret(options.joinSecret, "joinSecret");
    const rejoinSecret = validateSecret(options.rejoinSecret, "rejoinSecret");
    const protocolDigest = validateProtocolDigest(options.protocolDigest);
    rejectLegacyProtocolDigestForConsent(protocolDigest);
    const timeoutMs = validateTimeoutMs(options.timeoutMs);
    const idempotencyKey = resolveIdempotencyKey(options.idempotencyKey);
    const response = await postGuestJson({
        url: `${baseUrl}/agent-calls/visitor-consent/withdraw`,
        body: {
            join_secret: joinSecret,
            rejoin_secret: rejoinSecret,
        },
        idempotencyKey,
        protocolDigest,
        timeoutMs,
        signal: options.signal,
        fetch: options.fetch,
    });
    return parseVisitorConsentResponse(response);
}
/** Internal entry point allowing deterministic runtime injection in unit tests. */
export async function connectGuestAgentCallWithRuntime(options, runtimeFactory = defaultGuestRoomFactory) {
    if (!isPlainObject(options))
        throw invalid("Invalid connectGuestAgentCall options.");
    const hasTokenSource = options.tokenSource !== undefined;
    const hasDirectMode = options.baseUrl !== undefined || options.joinSecret !== undefined || options.displayName !== undefined;
    if (hasTokenSource === hasDirectMode) {
        throw invalid("Specify either tokenSource mode or direct joinAgentCall mode (baseUrl, joinSecret, displayName).");
    }
    const reconnectConfig = normalizeReconnectOptions(options.reconnect);
    const timeoutMs = validateTimeoutMs(options.timeoutMs);
    const publishMicrophone = Boolean(options.publishMicrophone);
    const microphoneDeviceId = options.microphoneDeviceId;
    if (microphoneDeviceId !== undefined && (typeof microphoneDeviceId !== "string" || !microphoneDeviceId.trim())) {
        throw invalid("Invalid microphoneDeviceId.");
    }
    if (options.initialAgentAudioMuted !== undefined && typeof options.initialAgentAudioMuted !== "boolean") {
        throw invalid("initialAgentAudioMuted must be a boolean.");
    }
    let directConfig = null;
    let initialJoinConsentBody;
    let initialJoinIdempotencyKey;
    if (!hasTokenSource) {
        const direct = options;
        directConfig = {
            baseUrl: normalizeHttpBaseUrl(direct.baseUrl),
            joinSecret: validateSecret(direct.joinSecret, "joinSecret"),
            displayName: validateDisplayName(direct.displayName),
            rejoinSecret: direct.rejoinSecret === undefined ? "" : validateSecret(direct.rejoinSecret, "rejoinSecret"),
            protocolDigest: validateProtocolDigest(direct.protocolDigest),
        };
        initialJoinConsentBody = validateVisitorContentConsentInput(direct.visitorContentConsent);
        if (initialJoinConsentBody !== undefined) {
            rejectLegacyProtocolDigestForConsent(directConfig.protocolDigest);
        }
        initialJoinIdempotencyKey = resolveIdempotencyKey(direct.idempotencyKey);
    }
    else {
        const src = options.tokenSource;
        if (typeof src !== "function" && !(src && typeof src === "object" && typeof src.fetch === "function")) {
            throw invalid("tokenSource must be a function or a TokenSource-compatible object.");
        }
    }
    if (options.rejoinTokenProvider !== undefined) {
        const rtp = options.rejoinTokenProvider;
        if (typeof rtp !== "function" && !(rtp && typeof rtp === "object" && typeof rtp.fetch === "function")) {
            throw invalid("rejoinTokenProvider must be a function or a TokenSource-compatible object.");
        }
    }
    if (options.signal?.aborted) {
        throw new OneSayError("client_network_unavailable", "Guest connect was cancelled.", {
            retryable: false,
            type: "sdk.rtc_cancelled",
        });
    }
    const callDirectJoin = async (rejoin, signal) => {
        if (!directConfig || !directConfig.joinSecret) {
            throw invalid("Direct guest join credentials are unavailable.");
        }
        const body = {
            join_secret: directConfig.joinSecret,
            display_name: directConfig.displayName,
        };
        if (rejoin) {
            if (!directConfig.rejoinSecret) {
                throw new OneSayError("resource_state_invalid", "Cannot rejoin without a cached rejoin secret.", {
                    retryable: false,
                    type: "sdk.guest_rejoin_unavailable",
                });
            }
            body.rejoin_secret = directConfig.rejoinSecret;
        }
        else {
            if (directConfig.rejoinSecret)
                body.rejoin_secret = directConfig.rejoinSecret;
            if (initialJoinConsentBody !== undefined)
                body.visitor_content_consent = initialJoinConsentBody;
        }
        const raw = await postGuestJson({
            url: `${directConfig.baseUrl}/agent-calls/join`,
            body,
            idempotencyKey: rejoin ? resolveIdempotencyKey(undefined) : initialJoinIdempotencyKey,
            protocolDigest: directConfig.protocolDigest,
            timeoutMs,
            signal,
            fetch: options.fetch,
        });
        const parsed = parseJoinAgentCallResponse(raw);
        if (parsed.rejoinSecret) {
            directConfig.rejoinSecret = parsed.rejoinSecret;
        }
        return parsed;
    };
    const initialAbort = new AbortController();
    const abortInitial = () => initialAbort.abort();
    options.signal?.addEventListener("abort", abortInitial, { once: true });
    let initialPayload;
    try {
        initialPayload = hasTokenSource
            ? await invokeTokenSource(options.tokenSource, { attempt: 0, rejoin: false, signal: initialAbort.signal }, options.tokenSourceOptions)
            : await callDirectJoin(false, initialAbort.signal);
    }
    finally {
        options.signal?.removeEventListener("abort", abortInitial);
    }
    if (options.signal?.aborted) {
        throw cancelledError();
    }
    const { room, sdk } = await awaitWithAbort(runtimeFactory(), options.signal, (lateRuntime) => {
        void lateRuntime.room.disconnect().catch(() => { });
    });
    if (options.signal?.aborted) {
        void room.disconnect().catch(() => { });
        throw cancelledError();
    }
    let state = "connected";
    let closed = false;
    let initialConnectComplete = false;
    let closingPromise = null;
    let intentionalDisconnect = false;
    let inFullReconnectConnect = false;
    let disconnectSeq = 0;
    let reconnectTask = null;
    let reconnectAbort = null;
    let roomId = initialPayload.roomId;
    let connectionId = initialPayload.connectionId;
    let participantId = initialPayload.participantId;
    let agentCallLinkId = initialPayload.agentCallLinkId;
    let agentAudioMuted = Boolean(options.initialAgentAudioMuted);
    let wantedMicEnabled = publishMicrophone;
    let wantedMicDeviceId = microphoneDeviceId;
    let wantedMicMuted = false;
    let hasAuthoritativeConsent = initialPayload.consent !== null;
    let contentConsent = initialPayload.consent ?? Object.freeze({ state: "denied", epoch: 0 });
    let agentState = "unknown";
    const stateListeners = new Set();
    const consentListeners = new Set();
    const agentStateListeners = new Set();
    const attachedRemoteAudio = new Map();
    const safeNotify = (fn, arg) => {
        if (!fn)
            return;
        try {
            fn(arg);
        }
        catch { /* isolate callback errors */ }
    };
    const setState = (next) => {
        if (state === next)
            return;
        state = next;
        safeNotify(options.onStateChanged, next);
        for (const listener of [...stateListeners])
            safeNotify(listener, next);
    };
    const reconcileConsent = (nextConsent, notify) => {
        if (!nextConsent)
            return;
        const shouldAdvance = !hasAuthoritativeConsent ||
            nextConsent.epoch > contentConsent.epoch ||
            (nextConsent.epoch === contentConsent.epoch && nextConsent.state === "withdrawn" && contentConsent.state !== "withdrawn");
        if (!shouldAdvance)
            return;
        hasAuthoritativeConsent = true;
        if (nextConsent.state === contentConsent.state && nextConsent.epoch === contentConsent.epoch)
            return;
        contentConsent = Object.freeze({ state: nextConsent.state, epoch: nextConsent.epoch });
        if (notify) {
            safeNotify(options.onContentConsentChanged, contentConsent);
            for (const listener of [...consentListeners])
                safeNotify(listener, contentConsent);
        }
    };
    const computeAgentState = () => {
        for (const participant of room.remoteParticipants.values()) {
            const projected = projectSubscribedAgentState(participant.attributes?.[AGENT_ATTR_STATE]);
            if (projected !== "unknown")
                return projected;
        }
        return "unknown";
    };
    const refreshAgentState = () => {
        const next = computeAgentState();
        if (next === agentState)
            return;
        agentState = next;
        for (const listener of [...agentStateListeners])
            safeNotify(listener, next);
    };
    let applyingMute = false;
    const applyMuteToRemoteAudio = (audio, attached) => {
        if (applyingMute)
            return;
        applyingMute = true;
        try {
            const elements = new Set();
            if (attached)
                elements.add(attached);
            for (const el of audio.attachedElements ?? [])
                elements.add(el);
            if (agentAudioMuted) {
                for (const el of elements) {
                    try {
                        el.muted = true;
                    }
                    catch { /* isolate element errors */ }
                }
                try {
                    audio.setVolume?.(0);
                }
                catch { /* isolate audio element errors */ }
            }
            else {
                try {
                    audio.setVolume?.(1);
                }
                catch { /* isolate audio element errors */ }
                for (const el of elements) {
                    try {
                        el.muted = false;
                    }
                    catch { /* isolate element errors */ }
                }
            }
        }
        finally {
            applyingMute = false;
        }
    };
    const attachRemoteAudio = (audio) => {
        if (closed || !audio || audio.kind !== "audio")
            return;
        let entry = attachedRemoteAudio.get(audio);
        if (!entry && typeof audio.attach === "function") {
            try {
                const element = audio.attach();
                if (element) {
                    // Guard against silent element.muted resets (e.g. remote re-attachment) via native HTMLMediaElement volumechange.
                    const onVolumeChange = () => {
                        if (applyingMute || closed || !agentAudioMuted)
                            return;
                        if (element.muted === false || element.volume !== 0) {
                            applyMuteToRemoteAudio(audio, element);
                        }
                    };
                    element.addEventListener?.("volumechange", onVolumeChange);
                    entry = {
                        element,
                        cleanup: () => {
                            try {
                                element.removeEventListener?.("volumechange", onVolumeChange);
                            }
                            catch { /* ignore */ }
                        },
                    };
                    attachedRemoteAudio.set(audio, entry);
                }
            }
            catch { /* isolate single failing audio attach */ }
        }
        applyMuteToRemoteAudio(audio, entry?.element);
    };
    const detachRemoteAudio = (audio) => {
        if (!audio)
            return;
        const entry = attachedRemoteAudio.get(audio);
        attachedRemoteAudio.delete(audio);
        if (entry) {
            entry.cleanup();
            detachMediaElement(audio, entry.element);
        }
    };
    const releaseAllRemoteAudio = () => {
        const entries = [...attachedRemoteAudio.entries()];
        attachedRemoteAudio.clear();
        for (const [audio, entry] of entries) {
            entry.cleanup();
            detachMediaElement(audio, entry.element);
        }
    };
    const reconcileAllRemoteAudio = () => {
        for (const participant of room.remoteParticipants.values()) {
            for (const pub of participant.audioTrackPublications?.values() ?? []) {
                const audio = pub.audioTrack ?? pub.track;
                if (audio)
                    attachRemoteAudio(audio);
            }
        }
        for (const [audio, entry] of attachedRemoteAudio.entries()) {
            applyMuteToRemoteAudio(audio, entry.element);
        }
    };
    const applyLocalMicrophoneState = async () => {
        if (!wantedMicEnabled)
            return;
        const captureOpts = wantedMicDeviceId !== undefined ? { deviceId: { exact: wantedMicDeviceId } } : undefined;
        const pub = await room.localParticipant.setMicrophoneEnabled(true, captureOpts, { red: false });
        if (wantedMicMuted) {
            if (pub?.mute) {
                await pub.mute();
            }
            else {
                for (const existing of room.localParticipant.audioTrackPublications?.values() ?? []) {
                    await existing.mute?.();
                }
            }
        }
    };
    const connectRoom = async (url, token, signal) => {
        if (signal?.aborted) {
            void room.disconnect().catch(() => { });
            throw cancelledError();
        }
        const onAbort = () => {
            void room.disconnect().catch(() => { });
        };
        signal?.addEventListener("abort", onAbort, { once: true });
        try {
            await awaitWithAbort(room.connect(url, token), signal, () => {
                void room.disconnect().catch(() => { });
            });
        }
        catch (error) {
            if (signal?.aborted)
                throw cancelledError();
            if (error instanceof OneSayError)
                throw error;
            const refused = classifyGuestJoinRefusal(error, sdk);
            if (refused)
                throw refused;
            throw new OneSayError("client_network_unavailable", "Guest realtime connection failed.", {
                retryable: true,
                type: "sdk.rtc_connect",
            });
        }
        finally {
            signal?.removeEventListener("abort", onAbort);
        }
    };
    const canRunFullReconnect = () => {
        if (!reconnectConfig.enabled || reconnectConfig.maxAttempts < 1)
            return false;
        if (options.rejoinTokenProvider !== undefined)
            return true;
        if (hasTokenSource)
            return true;
        return Boolean(directConfig && directConfig.joinSecret && directConfig.rejoinSecret);
    };
    const fetchReconnectToken = async (attempt, signal) => {
        if (options.rejoinTokenProvider !== undefined) {
            return invokeTokenSource(options.rejoinTokenProvider, { attempt, rejoin: true, signal }, options.tokenSourceOptions);
        }
        if (hasTokenSource) {
            return invokeTokenSource(options.tokenSource, { attempt, rejoin: true, signal }, options.tokenSourceOptions);
        }
        return callDirectJoin(true, signal);
    };
    const clearSecrets = () => {
        if (directConfig) {
            directConfig.joinSecret = "";
            directConfig.rejoinSecret = "";
        }
    };
    const abortReconnect = () => {
        reconnectAbort?.abort();
        reconnectAbort = null;
        reconnectTask = null;
    };
    const terminate = (reason) => {
        if (closed)
            return;
        closed = true;
        abortReconnect();
        detachListeners();
        releaseAllRemoteAudio();
        clearSecrets();
        setState("disconnected");
        stateListeners.clear();
        consentListeners.clear();
        agentStateListeners.clear();
        safeNotify(options.onDisconnected, reason);
    };
    const runFullReconnectLoop = async () => {
        const controller = new AbortController();
        reconnectAbort = controller;
        const onParentAbort = () => controller.abort();
        options.signal?.addEventListener("abort", onParentAbort, { once: true });
        if (options.signal?.aborted)
            controller.abort();
        setState("reconnecting");
        const startedAt = Date.now();
        let attempt = 0;
        try {
            while (!closed && !controller.signal.aborted && attempt < reconnectConfig.maxAttempts) {
                const elapsed = Date.now() - startedAt;
                if (attempt > 0 && elapsed >= reconnectConfig.maxWindowMs) {
                    terminate("reconnect_exhausted");
                    return;
                }
                const rawDelay = Math.min(reconnectConfig.maxDelayMs, reconnectConfig.initialDelayMs * (2 ** attempt));
                const remainingWindow = Math.max(0, reconnectConfig.maxWindowMs - elapsed);
                const delayMs = Math.min(rawDelay, remainingWindow);
                if (delayMs > 0) {
                    const slept = await abortableSleep(delayMs, controller.signal);
                    if (!slept || closed || intentionalDisconnect || controller.signal.aborted) {
                        if (!closed && options.signal?.aborted)
                            terminate("client_initiated");
                        return;
                    }
                }
                attempt += 1;
                const info = Object.freeze({ attempt, fullReconnect: true });
                safeNotify(options.onReconnecting, info);
                try {
                    const next = await fetchReconnectToken(attempt, controller.signal);
                    if (closed || intentionalDisconnect || controller.signal.aborted) {
                        if (!closed && options.signal?.aborted)
                            terminate("client_initiated");
                        return;
                    }
                    if (next.roomId)
                        roomId = next.roomId;
                    if (next.connectionId)
                        connectionId = next.connectionId;
                    if (next.participantId)
                        participantId = next.participantId;
                    if (next.agentCallLinkId)
                        agentCallLinkId = next.agentCallLinkId;
                    reconcileConsent(next.consent, true);
                    inFullReconnectConnect = true;
                    try {
                        await connectRoom(next.serverUrl, next.participantToken, controller.signal);
                    }
                    finally {
                        inFullReconnectConnect = false;
                    }
                    const seqBeforeMic = disconnectSeq;
                    if (closed || intentionalDisconnect || controller.signal.aborted) {
                        void room.disconnect().catch(() => { });
                        if (!closed && options.signal?.aborted)
                            terminate("client_initiated");
                        return;
                    }
                    reconcileConsent(readConsentFromAttributes(room.localParticipant?.attributes), true);
                    reconcileAllRemoteAudio();
                    refreshAgentState();
                    try {
                        await awaitWithAbort(applyLocalMicrophoneState(), controller.signal, () => {
                            void room.localParticipant.setMicrophoneEnabled(false).catch(() => { });
                            void room.disconnect().catch(() => { });
                        });
                    }
                    catch {
                        /* Keep room connected if browser mic permission changed during outage. */
                    }
                    if (closed || intentionalDisconnect || controller.signal.aborted) {
                        void room.localParticipant.setMicrophoneEnabled(false).catch(() => { });
                        void room.disconnect().catch(() => { });
                        if (!closed && options.signal?.aborted)
                            terminate("client_initiated");
                        return;
                    }
                    if (disconnectSeq !== seqBeforeMic) {
                        continue;
                    }
                    reconnectTask = null;
                    reconnectAbort = null;
                    setState("connected");
                    safeNotify(options.onReconnected, Object.freeze({ attempt, fullReconnect: true }));
                    return;
                }
                catch (error) {
                    if (closed || intentionalDisconnect || controller.signal.aborted) {
                        if (!closed && options.signal?.aborted)
                            terminate("client_initiated");
                        return;
                    }
                    if (isNonRetryableReconnectError(error)) {
                        terminate("reconnect_refused");
                        return;
                    }
                }
            }
            if (!closed) {
                if (options.signal?.aborted)
                    terminate("client_initiated");
                else
                    terminate("reconnect_exhausted");
            }
        }
        finally {
            options.signal?.removeEventListener("abort", onParentAbort);
            if (reconnectAbort === controller) {
                reconnectAbort = null;
                reconnectTask = null;
            }
        }
    };
    const onRoomReconnecting = () => {
        if (closed || !initialConnectComplete || reconnectTask !== null)
            return;
        setState("reconnecting");
        safeNotify(options.onReconnecting, Object.freeze({ attempt: 0, fullReconnect: false }));
    };
    const onRoomReconnected = () => {
        if (closed || !initialConnectComplete)
            return;
        reconcileConsent(readConsentFromAttributes(room.localParticipant?.attributes), true);
        reconcileAllRemoteAudio();
        refreshAgentState();
        setState("connected");
        safeNotify(options.onReconnected, Object.freeze({ attempt: 0, fullReconnect: false }));
    };
    const onRoomDisconnected = (...args) => {
        const reason = typeof args[0] === "number" ? args[0] : undefined;
        disconnectSeq += 1;
        releaseAllRemoteAudio();
        if (closed || !initialConnectComplete || inFullReconnectConnect)
            return;
        if (intentionalDisconnect || reason === sdk.DisconnectReason.CLIENT_INITIATED) {
            terminate("client_initiated");
            return;
        }
        if (reason === sdk.DisconnectReason.ROOM_DELETED) {
            terminate("room_deleted");
            return;
        }
        if (sdk.DisconnectReason.ROOM_CLOSED !== undefined && reason === sdk.DisconnectReason.ROOM_CLOSED) {
            terminate("room_closed");
            return;
        }
        if (reason === sdk.DisconnectReason.USER_REJECTED) {
            terminate("user_rejected");
            return;
        }
        if (sdk.DisconnectReason.PARTICIPANT_REMOVED !== undefined && reason === sdk.DisconnectReason.PARTICIPANT_REMOVED) {
            terminate("participant_removed");
            return;
        }
        if (sdk.DisconnectReason.DUPLICATE_IDENTITY !== undefined && reason === sdk.DisconnectReason.DUPLICATE_IDENTITY) {
            terminate("duplicate_identity");
            return;
        }
        if (reconnectTask !== null)
            return;
        if (!canRunFullReconnect()) {
            terminate("network_lost");
            return;
        }
        reconnectTask = runFullReconnectLoop();
        void reconnectTask.catch(() => { });
    };
    const onAudioSubscribed = (...args) => {
        if (closed)
            return;
        attachRemoteAudio(args[0]);
        queueMicrotask(() => { if (!closed)
            reconcileAllRemoteAudio(); });
        refreshAgentState();
    };
    const onAudioUnsubscribed = (...args) => {
        detachRemoteAudio(args[0]);
        refreshAgentState();
    };
    const onAudioUnmuted = (...args) => {
        if (closed)
            return;
        const pub = args[0];
        const participant = args[1];
        if (participant === room.localParticipant)
            return;
        const audio = pub?.audioTrack ?? pub?.track;
        if (audio)
            attachRemoteAudio(audio);
        else
            reconcileAllRemoteAudio();
        // Re-apply after synchronous element re-attachment runs on the same tick.
        queueMicrotask(() => { if (!closed)
            reconcileAllRemoteAudio(); });
    };
    const onParticipantDisconnected = (...args) => {
        const participant = args[0];
        for (const pub of participant?.audioTrackPublications?.values() ?? []) {
            detachRemoteAudio(pub.audioTrack ?? pub.track);
        }
        refreshAgentState();
    };
    const onParticipantAttributesChanged = (...args) => {
        if (closed)
            return;
        const changed = args[0];
        const participant = args[1];
        if (!changed || !participant)
            return;
        if (participant === room.localParticipant) {
            if (Object.hasOwn(changed, CONSENT_ATTR_STATE) || Object.hasOwn(changed, CONSENT_ATTR_EPOCH)) {
                const merged = {
                    ...(participant.attributes ?? {}),
                    ...changed,
                };
                reconcileConsent(readConsentFromAttributes(merged), true);
            }
            return;
        }
        if (Object.hasOwn(changed, AGENT_ATTR_STATE)) {
            refreshAgentState();
        }
    };
    const attachListeners = () => {
        room.on(sdk.RoomEvent.Reconnecting, onRoomReconnecting);
        room.on(sdk.RoomEvent.Reconnected, onRoomReconnected);
        room.on(sdk.RoomEvent.Disconnected, onRoomDisconnected);
        room.on(sdk.RoomEvent.TrackSubscribed, onAudioSubscribed);
        room.on(sdk.RoomEvent.TrackUnsubscribed, onAudioUnsubscribed);
        if (sdk.RoomEvent.TrackUnmuted)
            room.on(sdk.RoomEvent.TrackUnmuted, onAudioUnmuted);
        room.on(sdk.RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
        room.on(sdk.RoomEvent.ParticipantAttributesChanged, onParticipantAttributesChanged);
    };
    const detachListeners = () => {
        room.off(sdk.RoomEvent.Reconnecting, onRoomReconnecting);
        room.off(sdk.RoomEvent.Reconnected, onRoomReconnected);
        room.off(sdk.RoomEvent.Disconnected, onRoomDisconnected);
        room.off(sdk.RoomEvent.TrackSubscribed, onAudioSubscribed);
        room.off(sdk.RoomEvent.TrackUnsubscribed, onAudioUnsubscribed);
        if (sdk.RoomEvent.TrackUnmuted)
            room.off(sdk.RoomEvent.TrackUnmuted, onAudioUnmuted);
        room.off(sdk.RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
        room.off(sdk.RoomEvent.ParticipantAttributesChanged, onParticipantAttributesChanged);
    };
    const initialSetupAbort = new AbortController();
    const onInitialSetupAbort = () => {
        initialSetupAbort.abort();
        void room.disconnect().catch(() => { });
    };
    options.signal?.addEventListener("abort", onInitialSetupAbort, { once: true });
    if (options.signal?.aborted)
        onInitialSetupAbort();
    let micSetupStarted = false;
    attachListeners();
    try {
        await connectRoom(initialPayload.serverUrl, initialPayload.participantToken, initialSetupAbort.signal);
        if (options.signal?.aborted)
            throw cancelledError();
        const seqBeforeInitialMic = disconnectSeq;
        reconcileConsent(readConsentFromAttributes(room.localParticipant?.attributes), false);
        reconcileAllRemoteAudio();
        refreshAgentState();
        if (wantedMicEnabled) {
            micSetupStarted = true;
            await awaitWithAbort(applyLocalMicrophoneState(), initialSetupAbort.signal, () => {
                void room.localParticipant.setMicrophoneEnabled(false).catch(() => { });
                void room.disconnect().catch(() => { });
            });
        }
        if (options.signal?.aborted)
            throw cancelledError();
        if (disconnectSeq !== seqBeforeInitialMic) {
            throw new OneSayError("client_network_unavailable", "Guest realtime connection disconnected during setup.", {
                retryable: true,
                type: "sdk.rtc_connect",
            });
        }
        initialConnectComplete = true;
    }
    catch (error) {
        closed = true;
        intentionalDisconnect = true;
        abortReconnect();
        detachListeners();
        releaseAllRemoteAudio();
        clearSecrets();
        if (micSetupStarted) {
            void room.localParticipant.setMicrophoneEnabled(false).catch(() => { });
        }
        void room.disconnect().catch(() => { });
        throw error;
    }
    finally {
        options.signal?.removeEventListener("abort", onInitialSetupAbort);
    }
    const subscribeTo = (set, listener) => {
        if (typeof listener !== "function")
            throw invalid("Event listener must be a function.");
        if (closed)
            return () => { };
        if (set.size >= MAX_LISTENERS)
            throw invalid("Listener limit reached.");
        set.add(listener);
        return () => { set.delete(listener); };
    };
    const session = Object.freeze({
        get state() { return state; },
        get roomId() { return roomId; },
        get connectionId() { return connectionId; },
        get participantId() { return participantId; },
        get agentCallLinkId() { return agentCallLinkId; },
        get canPlaybackAudio() { return !closed && Boolean(room.canPlaybackAudio); },
        get microphoneEnabled() { return !closed && wantedMicEnabled; },
        get microphoneMuted() { return !closed && wantedMicMuted; },
        get contentConsent() { return contentConsent; },
        get agentState() { return closed ? "unknown" : agentState; },
        isAgentAudioMuted() {
            return agentAudioMuted;
        },
        setAgentAudioMuted(muted) {
            if (typeof muted !== "boolean")
                throw invalid("muted must be a boolean.");
            agentAudioMuted = muted;
            if (closed)
                return;
            reconcileAllRemoteAudio();
        },
        async enableAudioPlayback() {
            if (closed)
                throw invalid("Guest call session is closed.");
            reconcileAllRemoteAudio();
            try {
                await room.startAudio();
            }
            finally {
                if (!closed)
                    reconcileAllRemoteAudio();
            }
        },
        async setMicrophoneEnabled(enabled, micOptions) {
            if (typeof enabled !== "boolean")
                throw invalid("enabled must be a boolean.");
            if (closed || intentionalDisconnect)
                throw invalid("Guest call session is closed.");
            if (micOptions?.deviceId !== undefined && (typeof micOptions.deviceId !== "string" || !micOptions.deviceId.trim())) {
                throw invalid("Invalid microphone deviceId.");
            }
            if (!enabled) {
                await room.localParticipant.setMicrophoneEnabled(false);
                wantedMicEnabled = false;
                wantedMicMuted = false;
                return;
            }
            const targetDeviceId = micOptions?.deviceId !== undefined ? micOptions.deviceId : wantedMicDeviceId;
            const captureOpts = targetDeviceId !== undefined ? { deviceId: { exact: targetDeviceId } } : undefined;
            await room.localParticipant.setMicrophoneEnabled(true, captureOpts, { red: false });
            if (closed || intentionalDisconnect) {
                await room.localParticipant.setMicrophoneEnabled(false).catch(() => { });
                throw invalid("Guest call session is closed.");
            }
            wantedMicEnabled = true;
            wantedMicDeviceId = targetDeviceId;
            wantedMicMuted = false;
        },
        async setMicrophoneMuted(muted) {
            if (typeof muted !== "boolean")
                throw invalid("muted must be a boolean.");
            if (closed || intentionalDisconnect)
                throw invalid("Guest call session is closed.");
            if (!wantedMicEnabled)
                throw invalid("Microphone is not enabled.");
            for (const pub of room.localParticipant.audioTrackPublications?.values() ?? []) {
                if (muted)
                    await pub.mute?.();
                else
                    await pub.unmute?.();
            }
            if (closed || intentionalDisconnect) {
                throw invalid("Guest call session is closed.");
            }
            if (wantedMicEnabled) {
                wantedMicMuted = muted;
            }
        },
        onStateChanged(listener) {
            return subscribeTo(stateListeners, listener);
        },
        onContentConsentChanged(listener) {
            return subscribeTo(consentListeners, listener);
        },
        onAgentStateChanged(listener) {
            return subscribeTo(agentStateListeners, listener);
        },
        async grantContentConsent(callOptions = {}) {
            if (closed)
                throw invalid("Guest call session is closed.");
            if (!directConfig || !directConfig.joinSecret || !directConfig.rejoinSecret) {
                throw invalid("Direct seat content consent requires direct joinAgentCall mode with an active rejoin secret.");
            }
            const result = await grantVisitorContentConsent({
                baseUrl: directConfig.baseUrl,
                joinSecret: directConfig.joinSecret,
                rejoinSecret: directConfig.rejoinSecret,
                noticeVersion: callOptions.noticeVersion,
                protocolDigest: callOptions.protocolDigest ?? directConfig.protocolDigest,
                idempotencyKey: callOptions.idempotencyKey,
                timeoutMs: callOptions.timeoutMs ?? timeoutMs,
                signal: callOptions.signal,
                fetch: options.fetch,
            });
            reconcileConsent({ state: result.state, epoch: result.consentEpoch }, true);
            return result;
        },
        async withdrawContentConsent(callOptions = {}) {
            if (closed)
                throw invalid("Guest call session is closed.");
            if (!directConfig || !directConfig.joinSecret || !directConfig.rejoinSecret) {
                throw invalid("Direct seat content consent requires direct joinAgentCall mode with an active rejoin secret.");
            }
            const result = await withdrawVisitorContentConsent({
                baseUrl: directConfig.baseUrl,
                joinSecret: directConfig.joinSecret,
                rejoinSecret: directConfig.rejoinSecret,
                protocolDigest: callOptions.protocolDigest ?? directConfig.protocolDigest,
                idempotencyKey: callOptions.idempotencyKey,
                timeoutMs: callOptions.timeoutMs ?? timeoutMs,
                signal: callOptions.signal,
                fetch: options.fetch,
            });
            reconcileConsent({ state: result.state, epoch: result.consentEpoch }, true);
            return result;
        },
        close() {
            if (closingPromise)
                return closingPromise;
            closingPromise = (async () => {
                intentionalDisconnect = true;
                reconnectAbort?.abort();
                const pendingReconnect = reconnectTask;
                if (pendingReconnect) {
                    try {
                        await pendingReconnect;
                    }
                    catch { /* ignore cancelled reconnect */ }
                }
                try {
                    if (wantedMicEnabled) {
                        wantedMicEnabled = false;
                        wantedMicMuted = false;
                        await room.localParticipant.setMicrophoneEnabled(false).catch(() => { });
                    }
                    await room.disconnect();
                }
                catch {
                    /* Always complete local cleanup even if transport already dropped. */
                }
                finally {
                    terminate("client_initiated");
                }
            })();
            return closingPromise;
        },
    });
    return session;
}
/**
 * Connect a guest browser directly to an AI Agent call with zero account login and zero API keys in the browser.
 * Supports customer-backend TokenSource providers (recommended) and direct call-link joining.
 */
export function connectGuestAgentCall(options) {
    return connectGuestAgentCallWithRuntime(options, defaultGuestRoomFactory);
}
