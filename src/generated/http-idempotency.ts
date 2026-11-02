// Generated from canonical HTTP specs 8595001eed10f5fa56087cee0840cffbc26d186166f05a5f4a510c97c28943d6. DO NOT EDIT.
export const HTTP_IDEMPOTENCY_HEADER = "Idempotency-Key";
export const HTTP_IDEMPOTENCY_KEY_SCHEMA = {"type":"string","minLength":8,"maxLength":255,"pattern":"^[A-Za-z0-9._:-]+(?![\\s\\S])"} as const;
const keyPattern = new RegExp(HTTP_IDEMPOTENCY_KEY_SCHEMA.pattern);
export function isValidHTTPIdempotencyKey(value: unknown): value is string {
  return typeof value === "string" && value.length >= HTTP_IDEMPOTENCY_KEY_SCHEMA.minLength && value.length <= HTTP_IDEMPOTENCY_KEY_SCHEMA.maxLength && keyPattern.test(value);
}
