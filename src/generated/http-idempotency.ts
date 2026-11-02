// Generated from canonical HTTP specs 9ad51f9e74b80e0c0e3171156a09e99e40bcc44c583f7ac2b2eb4992913e88dd. DO NOT EDIT.
export const HTTP_IDEMPOTENCY_HEADER = "Idempotency-Key";
export const HTTP_IDEMPOTENCY_KEY_SCHEMA = {"type":"string","minLength":8,"maxLength":255,"pattern":"^[A-Za-z0-9._:-]+(?![\\s\\S])"} as const;
const keyPattern = new RegExp(HTTP_IDEMPOTENCY_KEY_SCHEMA.pattern);
export function isValidHTTPIdempotencyKey(value: unknown): value is string {
  return typeof value === "string" && value.length >= HTTP_IDEMPOTENCY_KEY_SCHEMA.minLength && value.length <= HTTP_IDEMPOTENCY_KEY_SCHEMA.maxLength && keyPattern.test(value);
}
