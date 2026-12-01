// Generated from canonical specs b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7. DO NOT EDIT.
export const RTC_SPEC_SHA256 = "b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7";
export const RTC_CONNECTION_LIMITS = {"max_material_ttl_seconds":21600,"max_wire_bytes":32768,"json_max_depth":16,"json_max_tokens":256} as const;
export const RTC_DATA_TRACK_LIMITS = {"min_frame_bytes":1,"max_frame_bytes":8192,"max_native_wire_bytes":9216,"max_frames_per_second":60,"frame_burst":8,"max_bytes_per_second":524288,"byte_burst":65536} as const;
export type RTCConnectionID = string;
export type RTCConnectionGeneration = number;
export type RTCConnectionCapabilities = { "audio": boolean; "data_packets": boolean; "data_tracks": boolean; "e2ee": boolean };
export type RTCConnectionMaterial = { "type": "livekit.v1"; "server_url": string; "access_token": string; "expires_at": string };
export type RTCConnectionResource = { "connection_id": RTCConnectionID; "room_id": string; "participant_id": string; "app_session_id": string; "service_kind": "rtc"; "connection_generation": RTCConnectionGeneration; "state": "prepared" | "active" | "revoking" | "revoked" | "closed"; "expires_at": string; "revoked_at": string | null };
export type RTCConnectionAdmissionResource = { "connection_id": RTCConnectionID; "room_id": string; "participant_id": string; "app_session_id": string; "service_kind": "rtc"; "connection_generation": RTCConnectionGeneration; "state": "prepared" | "active" | "revoking" | "revoked" | "closed"; "expires_at": string; "revoked_at": string | null; "connection_material": RTCConnectionMaterial; "capabilities": RTCConnectionCapabilities; "microphone_publication"?: { "publication_id": RTCPublicationID; "binding_material": RTCPublicationBindingMaterial }; "agent_execution_id"?: AgentExecutionID };
export type RTCConnectionResponse = { "data": RTCConnectionResource };
export type RTCConnectionAdmissionResponse = { "data": RTCConnectionAdmissionResource };
export type RTCRoomPreparationAcceptedResource = { "room_id": string; "state": "preparing"; "retry_after_ms": number };
export type RTCRoomPreparationAcceptedResponse = { "data": RTCRoomPreparationAcceptedResource };
export type RTCMediaEncryption = "none" | "e2ee";
export type RTCMediaKeyEpoch = { "epoch": number; "key_index": number; "starts_at": string; "ends_at": string; "key": string };
export type RTCMediaKeySender = { "publisher_identity": string; "keys": Array<RTCMediaKeyEpoch> };
export type RTCMediaKeyReceiver = { "publication_id": string; "publisher_identity": string; "keys": Array<RTCMediaKeyEpoch> };
export type RTCMediaKeysResource = { "connection_id": RTCConnectionID; "connection_generation": RTCConnectionGeneration; "media_encryption": "e2ee"; "root_version": string; "issued_at": string; "expires_at": string; "sender": RTCMediaKeySender | null; "receivers": Array<RTCMediaKeyReceiver> };
export type RTCMediaKeysResponse = { "data": RTCMediaKeysResource };
export type RTCPublicationID = string;
export type RTCPublicationGeneration = number;
export type RTCPublicationBindingMaterial = { "type": "rtc.publication.v1"; "bind_handle": string; "expires_at": string };
export type RTCPublicationResource = { "publication_id": RTCPublicationID; "signal_id": string; "room_id": string; "participant_id": string; "source_id": string; "connection_id": RTCConnectionID; "connection_generation": RTCConnectionGeneration; "publication_generation": RTCPublicationGeneration; "profile": "audio.rtc.v1" | "data.rtc.v1"; "media_direction": "input" | "output"; "desired_state": "active" | "ended"; "state": "prepared" | "published" | "ended" | "failed"; "authority_expires_at": string; "requested_end_at": string | null; "started_at": string | null; "ended_at": string | null };
export type RTCPublicationAdmissionResource = { "publication_id": RTCPublicationID; "signal_id": string; "room_id": string; "participant_id": string; "source_id": string; "connection_id": RTCConnectionID; "connection_generation": RTCConnectionGeneration; "publication_generation": RTCPublicationGeneration; "profile": "audio.rtc.v1" | "data.rtc.v1"; "media_direction": "input" | "output"; "desired_state": "active" | "ended"; "state": "prepared" | "published" | "ended" | "failed"; "authority_expires_at": string; "requested_end_at": string | null; "started_at": string | null; "ended_at": string | null; "binding_material": RTCPublicationBindingMaterial };
export type RTCPublicationResponse = { "data": RTCPublicationResource };
export type RTCPublicationAdmissionResponse = { "data": RTCPublicationAdmissionResource };
export type RTCSubscriptionTarget = { "profile": "audio.rtc.v1" | "data.rtc.v1"; "publication_id": string; "publication_generation": number; "source_id": string; "signal_id": string; "participant_id": string };
export type RTCSubscriptionBinding = { "publication_id": string; "bind_handle": string; "publisher_identity": string };
export type RTCSubscriptionMaterial = { "type": "rtc.subscription.v1"; "expires_at": string; "bindings": Array<RTCSubscriptionBinding> };
export type RTCSubscriptionResource = { "room_id": string; "app_session_id": string; "connection_id": string; "connection_generation": number; "participant_id": string; "policy_version": number; "effective_policy_version": number | null; "allowed_publications": Array<RTCSubscriptionTarget>; "authority_expires_at": string; "updated_at": string; "effective_at": string | null };
export type RTCSubscriptionAdmissionResource = { "room_id": string; "app_session_id": string; "connection_id": string; "connection_generation": number; "participant_id": string; "policy_version": number; "effective_policy_version": number | null; "allowed_publications": Array<RTCSubscriptionTarget>; "authority_expires_at": string; "updated_at": string; "effective_at": string | null; "subscription_material": RTCSubscriptionMaterial };
export type RTCSubscriptionResponse = { "data": RTCSubscriptionResource };
export type RTCSubscriptionAdmissionResponse = { "data": RTCSubscriptionAdmissionResource };
export type RTCPacketPolicyResource = { "room_id": string; "connection_id": string; "connection_generation": number; "policy_version": number; "effective_version": number | null; "effective_at": string | null; "authority_expires_at": string; "send_topics": Array<string>; "receive_topics": Array<string>; "send_to_participant_ids": Array<string>; "receive_from_participant_ids": Array<string>; "reliable_max_wire_bytes": number; "lossy_max_wire_bytes": number; "packets_per_second": number; "packet_burst": number; "bytes_per_second": number; "byte_burst": number; "streams"?: RTCStreamPolicy; "rpc"?: RTCRPCPolicy };
export type RTCPacketPeerBinding = { "participant_id": string; "peer_identity": string };
export type RTCPacketMaterial = { "type": "livekit.packet.v1"; "expires_at": string; "participant_id": string; "self_identity": string; "bindings": Array<RTCPacketPeerBinding> };
export type RTCPacketPolicyAdmissionResource = { "room_id": string; "connection_id": string; "connection_generation": number; "policy_version": number; "effective_version": number | null; "effective_at": string | null; "authority_expires_at": string; "send_topics": Array<string>; "receive_topics": Array<string>; "send_to_participant_ids": Array<string>; "receive_from_participant_ids": Array<string>; "reliable_max_wire_bytes": number; "lossy_max_wire_bytes": number; "packets_per_second": number; "packet_burst": number; "bytes_per_second": number; "byte_burst": number; "packet_material": RTCPacketMaterial; "streams"?: RTCStreamPolicy; "rpc"?: RTCRPCPolicy };
export type RTCPacketPolicyResponse = { "data": RTCPacketPolicyAdmissionResource };
export type RTCStreamPolicy = { "send_topics": Array<string>; "receive_topics": Array<string>; "send_to_participant_ids": Array<string>; "receive_from_participant_ids": Array<string>; "max_stream_bytes": number; "max_duration_ms": number; "max_concurrent_streams": number; "max_stream_ids": number; "max_frames_per_stream": number; "max_wire_bytes": number };
export type RTCRPCPolicy = { "send_methods": Array<string>; "receive_methods": Array<string>; "send_to_participant_ids": Array<string>; "receive_from_participant_ids": Array<string>; "max_payload_bytes": number; "max_duration_ms": number; "max_concurrent_requests": number; "max_request_ids": number; "max_frames_per_request": number; "max_wire_bytes": number };
export type AgentExecutionID = string;
export type AgentExecutionResource = { "agent_execution_id": AgentExecutionID; "room_id": string; "app_session_id": string; "mode": "pipeline" | "realtime"; "publication_ids"?: Array<string>; "input_connection"?: { "connection_id": string; "source_id": string }; "desired_state": "active" | "stopped"; "observed_state": "pending" | "running" | "unknown" | "stopped" | "failed"; "created_at": string; "updated_at": string; "expires_at": string; "stop_requested_at": string | null; "effective_stopped_at": string | null; "output_publication_id": string | null; "playback": AgentPlaybackObservation | null };
export type AgentExecutionResponse = { "data": AgentExecutionResource };
export type AgentPlaybackSpeech = { "sequence": number; "phase": "speech_created" | "speech_completed" | "speech_interrupted" | "speech_failed" };
export type AgentPlaybackSource = { "output_epoch": number; "source_segment": number; "phase": "native_source_accepting" | "native_source_drained" | "native_source_interrupted"; "native_position_ms": number | null };
export type AgentPlaybackFacts = { "output_publication_id": string; "output_source_id": string; "generated_audio_ms": number | null; "speech": AgentPlaybackSpeech | null; "source": AgentPlaybackSource | null; "detached": boolean; "fault": "UNSUPPORTED_SPEECH_OBSERVATION" | null; "remote_hearing": "UNKNOWN"; "speech_source_correlation": "UNKNOWN" };
export type AgentPlaybackObservation = { "sequence": number; "observed_at": string; "expires_at": string; "facts": AgentPlaybackFacts };
export type RTCConnectionPresenceResource = { "connection_id": RTCConnectionID; "presence": "connected" | "disconnected" | "not_joined"; "reason": "left" | "connection_aborted" | "room_finished" | "revoked" | "closed" | null; "observed_at": string | null };
export type RTCConnectionPresenceResponse = { "data": RTCConnectionPresenceResource };
// The shared schema matcher.
// Call only after bounded lexical admission; this does not authorize a caller.
type WireSchema = {
  $schema?: string; $id?: string; title?: string; description?: string;
  $ref?: string; type?: string; const?: unknown; enum?: unknown[]; default?: unknown;
  anyOf?: WireSchema[]; allOf?: WireSchema[]; if?: WireSchema; then?: WireSchema; else?: WireSchema;
  properties?: Record<string, WireSchema>; required?: string[]; additionalProperties?: boolean | WireSchema; propertyNames?: WireSchema; maxProperties?: number;
  items?: WireSchema; contains?: WireSchema; minItems?: number; maxItems?: number; uniqueItems?: boolean;
  minLength?: number; maxLength?: number; pattern?: string; format?: string;
  minimum?: number; maximum?: number;
};

