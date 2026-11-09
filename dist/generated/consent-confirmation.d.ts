import type { AppSessionResource, AppSessionSelector, AuthorityTimestamp, CreateAppSessionRequest, ReplaceApplicationRequirementsInput } from "./application-session.ts";
import type { ConsentExecutionBinding, CreateDelegationRequest, DelegationSelector } from "./delegation.ts";
export declare const CONSENT_SPEC_SHA256 = "9b51fe333df7b3136d2eb20bc0725b810663a40bf66dc62ae234d1f593d850bf";
export declare const CONSENT_LIMITS: {
    readonly pending_max_ttl_seconds: 300;
    readonly max_request_bytes: 32768;
    readonly max_response_bytes: 131072;
    readonly json_max_depth: 32;
    readonly json_max_tokens: 32768;
    readonly max_wording_utf8_bytes: 4096;
    readonly max_room_name_utf8_bytes: 200;
    readonly max_room_metadata_entries: 32;
    readonly max_room_metadata_key_utf8_bytes: 64;
    readonly max_room_metadata_value_utf8_bytes: 512;
    readonly max_client_signal_id_utf8_bytes: 128;
};
export declare const CONSENT_OPERATIONS: {
    readonly createConsentRequest: {
        readonly method: "POST";
        readonly path: "/consent-requests";
        readonly input: "CreateConsentRequest";
        readonly output: "ConsentRequestResponse";
        readonly idempotency: "required";
    };
    readonly getConsentRequest: {
        readonly method: "GET";
        readonly path: "/consent-requests/{consent_request_id}";
        readonly output: "ConsentRequestResponse";
        readonly idempotency: "not-applicable";
    };
    readonly decideConsentRequest: {
        readonly method: "POST";
        readonly path: "/consent-requests/{consent_request_id}/decision";
        readonly input: "DecideConsentRequest";
        readonly output: "ConsentRequestResponse";
        readonly idempotency: "required";
    };
};
export type ConsentScope = {
    "kind": "project";
    "project_id": string;
} | {
    "kind": "project_environment";
    "project_id": string;
    "environment_id": string;
};
export type ConsentActorID = string | string | string | string;
export type ConsentDelegationChain = AppSessionResource["delegation_chain"];
export type ConsentDigest = string;
export type ConsentWordingVersion = string;
export type ConsentTimestamp = AuthorityTimestamp;
export type ConsentResourceSelector = {
    "type": "project_environment";
    "id": string;
} | {
    "type": "application";
    "id": string;
} | {
    "type": "room";
    "id": string;
} | {
    "type": "task";
    "id": string;
} | {
    "type": "app_session";
    "id": string;
} | {
    "type": "source";
    "id": string;
} | {
    "type": "delegation";
    "id": string;
} | {
    "type": "connection";
    "id": string;
} | {
    "type": "publication";
    "id": string;
} | {
    "type": "agent_execution";
    "id": string;
};
export type ConsentAction = {
    "action_id": "room.create";
    "input": ConsentRoomCreateInput;
} | {
    "action_id": "room.close";
    "input": ConsentRoomCloseInput;
} | {
    "action_id": "task.cancel";
    "input": ConsentTaskCancelInput;
} | {
    "action_id": "application.requirements.replace";
    "input": ConsentApplicationRequirementsReplaceInput;
} | {
    "action_id": "app.session.create";
    "input": ConsentAppSessionCreateInput;
} | {
    "action_id": "app.session.close";
    "input": ConsentAppSessionCloseInput;
} | {
    "action_id": "app.session.revoke";
    "input": ConsentAppSessionRevokeInput;
} | {
    "action_id": "signal.open";
    "input": ConsentSignalOpenInput;
} | {
    "action_id": "delegation.create";
    "input": ConsentDelegationCreateInput;
} | {
    "action_id": "delegation.revoke";
    "input": ConsentDelegationRevokeInput;
} | {
    "action_id": "delegation.standing.create";
    "input": ConsentDelegationStandingCreateInput;
} | {
    "action_id": "delegation.standing.revoke";
    "input": ConsentDelegationStandingRevokeInput;
} | {
    "action_id": "device.agent.call.start";
    "input": ConsentDeviceAgentCallStartInput;
} | {
    "action_id": "rtc.connection.create";
    "input": ConsentRtcConnectionCreateInput;
} | {
    "action_id": "rtc.connection.revoke";
    "input": ConsentRtcConnectionRevokeInput;
} | {
    "action_id": "rtc.publication.create";
    "input": ConsentRtcPublicationCreateInput;
} | {
    "action_id": "rtc.publication.end";
    "input": ConsentRtcPublicationEndInput;
} | {
    "action_id": "rtc.subscription.update";
    "input": ConsentRtcSubscriptionUpdateInput;
} | {
    "action_id": "rtc.agent_output.subscribe";
    "input": ConsentRtcAgent_outputSubscribeInput;
} | {
    "action_id": "rtc.packet.policy.update";
    "input": ConsentRtcPacketPolicyUpdateInput;
} | {
    "action_id": "agent.execution.create";
    "input": ConsentAgentExecutionCreateInput;
} | {
    "action_id": "agent.execution.stop";
    "input": ConsentAgentExecutionStopInput;
};
export type CreateConsentRequest = {
    "actor_principal_id": ConsentActorID;
    "delegation_id": string | null;
    "scope": ConsentScope;
    "registry_digest": ConsentDigest;
    "action": ConsentAction;
    "execution_binding"?: ConsentExecutionBinding;
};
export type DecideConsentRequest = {
    "decision": "allow" | "deny";
    "request_digest": ConsentDigest;
    "wording_version": ConsentWordingVersion;
};
export type ConsentDigestInput = {
    "version": "1";
    "actor_principal_id": ConsentActorID;
    "confirmer_principal_id": string;
    "delegation_id": string | null;
    "delegation_chain": ConsentDelegationChain;
    "scope": ConsentScope;
    "resource": ConsentResourceSelector;
    "registry_digest": ConsentDigest;
    "action": ConsentAction;
    "execution_binding"?: ConsentExecutionBinding;
};
export type ConsentReceiptResource = {
    "id": string;
    "consent_request_id": string;
    "actor_principal_id": ConsentActorID;
    "confirmer_principal_id": string;
    "delegation_id": string | null;
    "delegation_chain": ConsentDelegationChain;
    "scope": ConsentScope;
    "resource": ConsentResourceSelector;
    "action_id": "room.create" | "room.close" | "task.cancel" | "application.requirements.replace" | "app.session.create" | "app.session.close" | "app.session.revoke" | "signal.open" | "delegation.create" | "delegation.revoke" | "delegation.standing.create" | "delegation.standing.revoke" | "device.agent.call.start" | "rtc.connection.create" | "rtc.connection.revoke" | "rtc.publication.create" | "rtc.publication.end" | "rtc.subscription.update" | "rtc.agent_output.subscribe" | "rtc.packet.policy.update" | "agent.execution.create" | "agent.execution.stop";
    "request_digest": ConsentDigest;
    "registry_digest": ConsentDigest;
    "wording_version": ConsentWordingVersion;
    "decision": "allow" | "deny";
    "created_at": ConsentTimestamp;
    "expires_at": ConsentTimestamp;
    "execution_binding"?: ConsentExecutionBinding;
};
export type ConsentPresentation = {
    "wording_text": string;
    "action": ConsentAction;
};
export type ConsentRequestResource = {
    "id": string;
    "actor_principal_id": ConsentActorID;
    "confirmer_principal_id": string;
    "delegation_id": string | null;
    "delegation_chain": ConsentDelegationChain;
    "scope": ConsentScope;
    "resource": ConsentResourceSelector;
    "action_id": "room.create" | "room.close" | "task.cancel" | "application.requirements.replace" | "app.session.create" | "app.session.close" | "app.session.revoke" | "signal.open" | "delegation.create" | "delegation.revoke" | "delegation.standing.create" | "delegation.standing.revoke" | "device.agent.call.start" | "rtc.connection.create" | "rtc.connection.revoke" | "rtc.publication.create" | "rtc.publication.end" | "rtc.subscription.update" | "rtc.agent_output.subscribe" | "rtc.packet.policy.update" | "agent.execution.create" | "agent.execution.stop";
    "request_digest": ConsentDigest;
    "registry_digest": ConsentDigest;
    "wording_version": ConsentWordingVersion;
    "state": "pending" | "allowed" | "denied" | "expired" | "invalidated";
    "created_at": ConsentTimestamp;
    "expires_at": ConsentTimestamp;
    "decided_at": ConsentTimestamp | null;
    "presentation": ConsentPresentation | null;
    "receipt": ConsentReceiptResource | null;
    "execution_binding"?: ConsentExecutionBinding;
};
export type ConsentRequestResponse = {
    "data": ConsentRequestResource;
};
export type ConsentRoomCreateInput = {
    "project_id": string;
    "environment_id": string;
    "name": string;
    "max_participants": number;
    "ttl_seconds"?: number;
    "metadata"?: Record<string, string>;
};
export type ConsentRoomCloseInput = {
    "room_id": string;
};
export type ConsentTaskCancelInput = {
    "task_id": string;
};
export type ConsentApplicationRequirementsReplaceInput = ReplaceApplicationRequirementsInput;
export type ConsentAppSessionCreateInput = CreateAppSessionRequest;
export type ConsentAppSessionCloseInput = AppSessionSelector;
export type ConsentAppSessionRevokeInput = AppSessionSelector;
export type ConsentSignalOpenInput = {
    "kind": "audio";
    "source_id": string;
    "format": {
        "codec": "pcm_s16le";
        "sample_rate": 16000;
        "channels": 1;
    };
    "client_signal_stream_id": string;
    "room_id": string;
    "participant_id": string;
};
export type ConsentDelegationCreateInput = CreateDelegationRequest;
export type ConsentDelegationRevokeInput = DelegationSelector;
export type ConsentDelegationStandingCreateInput = {
    "organization_id": string;
    "project_id": string;
    "environment_id": string;
    "delegate_principal_id": string;
    "purpose": "m1.canonical_action_execution";
};
export type ConsentDelegationStandingRevokeInput = {
    "delegation_id": string;
};
export type ConsentDeviceAgentCallStartInput = {
    "device_id": string;
    "environment_id": string;
    "agent_profile": string;
    "source_id": string;
};
export type ConsentRtcConnectionCreateInput = {
    "room_id": string;
    "app_session_id": string;
    "media_encryption"?: "e2ee";
};
export type ConsentRtcConnectionRevokeInput = {
    "connection_id": string;
};
export type ConsentRtcPublicationCreateInput = {
    "room_id": string;
    "app_session_id": string;
    "connection_id": string;
    "connection_generation": number;
    "source_id": string;
    "profile": "audio.rtc.v1" | "data.rtc.v1";
    "media_direction": "input";
};
export type ConsentRtcPublicationEndInput = {
    "room_id": string;
    "publication_id": string;
};
export type ConsentRtcSubscriptionUpdateInput = {
    "room_id": string;
    "app_session_id": string;
    "connection_id": string;
    "connection_generation": number;
    "expected_policy_version": number;
    "publication_ids": Array<string>;
};
export type ConsentRtcAgent_outputSubscribeInput = {
    "room_id": string;
    "app_session_id": string;
    "connection_id": string;
    "connection_generation": number;
    "publisher_kind": "agent";
    "profile": "audio.rtc.v1";
};
export type ConsentRtcPacketPolicyUpdateInput = {
    "room_id": string;
    "app_session_id": string;
    "connection_id": string;
    "connection_generation": number;
    "expected_policy_version": number;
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
    "streams"?: {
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
    "rpc"?: {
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
};
export type ConsentAgentExecutionCreateInput = {
    "room_id": string;
    "app_session_id": string;
    "mode": "pipeline" | "realtime";
    "publication_ids": Array<string>;
    "max_duration_seconds": number;
    "result_profile"?: "rtc.transcription.v1";
};
export type ConsentAgentExecutionStopInput = {
    "room_id": string;
    "agent_execution_id": string;
};
/** Strict wire decoding with owned values and digest consistency; no authority. */
export declare function parseConsentJSON(name: string, wire: string | Uint8Array): Promise<unknown>;
export declare function encodeConsentJSON(name: string, value: unknown): Promise<string>;
/** Request preparation aid only. A locally computed digest is not a receipt. */
export declare function consentActionDigest(value: ConsentDigestInput): Promise<string>;
/** Shared presentation/execution input normalization; no authority is conferred. */
export declare function normalizeConsentAction(value: ConsentAction): Promise<ConsentAction>;
/** Continuity only; on false retain the last accepted snapshot. No authority. */
export declare function validateConsentSnapshotTransitionJSON(previousWire: string | Uint8Array | null, nextWire: string | Uint8Array, observedAt: string): Promise<boolean>;
export declare function parseCreateConsentRequestJSON(wire: string | Uint8Array): Promise<CreateConsentRequest>;
export declare function parseDecideConsentRequestJSON(wire: string | Uint8Array): Promise<DecideConsentRequest>;
export declare function parseConsentRequestResourceJSON(wire: string | Uint8Array): Promise<ConsentRequestResource>;
export declare function parseConsentRequestResponseJSON(wire: string | Uint8Array): Promise<ConsentRequestResponse>;
export declare function parseConsentReceiptResourceJSON(wire: string | Uint8Array): Promise<ConsentReceiptResource>;
