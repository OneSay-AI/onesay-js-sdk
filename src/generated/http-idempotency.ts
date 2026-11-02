// Generated from canonical HTTP specs 2aba675c833e9cc5a384996cd259e900024f48a21f91649cac6456d9bc4eeec6. DO NOT EDIT.
export const HTTP_IDEMPOTENCY_HEADER = "Idempotency-Key";
export const HTTP_IDEMPOTENCY_KEY_SCHEMA = {"type":"string","minLength":8,"maxLength":255,"pattern":"^[A-Za-z0-9._:-]+(?![\\s\\S])"} as const;
const keyPattern = new RegExp(HTTP_IDEMPOTENCY_KEY_SCHEMA.pattern);
export function isValidHTTPIdempotencyKey(value: unknown): value is string {
  return typeof value === "string" && value.length >= HTTP_IDEMPOTENCY_KEY_SCHEMA.minLength && value.length <= HTTP_IDEMPOTENCY_KEY_SCHEMA.maxLength && keyPattern.test(value);
}
