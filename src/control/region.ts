import { OneSayError } from "../errors/onesay-error.ts";
import { SDK_REGIONS, type SdkRegionEnvironment } from "../generated/sdk-regions.ts";

/** Valid region identifier for a given deployment environment in SDK_REGIONS. */
export type SdkRegionFor<E extends SdkRegionEnvironment = SdkRegionEnvironment> = keyof (typeof SDK_REGIONS)[E]["regions"] & string;

/** Union of all compiled deployment region identifiers declared in SDK_REGIONS. */
export type SdkRegion = { [E in SdkRegionEnvironment]: SdkRegionFor<E> }[SdkRegionEnvironment];

/** Resolved Control API and Realtime WebSocket base URLs for one (environment, region) pair. */
export interface SdkRegionEndpoints {
  readonly controlApi: string;
  readonly realtime: string;
}

type EnvironmentRegionTable = Readonly<{
  defaultRegion: string;
  regions: Readonly<Record<string, SdkRegionEndpoints & { readonly jurisdiction: string }>>;
}>;

const regionTables = SDK_REGIONS as Readonly<Record<string, EnvironmentRegionTable>>;

/** Returns true when `region` is declared under at least one compiled environment in SDK_REGIONS. */
export function isDeclaredSdkRegion(region: unknown): region is SdkRegion {
  if (typeof region !== "string" || region.length === 0) return false;
  return Object.values(regionTables).some((table) => Object.hasOwn(table.regions, region));
}

/** Returns true when `(environment, region)` is a declared own entry of SDK_REGIONS. */
export function isKnownSdkRegion(environment: unknown, region: unknown): region is SdkRegion {
  if (typeof environment !== "string" || !Object.hasOwn(regionTables, environment)) return false;
  if (typeof region !== "string" || region.length === 0) return false;
  const table = regionTables[environment];
  return table !== undefined && Object.hasOwn(table.regions, region);
}

/**
 * Resolves `region` against the compiled SDK_REGIONS table for `environment`.
 * When `region` is undefined, returns the environment's `defaultRegion`.
 * Any unknown environment, empty/non-string region, or cross-environment mismatch fails closed.
 */
export function resolveSdkRegion(environment: string, region?: string | undefined): string {
  const table = typeof environment === "string" && Object.hasOwn(regionTables, environment) ? regionTables[environment] : undefined;
  if (table === undefined) {
    throw new OneSayError("message_invalid", "Unknown OneSay environment.", { retryable: false });
  }
  if (region === undefined) return table.defaultRegion;
  if (typeof region !== "string" || region.length === 0 || !Object.hasOwn(table.regions, region)) {
    throw new OneSayError("message_invalid", "Unknown OneSay region for the selected environment.", { retryable: false });
  }
  return region;
}

/** Resolves the frozen Control API and Realtime base URLs for `(environment, region)` from SDK_REGIONS. */
export function resolveSdkRegionEndpoints(environment: string, region?: string | undefined): SdkRegionEndpoints {
  const resolved = resolveSdkRegion(environment, region);
  const entry = regionTables[environment]?.regions[resolved];
  if (entry === undefined) {
    throw new OneSayError("message_invalid", "Unknown OneSay region for the selected environment.", { retryable: false });
  }
  return Object.freeze({ controlApi: entry.controlApi, realtime: entry.realtime });
}

/** Returns the deduplicated Realtime WebSocket origins declared across SDK_REGIONS plus optional extra entries. */
export function defaultAllowedRealtimeOrigins(extraEndpoints: Iterable<{ readonly realtime: string }> = []): string[] {
  const origins = new Set<string>();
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
