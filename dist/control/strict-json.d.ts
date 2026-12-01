export interface StrictWireJSONLimits {
    maxBytes: number;
    tokens: number;
    depth: number;
}
/**
 * Bounded UTF-8 and duplicate-key JSON parser for protocol-versioned response
 * extensions before delegating the base envelope to the generated schema parser.
 */
export declare function parseStrictWireJSON(wire: string | Uint8Array, limits: StrictWireJSONLimits): unknown;
export declare function isPlainObject(value: unknown): value is Record<string, unknown>;
