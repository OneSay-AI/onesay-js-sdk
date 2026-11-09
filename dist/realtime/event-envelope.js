import { REALTIME_CONTROL_ENVELOPE, REALTIME_SERVER_EVENT_NAMES, REALTIME_CLIENT_MESSAGE_NAMES } from "../generated/sdk-contract.js";
import { validRealtimeTimestamp } from "./timestamp.js";
import { requireDelegationSelection } from "../delegation/selection.js";
const schema = REALTIME_CONTROL_ENVELOPE;
const fields = new Set(Object.keys(schema.properties));
const serverTypes = new Set(REALTIME_SERVER_EVENT_NAMES);
const clientTypes = new Set(REALTIME_CLIENT_MESSAGE_NAMES);
const messageID = new RegExp(schema.properties.id.pattern);
const traceID = new RegExp(schema.properties.trace_id.pattern);
function isRealtimeEnvelope(value, types) {
    if (schema.required.some((field) => !Object.hasOwn(value, field)) ||
        Object.keys(value).some((field) => !fields.has(field)) ||
        value.v !== schema.properties.v.const || typeof value.type !== "string" || !types.has(value.type) ||
        typeof value.id !== "string" || value.id.length < schema.properties.id.minLength ||
        value.id.length > schema.properties.id.maxLength || !messageID.test(value.id) ||
        !validRealtimeTimestamp(value.sent_at) ||
        typeof value.data !== "object" || value.data === null || Array.isArray(value.data))
        return false;
    if (Object.hasOwn(value, "trace_id") && (typeof value.trace_id !== "string" ||
        value.trace_id.length < schema.properties.trace_id.minLength ||
        value.trace_id.length > schema.properties.trace_id.maxLength || !traceID.test(value.trace_id)))
        return false;
    // JavaScript cannot preserve integer identity outside its exact numeric range.
    if (Object.hasOwn(value, "event_sequence") && (typeof value.event_sequence !== "number" ||
        !Number.isSafeInteger(value.event_sequence) || value.event_sequence < schema.properties.event_sequence.minimum))
        return false;
    return true;
}
export function isRealtimeServerEnvelope(value) {
    return !Object.hasOwn(value, "delegation_id") && isRealtimeEnvelope(value, serverTypes);
}
export function isRealtimeClientEnvelope(value) {
    if (!isRealtimeEnvelope(value, clientTypes))
        return false;
    if (Object.hasOwn(value, "delegation_id")) {
        try {
            requireDelegationSelection("realtime", value.type, value.delegation_id);
        }
        catch {
            return false;
        }
    }
    return true;
}
