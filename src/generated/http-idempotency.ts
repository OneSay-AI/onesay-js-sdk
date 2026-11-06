// Generated from canonical HTTP specs 72b893daba963adf5bc0dcb81ab01349f55f8b7822e2737e935c7660836fa8bf. DO NOT EDIT.
export const HTTP_IDEMPOTENCY_HEADER = "Idempotency-Key";
export const HTTP_IDEMPOTENCY_KEY_SCHEMA = {"type":"string","minLength":8,"maxLength":255,"pattern":"^[A-Za-z0-9._:-]+(?![\\s\\S])"} as const;
const keyPattern = new RegExp(HTTP_IDEMPOTENCY_KEY_SCHEMA.pattern);
export function isValidHTTPIdempotencyKey(value: unknown): value is string {
  return typeof value === "string" && value.length >= HTTP_IDEMPOTENCY_KEY_SCHEMA.minLength && value.length <= HTTP_IDEMPOTENCY_KEY_SCHEMA.maxLength && keyPattern.test(value);
}
