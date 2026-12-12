import { type SdkEnvironment } from "../generated/sdk-contract.ts";
import { type SdkRegion } from "../control/region.ts";
export interface RealtimeConnectPlan {
    url: string;
    protocols: readonly ["onesay.realtime.v1"];
    ticketSingleUse: true;
    networkExecuted: false;
}
/** `environment` may be undefined (Production). `region` may be omitted to use that environment's default region. */
export declare function buildRealtimeConnectPlan(environment: SdkEnvironment | undefined, ticket: string, region?: SdkRegion | undefined): RealtimeConnectPlan;
