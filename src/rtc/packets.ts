import type { ControlRequestInput } from "../control/request-plan.ts";
import { OneSayError } from "../errors/onesay-error.ts";
import { normalizeConsentAction, type ConsentRtcPacketPolicyUpdateInput } from "../generated/consent-confirmation.ts";
import type { RTCPacketPolicyResponse } from "../generated/rtc-connections.ts";
import type { RTCPacketPolicy, RTCPackets, RTCRPCPolicy, RTCStreamPolicy, RTCUpdatePacketPolicyOptions } from "./packet-types.ts";
import { invalid, mutationKey, operation, requireID } from "./operation.ts";

export type PacketPolicyUpdate = (input: Omit<ControlRequestInput, "environment">, scope: ReturnType<typeof operation>) => Promise<unknown>;
const optionKeys = new Set([
  "roomId", "appSessionId", "connectionId", "connectionGeneration", "expectedPolicyVersion",
  "sendTopics", "receiveTopics", "sendToParticipantIds", "receiveFromParticipantIds",
  "reliableMaxWireBytes", "lossyMaxWireBytes", "packetsPerSecond", "packetBurst", "bytesPerSecond", "byteBurst",
  "streams", "rpc",
  "idempotencyKey", "delegationId", "signal", "timeoutMs",
]);
const sameList = (left: readonly string[], right: readonly string[]) => left.length === right.length && left.every((value, index) => value === right[index]);
const streamFields = ["sendTopics", "receiveTopics", "sendToParticipantIds", "receiveFromParticipantIds",
  "maxStreamBytes", "maxDurationMs", "maxConcurrentStreams", "maxStreamIds", "maxFramesPerStream", "maxWireBytes"] as const;
type StreamInput = NonNullable<ConsentRtcPacketPolicyUpdateInput["streams"]>;
function streamInput(value: RTCStreamPolicy): StreamInput {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => !streamFields.includes(key as typeof streamFields[number]))) {
    throw invalid("Invalid RTC stream policy.");
  }
  const copy = (items: readonly string[]) => {
    if (!Array.isArray(items) || items.length > 32 || items.some(item => typeof item !== "string")) throw invalid("Invalid RTC stream direction.");
    return [...items];
  };
  const input: StreamInput = { send_topics: copy(value.sendTopics), receive_topics: copy(value.receiveTopics),
    send_to_participant_ids: copy(value.sendToParticipantIds), receive_from_participant_ids: copy(value.receiveFromParticipantIds),
    max_stream_bytes: value.maxStreamBytes, max_duration_ms: value.maxDurationMs, max_concurrent_streams: value.maxConcurrentStreams,
    max_stream_ids: value.maxStreamIds, max_frames_per_stream: value.maxFramesPerStream, max_wire_bytes: value.maxWireBytes };
  if ((input.send_topics.length > 0) !== (input.send_to_participant_ids.length > 0) ||
      (input.receive_topics.length > 0) !== (input.receive_from_participant_ids.length > 0) ||
      input.max_concurrent_streams > input.max_stream_ids) throw invalid("Invalid RTC stream policy relationships.");
  return input;
}
function projectStreams(value: StreamInput): RTCStreamPolicy {
  return Object.freeze({ sendTopics: Object.freeze([...value.send_topics]), receiveTopics: Object.freeze([...value.receive_topics]),
    sendToParticipantIds: Object.freeze([...value.send_to_participant_ids]), receiveFromParticipantIds: Object.freeze([...value.receive_from_participant_ids]),
    maxStreamBytes: value.max_stream_bytes, maxDurationMs: value.max_duration_ms, maxConcurrentStreams: value.max_concurrent_streams,
    maxStreamIds: value.max_stream_ids, maxFramesPerStream: value.max_frames_per_stream, maxWireBytes: value.max_wire_bytes });
}
function sameStreams(a: StreamInput | undefined, b: StreamInput | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return sameList(a.send_topics, b.send_topics) && sameList(a.receive_topics, b.receive_topics) &&
    sameList(a.send_to_participant_ids, b.send_to_participant_ids) && sameList(a.receive_from_participant_ids, b.receive_from_participant_ids) &&
    a.max_stream_bytes === b.max_stream_bytes && a.max_duration_ms === b.max_duration_ms &&
    a.max_concurrent_streams === b.max_concurrent_streams && a.max_stream_ids === b.max_stream_ids &&
    a.max_frames_per_stream === b.max_frames_per_stream && a.max_wire_bytes === b.max_wire_bytes;
}

type RPCInput = NonNullable<ConsentRtcPacketPolicyUpdateInput["rpc"]>;
const rpcFields = ["sendMethods", "receiveMethods", "sendToParticipantIds", "receiveFromParticipantIds",
  "maxPayloadBytes", "maxDurationMs", "maxConcurrentRequests", "maxRequestIds", "maxFramesPerRequest", "maxWireBytes"] as const;
