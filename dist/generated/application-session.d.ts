import type { AuthorityRevision } from "./authority-revision.js";
export declare const APPLICATION_SESSION_SPEC_SHA256 = "b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7";
export declare const APPLICATION_SESSION_CONTRACT_DEPENDENCIES: {
    readonly device: {
        readonly symbol: "device";
    };
    readonly observations: {
        readonly symbol: "observations";
    };
    readonly application_capability_requirements: {
        readonly symbol: "application_capability_requirements";
    };
    readonly app_session: {
        readonly symbol: "app_session";
    };
    readonly application_device_grant_constraints: {
        readonly symbol: "application_device_grant_constraints";
    };
    readonly revision_policy: {
        readonly symbol: "revision_policy";
    };
    readonly errors: {
        readonly symbol: "errors";
    };
    readonly application_user_grant_constraints: {
        readonly symbol: "application_user_grant_constraints";
    };
};
export declare const APPLICATION_SESSION_LIMITS: {
    readonly report_max_age_seconds: 300;
    readonly app_session_max_ttl_seconds: 1200;
    readonly max_policy_actions: 16;
    readonly max_authorizing_grants: 32;
    readonly max_delegation_depth: 8;
    readonly max_request_bytes: 16384;
    readonly max_response_bytes: 32768;
    readonly native_json_tokens: 512;
    readonly native_json_depth: 16;
    readonly time_representation: "existing-canonical-rfc3339-utc-up-to-nanoseconds-no-leap-second";
    readonly time_authority: "server-only";
    readonly expiry_boundary: "now-greater-than-or-equal-to-expiry";
    readonly limit_overflow: "reject-no-truncation";
};
export type DeviceCapabilityReport = {
    "protocol_version": "5";
    "registry_digest": string;
    "capabilities": Array<{
        "id": "audio.input";
        "state": "present" | "absent" | "unknown" | "degraded";
        "signal_profiles": Array<"audio.pcm_s16le.v1">;
    }>;
};
export type RegistryDigest = string;
export type AuthorityTimestamp = string;
export type DeviceCapabilityResource = {
    "device_id": string;
    "project_id": string;
    "environment_id": string;
    "report": DeviceCapabilityReport;
    "revision": AuthorityRevision;
    "accepted_at": string;
    "expires_at": string;
    "content_sha256": string;
    "evidence_kind": "authenticated-device-self-report";
};
export type CapabilityRequirement = {
    "id": "audio.input";
    "signal_profiles": Array<"audio.pcm_s16le.v1">;
};
export type ApplicationActionRequirement = {
    "action_id": "room.create" | "room.close" | "task.cancel" | "signal.open";
    "capability_id": "audio.input" | null;
};
export type ReplaceApplicationRequirementsRequest = {
    "expected_revision": AuthorityRevision | null;
    "registry_digest": string;
    "required_capabilities": Array<CapabilityRequirement>;
    "optional_capabilities": Array<CapabilityRequirement>;
    "required_actions": Array<ApplicationActionRequirement>;
    "optional_actions": Array<ApplicationActionRequirement>;
};
export type ApplicationRequirementsResource = {
    "application_id": string;
    "project_id": string;
    "revision": AuthorityRevision;
    "registry_digest": string;
    "required_capabilities": Array<CapabilityRequirement>;
    "optional_capabilities": Array<CapabilityRequirement>;
    "required_actions": Array<ApplicationActionRequirement>;
    "optional_actions": Array<ApplicationActionRequirement>;
    "created_at": string;
};
export type CapabilityAssessmentEntry = {
    "id": "audio.input";
    "requirement": "required" | "optional";
    "observation": "present" | "absent" | "unknown" | "degraded";
    "fresh": boolean;
    "technically_available": boolean;
    "reason": "satisfied" | "absent" | "unknown" | "degraded" | "stale" | "profile_unsupported";
};
export type ApplicationCompatibilityResource = {
    "application_id": string;
    "device_id": string;
    "project_id": string;
    "environment_id": string;
    "requirement_revision": AuthorityRevision;
    "report_revision": AuthorityRevision | null;
    "registry_digest": string;
    "evaluated_at": string;
    "evidence_expires_at": string | null;
    "compatible": boolean;
    "degraded": boolean;
    "capabilities": Array<CapabilityAssessmentEntry>;
};
export type GrantRevisionBinding = {
    "grant_id": string;
    "revision": AuthorityRevision;
};
export type ApplicationDeviceGrantTargets = {
    "application_id": string;
    "device_id": string;
};
export type CreateAppSessionRequest = {
    "application_id": string;
    "device_id": string | null;
    "environment_id": string;
    "expected_requirement_revision": AuthorityRevision | null;
    "expected_report_revision": AuthorityRevision | null;
    "registry_digest": string;
    "ttl_seconds": number;
};
export type AppSessionResource = {
    "id": string;
    "actor_principal_id": string | string | string | string;
    "application_id": string;
    "device_id": string | null;
    "project_id": string;
    "environment_id": string;
    "requirement_revision": AuthorityRevision | null;
    "report_revision_at_admission": AuthorityRevision | null;
    "registry_digest": string;
    "authorizing_grants": Array<GrantRevisionBinding>;
    "delegation_chain": Array<string>;
    "created_at": string;
    "expires_at": string;
    "state": "active" | "closed" | "revoked" | "expired";
    "terminal_at": string | null;
    "client_registration_revision": AuthorityRevision | null;
};
export type AppSessionAdmissionResource = {
    "session": AppSessionResource;
    "assessment": ApplicationCompatibilityResource | null;
};
export type CloseAppSessionRequest = {};
export type RevokeAppSessionRequest = {};
export type AppSessionActionAvailability = {
    "action_id": "room.create" | "room.close" | "task.cancel" | "signal.open";
    "requirement": "required" | "optional";
    "capability_id": "audio.input" | null;
    "technically_available": boolean;
    "grant_authorized": boolean;
    "consent_status": "not_required" | "required" | "satisfied" | "denied";
    "available": boolean;
    "reason": "available" | "capability_unavailable" | "grant_missing" | "consent_required" | "consent_denied";
};
export type AppSessionCapabilitiesResource = {
    "app_session_id": string;
    "assessment": ApplicationCompatibilityResource | null;
    "actions": Array<AppSessionActionAvailability>;
};
export type DeviceCapabilityEnvelope = {
    "data": DeviceCapabilityResource;
};
export type ApplicationRequirementsEnvelope = {
    "data": ApplicationRequirementsResource;
};
export type ApplicationCompatibilityEnvelope = {
    "data": ApplicationCompatibilityResource;
};
export type AppSessionEnvelope = {
    "data": AppSessionResource;
};
export type AppSessionAdmissionEnvelope = {
    "data": AppSessionAdmissionResource;
};
export type AppSessionCapabilitiesEnvelope = {
    "data": AppSessionCapabilitiesResource;
};
export type GetApplicationRequirementsInput = {
    "application_id": string;
};
export type ReplaceApplicationRequirementsInput = {
    "application_id": string;
    "expected_revision": AuthorityRevision | null;
    "registry_digest": string;
    "required_capabilities": Array<CapabilityRequirement>;
    "optional_capabilities": Array<CapabilityRequirement>;
    "required_actions": Array<ApplicationActionRequirement>;
    "optional_actions": Array<ApplicationActionRequirement>;
};
export type EvaluateApplicationCompatibilityInput = {
    "application_id": string;
    "device_id": string;
    "environment_id": string;
    "expected_requirement_revision": AuthorityRevision;
};
export type AppSessionSelector = {
    "app_session_id": string;
};
export type AppSessionAuditReference = {
    "app_session_id": string | null;
};
/** Decode an owned, bounded contract value. This confers no caller authority. */
export declare function parseApplicationSessionJSON(name: string, wire: string | Uint8Array): unknown;
/** Validate both the supplied value and its wire representation. */
export declare function encodeApplicationSessionJSON(name: string, value: unknown): string;
/** Validate consecutive snapshots, not current authority or permission to use.
 * The caller must retain its last accepted snapshot after any false result. */
