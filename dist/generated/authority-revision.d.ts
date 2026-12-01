export declare const AUTHORITY_REVISION_SPEC_SHA256 = "b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7";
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
