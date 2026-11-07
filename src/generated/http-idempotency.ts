// Generated from canonical HTTP specs 5d678b03c11ddf98e2d3d8def0f2083c6509ee3664afa2116dc9e23705f3e53b. DO NOT EDIT.
export const HTTP_IDEMPOTENCY_HEADER = "Idempotency-Key";
export const HTTP_IDEMPOTENCY_KEY_SCHEMA = {"type":"string","minLength":8,"maxLength":255,"pattern":"^[A-Za-z0-9._:-]+(?![\\s\\S])"} as const;
const keyPattern = new RegExp(HTTP_IDEMPOTENCY_KEY_SCHEMA.pattern);
export function isValidHTTPIdempotencyKey(value: unknown): value is string {
  return typeof value === "string" && value.length >= HTTP_IDEMPOTENCY_KEY_SCHEMA.minLength && value.length <= HTTP_IDEMPOTENCY_KEY_SCHEMA.maxLength && keyPattern.test(value);
}
