import type { BrowserAuthConfig } from "../auth/token-provider.ts";
import type { SdkEnvironment } from "./sdk-contract.ts";
import type { SdkRegion } from "../control/region.ts";
import { type ControlExecutionOptions } from "../control/client.ts";
import { type CreateConsentRequest, type DecideConsentRequest, type ConsentRequestResponse } from "./consent-confirmation.ts";
export type ConsentClientOptions = Omit<ControlExecutionOptions, "decodeSuccessBody">;
export type ConsentClientContext = {
    environment?: SdkEnvironment;
    region?: SdkRegion | undefined;
};
export type ConsentMutationContext = ConsentClientContext & {
    idempotencyKey: string;
};
export declare function createConsentRequest(body: CreateConsentRequest, context: ConsentMutationContext, auth: BrowserAuthConfig, options?: ConsentClientOptions): Promise<ConsentRequestResponse>;
export declare function getConsentRequest(id: string, context: ConsentClientContext, auth: BrowserAuthConfig, options?: ConsentClientOptions): Promise<ConsentRequestResponse>;
export declare function decideConsentRequest(id: string, body: DecideConsentRequest, context: ConsentMutationContext, auth: BrowserAuthConfig, options?: ConsentClientOptions): Promise<ConsentRequestResponse>;
