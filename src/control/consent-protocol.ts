import type { BrowserAuthConfig } from "../auth/token-provider.ts";
import { OneSayError } from "../errors/onesay-error.ts";
import {
  CONSENT_LIMITS,
  consentActionDigest,
  encodeConsentJSON,
  normalizeConsentAction,
  parseConsentRequestResponseJSON,
  type ConsentAction,
  type ConsentDigestInput,
  type ConsentRequestResource,
  type ConsentRtcConnectionCreateInput,
  type CreateConsentRequest,
  type DecideConsentRequest,
} from "../generated/consent-confirmation.ts";
import {
  createConsentRequest,
  decideConsentRequest,
  getConsentRequest,
  type ConsentClientContext,
  type ConsentClientOptions,
  type ConsentMutationContext,
} from "../generated/consent-client.ts";
import { executeControlRequest } from "./client.ts";
import {
  CONTRACT_PROTOCOL_IDENTITIES,
  resolveContractProtocolDeclaration,
  type ContractProtocolDeclaration,
  type ContractProtocolOptions,
} from "./contract-protocol.ts";
import { buildBrowserControlRequest, type ControlRequestInput } from "./request-plan.ts";
import { isPlainObject, parseStrictWireJSON } from "./strict-json.ts";

export type Protocol2RtcConnectionCreateInput = ConsentRtcConnectionCreateInput & {
  microphone_source_id?: string;
};

export type ProtocolConsentAction =
  | ConsentAction
  | { action_id: "rtc.connection.create"; input: Protocol2RtcConnectionCreateInput };

export type ProtocolCreateConsentRequest = Omit<CreateConsentRequest, "action"> & {
  action: ProtocolConsentAction;
};

export type ProtocolConsentDigestInput = Omit<ConsentDigestInput, "action"> & {
  action: ProtocolConsentAction;
};

export type ProtocolConsentPresentation = {
  wording_text: string;
  action: ProtocolConsentAction;
};

export type ProtocolConsentRequestResource = Omit<ConsentRequestResource, "presentation"> & {
  presentation: ProtocolConsentPresentation | null;
};

export type ProtocolConsentRequestResponse = {
  data: ProtocolConsentRequestResource;
};

export type ProtocolConsentClientContext = ConsentClientContext & ContractProtocolOptions;
export type ProtocolConsentMutationContext = ConsentMutationContext & ContractProtocolOptions;

const CONSENT_DIGEST_PREFIX = "onesay.consent.action.v1\n";
/** Defining protocol identity of the released Consent Actions (protocol 1). */
const CONSENT_DEFINING_REGISTRY_DIGEST = CONTRACT_PROTOCOL_IDENTITIES[1];
const CONSENT_REQUEST_ID = /^consreq_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const SOURCE_ID = /^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const USER_ID = /^usr_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const DEVICE_ID = /^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const DELEGATION_ID = /^dlg_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const RTC_CONNECT_P2_KEYS = new Set(["room_id", "app_session_id", "media_encryption", "microphone_source_id"]);

function isAllowedMicrophoneConsentActor(actorPrincipalId: unknown, delegationId: unknown): boolean {
  if (typeof actorPrincipalId !== "string") return false;
  if (delegationId === null) return USER_ID.test(actorPrincipalId);
  return typeof delegationId === "string" && DELEGATION_ID.test(delegationId) && DEVICE_ID.test(actorPrincipalId);
}

function invalid(message: string, type = "sdk.consent_invalid"): never {
  throw new OneSayError("message_invalid", message, { retryable: false, type });
}

function compareUTF8(left: string, right: string): number {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i]! - b[i]!;
  }
  return a.length - b.length;
}

function escapeCanonicalString(value: string): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/gu, (ch) =>
    "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0"),
  );
}

