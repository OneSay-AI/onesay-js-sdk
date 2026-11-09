export declare const AUTHORITY_REVISION_SPEC_SHA256 = "9b51fe333df7b3136d2eb20bc0725b810663a40bf66dc62ae234d1f593d850bf";
export declare const AUTHORITY_REVISION_MAX = "9223372036854775807";
declare const revisionBrand: unique symbol;
export type AuthorityRevision = string & {
    readonly [revisionBrand]: true;
};
export declare function isAuthorityRevision(value: unknown): value is AuthorityRevision;
export declare function parseAuthorityRevision(value: unknown): AuthorityRevision;
export declare function parseAuthorityRevisionJSON(text: string): AuthorityRevision;
export declare function compareAuthorityRevisions(left: unknown, right: unknown): -1 | 0 | 1;
export {};
