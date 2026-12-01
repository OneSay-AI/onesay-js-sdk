import type { BrowserAuthConfig } from "../auth/token-provider.ts";
import { type ConsentAction, type ConsentDigestInput, type ConsentRequestResource, type ConsentRtcConnectionCreateInput, type CreateConsentRequest, type DecideConsentRequest } from "../generated/consent-confirmation.ts";
import { type ConsentClientContext, type ConsentClientOptions, type ConsentMutationContext } from "../generated/consent-client.ts";
import { type ContractProtocolOptions } from "./contract-protocol.ts";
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
};
export type ProtocolConsentRequestResource = Omit<ConsentRequestResource, "presentation"> & {
    presentation: ProtocolConsentPresentation | null;
};
export type ProtocolConsentRequestResponse = {
    data: ProtocolConsentRequestResource;
};
export type ProtocolConsentClientContext = ConsentClientContext & ContractProtocolOptions;
export type ProtocolConsentMutationContext = ConsentMutationContext & ContractProtocolOptions;
/**
 * Normalizes a Consent action under an optional contract protocol declaration.
 * Protocol 1 requests delegate unchanged to the generated closed-schema validator.
 */
export declare function normalizeProtocolConsentAction(action: ProtocolConsentAction, options?: ContractProtocolOptions): Promise<ProtocolConsentAction>;
/**
 * Validates and prepares a CreateConsentRequest under an optional contract protocol declaration.
 * While the HTTP OneSay-Registry-Digest header carries the caller's declared protocol view (e.g.
 * protocol 2), the Consent JSON body's registry_digest is always the Action's defining protocol
 * identity (CONTRACT_PROTOCOL_IDENTITIES[1] for all 24 Protocol 1 actions, including
 * rtc.connection.create with microphone_source_id for direct users and delegated Devices). Rejects
 * protocol-2/3/4 digests in the body and invalid actor/delegation combinations fail-closed.
 */
export declare function prepareProtocolConsentRequest(request: ProtocolCreateConsentRequest, options?: ContractProtocolOptions): Promise<ProtocolCreateConsentRequest>;
/**
 * Computes the canonical Consent action digest under an optional contract protocol declaration.
 * Preparation helper only; never constitutes a receipt or authority.
 */
export declare function protocolConsentActionDigest(input: ProtocolConsentDigestInput, options?: ContractProtocolOptions): Promise<string>;
/**
 * Strictly decodes a ConsentRequestResponse under an optional contract protocol declaration,
 * verifying canonical request_digest and delegating all base schema/relation checks to the
 * generated Protocol 1 validator.
 */
export declare function parseProtocolConsentRequestResponseJSON(wire: string | Uint8Array, options?: ContractProtocolOptions): Promise<ProtocolConsentRequestResponse>;
/** Creates a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export declare function createProtocolConsentRequest(body: ProtocolCreateConsentRequest, context: ProtocolConsentMutationContext, auth: BrowserAuthConfig, options?: ConsentClientOptions): Promise<ProtocolConsentRequestResponse>;
/** Reads a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export declare function getProtocolConsentRequest(id: string, context: ProtocolConsentClientContext, auth: BrowserAuthConfig, options?: ConsentClientOptions): Promise<ProtocolConsentRequestResponse>;
/** Decides a Consent request with optional contract protocol declaration (OneSay-Registry-Digest). */
export declare function decideProtocolConsentRequest(id: string, body: DecideConsentRequest, context: ProtocolConsentMutationContext, auth: BrowserAuthConfig, options?: ConsentClientOptions): Promise<ProtocolConsentRequestResponse>;
