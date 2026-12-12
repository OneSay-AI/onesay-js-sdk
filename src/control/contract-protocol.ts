import { OneSayError } from "../errors/onesay-error.ts";
import type { SdkPublicApiOperationId } from "../generated/sdk-contract.ts";
import { SPEC_SHA256 } from "../generated/spec-meta.ts";

/** Request header declaring the caller's contract protocol digest on admitting operations. */
export const CONTRACT_PROTOCOL_HEADER = "OneSay-Registry-Digest" as const;

/** Frozen contract protocol identities selectable by callers declaring a protocol view. */
export const CONTRACT_PROTOCOL_IDENTITIES = Object.freeze({
  1: "9b51fe333df7b3136d2eb20bc0725b810663a40bf66dc62ae234d1f593d850bf",
  2: "c372c6fc5dab8ed24436d6fcb6585f4d12ff4dd9ba5a94e9e7f466847194c959",
  3: "c9b916e050fc3a91e086ee2b8ea6dc49d5ca6fe5dc70eb66422df07750f17cbe",
  4: "7b6208391d017afd946df1f141590365c6c8f66d178eefdda04bf5f0ea257f72",
  5: SPEC_SHA256,
  6: "a4c96fea09f5a2f0b9dd7587208f2d85a7c51db65a6b53a283a3960d8460c24b",
  7: "24a36dbdc049996010ac0bfe5a209967d9f23dc7f7915a7f979363eb9f1fedd5",
  8: "4f49b0e27f0fd7c3e158ea8b64a6b3225de862aed4745483342ffbc789b60227",
} as const);

export type ContractProtocolVersion = keyof typeof CONTRACT_PROTOCOL_IDENTITIES;

export interface ContractProtocolOptions {
  /** Optional contract protocol version to declare via OneSay-Registry-Digest on admitting operations. */
  contractProtocol?: ContractProtocolVersion;
  /** Optional frozen 64-hex contract protocol identity matching one of CONTRACT_PROTOCOL_IDENTITIES. */
  registryDigest?: string;
}

export type ContractProtocolDeclaration = Readonly<{
  protocol: ContractProtocolVersion;
  registryDigest: string;
}>;

/** Released SDK operations that admit the OneSay-Registry-Digest protocol declaration header. */
export const CONTRACT_PROTOCOL_DECLARATION_OPERATIONS: ReadonlySet<SdkPublicApiOperationId> = new Set<SdkPublicApiOperationId>([
  "archiveAgentDefinition",
  "clearAgentDefinitionBrainSecret",
  "createAgentDefinition",
  "createConsentRequest",
  "createDelegation",
  "createRTCConnection",
  "createWebhookEndpoint",
  "decideConsentRequest",
  "deleteWebhookEndpoint",
  "disableWebhookEndpoint",
  "enableWebhookEndpoint",
  "getAgentDefinition",
  "getConsentRequest",
  "getRTCMediaKeys",
  "getWebhookEndpoint",
  "grantAgentCallVisitorContentConsent",
  "grantVisitorContentConsent",
  "joinAgentCall",
  "listAgentDefinitionVersions",
  "listAgentDefinitions",
  "listWebhookEndpoints",
  "registerAgentCallApplication",
  "revokeAgentCallApplication",
  "rotateWebhookEndpointSecret",
  "sayAgentExecution",
  "setAgentDefinitionBrainSecret",
  "startAgentCall",
  "updateAgentDefinition",
  "updateWebhookEndpoint",
  "withdrawAgentCallVisitorContentConsent",
  "withdrawVisitorContentConsent",
]);

const PROTOCOL_BY_DIGEST: ReadonlyMap<string, ContractProtocolVersion> = new Map(
  (Object.entries(CONTRACT_PROTOCOL_IDENTITIES) as [string, string][]).map(([version, digest]) => [
    digest,
    Number(version) as ContractProtocolVersion,
  ]),
);

function invalidProtocol(message: string): never {
  throw new OneSayError("message_invalid", message, { retryable: false });
}

/** Returns the frozen 64-hex registry digest for a supported contract protocol version. */
export function contractProtocolIdentity(protocol: ContractProtocolVersion): string {
  if (typeof protocol !== "number" || !Number.isSafeInteger(protocol) || !Object.hasOwn(CONTRACT_PROTOCOL_IDENTITIES, protocol)) {
    invalidProtocol("Unsupported OneSay contract protocol version.");
  }
  return CONTRACT_PROTOCOL_IDENTITIES[protocol];
}

/**
 * Resolves an optional contract protocol declaration. When neither option is
 * supplied, returns null so requests preserve default contract protocol 5 behavior.
 */
export function resolveContractProtocolDeclaration(options?: ContractProtocolOptions): ContractProtocolDeclaration | null {
  if (options === undefined) return null;
  if (options === null || typeof options !== "object" || Array.isArray(options)) {
    invalidProtocol("Invalid OneSay contract protocol options.");
  }
  const hasProtocol = options.contractProtocol !== undefined;
  const hasDigest = options.registryDigest !== undefined;
  if (!hasProtocol && !hasDigest) return null;

  let protocol: ContractProtocolVersion | undefined;
  let registryDigest: string | undefined;

  if (hasProtocol) {
    registryDigest = contractProtocolIdentity(options.contractProtocol!);
    protocol = options.contractProtocol!;
  }
  if (hasDigest) {
    const raw = options.registryDigest;
    if (typeof raw !== "string" || !/^[a-f0-9]{64}(?![\s\S])/.test(raw)) {
      invalidProtocol("Invalid OneSay contract protocol registryDigest.");
    }
    const matched = PROTOCOL_BY_DIGEST.get(raw);
    if (matched === undefined) {
      invalidProtocol("Unknown OneSay contract protocol registryDigest.");
    }
    if (protocol !== undefined && matched !== protocol) {
      invalidProtocol("contractProtocol and registryDigest refer to different contract protocols.");
    }
    protocol = matched;
    registryDigest = raw;
  }
  return Object.freeze({ protocol: protocol!, registryDigest: registryDigest! });
}