export declare function validateAppSessionSnapshotTransitionJSON(previousWire: string | Uint8Array | null, nextWire: string | Uint8Array, observedAt: string): boolean;
export declare function parseDeviceCapabilityReportJSON(wire: string | Uint8Array): DeviceCapabilityReport;
export declare function parseDeviceCapabilityResourceJSON(wire: string | Uint8Array): DeviceCapabilityResource;
export declare function parseCapabilityRequirementJSON(wire: string | Uint8Array): CapabilityRequirement;
export declare function parseApplicationActionRequirementJSON(wire: string | Uint8Array): ApplicationActionRequirement;
export declare function parseReplaceApplicationRequirementsRequestJSON(wire: string | Uint8Array): ReplaceApplicationRequirementsRequest;
export declare function parseApplicationRequirementsResourceJSON(wire: string | Uint8Array): ApplicationRequirementsResource;
export declare function parseCapabilityAssessmentEntryJSON(wire: string | Uint8Array): CapabilityAssessmentEntry;
export declare function parseApplicationCompatibilityResourceJSON(wire: string | Uint8Array): ApplicationCompatibilityResource;
export declare function parseGrantRevisionBindingJSON(wire: string | Uint8Array): GrantRevisionBinding;
export declare function parseApplicationDeviceGrantTargetsJSON(wire: string | Uint8Array): ApplicationDeviceGrantTargets;
export declare function parseCreateAppSessionRequestJSON(wire: string | Uint8Array): CreateAppSessionRequest;
export declare function parseAppSessionResourceJSON(wire: string | Uint8Array): AppSessionResource;
export declare function parseAppSessionAdmissionResourceJSON(wire: string | Uint8Array): AppSessionAdmissionResource;
export declare function parseCloseAppSessionRequestJSON(wire: string | Uint8Array): CloseAppSessionRequest;
export declare function parseRevokeAppSessionRequestJSON(wire: string | Uint8Array): RevokeAppSessionRequest;
export declare function parseAppSessionActionAvailabilityJSON(wire: string | Uint8Array): AppSessionActionAvailability;
export declare function parseAppSessionCapabilitiesResourceJSON(wire: string | Uint8Array): AppSessionCapabilitiesResource;
export declare function parseDeviceCapabilityEnvelopeJSON(wire: string | Uint8Array): DeviceCapabilityEnvelope;
export declare function parseApplicationRequirementsEnvelopeJSON(wire: string | Uint8Array): ApplicationRequirementsEnvelope;
export declare function parseApplicationCompatibilityEnvelopeJSON(wire: string | Uint8Array): ApplicationCompatibilityEnvelope;
export declare function parseAppSessionEnvelopeJSON(wire: string | Uint8Array): AppSessionEnvelope;
export declare function parseAppSessionAdmissionEnvelopeJSON(wire: string | Uint8Array): AppSessionAdmissionEnvelope;
export declare function parseAppSessionCapabilitiesEnvelopeJSON(wire: string | Uint8Array): AppSessionCapabilitiesEnvelope;
export declare function parseGetApplicationRequirementsInputJSON(wire: string | Uint8Array): GetApplicationRequirementsInput;
export declare function parseReplaceApplicationRequirementsInputJSON(wire: string | Uint8Array): ReplaceApplicationRequirementsInput;
export declare function parseEvaluateApplicationCompatibilityInputJSON(wire: string | Uint8Array): EvaluateApplicationCompatibilityInput;
export declare function parseAppSessionSelectorJSON(wire: string | Uint8Array): AppSessionSelector;
export declare function parseAppSessionAuditReferenceJSON(wire: string | Uint8Array): AppSessionAuditReference;
