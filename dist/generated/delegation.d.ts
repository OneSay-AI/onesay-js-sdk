import type { AppSessionSelector, CreateAppSessionRequest } from "./application-session.ts";
export declare const DELEGATION_SPEC_SHA256 = "b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7";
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
    "microphone_source_id"?: string;
    "agent"?: {
        "mode": "realtime";
    };
};
type ActionRtcConnectionRevokeInput = {
    "connection_id": string;
};
type ActionRtcPublicationEndInput = {
    "room_id": string;
    "publication_id": string;
};
type ActionAgent_sandboxStartInput = {
    "room_id": string;
    "agent_execution_id": string;
    "kind": "browser" | "computer";
};
type ActionAgent_sandboxStopInput = {
    "room_id": string;
    "agent_sandbox_session_id": string;
};
type ActionAgent_sandboxActionApproveInput = {
    "room_id": string;
    "agent_sandbox_session_id": string;
    "proposal": {
        "method": "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE";
        "origin": string;
        "path": string;
    };
    "proposal_digest": string;
    "target_version": string | null;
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
    "action_id": "rtc.publication.end";
    "resource": {
        "type": "publication";
        "id": string;
    };
    "action_input": ActionRtcPublicationEndInput;
} | {
    "action_id": "agent_sandbox.start";
    "resource": {
        "type": "room";
        "id": string;
    };
    "action_input": ActionAgent_sandboxStartInput;
} | {
    "action_id": "agent_sandbox.stop";
    "resource": {
        "type": "room";
        "id": string;
    };
    "action_input": ActionAgent_sandboxStopInput;
} | {
    "action_id": "agent_sandbox.action.approve";
    "resource": {
        "type": "room";
        "id": string;
    };
    "action_input": ActionAgent_sandboxActionApproveInput;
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
    "operation_id": "createDelegation" | "revokeDelegation" | "createStandingDelegation" | "revokeStandingDelegation" | "publishVoiceWidget" | "rest:createRoom" | "rest:closeRoom" | "rest:cancelTask" | "rest:createAppSession" | "rest:closeAppSession" | "rest:revokeAppSession" | "rest:createRTCConnection" | "rest:revokeRTCConnection" | "rest:endRTCPublication" | "rest:createAgentSandboxSession" | "rest:stopAgentSandboxSession" | "rest:approveAgentSandboxAction" | "realtime:signal.open" | "realtime:task.cancel";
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
    "required_grants": Array<"livekit.publish:microphone" | "source.use">;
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
    "required_grants": Array<"livekit.room_join">;
} | {
    "action_id": "rtc.connection.revoke";
    "resource": {
        "type": "connection";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"livekit.room_join">;
} | {
    "action_id": "rtc.publication.end";
    "resource": {
        "type": "publication";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"livekit.room_join">;
} | {
    "action_id": "agent_sandbox.start";
    "resource": {
        "type": "room";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"agent_sandbox.start">;
} | {
    "action_id": "agent_sandbox.stop";
    "resource": {
        "type": "room";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"agent_sandbox.stop">;
} | {
    "action_id": "agent_sandbox.action.approve";
    "resource": {
        "type": "room";
        "id": string;
    };
    "action_input_digest": string;
    "required_grants": Array<"agent_sandbox.action.approve">;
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
export type WidgetStandingDelegationResource = {
    "id": string;
    "organization_id": string;
    "project_id": string;
    "environment_id": string;
    "delegator_principal_id": string;
    "delegate_principal_id": string;
    "voice_widget_id": string;
    "purpose": "m1.canonical_action_execution";
    "kind": "own_widget_standing";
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
export declare function parseWidgetStandingDelegationResourceJSON(wire: string | Uint8Array): WidgetStandingDelegationResource;
export declare function parseStandingDelegationResponseJSON(wire: string | Uint8Array): StandingDelegationResponse;
export declare function parseStandingDelegationDeviceSelectorJSON(wire: string | Uint8Array): StandingDelegationDeviceSelector;
export declare function parseStandingDelegationListResponseJSON(wire: string | Uint8Array): StandingDelegationListResponse;
export declare function parseListDelegationsQueryJSON(wire: string | Uint8Array): ListDelegationsQuery;
export declare function parseDelegationListResponseJSON(wire: string | Uint8Array): DelegationListResponse;
export declare function parseDelegationSelectorJSON(wire: string | Uint8Array): DelegationSelector;
export declare function parseDelegationReadInputJSON(wire: string | Uint8Array): DelegationReadInput;
export {};
