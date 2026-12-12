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
import type {
  ConsentClientContext,
  ConsentClientOptions,
  ConsentMutationContext,
} from "../generated/consent-client.ts";
import { SPEC_SHA256 } from "../generated/spec-meta.ts";
import { executeControlRequest } from "./client.ts";
import {
  resolveContractProtocolDeclaration,
  type ContractProtocolDeclaration,
  type ContractProtocolOptions,
} from "./contract-protocol.ts";
import type { SdkRegion } from "./region.ts";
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
  server_bound?: { retention_days: number };
};

export type ProtocolConsentRequestResource = Omit<ConsentRequestResource, "presentation"> & {
  presentation: ProtocolConsentPresentation | null;
};

export type ProtocolConsentRequestResponse = {
  data: ProtocolConsentRequestResource;
};

export type ProtocolConsentClientContext = ConsentClientContext & ContractProtocolOptions & { region?: SdkRegion | undefined };
export type ProtocolConsentMutationContext = ConsentMutationContext & ContractProtocolOptions & { region?: SdkRegion | undefined };

/** Defining protocol identity of the released Consent Actions (current SDK contract protocol). */
const CONSENT_DEFINING_REGISTRY_DIGEST = SPEC_SHA256;
const CONSENT_REQUEST_ID = /^consreq_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const SOURCE_ID = /^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const USER_ID = /^usr_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const DEVICE_ID = /^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const DELEGATION_ID = /^dlg_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const RTC_CONNECT_P2_KEYS = new Set(["room_id", "app_session_id", "media_encryption", "microphone_source_id", "agent"]);

function isAllowedMicrophoneConsentActor(actorPrincipalId: unknown, delegationId: unknown): boolean {
  if (typeof actorPrincipalId !== "string") return false;
  if (delegationId === null) return USER_ID.test(actorPrincipalId);
  return typeof delegationId === "string" && DELEGATION_ID.test(delegationId) && DEVICE_ID.test(actorPrincipalId);
}

function isAllowedAgentConsentActor(actorPrincipalId: unknown, delegationId: unknown): boolean {
  return delegationId === null && typeof actorPrincipalId === "string" && USER_ID.test(actorPrincipalId);
}

function invalid(message: string, type = "sdk.consent_invalid"): never {
  throw new OneSayError("message_invalid", message, { retryable: false, type });
}

