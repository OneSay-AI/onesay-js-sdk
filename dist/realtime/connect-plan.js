import { endpointsFor } from "../generated/sdk-contract.js";
import { resolveSdkRegionEndpoints } from "../control/region.js";
import { OneSayError } from "../errors/onesay-error.js";
import { DEFAULT_SDK_ENVIRONMENT } from "../control/request-plan.js";
/** `environment` may be undefined (Production). `region` may be omitted to use that environment's default region. */
export function buildRealtimeConnectPlan(environment = DEFAULT_SDK_ENVIRONMENT, ticket, region) {
    const normalized = ticket.trim();
    if (!normalized)
        throw new OneSayError("ticket_invalid", "Realtime ticket is required.", { retryable: false });
    const url = region === undefined
        ? new URL(endpointsFor(environment).realtime)
        : new URL(resolveSdkRegionEndpoints(environment, region).realtime);
    if (url.protocol !== "wss:")
        throw new OneSayError("protocol_version_unsupported", "Realtime endpoint must use wss.", { retryable: false });
    url.searchParams.set("ticket", normalized);
    return { url: url.toString(), protocols: ["onesay.realtime.v1"], ticketSingleUse: true, networkExecuted: false };
}