function canonicalConsentJSON(value: unknown): string {
  if (typeof value === "string") return escapeCanonicalString(value);
  if (value === null || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0 || Object.is(value, -0)) {
      invalid("Consent digest input contains an invalid number.");
    }
    return String(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalConsentJSON).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort(compareUTF8)
      .map((key) => `${escapeCanonicalString(key)}:${canonicalConsentJSON(record[key])}`)
      .join(",")}}`;
  }
  return invalid("Consent digest input contains an unsupported value.");
}

async function sha256ConsentDigest(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(CONSENT_DIGEST_PREFIX + canonicalConsentJSON(value));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function extractRtcMicrophoneSource(action: unknown): {
  hasMicrophoneSource: boolean;
  microphoneSourceId?: string;
  strippedAction?: ConsentAction;
} {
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
      input: baseInput as ConsentRtcConnectionCreateInput,
    },
  };
}

function requireProtocol2(declaration: ContractProtocolDeclaration | null, feature: string): ContractProtocolDeclaration {
  if (declaration === null || declaration.protocol < 2) {
    invalid(`${feature} requires declaring contractProtocol 2 or later.`);
  }
  return declaration!;
}

/**
 * Normalizes a Consent action under an optional contract protocol declaration.
 * Protocol 1 requests delegate unchanged to the generated closed-schema validator.
 */
export async function normalizeProtocolConsentAction(
  action: ProtocolConsentAction,
  options?: ContractProtocolOptions,
): Promise<ProtocolConsentAction> {
  const declaration = resolveContractProtocolDeclaration(options);
  const extracted = extractRtcMicrophoneSource(action);
  if (!extracted.hasMicrophoneSource) {
    try {
      return await normalizeConsentAction(action as ConsentAction);
    } catch {
      invalid("Consent action is invalid.");
    }
  }
  requireProtocol2(declaration, "Consent rtc.connection.create microphone_source_id");
  let normalizedBase: ConsentAction;
  try {
    normalizedBase = await normalizeConsentAction(extracted.strippedAction!);
  } catch {
    invalid("Consent action is invalid.");
  }
  if (normalizedBase.action_id !== "rtc.connection.create") invalid("Consent action is invalid.");
  return {
    action_id: "rtc.connection.create",
    input: {
      ...normalizedBase.input,
      microphone_source_id: extracted.microphoneSourceId!,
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
export async function prepareProtocolConsentRequest(
  request: ProtocolCreateConsentRequest,
  options?: ContractProtocolOptions,
): Promise<ProtocolCreateConsentRequest> {
  const declaration = resolveContractProtocolDeclaration(options);
  if (!isPlainObject(request)) invalid("Consent request must be an object.");
  if (request.registry_digest !== CONSENT_DEFINING_REGISTRY_DIGEST) {
    invalid("Consent request registry_digest must match the Action's defining contract protocol identity (protocol 1).");
  }
  const extracted = extractRtcMicrophoneSource(request.action);
  if (!extracted.hasMicrophoneSource) {
    try {
      return JSON.parse(await encodeConsentJSON("CreateConsentRequest", request)) as ProtocolCreateConsentRequest;
    } catch {
      invalid("Consent request is invalid.");
    }
  }
  requireProtocol2(declaration, "Consent rtc.connection.create microphone_source_id");
  if (!isAllowedMicrophoneConsentActor(request.actor_principal_id, request.delegation_id)) {
    invalid("Consent microphone_source_id is only supported for direct user or delegated Device requests.");
  }
  const baseRequest: CreateConsentRequest = {
    ...(request as Omit<CreateConsentRequest, "action">),
    action: extracted.strippedAction!,
  };
  let validatedBase: CreateConsentRequest;
  try {
    validatedBase = JSON.parse(await encodeConsentJSON("CreateConsentRequest", baseRequest)) as CreateConsentRequest;
  } catch {
    invalid("Consent request is invalid.");
  }
  if (validatedBase.action.action_id !== "rtc.connection.create") invalid("Consent request is invalid.");
  return {
    ...validatedBase,
    action: {
      action_id: "rtc.connection.create",
      input: {
        ...validatedBase.action.input,
        microphone_source_id: extracted.microphoneSourceId!,
      },
    },
  };
}

/**
 * Computes the canonical Consent action digest under an optional contract protocol declaration.
 * Preparation helper only; never constitutes a receipt or authority.
 */
export async function protocolConsentActionDigest(
  input: ProtocolConsentDigestInput,
  options?: ContractProtocolOptions,
): Promise<string> {
  const declaration = resolveContractProtocolDeclaration(options);
  if (!isPlainObject(input)) invalid("Consent digest input must be an object.");
  if (input.registry_digest !== CONSENT_DEFINING_REGISTRY_DIGEST) {
    invalid("Consent digest input registry_digest must match the Action's defining contract protocol identity (protocol 1).");
  }
  const extracted = extractRtcMicrophoneSource(input.action);
  if (!extracted.hasMicrophoneSource) {
    try {
      return await consentActionDigest(input as ConsentDigestInput);
    } catch {
      invalid("Consent digest input is invalid.");
    }
  }
  requireProtocol2(declaration, "Consent rtc.connection.create microphone_source_id");
  if (!isAllowedMicrophoneConsentActor(input.actor_principal_id, input.delegation_id)) {
    invalid("Consent microphone_source_id is only supported for direct user or delegated Device requests.");
  }
  const baseDigestInput: ConsentDigestInput = {
    ...(input as Omit<ConsentDigestInput, "action">),
    action: extracted.strippedAction!,
  };
  try {
    await consentActionDigest(baseDigestInput);
  } catch {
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
export async function parseProtocolConsentRequestResponseJSON(
  wire: string | Uint8Array,
  options?: ContractProtocolOptions,
): Promise<ProtocolConsentRequestResponse> {
  const declaration = resolveContractProtocolDeclaration(options);
  if (declaration === null || declaration.protocol < 2) {
    try {
      return (await parseConsentRequestResponseJSON(wire)) as ProtocolConsentRequestResponse;
    } catch {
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
  let extracted: ReturnType<typeof extractRtcMicrophoneSource>;
  try {
    extracted = isPlainObject(presentation) ? extractRtcMicrophoneSource(presentation.action) : { hasMicrophoneSource: false };
  } catch {
    invalid("Consent response presentation action is invalid.", "sdk.response_invalid");
  }
  if (!extracted.hasMicrophoneSource) {
    try {
      return (await parseConsentRequestResponseJSON(wire)) as ProtocolConsentRequestResponse;
    } catch {
      invalid("Consent response is invalid.", "sdk.response_invalid");
    }
  }
  if (!isAllowedMicrophoneConsentActor(data.actor_principal_id, data.delegation_id)) {
    invalid("Consent response microphone_source_id actor or delegation is invalid.", "sdk.response_invalid");
  }
  const digestInputBase = {
    version: "1" as const,
    actor_principal_id: data.actor_principal_id,
    confirmer_principal_id: data.confirmer_principal_id,
    delegation_id: data.delegation_id,
    delegation_chain: data.delegation_chain,
    scope: data.scope,
    resource: data.resource,
    registry_digest: data.registry_digest,
    ...(Object.hasOwn(data, "execution_binding") ? { execution_binding: data.execution_binding } : {}),
  };
  let expectedFullDigest: string;
  try {
    expectedFullDigest = await protocolConsentActionDigest(
      { ...digestInputBase, action: (presentation as ProtocolConsentPresentation).action } as ProtocolConsentDigestInput,
      options,
    );
  } catch {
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
  let strippedDigest: string;
  try {
    strippedDigest = await consentActionDigest({
      ...digestInputBase,
      action: extracted.strippedAction!,
    } as ConsentDigestInput);
  } catch {
    invalid("Consent response is invalid.", "sdk.response_invalid");
  }
  const strippedData: Record<string, unknown> = {
    ...data,
    request_digest: strippedDigest,
    presentation: {
      ...(presentation as Record<string, unknown>),
      action: extracted.strippedAction!,
    },
    ...(data.receipt !== null
      ? { receipt: { ...(data.receipt as Record<string, unknown>), request_digest: strippedDigest } }
      : {}),
  };
  try {
    await parseConsentRequestResponseJSON(JSON.stringify({ data: strippedData }));
  } catch {
    invalid("Consent response is invalid.", "sdk.response_invalid");
  }
  return parsed as ProtocolConsentRequestResponse;
}

function consentRequestPath(id: string): Record<string, string> {
  if (typeof id !== "string" || !CONSENT_REQUEST_ID.test(id)) {
    invalid("Consent request ID is invalid.");
  }
  return { consent_request_id: id };
}

async function executeProtocolConsentClient(
  input: ControlRequestInput,
  declaration: ContractProtocolDeclaration,
  auth: BrowserAuthConfig,
  options: ConsentClientOptions,
): Promise<ProtocolConsentRequestResponse> {
  const limit = options.maxResponseBytes ?? CONSENT_LIMITS.max_response_bytes;
  if (!Number.isSafeInteger(limit) || limit < 1) {
    invalid("Response limit must be a positive safe integer.");
  }
  const plan = await buildBrowserControlRequest({ ...input, contractProtocol: declaration.protocol }, auth);
  const response = (await executeControlRequest(plan, {
    ...options,
    maxResponseBytes: Math.min(limit, CONSENT_LIMITS.max_response_bytes),
    decodeSuccessBody: (wire) => parseProtocolConsentRequestResponseJSON(wire, { contractProtocol: declaration.protocol }),
  })) as ProtocolConsentRequestResponse;
  const value = response.data;
  const mismatch = (): never => invalid("Consent response does not match the requested interaction.", "sdk.response_invalid");
  if (input.path?.consent_request_id !== undefined && value.id !== input.path.consent_request_id) mismatch();
  if (input.operationId === "createConsentRequest") {
    const request = input.body as ProtocolCreateConsentRequest;
    if (
      value.actor_principal_id !== request.actor_principal_id ||
      value.delegation_id !== request.delegation_id ||
      value.registry_digest !== request.registry_digest ||
      value.action_id !== request.action.action_id ||
      value.scope.kind !== request.scope.kind ||
      value.scope.project_id !== request.scope.project_id
    ) {
      mismatch();
    }
    if (
      value.scope.kind === "project_environment" &&
      request.scope.kind === "project_environment" &&
      value.scope.environment_id !== request.scope.environment_id
    ) {
      mismatch();
    }
    if (
      value.execution_binding?.operation_id !== request.execution_binding?.operation_id ||
      value.execution_binding?.idempotency_key_digest !== request.execution_binding?.idempotency_key_digest
    ) {
      mismatch();
    }
    const expected = await protocolConsentActionDigest(
      {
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
      },
      { contractProtocol: declaration.protocol },
    );
    if (value.request_digest !== expected) mismatch();
  }
  if (input.operationId === "decideConsentRequest") {
    const request = input.body as DecideConsentRequest;
    if (
      value.state !== (request.decision === "allow" ? "allowed" : "denied") ||
      value.receipt?.decision !== request.decision ||
      value.request_digest !== request.request_digest ||
      value.wording_version !== request.wording_version
    ) {
      mismatch();
    }
  }
  return response;
}

/** Creates a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export async function createProtocolConsentRequest(
  body: ProtocolCreateConsentRequest,
  context: ProtocolConsentMutationContext,
  auth: BrowserAuthConfig,
  options: ConsentClientOptions = {},
): Promise<ProtocolConsentRequestResponse> {
  const declaration = resolveContractProtocolDeclaration(context);
  if (declaration === null) {
    return (await createConsentRequest(body as CreateConsentRequest, context, auth, options)) as ProtocolConsentRequestResponse;
  }
  const validatedBody = await prepareProtocolConsentRequest(body, { contractProtocol: declaration.protocol });
  return executeProtocolConsentClient(
    { operationId: "createConsentRequest", environment: context.environment, idempotencyKey: context.idempotencyKey, body: validatedBody },
    declaration,
    auth,
    options,
  );
}

/** Reads a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export async function getProtocolConsentRequest(
  id: string,
  context: ProtocolConsentClientContext,
  auth: BrowserAuthConfig,
  options: ConsentClientOptions = {},
): Promise<ProtocolConsentRequestResponse> {
  const declaration = resolveContractProtocolDeclaration(context);
  if (declaration === null) {
    return (await getConsentRequest(id, context, auth, options)) as ProtocolConsentRequestResponse;
  }
  return executeProtocolConsentClient(
    { operationId: "getConsentRequest", environment: context.environment, path: consentRequestPath(id) },
    declaration,
    auth,
    options,
  );
}

/** Decides a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export async function decideProtocolConsentRequest(
  id: string,
  body: DecideConsentRequest,
  context: ProtocolConsentMutationContext,
  auth: BrowserAuthConfig,
  options: ConsentClientOptions = {},
): Promise<ProtocolConsentRequestResponse> {
  const declaration = resolveContractProtocolDeclaration(context);
  if (declaration === null) {
    return (await decideConsentRequest(id, body, context, auth, options)) as ProtocolConsentRequestResponse;
  }
  let validatedBody: DecideConsentRequest;
  try {
    validatedBody = JSON.parse(await encodeConsentJSON("DecideConsentRequest", body)) as DecideConsentRequest;
  } catch {
    invalid("Consent decision request is invalid.");
  }
  return executeProtocolConsentClient(
    {
      operationId: "decideConsentRequest",
      environment: context.environment,
      path: consentRequestPath(id),
      idempotencyKey: context.idempotencyKey,
      body: validatedBody,
    },
    declaration,
    auth,
    options,
  );
}
