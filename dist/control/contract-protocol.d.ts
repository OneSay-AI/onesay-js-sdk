import type { SdkPublicApiOperationId } from "../generated/sdk-contract.ts";
/** Request header declaring the caller's contract protocol digest on admitting operations. */
export declare const CONTRACT_PROTOCOL_HEADER: "OneSay-Registry-Digest";
/** Frozen contract protocol identities selectable by callers declaring a protocol view. */
export declare const CONTRACT_PROTOCOL_IDENTITIES: Readonly<{
    readonly 1: "9b51fe333df7b3136d2eb20bc0725b810663a40bf66dc62ae234d1f593d850bf";
    readonly 2: "c372c6fc5dab8ed24436d6fcb6585f4d12ff4dd9ba5a94e9e7f466847194c959";
    readonly 3: "c9b916e050fc3a91e086ee2b8ea6dc49d5ca6fe5dc70eb66422df07750f17cbe";
    readonly 4: "7b6208391d017afd946df1f141590365c6c8f66d178eefdda04bf5f0ea257f72";
    readonly 5: "b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7";
    readonly 6: "a4c96fea09f5a2f0b9dd7587208f2d85a7c51db65a6b53a283a3960d8460c24b";
    readonly 7: "24a36dbdc049996010ac0bfe5a209967d9f23dc7f7915a7f979363eb9f1fedd5";
    readonly 8: "4f49b0e27f0fd7c3e158ea8b64a6b3225de862aed4745483342ffbc789b60227";
}>;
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
export declare const CONTRACT_PROTOCOL_DECLARATION_OPERATIONS: ReadonlySet<SdkPublicApiOperationId>;
/** Returns the frozen 64-hex registry digest for a supported contract protocol version. */
export declare function contractProtocolIdentity(protocol: ContractProtocolVersion): string;
/**
 * Resolves an optional contract protocol declaration. When neither option is
 * supplied, returns null so requests preserve default contract protocol 5 behavior.
 */
export declare function resolveContractProtocolDeclaration(options?: ContractProtocolOptions): ContractProtocolDeclaration | null;
