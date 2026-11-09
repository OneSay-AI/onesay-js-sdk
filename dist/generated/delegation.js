export const DELEGATION_SPEC_SHA256 = "9b51fe333df7b3136d2eb20bc0725b810663a40bf66dc62ae234d1f593d850bf";
export const DELEGATION_LIMITS = { "max_ttl_seconds": 900, "max_bindings": 16, "max_request_bytes": 32768, "max_response_bytes": 131072, "json_max_tokens": 32768, "json_max_depth": 32 };
function wireStable(value) {
    if (Array.isArray(value))
        return '[' + value.map(wireStable).join(',') + ']';
    if (value !== null && typeof value === "object")
        return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + wireStable(value[key])).join(',') + '}';
    return JSON.stringify(value);
}
function createWireSchemaMatcher(wireDefinitions, resolveRef, validateReference, validTimestamp) {
    const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
    function matchesWireSchema(value, schema) {
        if (schema.$ref) {
            const target = resolveRef(schema.$ref);
            if (!target || !matchesWireSchema(value, target) || !validateReference(schema.$ref, value))
                return false;
        }
        if (schema.anyOf && !schema.anyOf.some(branch => matchesWireSchema(value, branch)))
            return false;
        if (schema.allOf && !schema.allOf.every(branch => matchesWireSchema(value, branch)))
            return false;
        if (schema.if) {
            const branch = matchesWireSchema(value, schema.if) ? schema.then : schema.else;
            if (branch && !matchesWireSchema(value, branch))
                return false;
        }
        if (own(schema, "const") && wireStable(value) !== wireStable(schema.const))
            return false;
        if (schema.enum && !schema.enum.some(item => wireStable(value) === wireStable(item)))
            return false;
        if (schema.type === "null" && value !== null)
            return false;
        if (schema.type === "boolean" && typeof value !== "boolean")
            return false;
        if (schema.type === "integer" && (typeof value !== "number" || !Number.isSafeInteger(value)))
            return false;
        if (schema.type === "string" && typeof value !== "string")
            return false;
        if (schema.type === "array" && !Array.isArray(value))
            return false;
        if (schema.type === "object" && (value === null || typeof value !== "object" || Array.isArray(value)))
            return false;
        if (typeof value === "number" && ((schema.minimum !== undefined && value < schema.minimum) || (schema.maximum !== undefined && value > schema.maximum)))
            return false;
        if (typeof value === "string") {
            const length = [...value].length;
            if ((schema.minLength !== undefined && length < schema.minLength) || (schema.maxLength !== undefined && length > schema.maxLength))
                return false;
            if (schema.pattern && !new RegExp(schema.pattern).test(value))
                return false;
            if (schema.format === "date-time" && !validTimestamp(value))
                return false;
        }
        if (Array.isArray(value)) {
            if ((schema.minItems !== undefined && value.length < schema.minItems) || (schema.maxItems !== undefined && value.length > schema.maxItems))
                return false;
            if (schema.items && !value.every(item => matchesWireSchema(item, schema.items)))
                return false;
            if (schema.contains && !value.some(item => matchesWireSchema(item, schema.contains)))
                return false;
            if (schema.uniqueItems && new Set(value.map(wireStable)).size !== value.length)
                return false;
        }
        if (value !== null && typeof value === "object" && !Array.isArray(value)) {
            const object = value;
            if (schema.required?.some(key => !own(object, key)))
                return false;
            if (schema.maxProperties !== undefined && Object.keys(object).length > schema.maxProperties)
                return false;
            for (const key of Object.keys(object)) {
                if (schema.propertyNames && !matchesWireSchema(key, schema.propertyNames))
                    return false;
                if ((!schema.properties || !own(schema.properties, key)) && typeof schema.additionalProperties === 'object' && !matchesWireSchema(object[key], schema.additionalProperties))
                    return false;
                if (schema.additionalProperties === false && (!schema.properties || !own(schema.properties, key)))
                    return false;
                if (schema.properties && own(schema.properties, key) && !matchesWireSchema(object[key], schema.properties[key]))
                    return false;
            }
        }
        return true;
    }
    return matchesWireSchema;
}
// JSON.parse alone silently replaces duplicate keys. This bounded pass checks
// decoded key identity before that standard parser constructs the owned value.
function parseStrictWireJSON(text, limits) {
    const invalid = () => { throw new RangeError("message_invalid"); };
    if (!Number.isSafeInteger(limits.tokens) || limits.tokens < 1 || !Number.isSafeInteger(limits.depth) || limits.depth < 1)
        invalid();
    let cursor = 0, tokens = 0;
    const bump = (depth) => {
        if (++tokens > limits.tokens || depth > limits.depth)
            invalid();
    };
    const space = () => { while (cursor < text.length && /[ \t\r\n]/.test(text.charAt(cursor)))
        cursor++; };
    const string = () => {
        if (text[cursor] !== '"')
            return invalid();
        const start = cursor++;
        while (cursor < text.length) {
            const character = text[cursor++];
            if (character === '\\') {
                cursor++;
                continue;
            }
            if (character === '"') {
                try {
                    const decoded = JSON.parse(text.slice(start, cursor));
                    // Native owned strings cannot contain NUL or unpaired surrogates.
                    if (decoded.includes('\u0000') || /[\uD800-\uDFFF]/u.test(decoded))
                        return invalid();
                    return decoded;
                }
                catch {
                    return invalid();
                }
            }
        }
        return invalid();
    };
    const value = (depth) => {
        space();
        bump(depth);
        if (text[cursor] === '{') {
            cursor++;
            space();
            const keys = new Set();
            if (text[cursor] === '}') {
                cursor++;
                return;
            }
            for (;;) {
                bump(depth + 1);
                const key = string();
                if (!key || keys.has(key))
                    invalid();
                keys.add(key);
                space();
                if (text[cursor++] !== ':')
                    invalid();
                value(depth + 2);
                space();
                const next = text[cursor++];
                if (next === '}')
                    return;
                if (next !== ',')
                    invalid();
                space();
            }
        }
        if (text[cursor] === '[') {
            cursor++;
            space();
            if (text[cursor] === ']') {
                cursor++;
                return;
            }
            for (;;) {
                value(depth + 1);
                space();
                const next = text[cursor++];
                if (next === ']')
                    return;
                if (next !== ',')
                    invalid();
            }
        }
        if (text[cursor] === '"') {
            string();
            return;
        }
        const start = cursor;
        while (cursor < text.length && !/[ \t\r\n,}\]]/.test(text.charAt(cursor)))
            cursor++;
        const raw = text.slice(start, cursor);
        if (!/^(?:true|false|null|0|[1-9][0-9]*)$/.test(raw))
            invalid();
    };
    space();
    if (limits.root !== "value" && text[cursor] !== '{')
        invalid();
    value(1);
    space();
    if (cursor !== text.length)
        invalid();
    try {
        return JSON.parse(text);
    }
    catch {
        return invalid();
    }
}
const canonicalActionTrimSpace = (value) => value.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, "");
function createActionInputValueRules(limits, validateRequirements, invalid) {
    const byteLength = (value) => new TextEncoder().encode(value).length;
    const normalizeAction = (action) => {
        const value = structuredClone(action), input = value.input;
        if (value.action_id === "room.create") {
            // Unicode whitespace trimming, including NEL and excluding BOM.
            input.name = canonicalActionTrimSpace(input.name);
            if (!input.name || byteLength(input.name) > limits.max_room_name_utf8_bytes)
                invalid();
            if (input.ttl_seconds === undefined)
                input.ttl_seconds = 900;
            if (input.metadata === undefined)
                input.metadata = {};
            for (const [key, text] of Object.entries(input.metadata)) {
                if (canonicalActionTrimSpace(key) !== key || byteLength(key) > limits.max_room_metadata_key_utf8_bytes || byteLength(text) > limits.max_room_metadata_value_utf8_bytes)
                    invalid();
            }
        }
        if (value.action_id === "signal.open" && byteLength(input.client_signal_stream_id) > limits.max_client_signal_id_utf8_bytes)
            invalid();
        if (value.action_id === "application.requirements.replace" && !validateRequirements(input))
            invalid();
        if (value.action_id === "rtc.packet.policy.update") {
            const streams = input.streams;
            if (streams !== undefined && ((streams.send_topics.length > 0) !== (streams.send_to_participant_ids.length > 0) ||
                (streams.receive_topics.length > 0) !== (streams.receive_from_participant_ids.length > 0) ||
                streams.max_concurrent_streams > streams.max_stream_ids))
                invalid();
            const rpc = input.rpc;
            if (rpc !== undefined && ((rpc.send_methods.length > 0) !== (rpc.send_to_participant_ids.length > 0) ||
                (rpc.receive_methods.length > 0) !== (rpc.receive_from_participant_ids.length > 0) ||
                rpc.max_concurrent_requests > rpc.max_request_ids))
                invalid();
            if (new Set([...input.send_to_participant_ids, ...input.receive_from_participant_ids,
                ...(streams?.send_to_participant_ids ?? []), ...(streams?.receive_from_participant_ids ?? []),
                ...(rpc?.send_to_participant_ids ?? []), ...(rpc?.receive_from_participant_ids ?? [])]).size > 64)
                invalid();
        }
        return value;
    };
    return Object.freeze({ normalizeAction });
}
// The canonical JSON value encoding.
const invalidCanonicalJSON = () => { throw new RangeError("consent_request_mismatch"); };
const compareUTF8 = (left, right) => {
    const a = new TextEncoder().encode(left), b = new TextEncoder().encode(right);
    for (let i = 0; i < Math.min(a.length, b.length); i++)
        if (a[i] !== b[i])
            return a[i] - b[i];
    return a.length - b.length;
};
const stringJSON = (value) => JSON.stringify(value).replace(/[<>&\u2028\u2029]/gu, character => "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"));
// The canonical JSON string escaping; no locale-dependent ordering or
// floating-point revision conversion. This encodes values only; it never proves a Human decision or current authority.
function canonicalConsentJSON(value) {
    if (typeof value === "string")
        return stringJSON(value);
    if (value === null || typeof value === "boolean")
        return JSON.stringify(value);
    if (typeof value === "number") {
        if (!Number.isSafeInteger(value) || value < 0 || Object.is(value, -0))
            invalidCanonicalJSON();
        return String(value);
    }
    if (Array.isArray(value))
        return "[" + value.map(canonicalConsentJSON).join(",") + "]";
    if (value && typeof value === "object")
        return "{" + Object.keys(value).sort((a, b) => compareUTF8(a, b)).map(key => stringJSON(key) + ":" + canonicalConsentJSON(value[key])).join(",") + "}";
    return invalidCanonicalJSON();
}
function createDelegationValueRules(model, rules, actionLimits, invalid) {
    const { normalizeAction } = createActionInputValueRules(actionLimits, () => false, invalid);
    const normalizedBinding = (binding) => {
        const rule = rules[binding.action_id];
        if (!rule)
            return invalid();
        const action = normalizeAction({ action_id: binding.action_id, input: binding.action_input });
        if (binding.resource.type !== rule.resource_type || binding.resource.id !== action.input[rule.resource_id_field])
            invalid();
        return action;
    };
    const time = (value) => BigInt(Date.parse(value.slice(0, 19) + "Z") / 1000) * 1000000000n + BigInt((value[19] === "." ? value.slice(20, -1) : "").padEnd(9, "0"));
    const resource = (value) => {
        const created = time(value.created_at), expires = time(value.expires_at), observed = time(value.observed_at);
        if (expires <= created || expires - created > BigInt(model.limits.max_ttl_seconds) * 1000000000n || observed < created)
            invalid();
        if (value.revoked_at !== null) {
            const revoked = time(value.revoked_at);
            if (revoked < created || revoked > observed || value.state !== "revoked")
                invalid();
        }
        else if (value.state !== (observed >= expires ? "expired" : "active"))
            invalid();
        for (const binding of value.bindings) {
            if (binding.resource.type === "project_environment" && binding.resource.id !== value.environment_id)
                invalid();
            if (canonicalConsentJSON(binding.required_grants) !== canonicalConsentJSON(rules[binding.action_id].required_grants))
                invalid();
        }
    };
    const validate = (name, value) => {
        if (name === "DelegationBinding")
            normalizedBinding(value);
        if (name === "CreateDelegationRequest") {
            const seen = new Set();
            for (const binding of value.bindings) {
                const action = normalizedBinding(binding);
                for (const field of ["project_id", "environment_id"])
                    if (action.input[field] !== undefined && action.input[field] !== value[field])
                        invalid();
                const identity = canonicalConsentJSON({ resource: binding.resource, action });
                if (seen.has(identity))
                    invalid();
                seen.add(identity);
            }
        }
        if (name === "DelegationResource")
            resource(value);
        if (name === "DelegationResponse")
            resource(value.data);
        if (name === "DelegationListResponse") {
            const ids = new Set();
            for (const item of value.data) {
                resource(item);
                if (ids.has(item.id))
                    invalid();
                ids.add(item.id);
                for (const field of ["organization_id", "project_id", "environment_id", "delegator_principal_id"])
                    if (item[field] !== value.data[0][field])
                        invalid();
            }
        }
    };
    const bindingDigestInput = (request, binding) => ({
        organization_id: request.organization_id, project_id: request.project_id, environment_id: request.environment_id,
        action: normalizedBinding(binding), resource: structuredClone(binding.resource),
    });
    const normalizeInput = (name, input) => {
        if (!["CreateDelegationRequest", "DelegationSelector"].includes(name))
            return invalid();
        const value = structuredClone(input);
        validate(name, value);
        if (name === "CreateDelegationRequest")
            for (const binding of value.bindings)
                binding.action_input = normalizedBinding(binding).input;
        return value;
    };
    return Object.freeze({ validate, bindingDigestInput, normalizeInput });
}
// RFC 3339 calendar/grammar validation, without Date.parse normalization or
// precision loss. This validates a possible leap-second position, not whether
// an authority announced a leap second for that date.
function validRealtimeTimestamp(value) {
    if (typeof value !== "string")
        return false;
    const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})[Tt]([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.[0-9]+)?([Zz]|([+-])([0-9]{2}):([0-9]{2}))$/.exec(value);
    if (!match || match[0] !== value)
        return false;
    const [, yearText, monthText, dayText, hourText, minuteText, secondText, zone, sign, offsetHour, offsetMinute] = match;
    const year = Number(yearText), month = Number(monthText), day = Number(dayText);
    const hour = Number(hourText), minute = Number(minuteText), second = Number(secondText);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const monthDays = days[month - 1];
    if (monthDays === undefined || month < 1 || month > 12 || day < 1 || day > monthDays || hour > 23 || minute > 59 || second > 60)
        return false;
    let offset = 0;
    if (zone !== "Z" && zone !== "z") {
        if (Number(offsetHour) > 23 || Number(offsetMinute) > 59)
            return false;
        offset = (Number(offsetHour) * 60 + Number(offsetMinute)) * (sign === "-" ? -1 : 1);
    }
    const utcMinute = hour * 60 + minute - offset;
    return second < 60 || (utcMinute === 1439 && day === monthDays) || (utcMinute === -1 && day === 1);
}
const delegationDefinitions = { "ActionRoomCreateInput": { "type": "object", "required": ["project_id", "environment_id", "name", "max_participants"], "properties": { "project_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^prj_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "environment_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "name": { "type": "string", "minLength": 1, "maxLength": 200 }, "max_participants": { "type": "integer", "minimum": 1, "maximum": 100 }, "ttl_seconds": { "type": "integer", "minimum": 60, "maximum": 86400, "default": 900 }, "metadata": { "type": "object", "maxProperties": 32, "propertyNames": { "minLength": 1, "maxLength": 64 }, "additionalProperties": { "type": "string", "maxLength": 512 } } }, "additionalProperties": false }, "ActionRoomCloseInput": { "type": "object", "required": ["room_id"], "properties": { "room_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "ActionSignalOpenInput": { "type": "object", "required": ["kind", "source_id", "format", "client_signal_stream_id", "room_id", "participant_id"], "properties": { "kind": { "type": "string", "const": "audio" }, "source_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "format": { "type": "object", "required": ["codec", "sample_rate", "channels"], "properties": { "codec": { "type": "string", "const": "pcm_s16le" }, "sample_rate": { "type": "integer", "const": 16000 }, "channels": { "type": "integer", "const": 1 } }, "additionalProperties": false }, "client_signal_stream_id": { "type": "string", "minLength": 1, "maxLength": 128 }, "room_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "participant_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "ActionTaskCancelInput": { "type": "object", "required": ["task_id"], "properties": { "task_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^task_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "ActionAppSessionCreateInput": { "$ref": "#/components/schemas/CreateAppSessionRequest" }, "CreateAppSessionRequest": { "type": "object", "required": ["application_id", "device_id", "environment_id", "expected_requirement_revision", "expected_report_revision", "registry_digest", "ttl_seconds"], "properties": { "application_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^app_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "device_id": { "anyOf": [{ "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, { "type": "null" }] }, "environment_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "expected_requirement_revision": { "anyOf": [{ "$ref": "#/components/schemas/AuthorityRevision" }, { "type": "null" }] }, "expected_report_revision": { "anyOf": [{ "$ref": "#/components/schemas/AuthorityRevision" }, { "type": "null" }] }, "registry_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "ttl_seconds": { "type": "integer", "minimum": 1, "maximum": 1200 } }, "additionalProperties": false, "allOf": [{ "if": { "type": "object", "properties": { "device_id": { "type": "null" } }, "required": ["device_id"] }, "then": { "type": "object", "properties": { "device_id": { "type": "null" }, "expected_requirement_revision": { "type": "null" }, "expected_report_revision": { "type": "null" } }, "required": ["device_id", "expected_requirement_revision", "expected_report_revision"] }, "else": { "type": "object", "properties": { "device_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "expected_requirement_revision": { "$ref": "#/components/schemas/AuthorityRevision" } }, "required": ["device_id", "expected_requirement_revision"] } }] }, "AuthorityRevision": { "title": "Platform authority revision", "description": "Server-issued positive decimal revision, exact across all consumers; this value alone grants no authority.", "type": "string", "minLength": 1, "maxLength": 19, "pattern": "^(?:[1-9][0-9]{0,17}|[1-8][0-9]{18}|9[0-1][0-9]{17}|92[0-1][0-9]{16}|922[0-2][0-9]{15}|9223[0-2][0-9]{14}|92233[0-6][0-9]{13}|922337[0-1][0-9]{12}|92233720[0-2][0-9]{10}|922337203[0-5][0-9]{9}|9223372036[0-7][0-9]{8}|92233720368[0-4][0-9]{7}|922337203685[0-3][0-9]{6}|9223372036854[0-6][0-9]{5}|92233720368547[0-6][0-9]{4}|922337203685477[0-4][0-9]{3}|9223372036854775[0-7][0-9]{2}|922337203685477580[0-6]|9223372036854775807)(?![\\s\\S])" }, "ActionAppSessionCloseInput": { "$ref": "#/components/schemas/AppSessionSelector" }, "AppSessionSelector": { "type": "object", "required": ["app_session_id"], "properties": { "app_session_id": { "type": "string", "minLength": 34, "maxLength": 34, "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "ActionAppSessionRevokeInput": { "$ref": "#/components/schemas/AppSessionSelector" }, "ActionRtcConnectionCreateInput": { "type": "object", "required": ["room_id", "app_session_id"], "properties": { "room_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "app_session_id": { "type": "string", "minLength": 34, "maxLength": 34, "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "media_encryption": { "type": "string", "enum": ["e2ee"] } }, "additionalProperties": false }, "ActionRtcConnectionRevokeInput": { "type": "object", "required": ["connection_id"], "properties": { "connection_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "ActionRtcPublicationCreateInput": { "type": "object", "required": ["room_id", "app_session_id", "connection_id", "connection_generation", "source_id", "profile", "media_direction"], "properties": { "room_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "app_session_id": { "type": "string", "minLength": 34, "maxLength": 34, "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "connection_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "connection_generation": { "type": "integer", "minimum": 1, "maximum": 9007199254740991 }, "source_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "profile": { "type": "string", "enum": ["audio.rtc.v1", "data.rtc.v1"] }, "media_direction": { "type": "string", "const": "input" } }, "additionalProperties": false }, "ActionRtcPublicationEndInput": { "type": "object", "required": ["room_id", "publication_id"], "properties": { "room_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "publication_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "ActionRtcSubscriptionUpdateInput": { "type": "object", "required": ["room_id", "app_session_id", "connection_id", "connection_generation", "expected_policy_version", "publication_ids"], "properties": { "room_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "app_session_id": { "type": "string", "minLength": 34, "maxLength": 34, "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "connection_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "connection_generation": { "type": "integer", "minimum": 1, "maximum": 9007199254740991 }, "expected_policy_version": { "type": "integer", "minimum": 0, "maximum": 9007199254740990 }, "publication_ids": { "type": "array", "minItems": 0, "maxItems": 8, "uniqueItems": true, "items": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } } }, "additionalProperties": false }, "ActionRtcPacketPolicyUpdateInput": { "type": "object", "required": ["room_id", "app_session_id", "connection_id", "connection_generation", "expected_policy_version", "send_topics", "receive_topics", "send_to_participant_ids", "receive_from_participant_ids", "reliable_max_wire_bytes", "lossy_max_wire_bytes", "packets_per_second", "packet_burst", "bytes_per_second", "byte_burst"], "properties": { "room_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "app_session_id": { "type": "string", "minLength": 34, "maxLength": 34, "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "connection_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "connection_generation": { "type": "integer", "minimum": 1, "maximum": 9007199254740991 }, "expected_policy_version": { "type": "integer", "minimum": 0, "maximum": 9007199254740990 }, "send_topics": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 5, "maxLength": 64, "pattern": "^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])" } }, "receive_topics": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 5, "maxLength": 64, "pattern": "^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])" } }, "send_to_participant_ids": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "receive_from_participant_ids": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "reliable_max_wire_bytes": { "type": "integer", "minimum": 0, "maximum": 15360 }, "lossy_max_wire_bytes": { "type": "integer", "minimum": 0, "maximum": 1024 }, "packets_per_second": { "type": "integer", "minimum": 1, "maximum": 1000 }, "packet_burst": { "type": "integer", "minimum": 1, "maximum": 1000 }, "bytes_per_second": { "type": "integer", "minimum": 1, "maximum": 1048576 }, "byte_burst": { "type": "integer", "minimum": 1, "maximum": 1048576 }, "streams": { "type": "object", "required": ["send_topics", "receive_topics", "send_to_participant_ids", "receive_from_participant_ids", "max_stream_bytes", "max_duration_ms", "max_concurrent_streams", "max_stream_ids", "max_frames_per_stream", "max_wire_bytes"], "properties": { "send_topics": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 5, "maxLength": 64, "pattern": "^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])" } }, "receive_topics": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 5, "maxLength": 64, "pattern": "^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])" } }, "send_to_participant_ids": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "receive_from_participant_ids": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "max_stream_bytes": { "type": "integer", "minimum": 1, "maximum": 1048576 }, "max_duration_ms": { "type": "integer", "minimum": 1, "maximum": 60000 }, "max_concurrent_streams": { "type": "integer", "minimum": 1, "maximum": 8 }, "max_stream_ids": { "type": "integer", "minimum": 1, "maximum": 64 }, "max_frames_per_stream": { "type": "integer", "minimum": 1, "maximum": 256 }, "max_wire_bytes": { "type": "integer", "minimum": 1, "maximum": 65536 } }, "additionalProperties": false }, "rpc": { "type": "object", "required": ["send_methods", "receive_methods", "send_to_participant_ids", "receive_from_participant_ids", "max_payload_bytes", "max_duration_ms", "max_concurrent_requests", "max_request_ids", "max_frames_per_request", "max_wire_bytes"], "properties": { "send_methods": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 5, "maxLength": 64, "pattern": "^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])" } }, "receive_methods": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 5, "maxLength": 64, "pattern": "^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])" } }, "send_to_participant_ids": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "receive_from_participant_ids": { "type": "array", "minItems": 0, "maxItems": 32, "uniqueItems": true, "items": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "max_payload_bytes": { "type": "integer", "minimum": 1, "maximum": 65536 }, "max_duration_ms": { "type": "integer", "minimum": 1, "maximum": 60000 }, "max_concurrent_requests": { "type": "integer", "minimum": 1, "maximum": 8 }, "max_request_ids": { "type": "integer", "minimum": 1, "maximum": 64 }, "max_frames_per_request": { "type": "integer", "minimum": 1, "maximum": 256 }, "max_wire_bytes": { "type": "integer", "minimum": 1, "maximum": 65536 } }, "additionalProperties": false } }, "additionalProperties": false }, "DelegationBinding": { "anyOf": [{ "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "room.create" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "project_environment" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionRoomCreateInput" } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "room.close" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "room" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionRoomCloseInput" } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "signal.open" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "source" }, "id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionSignalOpenInput" } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "task.cancel" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "task" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^task_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionTaskCancelInput" } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "app.session.create" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "project_environment" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionAppSessionCreateInput" } }, "additionalProperties": false, "allOf": [{ "type": "object", "properties": { "action_input": { "type": "object", "properties": { "device_id": { "type": "string" } }, "required": ["device_id"] } }, "required": ["action_input"] }] }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "app.session.close" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "app_session" }, "id": { "type": "string", "minLength": 34, "maxLength": 34, "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionAppSessionCloseInput" } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "app.session.revoke" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "app_session" }, "id": { "type": "string", "minLength": 34, "maxLength": 34, "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionAppSessionRevokeInput" } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "rtc.connection.create" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "room" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionRtcConnectionCreateInput" } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "rtc.connection.revoke" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "connection" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionRtcConnectionRevokeInput" } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "rtc.publication.create" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "source" }, "id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionRtcPublicationCreateInput" } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "rtc.publication.end" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "publication" }, "id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionRtcPublicationEndInput" } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "rtc.subscription.update" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "connection" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionRtcSubscriptionUpdateInput" } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input"], "properties": { "action_id": { "type": "string", "const": "rtc.packet.policy.update" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "connection" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input": { "$ref": "#/components/schemas/ActionRtcPacketPolicyUpdateInput" } }, "additionalProperties": false }] }, "CreateDelegationRequest": { "type": "object", "required": ["organization_id", "project_id", "environment_id", "delegate_principal_id", "purpose", "bindings", "ttl_seconds"], "properties": { "organization_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^org_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "project_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^prj_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "environment_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "delegate_principal_id": { "anyOf": [{ "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^svc_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }] }, "client_application_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^app_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "purpose": { "type": "string", "const": "m1.canonical_action_execution" }, "bindings": { "type": "array", "minItems": 1, "maxItems": 16, "uniqueItems": true, "items": { "$ref": "#/components/schemas/DelegationBinding" } }, "ttl_seconds": { "type": "integer", "minimum": 1, "maximum": 900 } }, "additionalProperties": false }, "CreateStandingDelegationRequest": { "type": "object", "required": ["organization_id", "project_id", "environment_id", "delegate_principal_id", "purpose"], "properties": { "organization_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^org_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "project_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^prj_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "environment_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "delegate_principal_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "purpose": { "type": "string", "maxLength": 64, "const": "m1.canonical_action_execution" } }, "additionalProperties": false }, "RevokeDelegationRequest": { "type": "object", "required": [], "properties": {}, "additionalProperties": false }, "ConsentExecutionBinding": { "type": "object", "required": ["operation_id", "idempotency_key_digest"], "properties": { "operation_id": { "type": "string", "enum": ["createDelegation", "revokeDelegation", "createStandingDelegation", "revokeStandingDelegation", "rest:createRoom", "rest:closeRoom", "rest:cancelTask", "rest:createAppSession", "rest:closeAppSession", "rest:revokeAppSession", "rest:createRTCConnection", "rest:revokeRTCConnection", "rest:createRTCPublication", "rest:endRTCPublication", "rest:updateRTCSubscriptions", "rest:updateRTCPacketPolicy", "realtime:signal.open", "realtime:task.cancel"] }, "idempotency_key_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" } }, "additionalProperties": false }, "DelegationTimestamp": { "type": "string", "minLength": 20, "maxLength": 30, "format": "date-time", "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])" }, "DelegationBindingSnapshot": { "anyOf": [{ "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "room.create" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "project_environment" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 1, "maxItems": 1, "uniqueItems": true, "items": { "type": "string", "enum": ["room.create"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "room.close" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "room" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 1, "maxItems": 1, "uniqueItems": true, "items": { "type": "string", "enum": ["room.close"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "signal.open" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "source" }, "id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 2, "maxItems": 2, "uniqueItems": true, "items": { "type": "string", "enum": ["signal.audio.publish", "source.use"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "task.cancel" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "task" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^task_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 1, "maxItems": 1, "uniqueItems": true, "items": { "type": "string", "enum": ["task.cancel"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "app.session.create" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "project_environment" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 1, "maxItems": 1, "uniqueItems": true, "items": { "type": "string", "enum": ["app.session.create"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "app.session.close" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "app_session" }, "id": { "type": "string", "minLength": 34, "maxLength": 34, "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 1, "maxItems": 1, "uniqueItems": true, "items": { "type": "string", "enum": ["app.session.close"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "app.session.revoke" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "app_session" }, "id": { "type": "string", "minLength": 34, "maxLength": 34, "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 1, "maxItems": 1, "uniqueItems": true, "items": { "type": "string", "enum": ["app.session.revoke"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "rtc.connection.create" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "room" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 1, "maxItems": 1, "uniqueItems": true, "items": { "type": "string", "enum": ["room.join"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "rtc.connection.revoke" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "connection" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 1, "maxItems": 1, "uniqueItems": true, "items": { "type": "string", "enum": ["room.join"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "rtc.publication.create" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "source" }, "id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 2, "maxItems": 2, "uniqueItems": true, "items": { "type": "string", "enum": ["room.join", "source.use"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "rtc.publication.end" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "publication" }, "id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 1, "maxItems": 1, "uniqueItems": true, "items": { "type": "string", "enum": ["room.join"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "rtc.subscription.update" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "connection" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 2, "maxItems": 2, "uniqueItems": true, "items": { "type": "string", "enum": ["room.join", "rtc.subscription.configure"] } } }, "additionalProperties": false }, { "type": "object", "required": ["action_id", "resource", "action_input_digest", "required_grants"], "properties": { "action_id": { "type": "string", "const": "rtc.packet.policy.update" }, "resource": { "type": "object", "required": ["type", "id"], "properties": { "type": { "type": "string", "const": "connection" }, "id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "action_input_digest": { "type": "string", "minLength": 64, "maxLength": 64, "pattern": "^[a-f0-9]{64}(?![\\s\\S])" }, "required_grants": { "type": "array", "minItems": 2, "maxItems": 2, "uniqueItems": true, "items": { "type": "string", "enum": ["room.join", "rtc.packet.configure"] } } }, "additionalProperties": false }] }, "DelegationResource": { "type": "object", "required": ["id", "organization_id", "project_id", "environment_id", "delegator_principal_id", "delegate_principal_id", "client_application_id", "purpose", "bindings", "consent_receipt_id", "state", "created_at", "expires_at", "revoked_at", "observed_at"], "properties": { "id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^dlg_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "organization_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^org_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "project_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^prj_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "environment_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "delegator_principal_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^usr_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "delegate_principal_id": { "anyOf": [{ "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^svc_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }] }, "client_application_id": { "anyOf": [{ "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^app_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, { "type": "null" }] }, "purpose": { "type": "string", "const": "m1.canonical_action_execution" }, "bindings": { "type": "array", "minItems": 1, "maxItems": 16, "uniqueItems": true, "items": { "$ref": "#/components/schemas/DelegationBindingSnapshot" } }, "consent_receipt_id": { "type": "string", "minLength": 34, "maxLength": 34, "pattern": "^consent_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "state": { "type": "string", "enum": ["active", "expired", "revoked"] }, "created_at": { "$ref": "#/components/schemas/DelegationTimestamp" }, "expires_at": { "$ref": "#/components/schemas/DelegationTimestamp" }, "revoked_at": { "anyOf": [{ "$ref": "#/components/schemas/DelegationTimestamp" }, { "type": "null" }] }, "observed_at": { "$ref": "#/components/schemas/DelegationTimestamp" } }, "additionalProperties": false }, "DelegationResponse": { "type": "object", "required": ["data"], "properties": { "data": { "$ref": "#/components/schemas/DelegationResource" } }, "additionalProperties": false }, "StandingDelegationResource": { "type": "object", "required": ["id", "organization_id", "project_id", "environment_id", "delegator_principal_id", "delegate_principal_id", "purpose", "kind", "consent_receipt_id", "state", "created_at", "revoked_at", "observed_at"], "properties": { "id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^dlg_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "organization_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^org_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "project_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^prj_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "environment_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "delegator_principal_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^usr_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "delegate_principal_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "purpose": { "type": "string", "maxLength": 64, "const": "m1.canonical_action_execution" }, "kind": { "type": "string", "const": "own_device_standing" }, "consent_receipt_id": { "type": "string", "minLength": 34, "maxLength": 34, "pattern": "^consent_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "state": { "type": "string", "enum": ["active", "revoked"] }, "created_at": { "type": "string", "minLength": 20, "maxLength": 30, "format": "date-time", "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])" }, "revoked_at": { "anyOf": [{ "type": "string", "minLength": 20, "maxLength": 30, "format": "date-time", "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])" }, { "type": "null" }] }, "observed_at": { "type": "string", "minLength": 20, "maxLength": 30, "format": "date-time", "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])" } }, "additionalProperties": false }, "StandingDelegationResponse": { "type": "object", "required": ["data"], "properties": { "data": { "$ref": "#/components/schemas/StandingDelegationResource" } }, "additionalProperties": false }, "StandingDelegationDeviceSelector": { "type": "object", "required": ["device_id"], "properties": { "device_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "StandingDelegationListResponse": { "type": "object", "required": ["data"], "properties": { "data": { "type": "array", "maxItems": 1, "items": { "$ref": "#/components/schemas/StandingDelegationResource" } } }, "additionalProperties": false }, "ListDelegationsQuery": { "type": "object", "required": ["project_id", "environment_id"], "properties": { "project_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^prj_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "environment_id": { "type": "string", "minLength": 31, "maxLength": 31, "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "cursor": { "type": "string", "maxLength": 1024 }, "limit": { "type": "integer", "minimum": 1, "maximum": 100, "default": 20 } }, "additionalProperties": false }, "DelegationListResponse": { "type": "object", "required": ["data", "next_cursor"], "properties": { "data": { "type": "array", "maxItems": 100, "items": { "$ref": "#/components/schemas/DelegationResource" } }, "next_cursor": { "anyOf": [{ "type": "string", "maxLength": 1024 }, { "type": "null" }] } }, "additionalProperties": false }, "DelegationSelector": { "type": "object", "required": ["delegation_id"], "properties": { "delegation_id": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^dlg_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" } }, "additionalProperties": false }, "DelegationReadInput": { "description": "Exactly one read selector: one Delegation ID, or an exact project/environment collection with bounded pagination.", "anyOf": [{ "$ref": "#/components/schemas/DelegationSelector" }, { "$ref": "#/components/schemas/ListDelegationsQuery" }] } };
const delegationModel = { "binding_digest": { "domain_prefix": "onesay.delegation.binding.v1\n" }, "execution_binding": { "domain_prefix": "onesay.consent.execution.v1\n" }, "limits": { "max_ttl_seconds": 900, "max_bindings": 16, "max_request_bytes": 32768, "max_response_bytes": 131072, "json_max_tokens": 32768, "json_max_depth": 32 } };
const delegationRules = { "room.create": { "scope_kind": "project_environment", "resource_type": "project_environment", "resource_id_field": "environment_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:createRoom"], "required_grants": ["room.create"] }, "room.close": { "scope_kind": "project_environment", "resource_type": "room", "resource_id_field": "room_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:closeRoom"], "required_grants": ["room.close"] }, "signal.open": { "scope_kind": "project_environment", "resource_type": "source", "resource_id_field": "source_id", "derived_input_fields": ["room_id", "participant_id"], "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["realtime:signal.open"], "required_grants": ["signal.audio.publish", "source.use"] }, "task.cancel": { "scope_kind": "project_environment", "resource_type": "task", "resource_id_field": "task_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:cancelTask", "realtime:task.cancel"], "required_grants": ["task.cancel"] }, "app.session.create": { "scope_kind": "project_environment", "resource_type": "project_environment", "resource_id_field": "environment_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:createAppSession"], "required_grants": ["app.session.create"] }, "app.session.close": { "scope_kind": "project_environment", "resource_type": "app_session", "resource_id_field": "app_session_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:closeAppSession"], "required_grants": ["app.session.close"] }, "app.session.revoke": { "scope_kind": "project_environment", "resource_type": "app_session", "resource_id_field": "app_session_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:revokeAppSession"], "required_grants": ["app.session.revoke"] }, "rtc.connection.create": { "scope_kind": "project_environment", "resource_type": "room", "resource_id_field": "room_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:createRTCConnection"], "required_grants": ["room.join"] }, "rtc.connection.revoke": { "scope_kind": "project_environment", "resource_type": "connection", "resource_id_field": "connection_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:revokeRTCConnection"], "required_grants": ["room.join"] }, "rtc.publication.create": { "scope_kind": "project_environment", "resource_type": "source", "resource_id_field": "source_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:createRTCPublication"], "required_grants": ["room.join", "source.use"] }, "rtc.publication.end": { "scope_kind": "project_environment", "resource_type": "publication", "resource_id_field": "publication_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:endRTCPublication"], "required_grants": ["room.join"] }, "rtc.subscription.update": { "scope_kind": "project_environment", "resource_type": "connection", "resource_id_field": "connection_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:updateRTCSubscriptions"], "required_grants": ["room.join", "rtc.subscription.configure"] }, "rtc.packet.policy.update": { "scope_kind": "project_environment", "resource_type": "connection", "resource_id_field": "connection_id", "execution_policy": "current-bound-receipt", "delegated_execution_policy": "one_original_idempotent_operation", "delegated_execution_operations": ["rest:updateRTCPacketPolicy"], "required_grants": ["room.join", "rtc.packet.configure"] } };
const delegationNames = ["DelegationBinding", "CreateDelegationRequest", "CreateStandingDelegationRequest", "RevokeDelegationRequest", "ConsentExecutionBinding", "DelegationTimestamp", "DelegationBindingSnapshot", "DelegationResource", "DelegationResponse", "StandingDelegationResource", "StandingDelegationResponse", "StandingDelegationDeviceSelector", "StandingDelegationListResponse", "ListDelegationsQuery", "DelegationListResponse", "DelegationSelector", "DelegationReadInput"];
const delegationExecutionRules = { "operations": { "createDelegation": { "action": "delegation.create", "transport": "rest", "actor_prefixes": ["usr_"] }, "revokeDelegation": { "action": "delegation.revoke", "transport": "rest", "actor_prefixes": ["usr_"] }, "createStandingDelegation": { "action": "delegation.standing.create", "transport": "rest", "actor_prefixes": ["usr_"] }, "revokeStandingDelegation": { "action": "delegation.standing.revoke", "transport": "rest", "actor_prefixes": ["usr_"] }, "rest:createRoom": { "action": "room.create", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "rest:closeRoom": { "action": "room.close", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "rest:cancelTask": { "action": "task.cancel", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "rest:createAppSession": { "action": "app.session.create", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "rest:closeAppSession": { "action": "app.session.close", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "rest:revokeAppSession": { "action": "app.session.revoke", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "rest:createRTCConnection": { "action": "rtc.connection.create", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "rest:revokeRTCConnection": { "action": "rtc.connection.revoke", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "rest:createRTCPublication": { "action": "rtc.publication.create", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "rest:endRTCPublication": { "action": "rtc.publication.end", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "rest:updateRTCSubscriptions": { "action": "rtc.subscription.update", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "rest:updateRTCPacketPolicy": { "action": "rtc.packet.policy.update", "transport": "rest", "actor_prefixes": ["dev_", "svc_"] }, "realtime:signal.open": { "action": "signal.open", "transport": "realtime", "actor_prefixes": ["dev_", "svc_"] }, "realtime:task.cancel": { "action": "task.cancel", "transport": "realtime", "actor_prefixes": ["dev_", "svc_"] } }, "requestSchemas": { "rest": { "type": "string", "minLength": 8, "maxLength": 255, "pattern": "^[A-Za-z0-9._:-]+(?![\\s\\S])" }, "realtime": { "type": "string", "pattern": "^msg_[a-z0-9]+(?![\\s\\S])", "minLength": 5, "maxLength": 128 } }, "actorSchemas": { "direct": { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^usr_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, "delegated": { "anyOf": [{ "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }, { "type": "string", "minLength": 30, "maxLength": 30, "pattern": "^svc_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])" }] } } };
const invalidDelegation = () => { throw new RangeError("message_invalid"); };
const delegationSchema = (reference) => {
    if (!reference.startsWith("#/components/schemas/"))
        return undefined;
    let value = delegationDefinitions;
    for (const raw of reference.slice("#/components/schemas/".length).split("/")) {
        const key = raw.replaceAll("~1", "/").replaceAll("~0", "~");
        if (!value || typeof value !== "object" || !Object.hasOwn(value, key))
            return undefined;
        value = value[key];
    }
    return value;
};
const delegationMatches = createWireSchemaMatcher(delegationDefinitions, delegationSchema, () => true, validRealtimeTimestamp);
const delegationValues = createDelegationValueRules(delegationModel, delegationRules, { "pending_max_ttl_seconds": 300, "max_request_bytes": 32768, "max_response_bytes": 131072, "json_max_depth": 32, "json_max_tokens": 32768, "max_wording_utf8_bytes": 4096, "max_room_name_utf8_bytes": 200, "max_room_metadata_entries": 32, "max_room_metadata_key_utf8_bytes": 64, "max_room_metadata_value_utf8_bytes": 512, "max_client_signal_id_utf8_bytes": 128 }, invalidDelegation);
const delegationAllowedSchema = (name) => {
    if (!delegationNames.includes(name) || !Object.hasOwn(delegationDefinitions, name))
        return invalidDelegation();
    return delegationDefinitions[name];
};
/** Returns owned values. Active snapshots are not current execution permission. */
export function parseDelegationJSON(name, wire) {
    const schema = delegationAllowedSchema(name);
    const limit = /(?:Resource|Response)$/.test(name) ? DELEGATION_LIMITS.max_response_bytes : DELEGATION_LIMITS.max_request_bytes;
    let text;
    if (typeof wire === "string") {
        if (wire.length > limit || new TextEncoder().encode(wire).length > limit)
            return invalidDelegation();
        text = wire;
    }
    else if (wire instanceof Uint8Array) {
        if (wire.byteLength > limit)
            return invalidDelegation();
        try {
            text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(wire);
        }
        catch {
            return invalidDelegation();
        }
    }
    else
        return invalidDelegation();
    const value = parseStrictWireJSON(text, { tokens: DELEGATION_LIMITS.json_max_tokens, depth: DELEGATION_LIMITS.json_max_depth, root: "value" });
    if (!delegationMatches(value, schema))
        return invalidDelegation();
    delegationValues.validate(name, value);
    return value;
}
export function encodeDelegationJSON(name, value) {
    if (!delegationMatches(value, delegationAllowedSchema(name)))
        return invalidDelegation();
    let text;
    try {
        text = JSON.stringify(value);
    }
    catch {
        return invalidDelegation();
    }
    parseDelegationJSON(name, text);
    return text;
}
async function delegationHash(prefix, value) {
    const bytes = new TextEncoder().encode(prefix + canonicalConsentJSON(value));
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
/** Content-free snapshots. */
export async function delegationBindingSnapshotsJSON(wire) {
    const value = parseCreateDelegationRequestJSON(wire);
    return Promise.all(value.bindings.map(async (binding) => ({
        action_id: binding.action_id, resource: structuredClone(binding.resource),
        action_input_digest: await delegationHash(delegationModel.binding_digest.domain_prefix, delegationValues.bindingDigestInput(value, binding)),
        required_grants: [...delegationRules[binding.action_id].required_grants],
    })));
}
/** Untrusted precondition only. Bind the actual verified actor and business request at execution. */
export async function delegationExecutionBinding(operationID, actorID, key) {
    // Reject unpaired JS surrogates before TextEncoder can silently replace them.
    const rule = Object.hasOwn(delegationExecutionRules.operations, operationID) ? delegationExecutionRules.operations[operationID] : null;
    if (!rule || typeof actorID !== "string" || !rule.actor_prefixes.some(prefix => actorID.startsWith(prefix)) ||
        !delegationMatches(actorID, delegationExecutionRules.actorSchemas[rule.actor_prefixes.includes("usr_") ? "direct" : "delegated"]) ||
        typeof key !== "string" || /[\uD800-\uDFFF]/u.test(key) || !delegationMatches(key, delegationExecutionRules.requestSchemas[rule.transport]))
        return invalidDelegation();
    const digest = await delegationHash(delegationModel.execution_binding.domain_prefix, { operation_id: operationID, actor_principal_id: actorID, idempotency_key: key });
    return parseConsentExecutionBindingJSON(JSON.stringify({ operation_id: operationID, idempotency_key_digest: digest }));
}
export function parseDelegationBindingJSON(wire) { return parseDelegationJSON("DelegationBinding", wire); }
export function parseCreateDelegationRequestJSON(wire) { return parseDelegationJSON("CreateDelegationRequest", wire); }
export function parseCreateStandingDelegationRequestJSON(wire) { return parseDelegationJSON("CreateStandingDelegationRequest", wire); }
export function parseRevokeDelegationRequestJSON(wire) { return parseDelegationJSON("RevokeDelegationRequest", wire); }
export function parseConsentExecutionBindingJSON(wire) { return parseDelegationJSON("ConsentExecutionBinding", wire); }
export function parseDelegationTimestampJSON(wire) { return parseDelegationJSON("DelegationTimestamp", wire); }
export function parseDelegationBindingSnapshotJSON(wire) { return parseDelegationJSON("DelegationBindingSnapshot", wire); }
export function parseDelegationResourceJSON(wire) { return parseDelegationJSON("DelegationResource", wire); }
export function parseDelegationResponseJSON(wire) { return parseDelegationJSON("DelegationResponse", wire); }
export function parseStandingDelegationResourceJSON(wire) { return parseDelegationJSON("StandingDelegationResource", wire); }
export function parseStandingDelegationResponseJSON(wire) { return parseDelegationJSON("StandingDelegationResponse", wire); }
export function parseStandingDelegationDeviceSelectorJSON(wire) { return parseDelegationJSON("StandingDelegationDeviceSelector", wire); }
export function parseStandingDelegationListResponseJSON(wire) { return parseDelegationJSON("StandingDelegationListResponse", wire); }
export function parseListDelegationsQueryJSON(wire) { return parseDelegationJSON("ListDelegationsQuery", wire); }
export function parseDelegationListResponseJSON(wire) { return parseDelegationJSON("DelegationListResponse", wire); }
export function parseDelegationSelectorJSON(wire) { return parseDelegationJSON("DelegationSelector", wire); }
export function parseDelegationReadInputJSON(wire) { return parseDelegationJSON("DelegationReadInput", wire); }
