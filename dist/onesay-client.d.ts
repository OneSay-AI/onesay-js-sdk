import { type BrowserAuthConfig } from "./auth/token-provider.ts";
import { BrowserControlClient, type FetchTransport } from "./control/client.ts";
import type { ContractProtocolOptions } from "./control/contract-protocol.ts";
import type { SdkEnvironment } from "./generated/sdk-contract.ts";
import { type RTCClient } from "./rtc/client.ts";
import { TaskClient } from "./task/client.ts";
export type OneSayClientOptions = BrowserAuthConfig & ContractProtocolOptions & {
    environment?: SdkEnvironment;
    fetch?: FetchTransport;
};
/** The existing Control client and RTC facade share OneSay authentication. `environment` is optional: Production when absent. */
export declare class OneSayClient {
    readonly control: BrowserControlClient;
    readonly rtc: RTCClient;
    readonly tasks: TaskClient;
    constructor(options: OneSayClientOptions);
}
