import { delegationExecutionAction } from "../generated/delegation-execution.js";
import { parseDelegationSelectorJSON } from "../generated/delegation.js";
import { OneSayError } from "../errors/onesay-error.js";
// A selector is a request precondition, never an identity or permission grant.
export function requireDelegationSelection(transport, operation, value) {
    try {
        if (typeof value !== "string" || !delegationExecutionAction(transport, operation))
            throw new RangeError("unsupported selection");
        return parseDelegationSelectorJSON(JSON.stringify({ delegation_id: value })).delegation_id;
    }
    catch {
        throw new OneSayError("message_invalid", "The delegation selection is invalid for this operation.", { retryable: false });
    }
}
