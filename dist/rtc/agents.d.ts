import type { ControlRequestInput } from "../control/request-plan.ts";
import type { RTCAgents } from "./agent-types.ts";
import { operation } from "./operation.ts";
type AgentRequest = (input: Omit<ControlRequestInput, "environment">, scope: ReturnType<typeof operation>) => Promise<unknown>;
/** Internal composition only. No native object, authority cache or retry loop. */
export declare function createAgents(request: AgentRequest): RTCAgents;
export {};
