import { createBrowserAuth, type BrowserAuthConfig } from "./auth/token-provider.ts";
import { BrowserControlClient, type FetchTransport } from "./control/client.ts";
import { resolveSdkEnvironment } from "./control/request-plan.ts";
import type { ContractProtocolOptions } from "./control/contract-protocol.ts";
import type { SdkEnvironment } from "./generated/sdk-contract.ts";
import { createRTCClient, type RTCClient } from "./rtc/client.ts";
import { TaskClient } from "./task/client.ts";

export type OneSayClientOptions = BrowserAuthConfig & ContractProtocolOptions & { environment?: SdkEnvironment; fetch?: FetchTransport };

/** The existing Control client and RTC facade share OneSay authentication. `environment` is optional: Production when absent. */
export class OneSayClient {
  readonly control: BrowserControlClient;
  readonly rtc: RTCClient;
  readonly tasks: TaskClient;
  constructor(options: OneSayClientOptions) {
    const auth = createBrowserAuth(options);
    this.rtc = createRTCClient(options);
    this.control = new BrowserControlClient(auth, {
      fetch: options.fetch,
      ...(options.contractProtocol === undefined ? {} : { contractProtocol: options.contractProtocol }),
      ...(options.registryDigest === undefined ? {} : { registryDigest: options.registryDigest }),
    });
    this.tasks = new TaskClient(this.control, resolveSdkEnvironment(options.environment));
  }
}
