export declare const RTC_SPEC_SHA256 = "b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7";
export declare const RTC_CONNECTION_LIMITS: {
    readonly max_material_ttl_seconds: 21600;
    readonly max_wire_bytes: 32768;
    readonly json_max_depth: 16;
    readonly json_max_tokens: 256;
};
export declare const RTC_DATA_TRACK_LIMITS: {
    readonly min_frame_bytes: 1;
    readonly max_frame_bytes: 8192;
    readonly max_native_wire_bytes: 9216;
    readonly max_frames_per_second: 60;
    readonly frame_burst: 8;
    readonly max_bytes_per_second: 524288;
    readonly byte_burst: 65536;
};
export type RTCConnectionID = string;
export type RTCConnectionGeneration = number;
export type RTCConnectionCapabilities = {
    "audio": boolean;
    "data_packets": boolean;
    "data_tracks": boolean;
    "e2ee": boolean;
};
export type RTCConnectionMaterial = {
    "type": "livekit.v1";
    "server_url": string;
    "access_token": string;
    "expires_at": string;
};
export type RTCConnectionResource = {
    "connection_id": RTCConnectionID;
    "room_id": string;
    "participant_id": string;
    "app_session_id": string;
    "service_kind": "rtc";
    "connection_generation": RTCConnectionGeneration;
    "state": "prepared" | "active" | "revoking" | "revoked" | "closed";
    "expires_at": string;
    "revoked_at": string | null;
};
export type RTCConnectionAdmissionResource = {
    "connection_id": RTCConnectionID;
    "room_id": string;
    "participant_id": string;
    "app_session_id": string;
    "service_kind": "rtc";
    "connection_generation": RTCConnectionGeneration;
    "state": "prepared" | "active" | "revoking" | "revoked" | "closed";
    "expires_at": string;
    "revoked_at": string | null;
    "connection_material": RTCConnectionMaterial;
    "capabilities": RTCConnectionCapabilities;
    "microphone_publication"?: {
        "publication_id": RTCPublicationID;
        "binding_material": RTCPublicationBindingMaterial;
    };
    "agent_execution_id"?: AgentExecutionID;
};
export type RTCConnectionResponse = {
    "data": RTCConnectionResource;
};
export type RTCConnectionAdmissionResponse = {
    "data": RTCConnectionAdmissionResource;
};
export type RTCRoomPreparationAcceptedResource = {
    "room_id": string;
    "state": "preparing";
    "retry_after_ms": number;
};
export type RTCRoomPreparationAcceptedResponse = {
    "data": RTCRoomPreparationAcceptedResource;
};
export type RTCMediaEncryption = "none" | "e2ee";
export type RTCMediaKeyEpoch = {
    "epoch": number;
    "key_index": number;
    "starts_at": string;
    "ends_at": string;
    "key": string;
};
export type RTCMediaKeySender = {
    "publisher_identity": string;
    "keys": Array<RTCMediaKeyEpoch>;
};
export type RTCMediaKeyReceiver = {
    "publication_id": string;
    "publisher_identity": string;
    "keys": Array<RTCMediaKeyEpoch>;
};
export type RTCMediaKeysResource = {
    "connection_id": RTCConnectionID;
    "connection_generation": RTCConnectionGeneration;
    "media_encryption": "e2ee";
    "root_version": string;
    "issued_at": string;
    "expires_at": string;
    "sender": RTCMediaKeySender | null;
    "receivers": Array<RTCMediaKeyReceiver>;
};
export type RTCMediaKeysResponse = {
    "data": RTCMediaKeysResource;
};
export type RTCPublicationID = string;
export type RTCPublicationGeneration = number;
export type RTCPublicationBindingMaterial = {
    "type": "rtc.publication.v1";
    "bind_handle": string;
    "expires_at": string;
};
export type RTCPublicationResource = {
    "publication_id": RTCPublicationID;
    "signal_id": string;
    "room_id": string;
    "participant_id": string;
    "source_id": string;
    "connection_id": RTCConnectionID;
    "connection_generation": RTCConnectionGeneration;
    "publication_generation": RTCPublicationGeneration;
    "profile": "audio.rtc.v1" | "data.rtc.v1";
    "media_direction": "input" | "output";
    "desired_state": "active" | "ended";
    "state": "prepared" | "published" | "ended" | "failed";
    "authority_expires_at": string;
    "requested_end_at": string | null;
    "started_at": string | null;
    "ended_at": string | null;
};
export type RTCPublicationAdmissionResource = {
    "publication_id": RTCPublicationID;
    "signal_id": string;
    "room_id": string;
    "participant_id": string;
    "source_id": string;
    "connection_id": RTCConnectionID;
    "connection_generation": RTCConnectionGeneration;
    "publication_generation": RTCPublicationGeneration;
    "profile": "audio.rtc.v1" | "data.rtc.v1";
    "media_direction": "input" | "output";
    "desired_state": "active" | "ended";
    "state": "prepared" | "published" | "ended" | "failed";
    "authority_expires_at": string;
    "requested_end_at": string | null;
    "started_at": string | null;
    "ended_at": string | null;
    "binding_material": RTCPublicationBindingMaterial;
};
export type RTCPublicationResponse = {
    "data": RTCPublicationResource;
};
export type RTCPublicationAdmissionResponse = {
    "data": RTCPublicationAdmissionResource;
};
export type RTCSubscriptionTarget = {
    "profile": "audio.rtc.v1" | "data.rtc.v1";
    "publication_id": string;
    "publication_generation": number;
    "source_id": string;
    "signal_id": string;
    "participant_id": string;
};
export type RTCSubscriptionBinding = {
    "publication_id": string;
    "bind_handle": string;
    "publisher_identity": string;
};
export type RTCSubscriptionMaterial = {
    "type": "rtc.subscription.v1";
    "expires_at": string;
    "bindings": Array<RTCSubscriptionBinding>;
};
export type RTCSubscriptionResource = {
    "room_id": string;
    "app_session_id": string;
    "connection_id": string;
    "connection_generation": number;
    "participant_id": string;
    "policy_version": number;
    "effective_policy_version": number | null;
    "allowed_publications": Array<RTCSubscriptionTarget>;
    "authority_expires_at": string;
    "updated_at": string;
    "effective_at": string | null;
};
export type RTCSubscriptionAdmissionResource = {
    "room_id": string;
    "app_session_id": string;
    "connection_id": string;
    "connection_generation": number;
    "participant_id": string;
    "policy_version": number;
    "effective_policy_version": number | null;
    "allowed_publications": Array<RTCSubscriptionTarget>;
    "authority_expires_at": string;
    "updated_at": string;
    "effective_at": string | null;
    "subscription_material": RTCSubscriptionMaterial;
};
export type RTCSubscriptionResponse = {
    "data": RTCSubscriptionResource;
};
export type RTCSubscriptionAdmissionResponse = {
    "data": RTCSubscriptionAdmissionResource;
};
export type RTCPacketPolicyResource = {
    "room_id": string;
    "connection_id": string;
    "connection_generation": number;
    "policy_version": number;
    "effective_version": number | null;
    "effective_at": string | null;
    "authority_expires_at": string;
    "send_topics": Array<string>;
    "receive_topics": Array<string>;
    "send_to_participant_ids": Array<string>;
    "receive_from_participant_ids": Array<string>;
    "reliable_max_wire_bytes": number;
    "lossy_max_wire_bytes": number;
    "packets_per_second": number;
    "packet_burst": number;
    "bytes_per_second": number;
    "byte_burst": number;
    "streams"?: RTCStreamPolicy;
    "rpc"?: RTCRPCPolicy;
};
export type RTCPacketPeerBinding = {
    "participant_id": string;
    "peer_identity": string;
};
export type RTCPacketMaterial = {
    "type": "livekit.packet.v1";
    "expires_at": string;
    "participant_id": string;
    "self_identity": string;
    "bindings": Array<RTCPacketPeerBinding>;
};
export type RTCPacketPolicyAdmissionResource = {
    "room_id": string;
    "connection_id": string;
    "connection_generation": number;
    "policy_version": number;
    "effective_version": number | null;
    "effective_at": string | null;
    "authority_expires_at": string;
    "send_topics": Array<string>;
    "receive_topics": Array<string>;
    "send_to_participant_ids": Array<string>;
    "receive_from_participant_ids": Array<string>;
    "reliable_max_wire_bytes": number;
    "lossy_max_wire_bytes": number;
    "packets_per_second": number;
    "packet_burst": number;
    "bytes_per_second": number;
    "byte_burst": number;
    "packet_material": RTCPacketMaterial;
    "streams"?: RTCStreamPolicy;
    "rpc"?: RTCRPCPolicy;
};
export type RTCPacketPolicyResponse = {
    "data": RTCPacketPolicyAdmissionResource;
};
export type RTCStreamPolicy = {
    "send_topics": Array<string>;
    "receive_topics": Array<string>;
    "send_to_participant_ids": Array<string>;
    "receive_from_participant_ids": Array<string>;
    "max_stream_bytes": number;
    "max_duration_ms": number;
    "max_concurrent_streams": number;
    "max_stream_ids": number;
    "max_frames_per_stream": number;
    "max_wire_bytes": number;
};
export type RTCRPCPolicy = {
    "send_methods": Array<string>;
    "receive_methods": Array<string>;
    "send_to_participant_ids": Array<string>;
    "receive_from_participant_ids": Array<string>;
    "max_payload_bytes": number;
    "max_duration_ms": number;
    "max_concurrent_requests": number;
    "max_request_ids": number;
    "max_frames_per_request": number;
    "max_wire_bytes": number;
};
export type AgentExecutionID = string;
export type AgentExecutionResource = {
    "agent_execution_id": AgentExecutionID;
    "room_id": string;
    "app_session_id": string;
    "mode": "pipeline" | "realtime";
    "publication_ids"?: Array<string>;
    "input_connection"?: {
        "connection_id": string;
        "source_id": string;
    };
    "desired_state": "active" | "stopped";
    "observed_state": "pending" | "running" | "unknown" | "stopped" | "failed";
    "created_at": string;
    "updated_at": string;
    "expires_at": string;
    "stop_requested_at": string | null;
    "effective_stopped_at": string | null;
    "output_publication_id": string | null;
    "playback": AgentPlaybackObservation | null;
};
export type AgentExecutionResponse = {
    "data": AgentExecutionResource;
};
export type AgentPlaybackSpeech = {
    "sequence": number;
    "phase": "speech_created" | "speech_completed" | "speech_interrupted" | "speech_failed";
};
export type AgentPlaybackSource = {
    "output_epoch": number;
    "source_segment": number;
    "phase": "native_source_accepting" | "native_source_drained" | "native_source_interrupted";
    "native_position_ms": number | null;
};
export type AgentPlaybackFacts = {
    "output_publication_id": string;
    "output_source_id": string;
    "generated_audio_ms": number | null;
    "speech": AgentPlaybackSpeech | null;
    "source": AgentPlaybackSource | null;
    "detached": boolean;
    "fault": "UNSUPPORTED_SPEECH_OBSERVATION" | null;
    "remote_hearing": "UNKNOWN";
    "speech_source_correlation": "UNKNOWN";
};
export type AgentPlaybackObservation = {
    "sequence": number;
    "observed_at": string;
    "expires_at": string;
    "facts": AgentPlaybackFacts;
};
export type RTCConnectionPresenceResource = {
    "connection_id": RTCConnectionID;
    "presence": "connected" | "disconnected" | "not_joined";
    "reason": "left" | "connection_aborted" | "room_finished" | "revoked" | "closed" | null;
    "observed_at": string | null;
};
export type RTCConnectionPresenceResponse = {
    "data": RTCConnectionPresenceResource;
};
export declare function parseRTCJSON(name: string, wire: string | Uint8Array): unknown;
