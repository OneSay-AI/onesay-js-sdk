import { type SdkEnvironment } from "../generated/sdk-contract.ts";
export interface RealtimeConnectPlan {
    url: string;
    protocols: readonly ["onesay.realtime.v1"];
    ticketSingleUse: true;
    networkExecuted: false;
}
export declare function buildRealtimeConnectPlan(environment: SdkEnvironment, ticket: string): RealtimeConnectPlan;
