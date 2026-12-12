import type { BrowserAuthConfig } from "../auth/token-provider.ts";
import { type ConsentAction, type ConsentDigestInput, type ConsentRequestResource, type ConsentRtcConnectionCreateInput, type CreateConsentRequest, type DecideConsentRequest } from "../generated/consent-confirmation.ts";
import type { ConsentClientContext, ConsentClientOptions, ConsentMutationContext } from "../generated/consent-client.ts";
import { type ContractProtocolOptions } from "./contract-protocol.ts";
import type { SdkRegion } from "./region.ts";
export type Protocol2RtcConnectionCreateInput = ConsentRtcConnectionCreateInput & {
    microphone_source_id?: string;
};
export type ProtocolConsentAction = ConsentAction | {
    action_id: "rtc.connection.create";
    input: Protocol2RtcConnectionCreateInput;
};
export type ProtocolCreateConsentRequest = Omit<CreateConsentRequest, "action"> & {
    action: ProtocolConsentAction;
};
export type ProtocolConsentDigestInput = Omit<ConsentDigestInput, "action"> & {
    action: ProtocolConsentAction;
};
export type ProtocolConsentPresentation = {
    wording_text: string;
    action: ProtocolConsentAction;
    server_bound?: {
        retention_days: number;
    };
};
export type ProtocolConsentRequestResource = Omit<ConsentRequestResource, "presentation"> & {
    presentation: ProtocolConsentPresentation | null;
};
export type ProtocolConsentRequestResponse = {
    data: ProtocolConsentRequestResource;
};
export type ProtocolConsentClientContext = ConsentClientContext & ContractProtocolOptions & {
    region?: SdkRegion | undefined;
};
export type ProtocolConsentMutationContext = ConsentMutationContext & ContractProtocolOptions & {
    region?: SdkRegion | undefined;
};
/**
 * Normalizes a Consent action under an optional contract protocol declaration.
 * Omitting options defaults to contract protocol 5 (SPEC_SHA256); explicit protocol 1
 * declarations reject microphone_source_id and agent fail-closed.
 */
export declare function normalizeProtocolConsentAction(action: ProtocolConsentAction, options?: ContractProtocolOptions): Promise<ProtocolConsentAction>;
/**
 * Validates and prepares a CreateConsentRequest under an optional contract protocol declaration.
 * Omitting options defaults to contract protocol 5 (SPEC_SHA256). While the HTTP
 * OneSay-Registry-Digest header carries any explicitly declared protocol view, the Consent JSON
 * body's registry_digest is always the Action's defining protocol identity
 * (CONSENT_DEFINING_REGISTRY_DIGEST = SPEC_SHA256 for Contract Protocol 5). Rejects non-matching
 * digests in the body, explicit protocol 1 microphone_source_id/agent, and invalid actor/delegation
 * combinations fail-closed.
 */
export declare function prepareProtocolConsentRequest(request: ProtocolCreateConsentRequest, options?: ContractProtocolOptions): Promise<ProtocolCreateConsentRequest>;
/**
 * Computes the canonical Consent action digest under an optional contract protocol declaration.
 * Preparation helper only; never constitutes a receipt or authority.
 */
export declare function protocolConsentActionDigest(input: ProtocolConsentDigestInput, options?: ContractProtocolOptions): Promise<string>;
/**
 * Strictly decodes a ConsentRequestResponse under an optional contract protocol declaration,
 * verifying canonical request_digest and delegating all schema/relation checks to the
 * generated validator. Omitting options defaults to contract protocol 5 (SPEC_SHA256); explicit
 * protocol 1 declarations reject microphone_source_id and agent fail-closed.
 */
export declare function parseProtocolConsentRequestResponseJSON(wire: string | Uint8Array, options?: ContractProtocolOptions): Promise<ProtocolConsentRequestResponse>;
/** Creates a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export declare function createProtocolConsentRequest(body: ProtocolCreateConsentRequest, context: ProtocolConsentMutationContext, auth: BrowserAuthConfig, options?: ConsentClientOptions): Promise<ProtocolConsentRequestResponse>;
/** Reads a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export declare function getProtocolConsentRequest(id: string, context: ProtocolConsentClientContext, auth: BrowserAuthConfig, options?: ConsentClientOptions): Promise<ProtocolConsentRequestResponse>;
/** Decides a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export declare function decideProtocolConsentRequest(id: string, body: DecideConsentRequest, context: ProtocolConsentMutationContext, auth: BrowserAuthConfig, options?: ConsentClientOptions): Promise<ProtocolConsentRequestResponse>;
