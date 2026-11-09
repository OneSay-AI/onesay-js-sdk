export declare const HTTP_IDEMPOTENCY_HEADER = "Idempotency-Key";
export declare const HTTP_IDEMPOTENCY_KEY_SCHEMA: {
    readonly type: "string";
    readonly minLength: 8;
    readonly maxLength: 255;
    readonly pattern: "^[A-Za-z0-9._:-]+(?![\\s\\S])";
};
export declare function isValidHTTPIdempotencyKey(value: unknown): value is string;
