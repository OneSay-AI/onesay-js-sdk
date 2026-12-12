import { createBrowserAuth } from "./auth/token-provider.js";
import { BrowserControlClient } from "./control/client.js";
import { resolveSdkEnvironment } from "./control/request-plan.js";
import { createRTCClient } from "./rtc/client.js";
import { TaskClient } from "./task/client.js";
/** The existing Control client and RTC facade share OneSay authentication. `environment` is optional (Production when absent) and `region` selects a compiled region for that environment. */
export class OneSayClient {
    control;
    rtc;
    tasks;
    constructor(options) {
        const auth = createBrowserAuth(options);
        this.rtc = createRTCClient(options);
        this.control = new BrowserControlClient(auth, {
            fetch: options.fetch,
            ...(options.region === undefined ? {} : { region: options.region }),
            ...(options.contractProtocol === undefined ? {} : { contractProtocol: options.contractProtocol }),
            ...(options.registryDigest === undefined ? {} : { registryDigest: options.registryDigest }),
        });
        this.tasks = new TaskClient(this.control, resolveSdkEnvironment(options.environment), options.region);
    }
}
