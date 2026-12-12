import { OneSayError } from "../errors/onesay-error.js";
import { SDK_REGIONS } from "../generated/sdk-regions.js";
const regionTables = SDK_REGIONS;
/** Returns true when `region` is declared under at least one compiled environment in SDK_REGIONS. */
export function isDeclaredSdkRegion(region) {
    if (typeof region !== "string" || region.length === 0)
        return false;
    return Object.values(regionTables).some((table) => Object.hasOwn(table.regions, region));
}
/** Returns true when `(environment, region)` is a declared own entry of SDK_REGIONS. */
export function isKnownSdkRegion(environment, region) {
    if (typeof environment !== "string" || !Object.hasOwn(regionTables, environment))
        return false;
    if (typeof region !== "string" || region.length === 0)
        return false;
    const table = regionTables[environment];
    return table !== undefined && Object.hasOwn(table.regions, region);
}
/**
 * Resolves `region` against the compiled SDK_REGIONS table for `environment`.
 * When `region` is undefined, returns the environment's `defaultRegion`.
 * Any unknown environment, empty/non-string region, or cross-environment mismatch fails closed.
 */
export function resolveSdkRegion(environment, region) {
    const table = typeof environment === "string" && Object.hasOwn(regionTables, environment) ? regionTables[environment] : undefined;
    if (table === undefined) {
        throw new OneSayError("message_invalid", "Unknown OneSay environment.", { retryable: false });
    }
    if (region === undefined)
        return table.defaultRegion;
    if (typeof region !== "string" || region.length === 0 || !Object.hasOwn(table.regions, region)) {
        throw new OneSayError("message_invalid", "Unknown OneSay region for the selected environment.", { retryable: false });
    }
    return region;
}
/** Resolves the frozen Control API and Realtime base URLs for `(environment, region)` from SDK_REGIONS. */
export function resolveSdkRegionEndpoints(environment, region) {
    const resolved = resolveSdkRegion(environment, region);
    const entry = regionTables[environment]?.regions[resolved];
    if (entry === undefined) {
        throw new OneSayError("message_invalid", "Unknown OneSay region for the selected environment.", { retryable: false });
    }
    return Object.freeze({ controlApi: entry.controlApi, realtime: entry.realtime });
}
/** Returns the deduplicated Realtime WebSocket origins declared across SDK_REGIONS plus optional extra entries. */
export function defaultAllowedRealtimeOrigins(extraEndpoints = []) {
    const origins = new Set();
    for (const table of Object.values(regionTables)) {
        for (const entry of Object.values(table.regions)) {
            origins.add(new URL(entry.realtime).origin);
        }
    }
    for (const entry of extraEndpoints) {
        origins.add(new URL(entry.realtime).origin);
    }
    return [...origins];
}