function wireStable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(wireStable).join(',') + ']';
  if (value !== null && typeof value === "object") return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + wireStable((value as Record<string, unknown>)[key])).join(',') + '}';
  return JSON.stringify(value);
}


function createWireSchemaMatcher(
  wireDefinitions: Record<string, WireSchema>,
  resolveRef: (reference: string) => WireSchema | undefined,
  validateReference: (reference: string, value: unknown) => boolean,
  validTimestamp: (value: unknown) => boolean,
): (value: unknown, schema: WireSchema) => boolean {
  const own = (value: object, key: PropertyKey): boolean => Object.prototype.hasOwnProperty.call(value, key);
function matchesWireSchema(value: unknown, schema: WireSchema): boolean {
  if (schema.$ref) {
    const target = resolveRef(schema.$ref);
    if (!target || !matchesWireSchema(value, target) || !validateReference(schema.$ref, value)) return false;
  }
  if (schema.anyOf && !schema.anyOf.some(branch => matchesWireSchema(value, branch))) return false;
  if (schema.allOf && !schema.allOf.every(branch => matchesWireSchema(value, branch))) return false;
  if (schema.if) {
    const branch = matchesWireSchema(value, schema.if) ? schema.then : schema.else;
    if (branch && !matchesWireSchema(value, branch)) return false;
  }
  if (own(schema, "const") && wireStable(value) !== wireStable(schema.const)) return false;
  if (schema.enum && !schema.enum.some(item => wireStable(value) === wireStable(item))) return false;
  if (schema.type === "null" && value !== null) return false;
  if (schema.type === "boolean" && typeof value !== "boolean") return false;
  if (schema.type === "integer" && (typeof value !== "number" || !Number.isSafeInteger(value))) return false;
  if (schema.type === "string" && typeof value !== "string") return false;
  if (schema.type === "array" && !Array.isArray(value)) return false;
  if (schema.type === "object" && (value === null || typeof value !== "object" || Array.isArray(value))) return false;
  if (typeof value === "number" && ((schema.minimum !== undefined && value < schema.minimum) || (schema.maximum !== undefined && value > schema.maximum))) return false;
  if (typeof value === "string") {
    const length = [...value].length;
    if ((schema.minLength !== undefined && length < schema.minLength) || (schema.maxLength !== undefined && length > schema.maxLength)) return false;
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) return false;
    if (schema.format === "date-time" && !validTimestamp(value)) return false;
  }
  if (Array.isArray(value)) {
    if ((schema.minItems !== undefined && value.length < schema.minItems) || (schema.maxItems !== undefined && value.length > schema.maxItems)) return false;
    if (schema.items && !value.every(item => matchesWireSchema(item, schema.items!))) return false;
    if (schema.contains && !value.some(item => matchesWireSchema(item, schema.contains!))) return false;
    if (schema.uniqueItems && new Set(value.map(wireStable)).size !== value.length) return false;
  }
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const object = value as Record<string, unknown>;
    if (schema.required?.some(key => !own(object, key))) return false;
    if (schema.maxProperties !== undefined && Object.keys(object).length > schema.maxProperties) return false;
    for (const key of Object.keys(object)) {
      if (schema.propertyNames && !matchesWireSchema(key, schema.propertyNames)) return false;
      if ((!schema.properties || !own(schema.properties, key)) && typeof schema.additionalProperties === 'object' && !matchesWireSchema(object[key], schema.additionalProperties)) return false;
      if (schema.additionalProperties === false && (!schema.properties || !own(schema.properties, key))) return false;
      if (schema.properties && own(schema.properties, key) && !matchesWireSchema(object[key], schema.properties[key]!)) return false;
    }
  }
  return true;
}


  return matchesWireSchema;
}