function rpcInput(value: RTCRPCPolicy): RPCInput {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => !rpcFields.includes(key as typeof rpcFields[number]))) {
    throw invalid("Invalid RTC RPC policy.");
  }
  const copy = (items: readonly string[]) => {
    if (!Array.isArray(items) || items.length > 32 || items.some(item => typeof item !== "string")) throw invalid("Invalid RTC RPC direction.");
    return [...items];
  };
  const input: RPCInput = { send_methods: copy(value.sendMethods), receive_methods: copy(value.receiveMethods),
    send_to_participant_ids: copy(value.sendToParticipantIds), receive_from_participant_ids: copy(value.receiveFromParticipantIds),
    max_payload_bytes: value.maxPayloadBytes, max_duration_ms: value.maxDurationMs, max_concurrent_requests: value.maxConcurrentRequests,
    max_request_ids: value.maxRequestIds, max_frames_per_request: value.maxFramesPerRequest, max_wire_bytes: value.maxWireBytes };
  if ((input.send_methods.length > 0) !== (input.send_to_participant_ids.length > 0) ||
      (input.receive_methods.length > 0) !== (input.receive_from_participant_ids.length > 0) ||
      input.max_concurrent_requests > input.max_request_ids) throw invalid("Invalid RTC RPC policy relationships.");
  return input;
}
function projectRPC(value: RPCInput): RTCRPCPolicy {
  return Object.freeze({ sendMethods: Object.freeze([...value.send_methods]), receiveMethods: Object.freeze([...value.receive_methods]),
    sendToParticipantIds: Object.freeze([...value.send_to_participant_ids]), receiveFromParticipantIds: Object.freeze([...value.receive_from_participant_ids]),
    maxPayloadBytes: value.max_payload_bytes, maxDurationMs: value.max_duration_ms, maxConcurrentRequests: value.max_concurrent_requests,
    maxRequestIds: value.max_request_ids, maxFramesPerRequest: value.max_frames_per_request, maxWireBytes: value.max_wire_bytes });
}
function sameRPC(a: RPCInput | undefined, b: RPCInput | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return sameList(a.send_methods, b.send_methods) && sameList(a.receive_methods, b.receive_methods) &&
    sameList(a.send_to_participant_ids, b.send_to_participant_ids) && sameList(a.receive_from_participant_ids, b.receive_from_participant_ids) &&
    a.max_payload_bytes === b.max_payload_bytes && a.max_duration_ms === b.max_duration_ms &&
    a.max_concurrent_requests === b.max_concurrent_requests && a.max_request_ids === b.max_request_ids &&
    a.max_frames_per_request === b.max_frames_per_request && a.max_wire_bytes === b.max_wire_bytes;
}

function snapshot(options: RTCUpdatePacketPolicyOptions): ConsentRtcPacketPolicyUpdateInput {
  if (!options || typeof options !== "object" || Array.isArray(options) || Object.keys(options).some(key => !optionKeys.has(key))) {
    throw invalid("Invalid RTC packet policy options.");
  }
  requireID("room", options.roomId); requireID("appsess", options.appSessionId); requireID("conn", options.connectionId);
  for (const value of [options.connectionGeneration, options.expectedPolicyVersion, options.reliableMaxWireBytes, options.lossyMaxWireBytes,
    options.packetsPerSecond, options.packetBurst, options.bytesPerSecond, options.byteBurst]) {
    if (!Number.isSafeInteger(value)) throw invalid("RTC packet policy requires safe integer limits and versions.");
  }
  const copy = (value: readonly string[]): string[] => {
    if (!Array.isArray(value) || value.length > 32 || value.some(item => typeof item !== "string")) throw invalid("RTC packet directions require at most 32 topics and participants.");
    return [...value];
  };
  // Copy all caller-owned state synchronously, before normalization, token
  // lookup or any asynchronous I/O. Canonical normalization validates the same
  // typed action used by Consent; local validation confers no authorization.
  const input: ConsentRtcPacketPolicyUpdateInput = {
    room_id: options.roomId, app_session_id: options.appSessionId, connection_id: options.connectionId,
    connection_generation: options.connectionGeneration, expected_policy_version: options.expectedPolicyVersion,
    send_topics: copy(options.sendTopics), receive_topics: copy(options.receiveTopics),
    send_to_participant_ids: copy(options.sendToParticipantIds), receive_from_participant_ids: copy(options.receiveFromParticipantIds),
    reliable_max_wire_bytes: options.reliableMaxWireBytes, lossy_max_wire_bytes: options.lossyMaxWireBytes,
    packets_per_second: options.packetsPerSecond, packet_burst: options.packetBurst,
    bytes_per_second: options.bytesPerSecond, byte_burst: options.byteBurst,
    ...(options.streams === undefined ? {} : { streams: streamInput(options.streams) }),
    ...(options.rpc === undefined ? {} : { rpc: rpcInput(options.rpc) }),
  };
  // The generated action schema checks individual fields. Match the packet
  // contract's cross-field rules before sending an incomplete direction.
  const sends = input.send_topics.length > 0, receives = input.receive_topics.length > 0;
  if (sends !== (input.send_to_participant_ids.length > 0) || receives !== (input.receive_from_participant_ids.length > 0) ||
      ((sends || receives) && input.reliable_max_wire_bytes === 0 && input.lossy_max_wire_bytes === 0)) {
    throw invalid("RTC packet directions require matching topics, participants and an enabled wire mode.");
  }
  const peers = new Set([...input.send_to_participant_ids, ...input.receive_from_participant_ids,
    ...(input.streams?.send_to_participant_ids ?? []), ...(input.streams?.receive_from_participant_ids ?? []),
    ...(input.rpc?.send_to_participant_ids ?? []), ...(input.rpc?.receive_from_participant_ids ?? [])]);
  if (peers.size > 64) throw invalid("RTC packet, stream and RPC policies share at most 64 peers.");
  return input;
}

