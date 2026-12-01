import { OneSayError } from "../errors/onesay-error.js";
function invalid(message) {
    throw new OneSayError("message_invalid", message, { retryable: false, type: "sdk.response_invalid" });
}
/**
 * Bounded UTF-8 and duplicate-key JSON parser for protocol-versioned response
 * extensions before delegating the base envelope to the generated schema parser.
 */
export function parseStrictWireJSON(wire, limits) {
    if (!Number.isSafeInteger(limits.maxBytes) || limits.maxBytes < 1 ||
        !Number.isSafeInteger(limits.tokens) || limits.tokens < 1 ||
        !Number.isSafeInteger(limits.depth) || limits.depth < 1) {
        invalid("Invalid JSON parser limits.");
    }
    let text;
    if (typeof wire === "string") {
        if (wire.length > limits.maxBytes || new TextEncoder().encode(wire).length > limits.maxBytes) {
            invalid("JSON payload exceeds the configured byte limit.");
        }
        text = wire;
    }
    else if (wire instanceof Uint8Array) {
        if (wire.byteLength > limits.maxBytes)
            invalid("JSON payload exceeds the configured byte limit.");
        try {
            text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(wire);
        }
        catch {
            invalid("JSON payload is not valid UTF-8.");
        }
    }
    else {
        invalid("JSON payload must be a string or Uint8Array.");
    }
    let cursor = 0;
    let tokens = 0;
    const bump = (depth) => {
        if (++tokens > limits.tokens || depth > limits.depth)
            invalid("JSON payload exceeds token or depth limits.");
    };
    const space = () => {
        while (cursor < text.length && /[ \t\r\n]/.test(text.charAt(cursor)))
            cursor++;
    };
    const readString = () => {
        if (text[cursor] !== '"')
            invalid("Expected JSON string.");
        const start = cursor++;
        while (cursor < text.length) {
            const ch = text[cursor++];
            if (ch === "\\") {
                cursor++;
                continue;
            }
            if (ch === '"') {
                try {
                    const decoded = JSON.parse(text.slice(start, cursor));
                    if (decoded.includes("\u0000") || /[\uD800-\uDFFF]/u.test(decoded)) {
                        invalid("JSON string contains forbidden code points.");
                    }
                    return decoded;
                }
                catch {
                    invalid("Malformed JSON string.");
                }
            }
        }
        invalid("Unterminated JSON string.");
    };
    const readValue = (depth) => {
        space();
        bump(depth);
        if (text[cursor] === "{") {
            cursor++;
            space();
            const keys = new Set();
            if (text[cursor] === "}") {
                cursor++;
                return;
            }
            for (;;) {
                bump(depth + 1);
                const key = readString();
                if (!key || keys.has(key))
                    invalid("JSON object contains an empty or duplicate key.");
                keys.add(key);
                space();
                if (text[cursor++] !== ":")
                    invalid("Expected colon after JSON object key.");
                readValue(depth + 2);
                space();
                const next = text[cursor++];
                if (next === "}")
                    return;
                if (next !== ",")
                    invalid("Expected comma or closing brace in JSON object.");
                space();
            }
        }
        if (text[cursor] === "[") {
            cursor++;
            space();
            if (text[cursor] === "]") {
                cursor++;
                return;
            }
            for (;;) {
                readValue(depth + 1);
                space();
                const next = text[cursor++];
                if (next === "]")
                    return;
                if (next !== ",")
                    invalid("Expected comma or closing bracket in JSON array.");
            }
        }
        if (text[cursor] === '"') {
            readString();
            return;
        }
        const start = cursor;
        while (cursor < text.length && !/[ \t\r\n,}\]]/.test(text.charAt(cursor)))
            cursor++;
        const raw = text.slice(start, cursor);
        if (!/^(?:true|false|null|0|[1-9][0-9]*)$/.test(raw))
            invalid("Unsupported JSON literal.");
    };
    space();
    if (text[cursor] !== "{")
        invalid("JSON root must be an object.");
    readValue(1);
    space();
    if (cursor !== text.length)
        invalid("Unexpected trailing content in JSON payload.");
    try {
        return JSON.parse(text);
    }
    catch {
        invalid("Malformed JSON payload.");
    }
}
export function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value) &&
        (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