// JSON.parse alone silently replaces duplicate keys. This bounded pass checks
// decoded key identity before that standard parser constructs the owned value.
function parseStrictWireJSON(text: string, limits: { tokens: number; depth: number; root?: "object" | "value" }): unknown {
  const invalid = (): never => { throw new RangeError("message_invalid"); };
  if (!Number.isSafeInteger(limits.tokens) || limits.tokens < 1 || !Number.isSafeInteger(limits.depth) || limits.depth < 1) invalid();
  let cursor = 0, tokens = 0;
  const bump = (depth: number): void => {
    if (++tokens > limits.tokens || depth > limits.depth) invalid();
  };
  const space = (): void => { while (cursor < text.length && /[ \t\r\n]/.test(text.charAt(cursor))) cursor++; };
  const string = (): string => {
    if (text[cursor] !== '"') return invalid();
    const start = cursor++;
    while (cursor < text.length) {
      const character = text[cursor++];
      if (character === '\\') { cursor++; continue; }
      if (character === '"') {
        try {
          const decoded = JSON.parse(text.slice(start, cursor)) as string;
          // Native owned strings cannot contain NUL or unpaired surrogates.
          if (decoded.includes('\u0000') || /[\uD800-\uDFFF]/u.test(decoded)) return invalid();
          return decoded;
        }
        catch { return invalid(); }
      }
    }
    return invalid();
  };
  const value = (depth: number): void => {
    space(); bump(depth);
    if (text[cursor] === '{') {
      cursor++; space(); const keys = new Set<string>();
      if (text[cursor] === '}') { cursor++; return; }
      for (;;) {
        bump(depth + 1); const key = string();
        if (!key || keys.has(key)) invalid(); keys.add(key);
        space(); if (text[cursor++] !== ':') invalid();
        value(depth + 2); space();
        const next = text[cursor++];
        if (next === '}') return;
        if (next !== ',') invalid(); space();
      }
    }
    if (text[cursor] === '[') {
      cursor++; space(); if (text[cursor] === ']') { cursor++; return; }
      for (;;) {
        value(depth + 1); space(); const next = text[cursor++];
        if (next === ']') return;
        if (next !== ',') invalid();
      }
    }
    if (text[cursor] === '"') { string(); return; }
    const start = cursor;
    while (cursor < text.length && !/[ \t\r\n,}\]]/.test(text.charAt(cursor))) cursor++;
    const raw = text.slice(start, cursor);
    if (!/^(?:true|false|null|0|[1-9][0-9]*)$/.test(raw)) invalid();
  };
  space(); if (limits.root !== "value" && text[cursor] !== '{') invalid();
  value(1); space(); if (cursor !== text.length) invalid();
  try { return JSON.parse(text) as unknown; } catch { return invalid(); }
}

// RFC 3339 calendar/grammar validation, without Date.parse normalization or
// precision loss. This validates a possible leap-second position, not whether
// an authority announced a leap second for that date.
function validRealtimeTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})[Tt]([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.[0-9]+)?([Zz]|([+-])([0-9]{2}):([0-9]{2}))$/.exec(value);
  if (!match || match[0] !== value) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, zone, sign, offsetHour, offsetMinute] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const hour = Number(hourText), minute = Number(minuteText), second = Number(secondText);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const monthDays = days[month - 1];
  if (monthDays === undefined || month < 1 || month > 12 || day < 1 || day > monthDays || hour > 23 || minute > 59 || second > 60) return false;
  let offset = 0;
  if (zone !== "Z" && zone !== "z") {
    if (Number(offsetHour) > 23 || Number(offsetMinute) > 59) return false;
    offset = (Number(offsetHour) * 60 + Number(offsetMinute)) * (sign === "-" ? -1 : 1);
  }
  const utcMinute = hour * 60 + minute - offset;
  return second < 60 || (utcMinute === 1439 && day === monthDays) || (utcMinute === -1 && day === 1);
}

type WireTimeRule = { start: string; end: string; relation: string; seconds?: number; when?: Record<string, string>; when_present?: string; when_absent?: string };
const validAuthorityTimestamp = validRealtimeTimestamp;
function wireTimeParts(value: unknown): [number, number] | null {
  if (typeof value !== 'string' || !validAuthorityTimestamp(value) || value.length > 30 || !value.endsWith('Z')) return null;
  const year = Number(value.slice(0, 4)), month = Number(value.slice(5, 7)), day = Number(value.slice(8, 10));
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const months = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let days = year * 365 + Math.floor((year + 3) / 4) - Math.floor((year + 99) / 100) + Math.floor((year + 399) / 400) + day - 1;
  for (let index = 0; index < month - 1; index++) days += months[index]!;
  const seconds = days * 86400 + Number(value.slice(11, 13)) * 3600 + Number(value.slice(14, 16)) * 60 + Number(value.slice(17, 19));
  const nanos = value[19] === '.' ? Number(value.slice(20, -1).padEnd(9, '0')) : 0;
  return [seconds, nanos];
}
function wireTimeRelation(rule: WireTimeRule, start: unknown, end: unknown): boolean {
  const a = wireTimeParts(start), b = wireTimeParts(end);
  if (!a || !b) return false;
  const seconds = b[0] - a[0], nanos = b[1] - a[1];
  const positive = seconds > 0 || (seconds === 0 && nanos > 0);
  if (rule.relation === 'eq') return seconds === 0 && nanos === 0;
  if (rule.relation === 'lt') return positive;
  if (rule.relation === 'lte') return positive || (seconds === 0 && nanos === 0);
  if (rule.relation === 'duration_eq') return seconds === rule.seconds && nanos === 0;
  if (rule.relation === 'positive_at_most') return positive && rule.seconds !== undefined && (seconds < rule.seconds || (seconds === rule.seconds && nanos <= 0));
  return false;
}

// Relations run only after the complete closed wire schema has passed.
// This checks message consistency, never current permission or native effects.
type RTCSubscriptionRelations = {
  policy_version: number;
  effective_policy_version: number | null;
  authority_expires_at: string;
  updated_at: string;
  effective_at: string | null;
  allowed_publications: { publication_id: string; profile: string }[];
  subscription_material?: {
    expires_at: string;
    bindings: { publication_id: string; bind_handle: string }[];
  };
};

type AgentExecutionTimePolicy = {
  relation: (rule: {start: string; end: string; relation: string; seconds?: number}, start: unknown, end: unknown) => boolean;
};

function validRTCSubscriptionRelations(name: string, value: unknown, agentTime?: AgentExecutionTimePolicy): boolean {
  if (["AgentExecutionResource", "AgentExecutionResponse"].includes(name)) return agentTime !== undefined && validAgentExecutionRelations(name, value, agentTime);
  if (name === "RTCStreamPolicy") return validRTCStreamPolicyRelations(value as RTCStreamPolicyRelations);
  if (name === "RTCRPCPolicy") return validRTCRPCPolicyRelations(value as RTCRPCPolicyRelations);
  if (["RTCPacketPolicyResource", "RTCPacketPolicyAdmissionResource", "RTCPacketPolicyResponse"].includes(name)) return agentTime !== undefined && validRTCPacketPolicyRelations(name, value, agentTime);
  if (!["RTCSubscriptionResource", "RTCSubscriptionAdmissionResource", "RTCSubscriptionResponse", "RTCSubscriptionAdmissionResponse"].includes(name)) return true;
  const p = (name.endsWith("Response") ? (value as { data: unknown }).data : value) as RTCSubscriptionRelations;
  const updated = Date.parse(p.updated_at), expires = Date.parse(p.authority_expires_at);
  const renewableProfiles = p.allowed_publications.length > 0 && p.allowed_publications.every(target => target.profile === "audio.rtc.v1" || target.profile === "data.rtc.v1");
  if (!Number.isFinite(updated) || !Number.isFinite(expires) || expires <= updated || (!renewableProfiles && expires - updated > 60000)) return false;
  if (p.effective_policy_version !== null && (p.effective_policy_version > p.policy_version ||
      (p.effective_policy_version === p.policy_version && Date.parse(p.effective_at!) < updated))) return false;
  const ids = new Set(p.allowed_publications.map(target => target.publication_id));
  if (ids.size !== p.allowed_publications.length) return false;
  const material = p.subscription_material;
  if (material) {
    const use = Date.parse(material.expires_at);
    if (!Number.isFinite(use) || use <= updated || use - updated > 60000 || use > expires || (!renewableProfiles && use !== expires) || material.bindings.length !== ids.size) return false;
    const handles = new Set<string>(), bound = new Set<string>();
    for (const binding of material.bindings) {
      if (!ids.has(binding.publication_id) || handles.has(binding.bind_handle) || bound.has(binding.publication_id)) return false;
      handles.add(binding.bind_handle); bound.add(binding.publication_id);
    }
  }
  return true;
}

