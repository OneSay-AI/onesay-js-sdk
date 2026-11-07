// Generated from canonical specs 5d678b03c11ddf98e2d3d8def0f2083c6509ee3664afa2116dc9e23705f3e53b. DO NOT EDIT.
export const AUTHORITY_REVISION_SPEC_SHA256 = "5d678b03c11ddf98e2d3d8def0f2083c6509ee3664afa2116dc9e23705f3e53b";
export const AUTHORITY_REVISION_MAX = "9223372036854775807";
declare const revisionBrand: unique symbol;
export type AuthorityRevision = string & { readonly [revisionBrand]: true };

export function isAuthorityRevision(value: unknown): value is AuthorityRevision {
  if (typeof value !== "string" || value.length < 1 || value.length > 19 || value.charAt(0) < "1" || value.charAt(0) > "9") return false;
  for (let index = 1; index < value.length; index++) if (value.charAt(index) < "0" || value.charAt(index) > "9") return false;
  return value.length < 19 || value <= AUTHORITY_REVISION_MAX;
}
export function parseAuthorityRevision(value: unknown): AuthorityRevision {
  if (!isAuthorityRevision(value)) throw new RangeError("message_invalid");
  return value;
}
export function parseAuthorityRevisionJSON(text: string): AuthorityRevision {
  if (typeof text !== "string") throw new RangeError("message_invalid");
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new RangeError("message_invalid"); }
  return parseAuthorityRevision(value);
}
export function compareAuthorityRevisions(left: unknown, right: unknown): -1 | 0 | 1 {
  const a = parseAuthorityRevision(left), b = parseAuthorityRevision(right);
  if (a === b) return 0;
  return a.length !== b.length ? (a.length < b.length ? -1 : 1) : (a < b ? -1 : 1);
}
