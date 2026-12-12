export declare const REALTIME_CONTROL_ENVELOPE: {
    readonly $schema: "https://json-schema.org/draft/2020-12/schema";
    readonly $id: "https://schemas.invalid/realtime/control-v1.schema.json";
    readonly title: "OneSay Realtime v1 control envelope";
    readonly type: "object";
    readonly required: readonly ["v", "type", "id", "sent_at", "data"];
    readonly properties: {
        readonly v: {
            readonly const: "1";
        };
        readonly type: {
            readonly type: "string";
            readonly pattern: "^[a-z]+(?:\\.[a-z_]+)*$";
            readonly enum: readonly ["room.join", "room.leave", "signal.open", "signal.end", "task.create", "task.cancel", "ping", "connection.welcome", "connection.resumed", "connection.resume_rejected", "connection.closing", "room.joined", "room.left", "participant.joined", "participant.left", "signal.opened", "audio.ack", "signal.ended", "signal.failed", "task.created", "task.started", "artifact.delta", "artifact.finalized", "task.completed", "task.failed", "task.cancelled", "pong", "error"];
        };
        readonly id: {
            readonly type: "string";
            readonly pattern: "^msg_[a-z0-9]+(?![\\s\\S])";
            readonly minLength: 5;
            readonly maxLength: 128;
        };
        readonly trace_id: {
            readonly type: "string";
            readonly pattern: "^trace_[0-7][0-9A-HJKMNP-TV-Z]{25}$";
            readonly minLength: 32;
            readonly maxLength: 32;
        };
        readonly delegation_id: {
            readonly type: "string";
            readonly minLength: 30;
            readonly maxLength: 30;
            readonly pattern: "^dlg_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])";
        };
        readonly sent_at: {
            readonly type: "string";
            readonly format: "date-time";
        };
        readonly event_sequence: {
            readonly type: "integer";
            readonly minimum: 1;
        };
        readonly data: {
            readonly type: "object";
        };
    };
    readonly additionalProperties: false;
    readonly allOf: readonly [{
        readonly if: {
            readonly required: readonly ["delegation_id"];
        };
        readonly then: {
            readonly properties: {
                readonly type: {
                    readonly enum: readonly ["signal.open", "task.cancel"];
                };
            };
        };
    }, {
        readonly if: {
            readonly properties: {
                readonly type: {
                    readonly const: "task.created";
                };
            };
            readonly required: readonly ["type"];
        };
        readonly then: {
            readonly properties: {
                readonly data: {
                    readonly type: "object";
                    readonly required: readonly ["task_id", "signal_stream_id", "status", "profile"];
                    readonly properties: {
                        readonly task_id: {
                            readonly type: "string";
                            readonly pattern: "^task_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])";
                            readonly minLength: 31;
                            readonly maxLength: 31;
                        };
                        readonly signal_stream_id: {
                            readonly type: "string";
                            readonly pattern: "^sig_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])";
                            readonly minLength: 30;
                            readonly maxLength: 30;
                        };
                        readonly status: {
                            readonly const: "waiting_input";
                        };
                        readonly profile: {
                            readonly const: "dictation.v1";
                        };
                    };
                    readonly additionalProperties: false;
                };
            };
        };
    }];
};
export declare const REALTIME_SERVER_EVENT_NAMES: readonly ["connection.welcome", "connection.resumed", "connection.resume_rejected", "connection.closing", "room.joined", "room.left", "participant.joined", "participant.left", "signal.opened", "audio.ack", "signal.ended", "signal.failed", "task.created", "task.started", "artifact.delta", "artifact.finalized", "task.completed", "task.failed", "task.cancelled", "pong", "error"];
export declare const REALTIME_CLIENT_MESSAGE_NAMES: readonly ["room.join", "room.leave", "signal.open", "signal.end", "task.create", "task.cancel", "ping"];
export declare const SDK_PACKAGE_NAME: "@onesay/sdk";
export declare const SDK_PACKAGE_VERSION: "0.4.0";
export declare const SDK_PACKAGE_LICENSE: "Apache-2.0";
export declare const SDK_ENVIRONMENTS: Record<"production" | "custom", {
    controlApi: string;
    realtime: string;
}>;
/** The URLs of an environment. "custom" has none until setCustomEndpoints. */
export declare function endpointsFor(environment: "production" | "custom"): {
    controlApi: string;
    realtime: string;
};
/** Sets the URLs OneSay gave you for your environment, for `environment: "custom"`. Call it before creating a client. */
export declare function setCustomEndpoints(endpoints: {
    controlApi: string;
    realtime: string;
}): void;
export declare const SDK_PUBLIC_API_OPERATIONS: {
    readonly getCurrentUser: {
        readonly auth_required: true;
        readonly grants: readonly [];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "bounded-summary";
        readonly path: "/me";
    };
    readonly getBillingBalance: {
        readonly auth_required: true;
        readonly grants: readonly ["billing.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/organizations/{organization_id}/billing/balance";
    };
    readonly listBillingProducts: {
        readonly auth_required: true;
        readonly grants: readonly ["billing.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "bounded-summary";
        readonly path: "/organizations/{organization_id}/billing/products";
    };
    readonly listBillingOrders: {
        readonly auth_required: true;
        readonly grants: readonly ["billing.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/organizations/{organization_id}/billing/orders";
    };
    readonly listBillingDocuments: {
        readonly auth_required: true;
        readonly grants: readonly ["billing.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/organizations/{organization_id}/billing/documents";
    };
    readonly listProjects: {
        readonly auth_required: true;
        readonly grants: readonly ["project.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/projects";
    };
    readonly listProjectEnvironments: {
        readonly auth_required: true;
        readonly grants: readonly ["project.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/projects/{project_id}/environments";
    };
    readonly listApplications: {
        readonly auth_required: true;
        readonly grants: readonly ["application.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/applications";
    };
    readonly publishDeviceCapabilities: {
        readonly auth_required: true;
        readonly grants: readonly ["device.capabilities.publish"];
        readonly idempotency: "required";
        readonly method: "PUT";
        readonly pagination: "none";
        readonly path: "/devices/{device_id}/capabilities";
    };
    readonly exchangeDeviceAccessToken: {
        readonly auth_required: true;
        readonly grants: readonly [];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/device-access-tokens";
    };
    readonly exchangeDeviceProvisioningCode: {
        readonly auth_required: false;
        readonly grants: readonly [];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/device-provisioning/exchange";
    };
    readonly createStandingDelegation: {
        readonly auth_required: true;
        readonly grants: readonly ["delegation.create"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/devices/{device_id}/standing-delegations";
    };
    readonly listStandingDelegations: {
        readonly auth_required: true;
        readonly grants: readonly ["delegation.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/devices/{device_id}/standing-delegations";
    };
    readonly revokeStandingDelegation: {
        readonly auth_required: true;
        readonly grants: readonly ["delegation.revoke"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/devices/{device_id}/standing-delegations/{delegation_id}/revoke";
    };
    readonly startDeviceAgentCall: {
        readonly auth_required: true;
        readonly grants: readonly ["livekit.room_join"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/devices/{device_id}/agent-calls";
    };
    readonly createSource: {
        readonly auth_required: true;
        readonly grants: readonly ["source.create"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/sources";
    };
    readonly listSources: {
        readonly auth_required: true;
        readonly grants: readonly ["source.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/sources";
    };
    readonly createRoom: {
        readonly auth_required: true;
        readonly grants: readonly ["room.create"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/rooms";
    };
    readonly listRooms: {
        readonly auth_required: true;
        readonly grants: readonly ["room.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/rooms";
    };
    readonly getRoom: {
        readonly auth_required: true;
        readonly grants: readonly ["room.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/rooms/{room_id}";
    };
    readonly closeRoom: {
        readonly auth_required: true;
        readonly grants: readonly ["room.close"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/rooms/{room_id}/close";
    };
    readonly createRoomInvitation: {
        readonly auth_required: true;
        readonly grants: readonly ["room.create"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/rooms/{room_id}/invitations";
    };
    readonly revokeRoomInvitation: {
        readonly auth_required: true;
        readonly grants: readonly ["room.close"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/rooms/{room_id}/invitations/{invitation_id}/revoke";
    };
    readonly listRoomParticipants: {
        readonly auth_required: true;
        readonly grants: readonly ["participant.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/rooms/{room_id}/participants";
    };
    readonly listRoomSignals: {
        readonly auth_required: true;
        readonly grants: readonly ["room.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/rooms/{room_id}/signals";
    };
    readonly createRealtimeConnection: {
        readonly auth_required: true;
        readonly grants: readonly ["livekit.room_join"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/realtime/connections";
    };
    readonly resumeRealtimeConnection: {
        readonly auth_required: true;
        readonly grants: readonly ["livekit.room_join"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/realtime/connections/resume";
    };
    readonly createTask: {
        readonly auth_required: true;
        readonly grants: readonly ["task.dictation.create"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/tasks";
    };
    readonly listTasks: {
        readonly auth_required: true;
        readonly grants: readonly ["task.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/tasks";
    };
    readonly getTask: {
        readonly auth_required: true;
        readonly grants: readonly ["task.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/tasks/{task_id}";
    };
    readonly cancelTask: {
        readonly auth_required: true;
        readonly grants: readonly ["task.cancel"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/tasks/{task_id}/cancel";
    };
    readonly getUsageSummary: {
        readonly auth_required: true;
        readonly grants: readonly ["usage.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/usage/summary";
    };
    readonly listUsageEvents: {
        readonly auth_required: true;
        readonly grants: readonly ["usage.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/usage/events";
    };
    readonly createAppSession: {
        readonly auth_required: true;
        readonly grants: readonly ["app.session.create"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/app-sessions";
    };
    readonly getAppSession: {
        readonly auth_required: true;
        readonly grants: readonly ["app.session.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/app-sessions/{app_session_id}";
    };
    readonly closeAppSession: {
        readonly auth_required: true;
        readonly grants: readonly ["app.session.close"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/app-sessions/{app_session_id}/close";
    };
    readonly revokeAppSession: {
        readonly auth_required: true;
        readonly grants: readonly ["app.session.revoke"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/app-sessions/{app_session_id}/revoke";
    };
    readonly getAppSessionCapabilities: {
        readonly auth_required: true;
        readonly grants: readonly ["app.session.capabilities.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/app-sessions/{app_session_id}/capabilities";
    };
    readonly createConsentRequest: {
        readonly auth_required: true;
        readonly grants: readonly [];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/consent-requests";
    };
    readonly getConsentRequest: {
        readonly auth_required: true;
        readonly grants: readonly [];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/consent-requests/{consent_request_id}";
    };
    readonly decideConsentRequest: {
        readonly auth_required: true;
        readonly grants: readonly [];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/consent-requests/{consent_request_id}/decision";
    };
    readonly createDelegation: {
        readonly auth_required: true;
        readonly grants: readonly ["delegation.create"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/delegations";
    };
    readonly listDelegations: {
        readonly auth_required: true;
        readonly grants: readonly ["delegation.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/delegations";
    };
    readonly getDelegation: {
        readonly auth_required: true;
        readonly grants: readonly ["delegation.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/delegations/{delegation_id}";
    };
    readonly revokeDelegation: {
        readonly auth_required: true;
        readonly grants: readonly ["delegation.revoke"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/delegations/{delegation_id}/revoke";
    };
    readonly createRoomInvitationConnection: {
        readonly auth_required: false;
        readonly grants: readonly [];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/room-invitations/connections";
    };
    readonly createRTCConnection: {
        readonly auth_required: true;
        readonly grants: readonly ["livekit.room_join"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/rtc/connections";
    };
    readonly getRTCConnection: {
        readonly auth_required: true;
        readonly grants: readonly ["livekit.room_join"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/rtc/connections/{connection_id}";
    };
    readonly revokeRTCConnection: {
        readonly auth_required: true;
        readonly grants: readonly ["livekit.room_join"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/rtc/connections/{connection_id}/revoke";
    };
    readonly getRTCMediaKeys: {
        readonly auth_required: true;
        readonly grants: readonly ["livekit.room_join"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/rtc/connections/{connection_id}/media-keys";
    };
    readonly getRTCConnectionPresence: {
        readonly auth_required: true;
        readonly grants: readonly ["livekit.room_join"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/rtc/connections/{connection_id}/presence";
    };
    readonly endRTCPublication: {
        readonly auth_required: true;
        readonly grants: readonly ["livekit.room_join"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/rooms/{room_id}/rtc/publications/{publication_id}/end";
    };
    readonly createAgentExecution: {
        readonly auth_required: true;
        readonly grants: readonly ["livekit.room_join", "source.use", "livekit.subscribe", "agent.execution.create"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/rooms/{room_id}/agent-executions";
    };
    readonly getAgentExecution: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.execution.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/rooms/{room_id}/agent-executions/{agent_execution_id}";
    };
    readonly stopAgentExecution: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.execution.stop"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/rooms/{room_id}/agent-executions/{agent_execution_id}/stop";
    };
    readonly startAgentCall: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.call.start"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/agent-calls";
    };
    readonly joinAgentCall: {
        readonly auth_required: false;
        readonly grants: readonly [];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/agent-calls/join";
    };
    readonly getVoiceWidgetPublicConfig: {
        readonly auth_required: false;
        readonly grants: readonly [];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/voice-widgets/{voice_widget_id}/public-config";
    };
    readonly createVoiceWidgetCall: {
        readonly auth_required: false;
        readonly grants: readonly [];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/voice-widgets/{voice_widget_id}/calls";
    };
    readonly createAgentDefinition: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.definition.manage"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/agent-definitions";
    };
    readonly listAgentDefinitions: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.definition.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/agent-definitions";
    };
    readonly getAgentDefinition: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.definition.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/agent-definitions/{agent_definition_id}";
    };
    readonly updateAgentDefinition: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.definition.manage"];
        readonly idempotency: "required";
        readonly method: "PUT";
        readonly pagination: "none";
        readonly path: "/agent-definitions/{agent_definition_id}";
    };
    readonly listAgentDefinitionVersions: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.definition.read"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/agent-definitions/{agent_definition_id}/versions";
    };
    readonly setAgentDefinitionBrainSecret: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.definition.manage"];
        readonly idempotency: "required";
        readonly method: "PUT";
        readonly pagination: "none";
        readonly path: "/agent-definitions/{agent_definition_id}/brain-secret";
    };
    readonly clearAgentDefinitionBrainSecret: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.definition.manage"];
        readonly idempotency: "required";
        readonly method: "DELETE";
        readonly pagination: "none";
        readonly path: "/agent-definitions/{agent_definition_id}/brain-secret";
    };
    readonly archiveAgentDefinition: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.definition.manage"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/agent-definitions/{agent_definition_id}/archive";
    };
    readonly sayAgentExecution: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.control.say"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/rooms/{room_id}/agent-executions/{agent_execution_id}/say";
    };
    readonly registerAgentCallApplication: {
        readonly auth_required: true;
        readonly grants: readonly ["application.manage"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/environments/{environment_id}/agent-call-applications";
    };
    readonly revokeAgentCallApplication: {
        readonly auth_required: true;
        readonly grants: readonly ["application.manage"];
        readonly idempotency: "required";
        readonly method: "DELETE";
        readonly pagination: "none";
        readonly path: "/environments/{environment_id}/agent-call-applications/{application_id}";
    };
    readonly grantVisitorContentConsent: {
        readonly auth_required: false;
        readonly grants: readonly [];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/agent-calls/visitor-consent/grant";
    };
    readonly withdrawVisitorContentConsent: {
        readonly auth_required: false;
        readonly grants: readonly [];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/agent-calls/visitor-consent/withdraw";
    };
    readonly grantAgentCallVisitorContentConsent: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.call.start"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/agent-calls/{agent_call_link_id}/visitor-consent/grant";
    };
    readonly withdrawAgentCallVisitorContentConsent: {
        readonly auth_required: true;
        readonly grants: readonly ["agent.call.start"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/agent-calls/{agent_call_link_id}/visitor-consent/withdraw";
    };
    readonly createWebhookEndpoint: {
        readonly auth_required: true;
        readonly grants: readonly ["webhook.manage"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/webhook-endpoints";
    };
    readonly listWebhookEndpoints: {
        readonly auth_required: true;
        readonly grants: readonly ["webhook.manage"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "cursor";
        readonly path: "/webhook-endpoints";
    };
    readonly getWebhookEndpoint: {
        readonly auth_required: true;
        readonly grants: readonly ["webhook.manage"];
        readonly idempotency: "not-applicable";
        readonly method: "GET";
        readonly pagination: "none";
        readonly path: "/webhook-endpoints/{webhook_endpoint_id}";
    };
    readonly updateWebhookEndpoint: {
        readonly auth_required: true;
        readonly grants: readonly ["webhook.manage"];
        readonly idempotency: "required";
        readonly method: "PATCH";
        readonly pagination: "none";
        readonly path: "/webhook-endpoints/{webhook_endpoint_id}";
    };
    readonly deleteWebhookEndpoint: {
        readonly auth_required: true;
        readonly grants: readonly ["webhook.manage"];
        readonly idempotency: "required";
        readonly method: "DELETE";
        readonly pagination: "none";
        readonly path: "/webhook-endpoints/{webhook_endpoint_id}";
    };
    readonly rotateWebhookEndpointSecret: {
        readonly auth_required: true;
        readonly grants: readonly ["webhook.manage"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/webhook-endpoints/{webhook_endpoint_id}/rotate-secret";
    };
    readonly disableWebhookEndpoint: {
        readonly auth_required: true;
        readonly grants: readonly ["webhook.manage"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/webhook-endpoints/{webhook_endpoint_id}/disable";
    };
    readonly enableWebhookEndpoint: {
        readonly auth_required: true;
        readonly grants: readonly ["webhook.manage"];
        readonly idempotency: "required";
        readonly method: "POST";
        readonly pagination: "none";
        readonly path: "/webhook-endpoints/{webhook_endpoint_id}/enable";
    };
};
export declare const ROOM_EVENTS: {
    readonly Connected: "room.connected";
    readonly Disconnected: "room.disconnected";
    readonly Reconnecting: "room.reconnecting";
    readonly Reconnected: "room.reconnected";
    readonly ParticipantJoined: "participant.joined";
    readonly ParticipantLeft: "participant.left";
    readonly SignalOpened: "signal.opened";
    readonly SignalEnded: "signal.ended";
    readonly Error: "error";
};
export declare const TASK_EVENTS: {
    readonly Created: "task.created";
    readonly Started: "task.started";
    readonly TranscriptPartial: "artifact.delta";
    readonly TranscriptFinal: "artifact.finalized";
    readonly Completed: "task.completed";
    readonly Failed: "task.failed";
    readonly Cancelled: "task.cancelled";
};
export declare const CONNECTION_STATES: readonly ["idle", "connecting", "connected", "reconnecting", "disconnected", "failed", "closed"];
export declare const BROWSER_FORBIDDEN_CREDENTIAL_PREFIXES: readonly ["osp_"];
export declare const SDK_AUDIO_CONTRACT: {
    readonly input_boundary: "caller-supplied-canonical-pcm";
    readonly acquisition_owner: "caller";
    readonly capture_implementation: "forbidden";
    readonly sdk_microphone_permission_request: "forbidden";
    readonly conversion: "pure-supplied-sample-buffer";
    readonly max_message_samples: 4096;
    readonly sample_rate_hz: 16000;
    readonly channels: 1;
    readonly sample_format: "pcm_s16le";
    readonly default_frame_ms: 40;
    readonly silent_drop: "forbidden";
};
export declare const SDK_RECONNECT_CONTRACT: {
    readonly default_max_attempts: 5;
    readonly bounded_exponential_backoff: true;
    readonly jitter: true;
    readonly authentication_failure_retry: false;
    readonly permission_failure_retry: false;
    readonly resume_rejected_default: "fail";
};
export type SdkEnvironment = keyof typeof SDK_ENVIRONMENTS;
export type SdkPublicApiOperationId = keyof typeof SDK_PUBLIC_API_OPERATIONS;
export type RoomEventName = (typeof ROOM_EVENTS)[keyof typeof ROOM_EVENTS];
export type TaskEventName = (typeof TASK_EVENTS)[keyof typeof TASK_EVENTS];
export type ConnectionState = (typeof CONNECTION_STATES)[number];