type RTCStreamPolicyRelations = {
  send_topics: string[]; receive_topics: string[];
  send_to_participant_ids: string[]; receive_from_participant_ids: string[];
  max_concurrent_streams: number; max_stream_ids: number;
};

function validRTCStreamPolicyRelations(streams: RTCStreamPolicyRelations): boolean {
  return (streams.send_topics.length > 0) === (streams.send_to_participant_ids.length > 0) &&
    (streams.receive_topics.length > 0) === (streams.receive_from_participant_ids.length > 0) &&
    streams.max_concurrent_streams <= streams.max_stream_ids;
}

type RTCRPCPolicyRelations = {
  send_methods: string[]; receive_methods: string[];
  send_to_participant_ids: string[]; receive_from_participant_ids: string[];
  max_concurrent_requests: number; max_request_ids: number;
};
function validRTCRPCPolicyRelations(rpc: RTCRPCPolicyRelations): boolean {
  return (rpc.send_methods.length > 0) === (rpc.send_to_participant_ids.length > 0) &&
    (rpc.receive_methods.length > 0) === (rpc.receive_from_participant_ids.length > 0) &&
    rpc.max_concurrent_requests <= rpc.max_request_ids;
}

// A public peer selector nominates an exact server-resolved instance; neither
// this wire check nor a nonempty direction grants sender or recipient rights.
function validRTCPacketPolicyRelations(name: string, value: unknown, time: Pick<AgentExecutionTimePolicy, "relation">): boolean {
  const policy = (name.endsWith("Response") ? (value as {data: unknown}).data : value) as {
    policy_version: number;
    effective_version: number | null;
    effective_at: string | null;
    authority_expires_at: string;
    send_topics: string[];
    receive_topics: string[];
    send_to_participant_ids: string[];
    receive_from_participant_ids: string[];
    reliable_max_wire_bytes: number;
    lossy_max_wire_bytes: number;
    streams?: RTCStreamPolicyRelations;
    rpc?: RTCRPCPolicyRelations;
    packet_material?: {
      expires_at: string; participant_id: string; self_identity: string;
      bindings: {participant_id: string; peer_identity: string}[];
    };
  };
  if ((policy.effective_version === null) !== (policy.effective_at === null)) return false;
  if (policy.effective_version !== null && (policy.effective_version > policy.policy_version ||
      !time.relation({start: '', end: '', relation: 'lt'}, policy.effective_at, policy.authority_expires_at))) return false;
  const sends = policy.send_topics.length > 0, receives = policy.receive_topics.length > 0;
  if (sends !== (policy.send_to_participant_ids.length > 0) ||
      receives !== (policy.receive_from_participant_ids.length > 0)) return false;
  if ((sends || receives) && policy.reliable_max_wire_bytes === 0 && policy.lossy_max_wire_bytes === 0) return false;
  const streams = policy.streams;
  if (streams !== undefined && !validRTCStreamPolicyRelations(streams)) return false;
  const rpc = policy.rpc;
  if (rpc !== undefined && !validRTCRPCPolicyRelations(rpc)) return false;
  const ids = [...new Set([...policy.send_to_participant_ids, ...policy.receive_from_participant_ids,
    ...(streams?.send_to_participant_ids ?? []), ...(streams?.receive_from_participant_ids ?? []),
    ...(rpc?.send_to_participant_ids ?? []), ...(rpc?.receive_from_participant_ids ?? [])])].sort();
  if (ids.length > 64) return false;
  const material = policy.packet_material;
  if (material) {
    // Material may expire sooner than the original long-lived authority. Use
    // the existing exact timestamp comparator, not rounded JS milliseconds.
    const lte = {start: '', end: '', relation: 'lte'};
    if (!time.relation(lte, material.expires_at, policy.authority_expires_at)) return false;
    if (material.bindings.length !== ids.length) return false;
    const identities = new Set<string>();
    for (let i = 0; i < ids.length; i++) {
      const binding = material.bindings[i]!;
      if (binding.participant_id !== ids[i] || identities.has(binding.peer_identity) ||
          (binding.participant_id === material.participant_id) !== (binding.peer_identity === material.self_identity)) return false;
      identities.add(binding.peer_identity);
    }
  }
  return true;
}

// A requested stop never projects as effective merely because a client asked.
// These are wire consistency checks.
function validAgentExecutionRelations(name: string, value: unknown, time: AgentExecutionTimePolicy): boolean {
  const execution = (name.endsWith("Response") ? (value as {data: unknown}).data : value) as {
    publication_ids?: string[];
    desired_state: string;
    observed_state: string;
    created_at: string;
    updated_at: string;
    expires_at: string;
    stop_requested_at: string | null;
    effective_stopped_at: string | null;
    playback: {observed_at: string; expires_at: string} | null;
  };
  const beforeOrEqual = {start: '', end: '', relation: 'lte'};
  if (!time.relation(beforeOrEqual, execution.created_at, execution.updated_at) ||
      !time.relation({start: '', end: '', relation: 'lt'}, execution.created_at, execution.expires_at) ||
      (execution.publication_ids !== undefined && new Set(execution.publication_ids).size !== execution.publication_ids.length)) return false;
  if (execution.playback !== null && (execution.desired_state !== 'active' ||
      !time.relation(beforeOrEqual, execution.created_at, execution.playback.observed_at) ||
      !time.relation({start: '', end: '', relation: 'lt'}, execution.playback.observed_at, execution.playback.expires_at) ||
      !time.relation(beforeOrEqual, execution.playback.expires_at, execution.expires_at))) return false;
  if ((execution.desired_state==='stopped') !== (execution.stop_requested_at!==null)) return false;
  if ((execution.observed_state==='stopped') !== (execution.effective_stopped_at!==null)) return false;
  if (execution.stop_requested_at!==null) {
    if (!time.relation(beforeOrEqual, execution.created_at, execution.stop_requested_at) ||
        !time.relation(beforeOrEqual, execution.stop_requested_at, execution.updated_at)) return false;
  }
  if (execution.effective_stopped_at!==null) {
    if (execution.desired_state !== 'stopped' ||
        !time.relation(beforeOrEqual, execution.stop_requested_at, execution.effective_stopped_at) ||
        !time.relation(beforeOrEqual, execution.effective_stopped_at, execution.updated_at)) return false;
  }
  return true;
}

