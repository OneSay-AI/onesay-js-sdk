import { endpointsFor, type SdkEnvironment } from "../generated/sdk-contract.ts";
import { resolveSdkRegionEndpoints, type SdkRegion } from "../control/region.ts";
import { OneSayError } from "../errors/onesay-error.ts";
import { DEFAULT_SDK_ENVIRONMENT } from "../control/request-plan.ts";

export interface RealtimeConnectPlan {
  url: string;
  protocols: readonly ["onesay.realtime.v1"];
  ticketSingleUse: true;
  networkExecuted: false;
}

/** `environment` may be undefined (Production). `region` may be omitted to use that environment's default region. */
export function buildRealtimeConnectPlan(
  environment: SdkEnvironment = DEFAULT_SDK_ENVIRONMENT,
  ticket: string,
  region?: SdkRegion | undefined,
): RealtimeConnectPlan {
  const normalized = ticket.trim();
  if (!normalized) throw new OneSayError("ticket_invalid", "Realtime ticket is required.", { retryable: false });
  const url = region === undefined
    ? new URL(endpointsFor(environment).realtime)
    : new URL(resolveSdkRegionEndpoints(environment, region).realtime);
  if (url.protocol !== "wss:") throw new OneSayError("protocol_version_unsupported", "Realtime endpoint must use wss.", { retryable: false });
  url.searchParams.set("ticket", normalized);
  return { url: url.toString(), protocols: ["onesay.realtime.v1"], ticketSingleUse: true, networkExecuted: false };
}
