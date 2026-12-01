import { OneSayError } from "../errors/onesay-error.js";
import { CONSENT_LIMITS, consentActionDigest, encodeConsentJSON, normalizeConsentAction, parseConsentRequestResponseJSON, } from "../generated/consent-confirmation.js";
import { createConsentRequest, decideConsentRequest, getConsentRequest, } from "../generated/consent-client.js";
import { executeControlRequest } from "./client.js";
import { CONTRACT_PROTOCOL_IDENTITIES, resolveContractProtocolDeclaration, } from "./contract-protocol.js";
import { buildBrowserControlRequest } from "./request-plan.js";
import { isPlainObject, parseStrictWireJSON } from "./strict-json.js";
const CONSENT_DIGEST_PREFIX = "onesay.consent.action.v1\n";
/** Defining protocol identity of the released Consent Actions (protocol 1). */
const CONSENT_DEFINING_REGISTRY_DIGEST = CONTRACT_PROTOCOL_IDENTITIES[1];
const CONSENT_REQUEST_ID = /^consreq_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const SOURCE_ID = /^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const USER_ID = /^usr_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const DEVICE_ID = /^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const DELEGATION_ID = /^dlg_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const RTC_CONNECT_P2_KEYS = new Set(["room_id", "app_session_id", "media_encryption", "microphone_source_id"]);
function isAllowedMicrophoneConsentActor(actorPrincipalId, delegationId) {
    if (typeof actorPrincipalId !== "string")
        return false;
    if (delegationId === null)
        return USER_ID.test(actorPrincipalId);
    return typeof delegationId === "string" && DELEGATION_ID.test(delegationId) && DEVICE_ID.test(actorPrincipalId);
}
function invalid(message, type = "sdk.consent_invalid") {
    throw new OneSayError("message_invalid", message, { retryable: false, type });
}
function compareUTF8(left, right) {
    const a = new TextEncoder().encode(left);
    const b = new TextEncoder().encode(right);
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
        if (a[i] !== b[i])
            return a[i] - b[i];
    }
    return a.length - b.length;
}
function escapeCanonicalString(value) {
    return JSON.stringify(value).replace(/[<>&\u2028\u2029]/gu, (ch) => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0"));
}
function canonicalConsentJSON(value) {
    if (typeof value === "string")
        return escapeCanonicalString(value);
    if (value === null || typeof value === "boolean")
        return JSON.stringify(value);
    if (typeof value === "number") {
        if (!Number.isSafeInteger(value) || value < 0 || Object.is(value, -0)) {
            invalid("Consent digest input contains an invalid number.");
        }
        return String(value);
    }
    if (Array.isArray(value))
        return `[${value.map(canonicalConsentJSON).join(",")}]`;
    if (value && typeof value === "object") {
        const record = value;
        return `{${Object.keys(record)
            .sort(compareUTF8)
            .map((key) => `${escapeCanonicalString(key)}:${canonicalConsentJSON(record[key])}`)
            .join(",")}}`;
    }
    return invalid("Consent digest input contains an unsupported value.");
}
async function sha256ConsentDigest(value) {
    const bytes = new TextEncoder().encode(CONSENT_DIGEST_PREFIX + canonicalConsentJSON(value));
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function extractRtcMicrophoneSource(action) {
    if (!isPlainObject(action) || action.action_id !== "rtc.connection.create") {
        return { hasMicrophoneSource: false };
    }
    const input = action.input;
    if (!isPlainObject(input) || !Object.hasOwn(input, "microphone_source_id")) {
        return { hasMicrophoneSource: false };
    }
    const actionKeys = Reflect.ownKeys(action);
    if (actionKeys.length !== 2 || !actionKeys.every((k) => k === "action_id" || k === "input")) {
        invalid("Consent action contains unsupported properties.");
    }
    for (const key of Reflect.ownKeys(input)) {
        if (typeof key !== "string" || !RTC_CONNECT_P2_KEYS.has(key)) {
            invalid("RTC connection Consent action contains unsupported properties.");
        }
    }
    const mic = input.microphone_source_id;
    if (typeof mic !== "string" || !SOURCE_ID.test(mic)) {
        invalid("Consent microphone_source_id must be a valid Source identifier.");
    }
    const { microphone_source_id: _omitted, ...baseInput } = input;
    return {
        hasMicrophoneSource: true,
        microphoneSourceId: mic,
        strippedAction: {
            action_id: "rtc.connection.create",
            input: baseInput,
        },
    };
}
function requireProtocol2(declaration, feature) {
    if (declaration === null || declaration.protocol < 2) {
        invalid(`${feature} requires declaring contractProtocol 2 or later.`);
    }
    return declaration;
}
/**
 * Normalizes a Consent action under an optional contract protocol declaration.
 * Protocol 1 requests delegate unchanged to the generated closed-schema validator.
 */
export async function normalizeProtocolConsentAction(action, options) {
    const declaration = resolveContractProtocolDeclaration(options);
    const extracted = extractRtcMicrophoneSource(action);
    if (!extracted.hasMicrophoneSource) {
        try {
            return await normalizeConsentAction(action);
        }
        catch {
            invalid("Consent action is invalid.");
        }
    }
    requireProtocol2(declaration, "Consent rtc.connection.create microphone_source_id");
    let normalizedBase;
    try {
        normalizedBase = await normalizeConsentAction(extracted.strippedAction);
    }
    catch {
        invalid("Consent action is invalid.");
    }
    if (normalizedBase.action_id !== "rtc.connection.create")
        invalid("Consent action is invalid.");
    return {
        action_id: "rtc.connection.create",
        input: {
            ...normalizedBase.input,
            microphone_source_id: extracted.microphoneSourceId,
        },
    };
}
/**
 * Validates and prepares a CreateConsentRequest under an optional contract protocol declaration.
 * While the HTTP OneSay-Registry-Digest header carries the caller's declared protocol view (e.g.
 * protocol 2), the Consent JSON body's registry_digest is always the Action's defining protocol
 * identity (CONTRACT_PROTOCOL_IDENTITIES[1] for all 24 Protocol 1 actions, including
 * rtc.connection.create with microphone_source_id for direct users and delegated Devices). Rejects
 * protocol-2/3/4 digests in the body and invalid actor/delegation combinations fail-closed.
 */
export async function prepareProtocolConsentRequest(request, options) {
    const declaration = resolveContractProtocolDeclaration(options);
    if (!isPlainObject(request))
        invalid("Consent request must be an object.");
    if (request.registry_digest !== CONSENT_DEFINING_REGISTRY_DIGEST) {
        invalid("Consent request registry_digest must match the Action's defining contract protocol identity (protocol 1).");
    }
    const extracted = extractRtcMicrophoneSource(request.action);
    if (!extracted.hasMicrophoneSource) {
        try {
            return JSON.parse(await encodeConsentJSON("CreateConsentRequest", request));
        }
        catch {
            invalid("Consent request is invalid.");
        }
    }
    requireProtocol2(declaration, "Consent rtc.connection.create microphone_source_id");
    if (!isAllowedMicrophoneConsentActor(request.actor_principal_id, request.delegation_id)) {
        invalid("Consent microphone_source_id is only supported for direct user or delegated Device requests.");
    }
    const baseRequest = {
        ...request,
        action: extracted.strippedAction,
    };
    let validatedBase;
    try {
        validatedBase = JSON.parse(await encodeConsentJSON("CreateConsentRequest", baseRequest));
    }
    catch {
        invalid("Consent request is invalid.");
    }
    if (validatedBase.action.action_id !== "rtc.connection.create")
        invalid("Consent request is invalid.");
    return {
        ...validatedBase,
        action: {
            action_id: "rtc.connection.create",
            input: {
                ...validatedBase.action.input,
                microphone_source_id: extracted.microphoneSourceId,
            },
        },
    };
}
/**
 * Computes the canonical Consent action digest under an optional contract protocol declaration.
 * Preparation helper only; never constitutes a receipt or authority.
 */
export async function protocolConsentActionDigest(input, options) {
    const declaration = resolveContractProtocolDeclaration(options);
    if (!isPlainObject(input))
        invalid("Consent digest input must be an object.");
    if (input.registry_digest !== CONSENT_DEFINING_REGISTRY_DIGEST) {
        invalid("Consent digest input registry_digest must match the Action's defining contract protocol identity (protocol 1).");
    }
    const extracted = extractRtcMicrophoneSource(input.action);
    if (!extracted.hasMicrophoneSource) {
        try {
            return await consentActionDigest(input);
        }
        catch {
            invalid("Consent digest input is invalid.");
        }
    }
    requireProtocol2(declaration, "Consent rtc.connection.create microphone_source_id");
    if (!isAllowedMicrophoneConsentActor(input.actor_principal_id, input.delegation_id)) {
        invalid("Consent microphone_source_id is only supported for direct user or delegated Device requests.");
    }
    const baseDigestInput = {
        ...input,
        action: extracted.strippedAction,
    };
    try {
        await consentActionDigest(baseDigestInput);
    }
    catch {
        invalid("Consent digest input is invalid.");
    }
    const normalizedAction = await normalizeProtocolConsentAction(input.action, options);
    return sha256ConsentDigest({ ...input, action: normalizedAction });
}
/**
 * Strictly decodes a ConsentRequestResponse under an optional contract protocol declaration,
 * verifying canonical request_digest and delegating all base schema/relation checks to the
 * generated Protocol 1 validator.
 */
export async function parseProtocolConsentRequestResponseJSON(wire, options) {
    const declaration = resolveContractProtocolDeclaration(options);
    if (declaration === null || declaration.protocol < 2) {
        try {
            return (await parseConsentRequestResponseJSON(wire));
        }
        catch {
            invalid("Consent response is invalid.", "sdk.response_invalid");
        }
    }
    const parsed = parseStrictWireJSON(wire, {
        maxBytes: CONSENT_LIMITS.max_response_bytes,
        tokens: CONSENT_LIMITS.json_max_tokens,
        depth: CONSENT_LIMITS.json_max_depth,
    });
    if (!isPlainObject(parsed) || Object.keys(parsed).length !== 1 || !isPlainObject(parsed.data)) {
        invalid("Consent response envelope is invalid.", "sdk.response_invalid");
    }
    const data = parsed.data;
    if (data.registry_digest !== CONSENT_DEFINING_REGISTRY_DIGEST) {
        invalid("Consent response registry_digest does not match the Action's defining contract protocol identity.", "sdk.response_invalid");
    }
    const presentation = data.presentation;
    let extracted;
    try {
        extracted = isPlainObject(presentation) ? extractRtcMicrophoneSource(presentation.action) : { hasMicrophoneSource: false };
    }
    catch {
        invalid("Consent response presentation action is invalid.", "sdk.response_invalid");
    }
    if (!extracted.hasMicrophoneSource) {
        try {
            return (await parseConsentRequestResponseJSON(wire));
        }
        catch {
            invalid("Consent response is invalid.", "sdk.response_invalid");
        }
    }
    if (!isAllowedMicrophoneConsentActor(data.actor_principal_id, data.delegation_id)) {
        invalid("Consent response microphone_source_id actor or delegation is invalid.", "sdk.response_invalid");
    }
    const digestInputBase = {
        version: "1",
        actor_principal_id: data.actor_principal_id,
        confirmer_principal_id: data.confirmer_principal_id,
        delegation_id: data.delegation_id,
        delegation_chain: data.delegation_chain,
        scope: data.scope,
        resource: data.resource,
        registry_digest: data.registry_digest,
        ...(Object.hasOwn(data, "execution_binding") ? { execution_binding: data.execution_binding } : {}),
    };
    let expectedFullDigest;
    try {
        expectedFullDigest = await protocolConsentActionDigest({ ...digestInputBase, action: presentation.action }, options);
    }
    catch {
        invalid("Consent response is invalid.", "sdk.response_invalid");
    }
    if (data.request_digest !== expectedFullDigest) {
        invalid("Consent response request_digest does not match its presentation.", "sdk.response_invalid");
    }
    if (data.receipt !== null) {
        if (!isPlainObject(data.receipt) || data.receipt.request_digest !== data.request_digest) {
            invalid("Consent response receipt digest does not match.", "sdk.response_invalid");
        }
    }
    let strippedDigest;
    try {
        strippedDigest = await consentActionDigest({
            ...digestInputBase,
            action: extracted.strippedAction,
        });
    }
    catch {
        invalid("Consent response is invalid.", "sdk.response_invalid");
    }
    const strippedData = {
        ...data,
        request_digest: strippedDigest,
        presentation: {
            ...presentation,
            action: extracted.strippedAction,
        },
        ...(data.receipt !== null
            ? { receipt: { ...data.receipt, request_digest: strippedDigest } }
            : {}),
    };
    try {
        await parseConsentRequestResponseJSON(JSON.stringify({ data: strippedData }));
    }
    catch {
        invalid("Consent response is invalid.", "sdk.response_invalid");
    }
    return parsed;
}
function consentRequestPath(id) {
    if (typeof id !== "string" || !CONSENT_REQUEST_ID.test(id)) {
        invalid("Consent request ID is invalid.");
    }
    return { consent_request_id: id };
}
async function executeProtocolConsentClient(input, declaration, auth, options) {
    const limit = options.maxResponseBytes ?? CONSENT_LIMITS.max_response_bytes;
    if (!Number.isSafeInteger(limit) || limit < 1) {
        invalid("Response limit must be a positive safe integer.");
    }
    const plan = await buildBrowserControlRequest({ ...input, contractProtocol: declaration.protocol }, auth);
    const response = (await executeControlRequest(plan, {
        ...options,
        maxResponseBytes: Math.min(limit, CONSENT_LIMITS.max_response_bytes),
        decodeSuccessBody: (wire) => parseProtocolConsentRequestResponseJSON(wire, { contractProtocol: declaration.protocol }),
    }));
    const value = response.data;
    const mismatch = () => invalid("Consent response does not match the requested interaction.", "sdk.response_invalid");
    if (input.path?.consent_request_id !== undefined && value.id !== input.path.consent_request_id)
        mismatch();
    if (input.operationId === "createConsentRequest") {
        const request = input.body;
        if (value.actor_principal_id !== request.actor_principal_id ||
            value.delegation_id !== request.delegation_id ||
            value.registry_digest !== request.registry_digest ||
            value.action_id !== request.action.action_id ||
            value.scope.kind !== request.scope.kind ||
            value.scope.project_id !== request.scope.project_id) {
            mismatch();
        }
        if (value.scope.kind === "project_environment" &&
            request.scope.kind === "project_environment" &&
            value.scope.environment_id !== request.scope.environment_id) {
            mismatch();
        }
        if (value.execution_binding?.operation_id !== request.execution_binding?.operation_id ||
            value.execution_binding?.idempotency_key_digest !== request.execution_binding?.idempotency_key_digest) {
            mismatch();
        }
        const expected = await protocolConsentActionDigest({
            version: "1",
            actor_principal_id: value.actor_principal_id,
            confirmer_principal_id: value.confirmer_principal_id,
            delegation_id: value.delegation_id,
            delegation_chain: value.delegation_chain,
            scope: value.scope,
            resource: value.resource,
            registry_digest: value.registry_digest,
            action: request.action,
            ...(request.execution_binding === undefined ? {} : { execution_binding: request.execution_binding }),
        }, { contractProtocol: declaration.protocol });
        if (value.request_digest !== expected)
            mismatch();
    }
    if (input.operationId === "decideConsentRequest") {
        const request = input.body;
        if (value.state !== (request.decision === "allow" ? "allowed" : "denied") ||
            value.receipt?.decision !== request.decision ||
            value.request_digest !== request.request_digest ||
            value.wording_version !== request.wording_version) {
            mismatch();
        }
    }
    return response;
}
/** Creates a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export async function createProtocolConsentRequest(body, context, auth, options = {}) {
    const declaration = resolveContractProtocolDeclaration(context);
    if (declaration === null) {
        return (await createConsentRequest(body, context, auth, options));
    }
    const validatedBody = await prepareProtocolConsentRequest(body, { contractProtocol: declaration.protocol });
    return executeProtocolConsentClient({ operationId: "createConsentRequest", environment: context.environment, idempotencyKey: context.idempotencyKey, body: validatedBody }, declaration, auth, options);
}
/** Reads a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export async function getProtocolConsentRequest(id, context, auth, options = {}) {
    const declaration = resolveContractProtocolDeclaration(context);
    if (declaration === null) {
        return (await getConsentRequest(id, context, auth, options));
    }
    return executeProtocolConsentClient({ operationId: "getConsentRequest", environment: context.environment, path: consentRequestPath(id) }, declaration, auth, options);
}
/** Decides a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export async function decideProtocolConsentRequest(id, body, context, auth, options = {}) {
    const declaration = resolveContractProtocolDeclaration(context);
    if (declaration === null) {
        return (await decideConsentRequest(id, body, context, auth, options));
    }
    let validatedBody;
    try {
        validatedBody = JSON.parse(await encodeConsentJSON("DecideConsentRequest", body));
    }
    catch {
        invalid("Consent decision request is invalid.");
    }
    return executeProtocolConsentClient({
        operationId: "decideConsentRequest",
        environment: context.environment,
        path: consentRequestPath(id),
        idempotencyKey: context.idempotencyKey,
        body: validatedBody,
    }, declaration, auth, options);
}