const definitions: Record<string, WireSchema> = {"RTCConnectionID":{"type":"string","minLength":31,"maxLength":31,"pattern":"^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"RTCConnectionGeneration":{"type":"integer","minimum":1,"maximum":9007199254740991},"RTCConnectionCapabilities":{"type":"object","required":["audio","data_packets","data_tracks","e2ee"],"properties":{"audio":{"type":"boolean"},"data_packets":{"type":"boolean"},"data_tracks":{"type":"boolean"},"e2ee":{"type":"boolean"}},"additionalProperties":false},"RTCConnectionMaterial":{"type":"object","required":["type","server_url","access_token","expires_at"],"properties":{"type":{"type":"string","const":"livekit.v1"},"server_url":{"type":"string","minLength":10,"maxLength":2048,"pattern":"^(wss://[!-~]+|ws://127\\.0\\.0\\.1:[0-9]{1,5}(/[!-~]*)?)(?![\\s\\S])"},"access_token":{"type":"string","minLength":1,"maxLength":8192,"pattern":"^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+(?![\\s\\S])"},"expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}},"additionalProperties":false},"RTCConnectionResource":{"type":"object","required":["connection_id","room_id","participant_id","app_session_id","service_kind","connection_generation","state","expires_at","revoked_at"],"properties":{"connection_id":{"$ref":"#/components/schemas/RTCConnectionID"},"room_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"participant_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"app_session_id":{"type":"string","minLength":34,"maxLength":34,"pattern":"^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"service_kind":{"type":"string","const":"rtc"},"connection_generation":{"$ref":"#/components/schemas/RTCConnectionGeneration"},"state":{"type":"string","enum":["prepared","active","revoking","revoked","closed"]},"expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"revoked_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]}},"additionalProperties":false},"RTCConnectionAdmissionResource":{"type":"object","required":["connection_id","room_id","participant_id","app_session_id","service_kind","connection_generation","state","expires_at","revoked_at","connection_material","capabilities"],"properties":{"connection_id":{"$ref":"#/components/schemas/RTCConnectionID"},"room_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"participant_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"app_session_id":{"type":"string","minLength":34,"maxLength":34,"pattern":"^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"service_kind":{"type":"string","const":"rtc"},"connection_generation":{"$ref":"#/components/schemas/RTCConnectionGeneration"},"state":{"type":"string","enum":["prepared","active","revoking","revoked","closed"]},"expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"revoked_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]},"connection_material":{"$ref":"#/components/schemas/RTCConnectionMaterial"},"capabilities":{"$ref":"#/components/schemas/RTCConnectionCapabilities"},"microphone_publication":{"type":"object","required":["publication_id","binding_material"],"properties":{"publication_id":{"$ref":"#/components/schemas/RTCPublicationID"},"binding_material":{"$ref":"#/components/schemas/RTCPublicationBindingMaterial"}},"additionalProperties":false},"agent_execution_id":{"$ref":"#/components/schemas/AgentExecutionID"}},"additionalProperties":false},"RTCConnectionResponse":{"type":"object","required":["data"],"properties":{"data":{"$ref":"#/components/schemas/RTCConnectionResource"}},"additionalProperties":false},"RTCConnectionAdmissionResponse":{"type":"object","required":["data"],"properties":{"data":{"$ref":"#/components/schemas/RTCConnectionAdmissionResource"}},"additionalProperties":false},"RTCRoomPreparationAcceptedResource":{"type":"object","required":["room_id","state","retry_after_ms"],"properties":{"room_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"state":{"type":"string","const":"preparing"},"retry_after_ms":{"type":"integer","minimum":250,"maximum":5000}},"additionalProperties":false},"RTCRoomPreparationAcceptedResponse":{"type":"object","required":["data"],"properties":{"data":{"$ref":"#/components/schemas/RTCRoomPreparationAcceptedResource"}},"additionalProperties":false},"RTCMediaEncryption":{"type":"string","enum":["none","e2ee"]},"RTCMediaKeyEpoch":{"type":"object","required":["epoch","key_index","starts_at","ends_at","key"],"properties":{"epoch":{"type":"integer","minimum":0,"maximum":9007199254740991},"key_index":{"type":"integer","minimum":0,"maximum":15},"starts_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"ends_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"key":{"type":"string","minLength":44,"maxLength":44,"pattern":"^[A-Za-z0-9+/]{43}=(?![sS])"}},"additionalProperties":false},"RTCMediaKeySender":{"type":"object","required":["publisher_identity","keys"],"properties":{"publisher_identity":{"type":"string","minLength":32,"maxLength":32,"pattern":"^[a-f0-9]{32}(?![sS])"},"keys":{"type":"array","minItems":1,"maxItems":2,"items":{"$ref":"#/components/schemas/RTCMediaKeyEpoch"}}},"additionalProperties":false},"RTCMediaKeyReceiver":{"type":"object","required":["publication_id","publisher_identity","keys"],"properties":{"publication_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![sS])"},"publisher_identity":{"type":"string","minLength":32,"maxLength":32,"pattern":"^[a-f0-9]{32}(?![sS])"},"keys":{"type":"array","minItems":1,"maxItems":2,"items":{"$ref":"#/components/schemas/RTCMediaKeyEpoch"}}},"additionalProperties":false},"RTCMediaKeysResource":{"type":"object","required":["connection_id","connection_generation","media_encryption","root_version","issued_at","expires_at","sender","receivers"],"properties":{"connection_id":{"$ref":"#/components/schemas/RTCConnectionID"},"connection_generation":{"$ref":"#/components/schemas/RTCConnectionGeneration"},"media_encryption":{"type":"string","const":"e2ee"},"root_version":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z0-9][a-z0-9._-]{0,63}(?![sS])"},"issued_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"sender":{"anyOf":[{"$ref":"#/components/schemas/RTCMediaKeySender"},{"type":"null"}]},"receivers":{"type":"array","maxItems":8,"items":{"$ref":"#/components/schemas/RTCMediaKeyReceiver"}}},"additionalProperties":false},"RTCMediaKeysResponse":{"type":"object","required":["data"],"properties":{"data":{"$ref":"#/components/schemas/RTCMediaKeysResource"}},"additionalProperties":false},"RTCPublicationID":{"type":"string","minLength":30,"maxLength":30,"pattern":"^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"RTCPublicationGeneration":{"type":"integer","minimum":1,"maximum":9007199254740991},"RTCPublicationBindingMaterial":{"type":"object","required":["type","bind_handle","expires_at"],"properties":{"type":{"type":"string","const":"rtc.publication.v1"},"bind_handle":{"type":"string","minLength":64,"maxLength":64,"pattern":"^[a-f0-9]{64}(?![\\s\\S])"},"expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}},"additionalProperties":false},"RTCPublicationResource":{"type":"object","required":["publication_id","signal_id","room_id","participant_id","source_id","connection_id","connection_generation","publication_generation","profile","media_direction","desired_state","state","authority_expires_at","requested_end_at","started_at","ended_at"],"properties":{"publication_id":{"$ref":"#/components/schemas/RTCPublicationID"},"signal_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^sig_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"room_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"participant_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"source_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"connection_id":{"$ref":"#/components/schemas/RTCConnectionID"},"connection_generation":{"$ref":"#/components/schemas/RTCConnectionGeneration"},"publication_generation":{"$ref":"#/components/schemas/RTCPublicationGeneration"},"profile":{"type":"string","enum":["audio.rtc.v1","data.rtc.v1"]},"media_direction":{"type":"string","enum":["input","output"]},"desired_state":{"type":"string","enum":["active","ended"]},"state":{"type":"string","enum":["prepared","published","ended","failed"]},"authority_expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"requested_end_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]},"started_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]},"ended_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]}},"additionalProperties":false,"allOf":[{"if":{"properties":{"desired_state":{"const":"ended"}},"required":["desired_state"]},"then":{"properties":{"requested_end_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}}},"else":{"properties":{"requested_end_at":{"type":"null"}}}},{"if":{"properties":{"state":{"enum":["ended","failed"]}},"required":["state"]},"then":{"properties":{"desired_state":{"const":"ended"},"ended_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}}},"else":{"properties":{"ended_at":{"type":"null"}}}},{"if":{"properties":{"state":{"const":"prepared"}},"required":["state"]},"then":{"properties":{"started_at":{"type":"null"}}}},{"if":{"properties":{"state":{"const":"published"}},"required":["state"]},"then":{"properties":{"started_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}}}}]},"RTCPublicationAdmissionResource":{"type":"object","required":["publication_id","signal_id","room_id","participant_id","source_id","connection_id","connection_generation","publication_generation","profile","media_direction","desired_state","state","authority_expires_at","requested_end_at","started_at","ended_at","binding_material"],"properties":{"publication_id":{"$ref":"#/components/schemas/RTCPublicationID"},"signal_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^sig_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"room_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"participant_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"source_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"connection_id":{"$ref":"#/components/schemas/RTCConnectionID"},"connection_generation":{"$ref":"#/components/schemas/RTCConnectionGeneration"},"publication_generation":{"$ref":"#/components/schemas/RTCPublicationGeneration"},"profile":{"type":"string","enum":["audio.rtc.v1","data.rtc.v1"]},"media_direction":{"type":"string","enum":["input","output"]},"desired_state":{"type":"string","enum":["active","ended"]},"state":{"type":"string","enum":["prepared","published","ended","failed"]},"authority_expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"requested_end_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]},"started_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]},"ended_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]},"binding_material":{"$ref":"#/components/schemas/RTCPublicationBindingMaterial"}},"additionalProperties":false,"allOf":[{"if":{"properties":{"desired_state":{"const":"ended"}},"required":["desired_state"]},"then":{"properties":{"requested_end_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}}},"else":{"properties":{"requested_end_at":{"type":"null"}}}},{"if":{"properties":{"state":{"enum":["ended","failed"]}},"required":["state"]},"then":{"properties":{"desired_state":{"const":"ended"},"ended_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}}},"else":{"properties":{"ended_at":{"type":"null"}}}},{"if":{"properties":{"state":{"const":"prepared"}},"required":["state"]},"then":{"properties":{"started_at":{"type":"null"}}}},{"if":{"properties":{"state":{"const":"published"}},"required":["state"]},"then":{"properties":{"started_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}}}},{"properties":{"state":{"const":"prepared"},"desired_state":{"const":"active"}}}]},"RTCPublicationResponse":{"type":"object","required":["data"],"properties":{"data":{"$ref":"#/components/schemas/RTCPublicationResource"}},"additionalProperties":false},"RTCPublicationAdmissionResponse":{"type":"object","required":["data"],"properties":{"data":{"$ref":"#/components/schemas/RTCPublicationAdmissionResource"}},"additionalProperties":false},"RTCSubscriptionTarget":{"type":"object","required":["publication_id","publication_generation","source_id","signal_id","participant_id","profile"],"properties":{"profile":{"type":"string","enum":["audio.rtc.v1","data.rtc.v1"]},"publication_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"publication_generation":{"type":"integer","minimum":1,"maximum":9007199254740991},"source_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"signal_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^sig_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"participant_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"}},"additionalProperties":false},"RTCSubscriptionBinding":{"type":"object","required":["publication_id","bind_handle","publisher_identity"],"properties":{"publication_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"bind_handle":{"type":"string","minLength":64,"maxLength":64,"pattern":"^[a-f0-9]{64}(?![\\s\\S])"},"publisher_identity":{"type":"string","minLength":32,"maxLength":32,"pattern":"^[a-f0-9]{32}(?![\\s\\S])"}},"additionalProperties":false},"RTCSubscriptionMaterial":{"type":"object","required":["type","expires_at","bindings"],"properties":{"type":{"type":"string","const":"rtc.subscription.v1"},"expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"bindings":{"type":"array","minItems":0,"maxItems":8,"uniqueItems":true,"items":{"$ref":"#/components/schemas/RTCSubscriptionBinding"}}},"additionalProperties":false},"RTCSubscriptionResource":{"type":"object","required":["room_id","app_session_id","connection_id","connection_generation","participant_id","policy_version","effective_policy_version","allowed_publications","authority_expires_at","updated_at","effective_at"],"properties":{"room_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"app_session_id":{"type":"string","minLength":34,"maxLength":34,"pattern":"^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"connection_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"connection_generation":{"type":"integer","minimum":1,"maximum":9007199254740991},"participant_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"policy_version":{"type":"integer","minimum":1,"maximum":9007199254740991},"effective_policy_version":{"anyOf":[{"type":"integer","minimum":1,"maximum":9007199254740991},{"type":"null"}]},"allowed_publications":{"type":"array","minItems":0,"maxItems":8,"uniqueItems":true,"items":{"$ref":"#/components/schemas/RTCSubscriptionTarget"}},"authority_expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"updated_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"effective_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]}},"additionalProperties":false,"allOf":[{"if":{"properties":{"effective_policy_version":{"type":"null"}},"required":["effective_policy_version"]},"then":{"properties":{"effective_at":{"type":"null"}}},"else":{"properties":{"effective_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}}}}]},"RTCSubscriptionAdmissionResource":{"type":"object","required":["room_id","app_session_id","connection_id","connection_generation","participant_id","policy_version","effective_policy_version","allowed_publications","authority_expires_at","updated_at","effective_at","subscription_material"],"properties":{"room_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"app_session_id":{"type":"string","minLength":34,"maxLength":34,"pattern":"^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"connection_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"connection_generation":{"type":"integer","minimum":1,"maximum":9007199254740991},"participant_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"policy_version":{"type":"integer","minimum":1,"maximum":9007199254740991},"effective_policy_version":{"anyOf":[{"type":"integer","minimum":1,"maximum":9007199254740991},{"type":"null"}]},"allowed_publications":{"type":"array","minItems":0,"maxItems":8,"uniqueItems":true,"items":{"$ref":"#/components/schemas/RTCSubscriptionTarget"}},"authority_expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"updated_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"effective_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]},"subscription_material":{"$ref":"#/components/schemas/RTCSubscriptionMaterial"}},"additionalProperties":false,"allOf":[{"if":{"properties":{"effective_policy_version":{"type":"null"}},"required":["effective_policy_version"]},"then":{"properties":{"effective_at":{"type":"null"}}},"else":{"properties":{"effective_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}}}}]},"RTCSubscriptionResponse":{"type":"object","required":["data"],"properties":{"data":{"$ref":"#/components/schemas/RTCSubscriptionResource"}},"additionalProperties":false},"RTCSubscriptionAdmissionResponse":{"type":"object","required":["data"],"properties":{"data":{"$ref":"#/components/schemas/RTCSubscriptionAdmissionResource"}},"additionalProperties":false},"RTCPacketPolicyResource":{"type":"object","required":["room_id","connection_id","connection_generation","policy_version","effective_version","effective_at","authority_expires_at","send_topics","receive_topics","send_to_participant_ids","receive_from_participant_ids","reliable_max_wire_bytes","lossy_max_wire_bytes","packets_per_second","packet_burst","bytes_per_second","byte_burst"],"properties":{"room_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"connection_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"connection_generation":{"type":"integer","minimum":1,"maximum":9007199254740991},"policy_version":{"type":"integer","minimum":1,"maximum":9007199254740991},"effective_version":{"anyOf":[{"type":"integer","minimum":1,"maximum":9007199254740991},{"type":"null"}]},"effective_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]},"authority_expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"send_topics":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":5,"maxLength":64,"pattern":"^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])"}},"receive_topics":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":5,"maxLength":64,"pattern":"^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])"}},"send_to_participant_ids":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"}},"receive_from_participant_ids":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"}},"reliable_max_wire_bytes":{"type":"integer","minimum":0,"maximum":15360},"lossy_max_wire_bytes":{"type":"integer","minimum":0,"maximum":1024},"packets_per_second":{"type":"integer","minimum":1,"maximum":1000},"packet_burst":{"type":"integer","minimum":1,"maximum":1000},"bytes_per_second":{"type":"integer","minimum":1,"maximum":1048576},"byte_burst":{"type":"integer","minimum":1,"maximum":1048576},"streams":{"$ref":"#/components/schemas/RTCStreamPolicy"},"rpc":{"$ref":"#/components/schemas/RTCRPCPolicy"}},"additionalProperties":false,"allOf":[{"if":{"properties":{"effective_version":{"type":"null"}},"required":["effective_version"]},"then":{"properties":{"effective_at":{"type":"null"}}},"else":{"properties":{"effective_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}}}}]},"RTCPacketPeerBinding":{"type":"object","required":["participant_id","peer_identity"],"properties":{"participant_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"peer_identity":{"type":"string","minLength":32,"maxLength":32,"pattern":"^[a-f0-9]{32}(?![\\s\\S])"}},"additionalProperties":false},"RTCPacketMaterial":{"type":"object","required":["type","expires_at","participant_id","self_identity","bindings"],"properties":{"type":{"type":"string","const":"livekit.packet.v1"},"expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"participant_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"self_identity":{"type":"string","minLength":32,"maxLength":32,"pattern":"^[a-f0-9]{32}(?![\\s\\S])"},"bindings":{"type":"array","minItems":0,"maxItems":64,"items":{"$ref":"#/components/schemas/RTCPacketPeerBinding"}}},"additionalProperties":false},"RTCPacketPolicyAdmissionResource":{"type":"object","required":["room_id","connection_id","connection_generation","policy_version","effective_version","effective_at","authority_expires_at","send_topics","receive_topics","send_to_participant_ids","receive_from_participant_ids","reliable_max_wire_bytes","lossy_max_wire_bytes","packets_per_second","packet_burst","bytes_per_second","byte_burst","packet_material"],"properties":{"room_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"connection_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"connection_generation":{"type":"integer","minimum":1,"maximum":9007199254740991},"policy_version":{"type":"integer","minimum":1,"maximum":9007199254740991},"effective_version":{"anyOf":[{"type":"integer","minimum":1,"maximum":9007199254740991},{"type":"null"}]},"effective_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]},"authority_expires_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35},"send_topics":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":5,"maxLength":64,"pattern":"^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])"}},"receive_topics":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":5,"maxLength":64,"pattern":"^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])"}},"send_to_participant_ids":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"}},"receive_from_participant_ids":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"}},"reliable_max_wire_bytes":{"type":"integer","minimum":0,"maximum":15360},"lossy_max_wire_bytes":{"type":"integer","minimum":0,"maximum":1024},"packets_per_second":{"type":"integer","minimum":1,"maximum":1000},"packet_burst":{"type":"integer","minimum":1,"maximum":1000},"bytes_per_second":{"type":"integer","minimum":1,"maximum":1048576},"byte_burst":{"type":"integer","minimum":1,"maximum":1048576},"packet_material":{"$ref":"#/components/schemas/RTCPacketMaterial"},"streams":{"$ref":"#/components/schemas/RTCStreamPolicy"},"rpc":{"$ref":"#/components/schemas/RTCRPCPolicy"}},"additionalProperties":false,"allOf":[{"if":{"properties":{"effective_version":{"type":"null"}},"required":["effective_version"]},"then":{"properties":{"effective_at":{"type":"null"}}},"else":{"properties":{"effective_at":{"type":"string","format":"date-time","minLength":20,"maxLength":35}}}}]},"RTCPacketPolicyResponse":{"type":"object","required":["data"],"properties":{"data":{"$ref":"#/components/schemas/RTCPacketPolicyAdmissionResource"}},"additionalProperties":false},"RTCStreamPolicy":{"type":"object","required":["send_topics","receive_topics","send_to_participant_ids","receive_from_participant_ids","max_stream_bytes","max_duration_ms","max_concurrent_streams","max_stream_ids","max_frames_per_stream","max_wire_bytes"],"properties":{"send_topics":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":5,"maxLength":64,"pattern":"^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])"}},"receive_topics":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":5,"maxLength":64,"pattern":"^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])"}},"send_to_participant_ids":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"}},"receive_from_participant_ids":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"}},"max_stream_bytes":{"type":"integer","minimum":1,"maximum":1048576},"max_duration_ms":{"type":"integer","minimum":1,"maximum":60000},"max_concurrent_streams":{"type":"integer","minimum":1,"maximum":8},"max_stream_ids":{"type":"integer","minimum":1,"maximum":64},"max_frames_per_stream":{"type":"integer","minimum":1,"maximum":256},"max_wire_bytes":{"type":"integer","minimum":1,"maximum":65536}},"additionalProperties":false},"RTCRPCPolicy":{"type":"object","required":["send_methods","receive_methods","send_to_participant_ids","receive_from_participant_ids","max_payload_bytes","max_duration_ms","max_concurrent_requests","max_request_ids","max_frames_per_request","max_wire_bytes"],"properties":{"send_methods":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":5,"maxLength":64,"pattern":"^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])"}},"receive_methods":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":5,"maxLength":64,"pattern":"^app\\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\\s\\S])"}},"send_to_participant_ids":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"}},"receive_from_participant_ids":{"type":"array","minItems":0,"maxItems":32,"uniqueItems":true,"items":{"type":"string","minLength":31,"maxLength":31,"pattern":"^part_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"}},"max_payload_bytes":{"type":"integer","minimum":1,"maximum":65536},"max_duration_ms":{"type":"integer","minimum":1,"maximum":60000},"max_concurrent_requests":{"type":"integer","minimum":1,"maximum":8},"max_request_ids":{"type":"integer","minimum":1,"maximum":64},"max_frames_per_request":{"type":"integer","minimum":1,"maximum":256},"max_wire_bytes":{"type":"integer","minimum":1,"maximum":65536}},"additionalProperties":false},"AgentExecutionID":{"type":"string","minLength":32,"maxLength":32,"pattern":"^aexec_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"AgentExecutionResource":{"type":"object","required":["agent_execution_id","room_id","app_session_id","mode","desired_state","observed_state","created_at","updated_at","expires_at","stop_requested_at","effective_stopped_at","output_publication_id","playback"],"properties":{"agent_execution_id":{"$ref":"#/components/schemas/AgentExecutionID"},"room_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^room_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"app_session_id":{"type":"string","minLength":34,"maxLength":34,"pattern":"^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"mode":{"type":"string","enum":["pipeline","realtime"]},"publication_ids":{"type":"array","minItems":1,"maxItems":8,"uniqueItems":true,"items":{"type":"string","minLength":30,"maxLength":30,"pattern":"^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"}},"input_connection":{"type":"object","required":["connection_id","source_id"],"properties":{"connection_id":{"type":"string","minLength":31,"maxLength":31,"pattern":"^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"source_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"}},"additionalProperties":false},"desired_state":{"type":"string","enum":["active","stopped"]},"observed_state":{"type":"string","enum":["pending","running","unknown","stopped","failed"]},"created_at":{"type":"string","minLength":20,"maxLength":30,"format":"date-time","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"},"updated_at":{"type":"string","minLength":20,"maxLength":30,"format":"date-time","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"},"expires_at":{"type":"string","minLength":20,"maxLength":30,"format":"date-time","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"},"stop_requested_at":{"anyOf":[{"type":"string","minLength":20,"maxLength":30,"format":"date-time","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"},{"type":"null"}]},"effective_stopped_at":{"anyOf":[{"type":"string","minLength":20,"maxLength":30,"format":"date-time","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"},{"type":"null"}]},"output_publication_id":{"anyOf":[{"type":"string","minLength":30,"maxLength":30,"pattern":"^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},{"type":"null"}]},"playback":{"anyOf":[{"$ref":"#/components/schemas/AgentPlaybackObservation"},{"type":"null"}]}},"additionalProperties":false,"if":{"required":["input_connection"]},"then":{"properties":{"publication_ids":{"type":"null"}}},"else":{"required":["publication_ids"]},"allOf":[{"if":{"required":["desired_state"],"properties":{"desired_state":{"const":"active"}}},"then":{"properties":{"stop_requested_at":{"type":"null"}}},"else":{"properties":{"stop_requested_at":{"type":"string","minLength":20,"maxLength":30,"format":"date-time","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"}}}},{"if":{"required":["observed_state"],"properties":{"observed_state":{"const":"stopped"}}},"then":{"properties":{"desired_state":{"const":"stopped"},"effective_stopped_at":{"type":"string","minLength":20,"maxLength":30,"format":"date-time","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"}}},"else":{"properties":{"effective_stopped_at":{"type":"null"}}}},{"if":{"required":["desired_state"],"properties":{"desired_state":{"const":"stopped"}}},"then":{"properties":{"output_publication_id":{"type":"null"},"playback":{"type":"null"}}}}]},"AgentExecutionResponse":{"type":"object","required":["data"],"properties":{"data":{"$ref":"#/components/schemas/AgentExecutionResource"}},"additionalProperties":false},"AgentPlaybackSpeech":{"type":"object","required":["sequence","phase"],"properties":{"sequence":{"type":"integer","minimum":1,"maximum":9007199254740991},"phase":{"type":"string","enum":["speech_created","speech_completed","speech_interrupted","speech_failed"]}},"additionalProperties":false},"AgentPlaybackSource":{"type":"object","required":["output_epoch","source_segment","phase","native_position_ms"],"properties":{"output_epoch":{"type":"integer","minimum":0,"maximum":9007199254740991},"source_segment":{"type":"integer","minimum":0,"maximum":9007199254740991},"phase":{"type":"string","enum":["native_source_accepting","native_source_drained","native_source_interrupted"]},"native_position_ms":{"anyOf":[{"type":"integer","minimum":0,"maximum":9007199254740991},{"type":"null"}]}},"additionalProperties":false,"allOf":[{"if":{"required":["phase"],"properties":{"phase":{"const":"native_source_accepting"}}},"then":{"properties":{"native_position_ms":{"type":"null"}}},"else":{"properties":{"native_position_ms":{"type":"integer","minimum":0,"maximum":9007199254740991}}}}]},"AgentPlaybackFacts":{"type":"object","required":["output_publication_id","output_source_id","generated_audio_ms","speech","source","detached","fault","remote_hearing","speech_source_correlation"],"properties":{"output_publication_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"output_source_id":{"type":"string","minLength":30,"maxLength":30,"pattern":"^src_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"},"generated_audio_ms":{"anyOf":[{"type":"integer","minimum":0,"maximum":9007199254740991},{"type":"null"}]},"speech":{"anyOf":[{"$ref":"#/components/schemas/AgentPlaybackSpeech"},{"type":"null"}]},"source":{"anyOf":[{"$ref":"#/components/schemas/AgentPlaybackSource"},{"type":"null"}]},"detached":{"type":"boolean"},"fault":{"anyOf":[{"type":"string","enum":["UNSUPPORTED_SPEECH_OBSERVATION"]},{"type":"null"}]},"remote_hearing":{"type":"string","const":"UNKNOWN"},"speech_source_correlation":{"type":"string","const":"UNKNOWN"}},"additionalProperties":false},"AgentPlaybackObservation":{"type":"object","required":["sequence","observed_at","expires_at","facts"],"properties":{"sequence":{"type":"integer","minimum":1,"maximum":9007199254740991},"observed_at":{"type":"string","minLength":20,"maxLength":30,"format":"date-time","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"},"expires_at":{"type":"string","minLength":20,"maxLength":30,"format":"date-time","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])","description":"Fixed upper bound captured with this sequence from the original connection and execution authority; later renewals do not extend an old observation. The server returns null after expiry."},"facts":{"$ref":"#/components/schemas/AgentPlaybackFacts"}},"additionalProperties":false,"description":"Latest content-free observation received by the server for the current live execution claim. Not realtime state, recovery data, permission, financial usage or proof a listener heard audio. Speech and Source observations have no established correlation. native_position_ms is a native source position estimate, distinct from observed_at. observed_at must precede expires_at, which cannot exceed execution expires_at. Playback expiry is separate from execution updated_at; it is not a renewed capability or proof of hearing."},"RTCConnectionPresenceResource":{"type":"object","required":["connection_id","presence","reason","observed_at"],"properties":{"connection_id":{"$ref":"#/components/schemas/RTCConnectionID"},"presence":{"type":"string","enum":["connected","disconnected","not_joined"]},"reason":{"anyOf":[{"type":"string","enum":["left","connection_aborted","room_finished","revoked","closed"]},{"type":"null"}]},"observed_at":{"anyOf":[{"type":"string","format":"date-time","minLength":20,"maxLength":35},{"type":"null"}]}},"additionalProperties":false},"RTCConnectionPresenceResponse":{"type":"object","required":["data"],"properties":{"data":{"$ref":"#/components/schemas/RTCConnectionPresenceResource"}},"additionalProperties":false}};
const matches = createWireSchemaMatcher(definitions, ref => ref.startsWith('#/components/schemas/') ? definitions[ref.slice('#/components/schemas/'.length)] : undefined, () => true, validRealtimeTimestamp);
export function parseRTCJSON(name: string, wire: string | Uint8Array): unknown {
  if (!Object.hasOwn(definitions,name)) throw new RangeError('rtc_message_invalid');
  if (typeof wire !== 'string' && !(wire instanceof Uint8Array) ||
      (typeof wire === 'string' ? wire.length : wire.byteLength) > 32768) throw new RangeError('rtc_message_invalid');
  let text: string;
  try { text = typeof wire === 'string' ? wire : new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(wire); }
  catch { throw new RangeError('rtc_message_invalid'); }
  if (new TextEncoder().encode(text).length > 32768) throw new RangeError('rtc_message_invalid');
  const value = parseStrictWireJSON(text,{tokens:name.startsWith('RTCPacket') ? 797 : 256,depth:16});
  if (!matches(value,definitions[name]!) || !validRTCSubscriptionRelations(name,value,{relation:wireTimeRelation})) throw new RangeError('rtc_message_invalid');
  return value;
}