function extractRtcMicrophoneSource(action: unknown): {
  hasMicrophoneSource: boolean;
  hasAgent: boolean;
  microphoneSourceId?: string;
} {
  if (!isPlainObject(action) || action.action_id !== "rtc.connection.create") {
    return { hasMicrophoneSource: false, hasAgent: false };
  }
  const input = action.input;
  if (!isPlainObject(input)) {
    return { hasMicrophoneSource: false, hasAgent: false };
  }
  const hasMicrophoneSource = Object.hasOwn(input, "microphone_source_id");
  const hasAgent = Object.hasOwn(input, "agent");
  if (!hasMicrophoneSource && !hasAgent) {
    return { hasMicrophoneSource: false, hasAgent: false };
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
  if (hasMicrophoneSource) {
    const mic = input.microphone_source_id;
    if (typeof mic !== "string" || !SOURCE_ID.test(mic)) {
      invalid("Consent microphone_source_id must be a valid Source identifier.");
    }
    return {
      hasMicrophoneSource: true,
      hasAgent,
      microphoneSourceId: mic,
    };
  }
  return {
    hasMicrophoneSource: false,
    hasAgent: true,
  };
}

/**
 * The contract protocol that defines each rtc.connection.create Consent member, refused below it under an explicit declaration:
 * microphone_source_id 2, agent 3. Control defines the agent member in protocol 3 and refuses it below that with
 * capability_registry_mismatch, so a protocol 2 declaration that names agent is refused here first. No declaration is protocol 5.
 */
function requireRtcConnectionProtocol(
  declaration: ContractProtocolDeclaration | null,
  extracted: { hasMicrophoneSource: boolean; hasAgent: boolean },
  subject = "Consent rtc.connection.create",
  type = "sdk.consent_invalid",
): void {
  if (declaration === null) return;
  if (extracted.hasAgent && declaration.protocol < 3) invalid(`${subject} agent requires contractProtocol 3 or later.`, type);
  if (extracted.hasMicrophoneSource && declaration.protocol < 2) {
    invalid(`${subject} microphone_source_id requires contractProtocol 2 or later.`, type);
  }
}

/**
 * Normalizes a Consent action under an optional contract protocol declaration.
 * Omitting options defaults to contract protocol 5 (SPEC_SHA256); explicit protocol 1
 * declarations reject microphone_source_id and agent fail-closed.
 */
export async function normalizeProtocolConsentAction(
  action: ProtocolConsentAction,
  options?: ContractProtocolOptions,
): Promise<ProtocolConsentAction> {
  const declaration = resolveContractProtocolDeclaration(options);
  const extracted = extractRtcMicrophoneSource(action);
  if (extracted.hasMicrophoneSource || extracted.hasAgent) {
    requireRtcConnectionProtocol(declaration, extracted);
  }
  try {
    return await normalizeConsentAction(action as ConsentAction);
  } catch {
    invalid("Consent action is invalid.");
  }
}

/**
 * Validates and prepares a CreateConsentRequest under an optional contract protocol declaration.
 * Omitting options defaults to contract protocol 5 (SPEC_SHA256). While the HTTP
 * OneSay-Registry-Digest header carries any explicitly declared protocol view, the Consent JSON
 * body's registry_digest is always the Action's defining protocol identity
 * (CONSENT_DEFINING_REGISTRY_DIGEST = SPEC_SHA256 for Contract Protocol 5). Rejects non-matching
 * digests in the body, explicit protocol 1 microphone_source_id/agent, and invalid actor/delegation
 * combinations fail-closed.
 */
export async function prepareProtocolConsentRequest(
  request: ProtocolCreateConsentRequest,
  options?: ContractProtocolOptions,
): Promise<ProtocolCreateConsentRequest> {
  const declaration = resolveContractProtocolDeclaration(options);
  if (!isPlainObject(request)) invalid("Consent request must be an object.");
  if (request.registry_digest !== CONSENT_DEFINING_REGISTRY_DIGEST) {
    invalid("Consent request registry_digest must match the Action's defining contract protocol identity (contract protocol 5, SPEC_SHA256).");
  }
  const extracted = extractRtcMicrophoneSource(request.action);
  if (extracted.hasMicrophoneSource || extracted.hasAgent) {
    requireRtcConnectionProtocol(declaration, extracted);
    if (extracted.hasAgent && !isAllowedAgentConsentActor(request.actor_principal_id, request.delegation_id)) {
      invalid("Consent rtc.connection.create agent is only supported for direct user requests.");
    }
    if (extracted.hasMicrophoneSource && !isAllowedMicrophoneConsentActor(request.actor_principal_id, request.delegation_id)) {
      invalid("Consent microphone_source_id is only supported for direct user or delegated Device requests.");
    }
  }
  try {
    return JSON.parse(await encodeConsentJSON("CreateConsentRequest", request)) as ProtocolCreateConsentRequest;
  } catch {
    invalid("Consent request is invalid.");
  }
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
    invalid("Consent digest input registry_digest must match the Action's defining contract protocol identity (contract protocol 5, SPEC_SHA256).");
  }
  const extracted = extractRtcMicrophoneSource(input.action);
  if (extracted.hasMicrophoneSource || extracted.hasAgent) {
    requireRtcConnectionProtocol(declaration, extracted);
    if (extracted.hasAgent && !isAllowedAgentConsentActor(input.actor_principal_id, input.delegation_id)) {
      invalid("Consent rtc.connection.create agent is only supported for direct user requests.");
    }
    if (extracted.hasMicrophoneSource && !isAllowedMicrophoneConsentActor(input.actor_principal_id, input.delegation_id)) {
      invalid("Consent microphone_source_id is only supported for direct user or delegated Device requests.");
    }
  }
  try {
    return await consentActionDigest(input as ConsentDigestInput);
  } catch {
    invalid("Consent digest input is invalid.");
  }
}