function project(response: RTCPacketPolicyResponse, input: ConsentRtcPacketPolicyUpdateInput): RTCPacketPolicy {
  const p = response.data;
  if (p.room_id !== input.room_id || p.connection_id !== input.connection_id || p.connection_generation !== input.connection_generation ||
      p.policy_version !== input.expected_policy_version + 1 || !Number.isFinite(Date.parse(p.authority_expires_at)) || Date.parse(p.authority_expires_at) <= Date.now() ||
      !sameList(p.send_topics, input.send_topics) || !sameList(p.receive_topics, input.receive_topics) ||
      !sameList(p.send_to_participant_ids, input.send_to_participant_ids) || !sameList(p.receive_from_participant_ids, input.receive_from_participant_ids) ||
      p.reliable_max_wire_bytes !== input.reliable_max_wire_bytes || p.lossy_max_wire_bytes !== input.lossy_max_wire_bytes ||
      p.packets_per_second !== input.packets_per_second || p.packet_burst !== input.packet_burst ||
      p.bytes_per_second !== input.bytes_per_second || p.byte_burst !== input.byte_burst || !sameStreams(p.streams, input.streams) || !sameRPC(p.rpc, input.rpc)) {
    throw invalid("RTC packet policy response does not match the requested connection and policy.", input.connection_id);
  }
  return Object.freeze({
    roomId: p.room_id, connectionId: p.connection_id, connectionGeneration: p.connection_generation,
    policyVersion: p.policy_version, effectiveVersion: p.effective_version, effectiveAt: p.effective_at, authorityExpiresAt: p.authority_expires_at,
    sendTopics: Object.freeze([...p.send_topics]), receiveTopics: Object.freeze([...p.receive_topics]),
    sendToParticipantIds: Object.freeze([...p.send_to_participant_ids]), receiveFromParticipantIds: Object.freeze([...p.receive_from_participant_ids]),
    reliableMaxWireBytes: p.reliable_max_wire_bytes, lossyMaxWireBytes: p.lossy_max_wire_bytes,
    packetsPerSecond: p.packets_per_second, packetBurst: p.packet_burst, bytesPerSecond: p.bytes_per_second, byteBurst: p.byte_burst,
    ...(p.streams === undefined ? {} : { streams: projectStreams(p.streams) }),
    ...(p.rpc === undefined ? {} : { rpc: projectRPC(p.rpc) }),
  });
}

/** The optional private consumer does not change the public policy projection.
 * Material never becomes a public result, error cause or an authority cache. */
export function createPackets(update: PacketPolicyUpdate,
  accepted?: (response: RTCPacketPolicyResponse, policy: RTCPacketPolicy) => void): RTCPackets {
  return Object.freeze({
    async updatePolicy(options: RTCUpdatePacketPolicyOptions): Promise<RTCPacketPolicy> {
      let scope: ReturnType<typeof operation> | undefined, connectionId: string | undefined;
      try {
        const detached = snapshot(options);
        connectionId = detached.connection_id;
        const delegationId = options.delegationId, key = mutationKey(options.idempotencyKey, delegationId);
        scope = operation({ signal: options.signal, timeoutMs: options.timeoutMs });
        scope.check();
        let input: ConsentRtcPacketPolicyUpdateInput;
        try {
          const action = await scope.race(normalizeConsentAction({ action_id: "rtc.packet.policy.update", input: detached }));
          if (action.action_id !== "rtc.packet.policy.update") throw invalid("Invalid RTC packet policy action.");
          input = action.input;
        } catch (error) {
          scope.check();
          throw invalid("Invalid RTC packet policy input.");
        }
        scope.check();
        const response = await update({ operationId: "updateRTCPacketPolicy", path: { room_id: input.room_id }, body: input, idempotencyKey: key, ...(delegationId === undefined ? {} : { delegationId }) }, scope) as RTCPacketPolicyResponse;
        scope.check();
        const policy = project(response, input);
        accepted?.(response, policy);
        return policy;
      } catch (error) {
        if (error instanceof OneSayError) throw new OneSayError(error.code, error.message, { retryable: error.retryable,
          type: error.type, status: error.status, requestId: error.requestId, resourceId: connectionId });
        throw new OneSayError("client_network_unavailable", "RTC packet policy update failed.", { retryable: true, type: "sdk.rtc_packets", resourceId: connectionId });
      } finally { scope?.dispose(); }
    },
  });
}
