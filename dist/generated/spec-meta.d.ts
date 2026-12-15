export declare const SPEC_SHA256: "b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7";
export declare const GRANTS: readonly ["organization.read", "capability.read", "project.read", "application.read", "application.manage", "credential.create", "credential.read", "credential.revoke", "integration.connection.create", "integration.connection.read", "integration.connection.revoke", "device.create", "device.read", "device.update", "device.capabilities.publish", "device.revoke", "room.read", "room.create", "room.close", "participant.read", "source.create", "source.read", "source.use", "task.dictation.create", "task.rtc.transcription.create", "task.read", "task.cancel", "context_snapshot.create", "context_snapshot.read", "artifact.read", "artifact.use", "artifact.subscribe", "logs.read", "usage.read", "delegation.create", "delegation.read", "delegation.revoke", "application.requirements.read", "application.compatibility.read", "app.session.create", "app.session.read", "app.session.close", "app.session.revoke", "app.session.capabilities.read", "agent.execution.create", "agent.execution.read", "agent.execution.stop", "agent_sandbox.read", "agent_sandbox.start", "agent_sandbox.stop", "agent_sandbox.action.approve", "billing.purchase", "billing.read", "agent.avatar.read", "inbox.manage", "artifact.summary.create", "agent.call.start", "inbox.read", "voice_widget.manage", "voice_widget.read", "commerce.catalog.manage", "commerce.catalog.read", "commerce.order.create", "commerce.order.manage", "commerce.order.read", "pay.order.open", "pay.order.read", "device.configuration.read", "device.configuration.update", "livekit.room_join", "livekit.publish:microphone", "livekit.publish:camera", "livekit.publish:screen_share", "livekit.publish:screen_share_audio", "livekit.subscribe", "livekit.publish_data", "livekit.update_own_metadata", "livekit.agent_dispatch", "agent.definition.read", "agent.definition.manage", "agent.control.say", "webhook.manage", "agent.profile.read", "agent.profile.update"];
export declare const ERROR_CODES: readonly ["authentication_required", "token_invalid", "token_expired", "token_audience_invalid", "credential_revoked", "credential_expired", "ticket_invalid", "ticket_expired", "ticket_consumed", "grant_missing", "resource_owner_mismatch", "project_environment_mismatch", "principal_suspended", "device_revoked", "resource_not_found", "resource_state_invalid", "room_closed", "participant_limit_reached", "source_not_found", "signal_not_found", "artifact_not_found", "artifact_unavailable", "task_input_invalid", "task_profile_input_unsupported", "task_not_found", "idempotency_conflict", "protocol_version_unsupported", "message_invalid", "message_id_conflict", "frame_invalid", "frame_too_large", "audio_format_unsupported", "sequence_gap", "protocol_sequence_conflict", "resume_state_expired", "heartbeat_timeout", "task_cancelled", "task_timeout", "no_speech", "provider_unavailable", "provider_timeout", "provider_authentication_failed", "provider_rate_limited", "provider_invalid_response", "quota_exceeded", "rate_limited", "budget_exceeded", "reservation_failed", "usage_pipeline_unavailable", "delegation_required", "delegation_expired", "delegation_revoked", "delegation_scope_exceeded", "consent_required", "consent_denied", "consent_request_mismatch", "client_buffer_overflow", "client_audio_capture_failed", "client_network_unavailable", "client_no_memory", "resource_busy", "client_permission_denied", "client_device_not_found", "application_requirements_missing", "application_incompatible", "capability_revision_conflict", "capability_registry_mismatch", "capability_evidence_invalid", "capability_authority_unavailable", "authority_revision_exhausted", "app_session_expired", "app_session_revoked", "app_session_closed", "device_capability_report_missing", "device_capability_report_stale", "device_capability_unavailable", "service_unavailable", "capability_not_enabled", "billing_product_unavailable", "billing_provider_unavailable", "billing_refund_exceeds_remaining", "catalog_draft_stale", "order_revision_stale", "order_quote_stale", "device_configuration_version_stale", "device_configuration_invalid", "board_not_enabled", "content_blocked", "agent_busy", "agent_execution_not_active", "agent_verbatim_speech_unsupported", "agent_output_disabled", "agent_control_timeout", "agent_control_unsupported", "device_already_claimed", "pairing_code_invalid", "pairing_session_expired", "agent_profile_version_stale", "agent_profile_invalid", "agent_profile_binding_requires_republish", "visitor_busy", "capacity_busy", "sandbox_not_configured"];
export declare const BINARY_AUDIO_HEADER_BYTES: 32;
export declare const BINARY_AUDIO_FIELD_OFFSETS: {
    readonly magic: 0;
    readonly version: 4;
    readonly frame_type: 5;
    readonly flags: 6;
    readonly stream_handle: 8;
    readonly sequence: 12;
    readonly sample_start: 16;
    readonly sample_count: 24;
    readonly payload_length: 28;
};
export declare const BINARY_AUDIO_MAX_PAYLOAD_BYTES: 16000;
export declare const BINARY_AUDIO_MAX_SAMPLES: 8000;
export type Grant = (typeof GRANTS)[number];
export type ErrorCode = (typeof ERROR_CODES)[number];
export interface ErrorEnvelope {
    error: {
        code: ErrorCode;
        message: string;
        type: string;
        request_id: `req_${string}`;
        retryable: boolean;
        details?: Record<string, unknown>;
    };
}
export declare const DEVICE_PERMISSIONS_MAX_ITEMS: 32;
export declare const CONTRACT_PROTOCOLS: {
    readonly current: 5;
    readonly served: readonly [5];
    readonly identities: {
        readonly "5": "b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7";
    };
    readonly action_protocols: {
        readonly "agent_sandbox.action.approve": 2;
        readonly "agent_sandbox.start": 2;
        readonly "agent_sandbox.stop": 2;
        readonly "agent.call.start": 2;
        readonly "artifact.list": 2;
        readonly "artifact.read": 2;
        readonly "artifact.summary.create": 2;
        readonly "call_content.retain": 2;
        readonly "call_content.withdraw": 3;
        readonly "commerce.catalog.read": 3;
        readonly "commerce.order.cancel": 3;
        readonly "commerce.order.create": 3;
        readonly "commerce.order.lines.replace": 3;
        readonly "commerce.order.payment.request": 3;
        readonly "commerce.order.quote": 3;
        readonly "commerce.order.read": 3;
        readonly "commerce.order.submit": 3;
        readonly "inbox.credentials.rotate": 3;
        readonly "inbox.disable": 2;
        readonly "inbox.enable": 2;
        readonly "inbox.read": 3;
        readonly "voice_widget.publish": 3;
    };
};
export declare function definingIdentity(actionId: string): string | undefined;
