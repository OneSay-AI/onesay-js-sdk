import { SDK_REGIONS, type SdkRegionEnvironment } from "../generated/sdk-regions.ts";
/** Valid region identifier for a given deployment environment in SDK_REGIONS. */
export type SdkRegionFor<E extends SdkRegionEnvironment = SdkRegionEnvironment> = keyof (typeof SDK_REGIONS)[E]["regions"] & string;
/** Union of all compiled deployment region identifiers declared in SDK_REGIONS. */
export type SdkRegion = {
    [E in SdkRegionEnvironment]: SdkRegionFor<E>;
}[SdkRegionEnvironment];
/** Resolved Control API and Realtime WebSocket base URLs for one (environment, region) pair. */
export interface SdkRegionEndpoints {
    readonly controlApi: string;
    readonly realtime: string;
}
/** Returns true when `region` is declared under at least one compiled environment in SDK_REGIONS. */
export declare function isDeclaredSdkRegion(region: unknown): region is SdkRegion;
/** Returns true when `(environment, region)` is a declared own entry of SDK_REGIONS. */
export declare function isKnownSdkRegion(environment: unknown, region: unknown): region is SdkRegion;
/**
 * Resolves `region` against the compiled SDK_REGIONS table for `environment`.
 * When `region` is undefined, returns the environment's `defaultRegion`.
 * Any unknown environment, empty/non-string region, or cross-environment mismatch fails closed.
 */
export declare function resolveSdkRegion(environment: string, region?: string | undefined): string;
/** Resolves the frozen Control API and Realtime base URLs for `(environment, region)` from SDK_REGIONS. */
export declare function resolveSdkRegionEndpoints(environment: string, region?: string | undefined): SdkRegionEndpoints;
/** Returns the deduplicated Realtime WebSocket origins declared across SDK_REGIONS plus optional extra entries. */
export declare function defaultAllowedRealtimeOrigins(extraEndpoints?: Iterable<{
    readonly realtime: string;
}>): string[];
