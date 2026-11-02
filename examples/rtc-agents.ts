import { OneSayClient, type RTCCreateAgentOptions, type RTCAgentExecution } from "../src/index.js";

/** Existing authorized Room/AppSession/publications and explicit mutation keys
 * come from the application. This example neither grants nor confirms Consent.
 * No media starts merely by importing it. Errors remain visible to the caller. */
export async function requestAgentStop(client: OneSayClient, input: RTCCreateAgentOptions & { idempotencyKey: string }, stopKey: string): Promise<{
  created: RTCAgentExecution; stopRequested: RTCAgentExecution; observed: RTCAgentExecution;
}> {
  if (input.idempotencyKey === stopKey) throw new TypeError("Create and stop require distinct mutation keys.");
  const created = await client.rtc.agents.create(input);
  const stopRequested = await client.rtc.agents.stop(created.roomId, created.agentExecutionId, { idempotencyKey: stopKey });
  const observed = await client.rtc.agents.get(created.roomId, created.agentExecutionId);
  // Return what the server observed; pending stop is not reported as stopped.
  return { created, stopRequested, observed };
}
