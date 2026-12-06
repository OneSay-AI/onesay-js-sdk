import { type SdkEnvironment } from "../generated/sdk-contract.ts";
export interface RealtimeConnectPlan {
    url: string;
    protocols: readonly ["onesay.realtime.v1"];
    ticketSingleUse: true;
    networkExecuted: false;
}
/** `environment` may be undefined: Production. */
export declare function buildRealtimeConnectPlan(environment: SdkEnvironment | undefined, ticket: string): RealtimeConnectPlan;
