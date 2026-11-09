import type { AppSessionSelector, CreateAppSessionRequest } from "./application-session.ts";
export declare const DELEGATION_SPEC_SHA256 = "9b51fe333df7b3136d2eb20bc0725b810663a40bf66dc62ae234d1f593d850bf";
export declare const DELEGATION_LIMITS: {
    readonly max_ttl_seconds: 900;
    readonly max_bindings: 16;
    readonly max_request_bytes: 32768;
    readonly max_response_bytes: 131072;
    readonly json_max_tokens: 32768;
    readonly json_max_depth: 32;
};
type ActionRoomCreateInput = {
    "project_id": string;
    "environment_id": string;
    "name": string;
    "max_participants": number;
    "ttl_seconds"?: number;
    "metadata"?: Record<string, string>;
};
type ActionRoomCloseInput = {
    "room_id": string;
};
type ActionSignalOpenInput = {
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
type ActionTaskCancelInput = {
    "task_id": string;
};
type ActionAppSessionCreateInput = CreateAppSessionRequest;
type ActionAppSessionCloseInput = AppSessionSelector;
type ActionAppSessionRevokeInput = AppSessionSelector;
type ActionRtcConnectionCreateInput = {
    "room_id": string;
    "app_session_id": string;
    "media_encryption"?: "e2ee";
};
type ActionRtcConnectionRevokeInput = {
    "connection_id": string;
};
type ActionRtcPublicationCreateInput = {
    "room_id": string;
    "app_session_id": string;
    "connection_id": string;
    "connection_generation": number;
    "source_id": string;
    "profile": "audio.rtc.v1" | "data.rtc.v1";
    "media_direction": "input";
};
type ActionRtcPublicationEndInput = {
    "room_id": string;
    "publication_id": string;
};
type ActionRtcSubscriptionUpdateInput = {
    "room_id": string;
    "app_session_id": string;
    "connection_id": string;
    "connection_generation": number;
    "expected_policy_version": number;
    "publication_ids": Array<string>;
};
type ActionRtcPacketPolicyUpdateInput = {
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
export type DelegationBinding = {
    "action_id": "room.create";
    "resource": {
        "type": "project_environment";
        "id": string;
    };
    "action_input": ActionRoomCreateInput;
} | {
    "action_id": "room.close";
    "resource": {
        "type": "room";
        "id": string;
    };
    "action_input": ActionRoomCloseInput;
} | {
    "action_id": "signal.open";
    "resource": {
        "type": "source";
        "id": string;
    };
    "action_input": ActionSignalOpenInput;
} | {
    "action_id": "task.cancel";
    "resource": {
        "type": "task";
        "id": string;
    };
    "action_input": ActionTaskCancelInput;
} | {
    "action_id": "app.session.create";
    "resource": {
        "type": "project_environment";
        "id": string;
    };
    "action_input": ActionAppSessionCreateInput;
} | {
    "action_id": "app.session.close";
    "resource": {
        "type": "app_session";
        "id": string;
    };
    "action_input": ActionAppSessionCloseInput;
} | {
    "action_id": "app.session.revoke";
    "resource": {
        "type": "app_session";
        "id": string;
    };
    "action_input": ActionAppSessionRevokeInput;
} | {
    "action_id": "rtc.connection.create";
    "resource": {
        "type": "room";
        "id": string;
    };
    "action_input": ActionRtcConnectionCreateInput;
} | {
    "action_id": "rtc.connection.revoke";
    "resource": {
        "type": "connection";
        "id": string;
    };
    "action_input": ActionRtcConnectionRevokeInput;
} | {
    "action_id": "rtc.publication.create";
    "resource": {
        "type": "source";
        "id": string;
    };
    "action_input": ActionRtcPublicationCreateInput;
} | {
    "action_id": "rtc.publication.end";
    "resource": {
        "type": "publication";
        "id": string;
    };
    "action_input": ActionRtcPublicationEndInput;
} | {
    "action_id": "rtc.subscription.update";
    "resource": {
        "type": "connection";
        "id": string;
    };
    "action_input": ActionRtcSubscriptionUpdateInput;
} | {
    "action_id": "rtc.packet.policy.update";
    "resource": {
        "type": "connection";
        "id": string;
    };
    "action_input": ActionRtcPacketPolicyUpdateInput;
};
export type CreateDelegationRequest = {
    "organization_id": string;
    "project_id": string;
    "environment_id": string;
    "delegate_principal_id": string | string;
    "client_application_id"?: string;
    "purpose": "m1.canonical_action_execution";
    "bindings": Array<DelegationBinding>;
    "ttl_seconds": number;
};
export type CreateStandingDelegationRequest = {
    "organization_id": string;
    "project_id": string;
    "environment_id": string;
    "delegate_principal_id": string;
    "purpose": "m1.canonical_action_execution";
};
export type RevokeDelegationRequest = {};
export type ConsentExecutionBinding = {
    "operation_id": "createDelegation" | "revokeDelegation" | "createStandingDelegation" | "revokeStandingDelegation" | "rest:createRoom" | "rest:closeRoom" | "rest:cancelTask" | "rest:createAppSession" | "rest:closeAppSession" | "rest:revokeAppSession" | "rest:createRTCConnection" | "rest:revokeRTCConnection" | "rest:createRTCPublication" | "rest:endRTCPublication" | "rest:updateRTCSubscriptions" | "rest:updateRTCPacketPolicy" | "realtime:signal.open" | "realtime:task.cancel";
    "idempotency_key_digest": string;
};
export type DelegationTimestamp = string;
export type DelegationBindingSnapshot = {
    "action_id": "room.create";
    "resource": {
        "type": "project_environment";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"room.create">;
} | {
    "action_id": "room.close";
    "resource": {
        "type": "room";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"room.close">;
} | {
    "action_id": "signal.open";
    "resource": {
        "type": "source";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"signal.audio.publish" | "source.use">;
} | {
    "action_id": "task.cancel";
    "resource": {
        "type": "task";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"task.cancel">;
} | {
    "action_id": "app.session.create";
    "resource": {
        "type": "project_environment";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"app.session.create">;
} | {
    "action_id": "app.session.close";
    "resource": {
        "type": "app_session";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"app.session.close">;
} | {
    "action_id": "app.session.revoke";
    "resource": {
        "type": "app_session";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"app.session.revoke">;
} | {
    "action_id": "rtc.connection.create";
    "resource": {
        "type": "room";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"room.join">;
} | {
    "action_id": "rtc.connection.revoke";
    "resource": {
        "type": "connection";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"room.join">;
} | {
    "action_id": "rtc.publication.create";
    "resource": {
        "type": "source";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"room.join" | "source.use">;
} | {
    "action_id": "rtc.publication.end";
    "resource": {
        "type": "publication";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"room.join">;
} | {
    "action_id": "rtc.subscription.update";
    "resource": {
        "type": "connection";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"room.join" | "rtc.subscription.configure">;
} | {
    "action_id": "rtc.packet.policy.update";
    "resource": {
        "type": "connection";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"room.join" | "rtc.packet.configure">;
};
export type DelegationResource = {
    "id": string;
    "organization_id": string;
    "project_id": string;
    "environment_id": string;
    "delegator_principal_id": string;
    "delegate_principal_id": string | string;
    "client_application_id": string | null;
    "purpose": "m1.canonical_action_execution";
    "bindings": Array<DelegationBindingSnapshot>;
    "consent_receipt_id": string;
    "state": "active" | "expired" | "revoked";
    "created_at": DelegationTimestamp;
    "expires_at": DelegationTimestamp;
    "revoked_at": DelegationTimestamp | null;
    "observed_at": DelegationTimestamp;
};
export type DelegationResponse = {
    "data": DelegationResource;
};
export type StandingDelegationResource = {
    "id": string;
    "organization_id": string;
    "project_id": string;
    "environment_id": string;
    "delegator_principal_id": string;
    "delegate_principal_id": string;
    "purpose": "m1.canonical_action_execution";
    "kind": "own_device_standing";
    "consent_receipt_id": string;
    "state": "active" | "revoked";
    "created_at": string;
    "revoked_at": string | null;
    "observed_at": string;
};
export type StandingDelegationResponse = {
    "data": StandingDelegationResource;
};
export type StandingDelegationDeviceSelector = {
    "device_id": string;
};
export type StandingDelegationListResponse = {
    "data": Array<StandingDelegationResource>;
};
export type ListDelegationsQuery = {
    "project_id": string;
    "environment_id": string;
    "cursor"?: string;
    "limit"?: number;
};
export type DelegationListResponse = {
    "data": Array<DelegationResource>;
    "next_cursor": string | null;
};
export type DelegationSelector = {
    "delegation_id": string;
};
export type DelegationReadInput = DelegationSelector | ListDelegationsQuery;
/** Returns owned values. Active snapshots are not current execution permission. */
export declare function parseDelegationJSON(name: string, wire: string | Uint8Array): unknown;
export declare function encodeDelegationJSON(name: string, value: unknown): string;
/** Content-free snapshots. */
export declare function delegationBindingSnapshotsJSON(wire: string | Uint8Array): Promise<DelegationBindingSnapshot[]>;
/** Untrusted precondition only. Bind the actual verified actor and business request at execution. */
export declare function delegationExecutionBinding(operationID: string, actorID: string, key: string): Promise<ConsentExecutionBinding>;
export declare function parseDelegationBindingJSON(wire: string | Uint8Array): DelegationBinding;
export declare function parseCreateDelegationRequestJSON(wire: string | Uint8Array): CreateDelegationRequest;
export declare function parseCreateStandingDelegationRequestJSON(wire: string | Uint8Array): CreateStandingDelegationRequest;
export declare function parseRevokeDelegationRequestJSON(wire: string | Uint8Array): RevokeDelegationRequest;
export declare function parseConsentExecutionBindingJSON(wire: string | Uint8Array): ConsentExecutionBinding;
export declare function parseDelegationTimestampJSON(wire: string | Uint8Array): DelegationTimestamp;
export declare function parseDelegationBindingSnapshotJSON(wire: string | Uint8Array): DelegationBindingSnapshot;
export declare function parseDelegationResourceJSON(wire: string | Uint8Array): DelegationResource;
export declare function parseDelegationResponseJSON(wire: string | Uint8Array): DelegationResponse;
export declare function parseStandingDelegationResourceJSON(wire: string | Uint8Array): StandingDelegationResource;
export declare function parseStandingDelegationResponseJSON(wire: string | Uint8Array): StandingDelegationResponse;
export declare function parseStandingDelegationDeviceSelectorJSON(wire: string | Uint8Array): StandingDelegationDeviceSelector;
export declare function parseStandingDelegationListResponseJSON(wire: string | Uint8Array): StandingDelegationListResponse;
export declare function parseListDelegationsQueryJSON(wire: string | Uint8Array): ListDelegationsQuery;
export declare function parseDelegationListResponseJSON(wire: string | Uint8Array): DelegationListResponse;
export declare function parseDelegationSelectorJSON(wire: string | Uint8Array): DelegationSelector;
export declare function parseDelegationReadInputJSON(wire: string | Uint8Array): DelegationReadInput;
export {};
