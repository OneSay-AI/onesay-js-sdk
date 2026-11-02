import { delegationExecutionAction } from "../generated/delegation-execution.ts";
import { parseDelegationSelectorJSON } from "../generated/delegation.ts";
import { OneSayError } from "../errors/onesay-error.ts";

// A selector is a request precondition, never an identity or permission grant.
export function requireDelegationSelection(transport: string, operation: string, value: unknown): string {
  try {
    if (typeof value !== "string" || !delegationExecutionAction(transport, operation)) throw new RangeError("unsupported selection");
    return parseDelegationSelectorJSON(JSON.stringify({ delegation_id: value })).delegation_id;
  } catch {
    throw new OneSayError("message_invalid", "The delegation selection is invalid for this operation.", { retryable: false });
  }
}