/**
 * Strictly decodes a ConsentRequestResponse under an optional contract protocol declaration,
 * verifying canonical request_digest and delegating all schema/relation checks to the
 * generated validator. Omitting options defaults to contract protocol 5 (SPEC_SHA256); explicit
 * protocol 1 declarations reject microphone_source_id and agent fail-closed.
 */
export async function parseProtocolConsentRequestResponseJSON(
  wire: string | Uint8Array,
  options?: ContractProtocolOptions,
): Promise<ProtocolConsentRequestResponse> {
  const declaration = resolveContractProtocolDeclaration(options);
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
    extracted = isPlainObject(presentation)
      ? extractRtcMicrophoneSource(presentation.action)
      : { hasMicrophoneSource: false, hasAgent: false };
  } catch {
    invalid("Consent response presentation action is invalid.", "sdk.response_invalid");
  }
  requireRtcConnectionProtocol(declaration, extracted, "Consent response", "sdk.response_invalid");
  if (extracted.hasAgent && !isAllowedAgentConsentActor(data.actor_principal_id, data.delegation_id)) {
    invalid("Consent response agent actor or delegation is invalid.", "sdk.response_invalid");
  }
  if (extracted.hasMicrophoneSource && !isAllowedMicrophoneConsentActor(data.actor_principal_id, data.delegation_id)) {
    invalid("Consent response microphone_source_id actor or delegation is invalid.", "sdk.response_invalid");
  }
  try {
    return (await parseConsentRequestResponseJSON(wire)) as ProtocolConsentRequestResponse;
  } catch {
    invalid("Consent response is invalid.", "sdk.response_invalid");
  }
}

function consentRequestPath(id: string): Record<string, string> {
  if (typeof id !== "string" || !CONSENT_REQUEST_ID.test(id)) {
    invalid("Consent request ID is invalid.");
  }
  return { consent_request_id: id };
}

async function executeProtocolConsentClient(
  input: ControlRequestInput,
  declaration: ContractProtocolDeclaration | null,
  auth: BrowserAuthConfig,
  options: ConsentClientOptions,
): Promise<ProtocolConsentRequestResponse> {
  const limit = options.maxResponseBytes ?? CONSENT_LIMITS.max_response_bytes;
  if (!Number.isSafeInteger(limit) || limit < 1) {
    invalid("Response limit must be a positive safe integer.");
  }
  const protocolOptions = declaration === null ? undefined : { contractProtocol: declaration.protocol };
  const plan = await buildBrowserControlRequest(
    declaration === null ? input : { ...input, contractProtocol: declaration.protocol },
    auth,
  );
  const response = (await executeControlRequest(plan, {
    ...options,
    maxResponseBytes: Math.min(limit, CONSENT_LIMITS.max_response_bytes),
    decodeSuccessBody: (wire) => parseProtocolConsentRequestResponseJSON(wire, protocolOptions),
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
        ...(value.presentation?.server_bound === undefined ? {} : { server_bound: value.presentation.server_bound }),
      },
      protocolOptions,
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
  const protocolOptions = declaration === null ? undefined : { contractProtocol: declaration.protocol };
  const validatedBody = await prepareProtocolConsentRequest(body, protocolOptions);
  return executeProtocolConsentClient(
    {
      operationId: "createConsentRequest",
      environment: context.environment,
      ...(context.region === undefined ? {} : { region: context.region }),
      idempotencyKey: context.idempotencyKey,
      body: validatedBody,
    },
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
  return executeProtocolConsentClient(
    {
      operationId: "getConsentRequest",
      environment: context.environment,
      ...(context.region === undefined ? {} : { region: context.region }),
      path: consentRequestPath(id),
    },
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
      ...(context.region === undefined ? {} : { region: context.region }),
      path: consentRequestPath(id),
      idempotencyKey: context.idempotencyKey,
      body: validatedBody,
    },
    declaration,
    auth,
    options,
  );
}
