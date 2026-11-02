import { endpointsFor, type SdkEnvironment } from "../generated/sdk-contract.ts";
import { OneSayError } from "../errors/onesay-error.ts";

export interface RealtimeConnectPlan {
  url: string;
  protocols: readonly ["onesay.realtime.v1"];
  ticketSingleUse: true;
  networkExecuted: false;
}

export function buildRealtimeConnectPlan(environment: SdkEnvironment, ticket: string): RealtimeConnectPlan {
  const normalized = ticket.trim();
  if (!normalized) throw new OneSayError("ticket_invalid", "Realtime ticket is required.", { retryable: false });
  const url = new URL(endpointsFor(environment).realtime);
  if (url.protocol !== "wss:") throw new OneSayError("protocol_version_unsupported", "Realtime endpoint must use wss.", { retryable: false });
  url.searchParams.set("ticket", normalized);
  return { url: url.toString(), protocols: ["onesay.realtime.v1"], ticketSingleUse: true, networkExecuted: false };
}
