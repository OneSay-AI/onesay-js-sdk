// Generated from OneSay canonical specs. Source SHA-256: b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7. DO NOT EDIT.
export const REALTIME_CONTROL_ENVELOPE = {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "$id": "https://schemas.invalid/realtime/control-v1.schema.json",
    "title": "OneSay Realtime v1 control envelope",
    "type": "object",
    "required": [
        "v",
        "type",
        "id",
        "sent_at",
        "data"
    ],
    "properties": {
        "v": {
            "const": "1"
        },
        "type": {
            "type": "string",
            "pattern": "^[a-z]+(?:\\.[a-z_]+)*$",
            "enum": [
                "room.join",
                "room.leave",
                "signal.open",
                "signal.end",
                "task.create",
                "task.cancel",
                "ping",
                "connection.welcome",
                "connection.resumed",
                "connection.resume_rejected",
                "connection.closing",
                "room.joined",
                "room.left",
                "participant.joined",
                "participant.left",
                "signal.opened",
                "audio.ack",
                "signal.ended",
                "signal.failed",
                "task.created",
                "task.started",
                "artifact.delta",
                "artifact.finalized",
                "task.completed",
                "task.failed",
                "task.cancelled",
                "pong",
                "error"
            ],
        },
        "id": {
            "type": "string",
            "pattern": "^msg_[a-z0-9]+(?![\\s\\S])",
            "minLength": 5,
            "maxLength": 128
        },
        "trace_id": {
            "type": "string",
            "pattern": "^trace_[0-7][0-9A-HJKMNP-TV-Z]{25}$",
            "minLength": 32,
            "maxLength": 32
        },
        "delegation_id": {
            "type": "string",
            "minLength": 30,
            "maxLength": 30,
            "pattern": "^dlg_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
        },
        "sent_at": {
            "type": "string",
            "format": "date-time"
        },
        "event_sequence": {
            "type": "integer",
            "minimum": 1
        },
        "data": {
            "type": "object"
        }
    },
    "additionalProperties": false,
    "allOf": [
        {
            "if": {
                "required": [
                    "delegation_id"
                ]
            },
            "then": {
                "properties": {
                    "type": {
                        "enum": [
                            "signal.open",
                            "task.cancel"
                        ]
                    }
                }
            }
        },
        {
            "if": {
                "properties": {
                    "type": {
                        "const": "task.created"
                    }
                },
                "required": [
                    "type"
                ]
            },
            "then": {
                "properties": {
                    "data": {
                        "type": "object",
                        "required": [
                            "task_id",
                            "signal_stream_id",
                            "status",
                            "profile"
                        ],
                        "properties": {
                            "task_id": {
                                "type": "string",
                                "pattern": "^task_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])",
                                "minLength": 31,
                                "maxLength": 31
                            },
                            "signal_stream_id": {
                                "type": "string",
                                "pattern": "^sig_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])",
                                "minLength": 30,
                                "maxLength": 30
                            },
                            "status": {
                                "const": "waiting_input"
                            },
                            "profile": {
                                "const": "dictation.v1"
                            }
                        },
                        "additionalProperties": false
                    }
                }
            }
        }
    ],
};
export const REALTIME_SERVER_EVENT_NAMES = [
    "connection.welcome",
    "connection.resumed",
    "connection.resume_rejected",
    "connection.closing",
    "room.joined",
    "room.left",
    "participant.joined",
    "participant.left",
    "signal.opened",
    "audio.ack",
    "signal.ended",
    "signal.failed",
    "task.created",
    "task.started",
    "artifact.delta",
    "artifact.finalized",
    "task.completed",
    "task.failed",
    "task.cancelled",
    "pong",
    "error"
];
export const REALTIME_CLIENT_MESSAGE_NAMES = [
    "room.join",
    "room.leave",
    "signal.open",
    "signal.end",
    "task.create",
    "task.cancel",
    "ping"
];
export const SDK_PACKAGE_NAME = "@onesay/sdk";
export const SDK_PACKAGE_VERSION = "0.4.0";
export const SDK_PACKAGE_LICENSE = "Apache-2.0";
export const SDK_ENVIRONMENTS = {
    "production": {
        "controlApi": "https://api.onesay.com/v1",
        "realtime": "wss://realtime.onesay.com/v1"
    }
};
/** The URLs of an environment. "custom" has none until setCustomEndpoints. */
export function endpointsFor(environment) {
    if (!Object.hasOwn(SDK_ENVIRONMENTS, environment))
        throw new TypeError('Environment "custom" needs setCustomEndpoints first: the Control API and Realtime URLs OneSay gave you.');
    return SDK_ENVIRONMENTS[environment];
}
/** Sets the URLs OneSay gave you for your environment, for `environment: "custom"`. Call it before creating a client. */
export function setCustomEndpoints(endpoints) {
    const controlApi = new URL(endpoints.controlApi), realtime = new URL(endpoints.realtime);
    if (controlApi.protocol !== "https:" || realtime.protocol !== "wss:" || controlApi.search || realtime.search || controlApi.hash || realtime.hash) {
        throw new TypeError("Custom endpoints must be https and wss URLs, with no query or fragment.");
    }
    SDK_ENVIRONMENTS.custom = { controlApi: endpoints.controlApi, realtime: endpoints.realtime };
}
export const SDK_PUBLIC_API_OPERATIONS = {
    "getCurrentUser": {
        "auth_required": true,
        "grants": [],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "bounded-summary",
        "path": "/me",
    },
    "getBillingBalance": {
        "auth_required": true,
        "grants": [
            "billing.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/organizations/{organization_id}/billing/balance",
    },
    "listBillingProducts": {
        "auth_required": true,
        "grants": [
            "billing.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "bounded-summary",
        "path": "/organizations/{organization_id}/billing/products",
    },
    "listBillingOrders": {
        "auth_required": true,
        "grants": [
            "billing.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/organizations/{organization_id}/billing/orders",
    },
    "listBillingDocuments": {
        "auth_required": true,
        "grants": [
            "billing.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/organizations/{organization_id}/billing/documents",
    },
    "listProjects": {
        "auth_required": true,
        "grants": [
            "project.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/projects",
    },
    "listProjectEnvironments": {
        "auth_required": true,
        "grants": [
            "project.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/projects/{project_id}/environments",
    },
    "listApplications": {
        "auth_required": true,
        "grants": [
            "application.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/applications",
    },
    "publishDeviceCapabilities": {
        "auth_required": true,
        "grants": [
            "device.capabilities.publish"
        ],
        "idempotency": "required",
        "method": "PUT",
        "pagination": "none",
        "path": "/devices/{device_id}/capabilities",
    },
    "exchangeDeviceAccessToken": {
        "auth_required": true,
        "grants": [],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/device-access-tokens",
    },
    "exchangeDeviceProvisioningCode": {
        "auth_required": false,
        "grants": [],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/device-provisioning/exchange",
    },
    "createStandingDelegation": {
        "auth_required": true,
        "grants": [
            "delegation.create"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/devices/{device_id}/standing-delegations",
    },
    "listStandingDelegations": {
        "auth_required": true,
        "grants": [
            "delegation.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/devices/{device_id}/standing-delegations",
    },
    "revokeStandingDelegation": {
        "auth_required": true,
        "grants": [
            "delegation.revoke"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/devices/{device_id}/standing-delegations/{delegation_id}/revoke",
    },
    "startDeviceAgentCall": {
        "auth_required": true,
        "grants": [
            "livekit.room_join"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/devices/{device_id}/agent-calls",
    },
    "createSource": {
        "auth_required": true,
        "grants": [
            "source.create"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/sources",
    },
    "listSources": {
        "auth_required": true,
        "grants": [
            "source.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/sources",
    },
    "createRoom": {
        "auth_required": true,
        "grants": [
            "room.create"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/rooms",
    },
    "listRooms": {
        "auth_required": true,
        "grants": [
            "room.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/rooms",
    },
    "getRoom": {
        "auth_required": true,
        "grants": [
            "room.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/rooms/{room_id}",
    },
    "closeRoom": {
        "auth_required": true,
        "grants": [
            "room.close"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/rooms/{room_id}/close",
    },
    "createRoomInvitation": {
        "auth_required": true,
        "grants": [
            "room.create"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/rooms/{room_id}/invitations",
    },
    "revokeRoomInvitation": {
        "auth_required": true,
        "grants": [
            "room.close"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/rooms/{room_id}/invitations/{invitation_id}/revoke",
    },
    "listRoomParticipants": {
        "auth_required": true,
        "grants": [
            "participant.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/rooms/{room_id}/participants",
    },
    "listRoomSignals": {
        "auth_required": true,
        "grants": [
            "room.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/rooms/{room_id}/signals",
    },
    "createRealtimeConnection": {
        "auth_required": true,
        "grants": [
            "livekit.room_join"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/realtime/connections",
    },
    "resumeRealtimeConnection": {
        "auth_required": true,
        "grants": [
            "livekit.room_join"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/realtime/connections/resume",
    },
    "createTask": {
        "auth_required": true,
        "grants": [
            "task.dictation.create"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/tasks",
    },
    "listTasks": {
        "auth_required": true,
        "grants": [
            "task.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/tasks",
    },
    "getTask": {
        "auth_required": true,
        "grants": [
            "task.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/tasks/{task_id}",
    },
    "cancelTask": {
        "auth_required": true,
        "grants": [
            "task.cancel"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/tasks/{task_id}/cancel",
    },
    "getUsageSummary": {
        "auth_required": true,
        "grants": [
            "usage.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/usage/summary",
    },
    "listUsageEvents": {
        "auth_required": true,
        "grants": [
            "usage.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/usage/events",
    },
    "createAppSession": {
        "auth_required": true,
        "grants": [
            "app.session.create"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/app-sessions",
    },
    "getAppSession": {
        "auth_required": true,
        "grants": [
            "app.session.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/app-sessions/{app_session_id}",
    },
    "closeAppSession": {
        "auth_required": true,
        "grants": [
            "app.session.close"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/app-sessions/{app_session_id}/close",
    },
    "revokeAppSession": {
        "auth_required": true,
        "grants": [
            "app.session.revoke"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/app-sessions/{app_session_id}/revoke",
    },
    "getAppSessionCapabilities": {
        "auth_required": true,
        "grants": [
            "app.session.capabilities.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/app-sessions/{app_session_id}/capabilities",
    },
    "createConsentRequest": {
        "auth_required": true,
        "grants": [],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/consent-requests",
    },
    "getConsentRequest": {
        "auth_required": true,
        "grants": [],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/consent-requests/{consent_request_id}",
    },
    "decideConsentRequest": {
        "auth_required": true,
        "grants": [],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/consent-requests/{consent_request_id}/decision",
    },
    "createDelegation": {
        "auth_required": true,
        "grants": [
            "delegation.create"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/delegations",
    },
    "listDelegations": {
        "auth_required": true,
        "grants": [
            "delegation.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/delegations",
    },
    "getDelegation": {
        "auth_required": true,
        "grants": [
            "delegation.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/delegations/{delegation_id}",
    },
    "revokeDelegation": {
        "auth_required": true,
        "grants": [
            "delegation.revoke"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/delegations/{delegation_id}/revoke",
    },
    "createRoomInvitationConnection": {
        "auth_required": false,
        "grants": [],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/room-invitations/connections",
    },
    "createRTCConnection": {
        "auth_required": true,
        "grants": [
            "livekit.room_join"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/rtc/connections",
    },
    "getRTCConnection": {
        "auth_required": true,
        "grants": [
            "livekit.room_join"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/rtc/connections/{connection_id}",
    },
    "revokeRTCConnection": {
        "auth_required": true,
        "grants": [
            "livekit.room_join"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/rtc/connections/{connection_id}/revoke",
    },
    "getRTCMediaKeys": {
        "auth_required": true,
        "grants": [
            "livekit.room_join"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/rtc/connections/{connection_id}/media-keys",
    },
    "getRTCConnectionPresence": {
        "auth_required": true,
        "grants": [
            "livekit.room_join"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/rtc/connections/{connection_id}/presence",
    },
    "endRTCPublication": {
        "auth_required": true,
        "grants": [
            "livekit.room_join"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/rooms/{room_id}/rtc/publications/{publication_id}/end",
    },
    "createAgentExecution": {
        "auth_required": true,
        "grants": [
            "livekit.room_join",
            "source.use",
            "livekit.subscribe",
            "agent.execution.create"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/rooms/{room_id}/agent-executions",
    },
    "getAgentExecution": {
        "auth_required": true,
        "grants": [
            "agent.execution.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/rooms/{room_id}/agent-executions/{agent_execution_id}",
    },
    "stopAgentExecution": {
        "auth_required": true,
        "grants": [
            "agent.execution.stop"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/rooms/{room_id}/agent-executions/{agent_execution_id}/stop",
    },
    "startAgentCall": {
        "auth_required": true,
        "grants": [
            "agent.call.start"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/agent-calls",
    },
    "joinAgentCall": {
        "auth_required": false,
        "grants": [],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/agent-calls/join",
    },
    "getVoiceWidgetPublicConfig": {
        "auth_required": false,
        "grants": [],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/voice-widgets/{voice_widget_id}/public-config",
    },
    "createVoiceWidgetCall": {
        "auth_required": false,
        "grants": [],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/voice-widgets/{voice_widget_id}/calls",
    },
    "createAgentDefinition": {
        "auth_required": true,
        "grants": [
            "agent.definition.manage"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/agent-definitions",
    },
    "listAgentDefinitions": {
        "auth_required": true,
        "grants": [
            "agent.definition.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/agent-definitions",
    },
    "getAgentDefinition": {
        "auth_required": true,
        "grants": [
            "agent.definition.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/agent-definitions/{agent_definition_id}",
    },
    "updateAgentDefinition": {
        "auth_required": true,
        "grants": [
            "agent.definition.manage"
        ],
        "idempotency": "required",
        "method": "PUT",
        "pagination": "none",
        "path": "/agent-definitions/{agent_definition_id}",
    },
    "listAgentDefinitionVersions": {
        "auth_required": true,
        "grants": [
            "agent.definition.read"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/agent-definitions/{agent_definition_id}/versions",
    },
    "setAgentDefinitionBrainSecret": {
        "auth_required": true,
        "grants": [
            "agent.definition.manage"
        ],
        "idempotency": "required",
        "method": "PUT",
        "pagination": "none",
        "path": "/agent-definitions/{agent_definition_id}/brain-secret",
    },
    "clearAgentDefinitionBrainSecret": {
        "auth_required": true,
        "grants": [
            "agent.definition.manage"
        ],
        "idempotency": "required",
        "method": "DELETE",
        "pagination": "none",
        "path": "/agent-definitions/{agent_definition_id}/brain-secret",
    },
    "archiveAgentDefinition": {
        "auth_required": true,
        "grants": [
            "agent.definition.manage"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/agent-definitions/{agent_definition_id}/archive",
    },
    "sayAgentExecution": {
        "auth_required": true,
        "grants": [
            "agent.control.say"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/rooms/{room_id}/agent-executions/{agent_execution_id}/say",
    },
    "registerAgentCallApplication": {
        "auth_required": true,
        "grants": [
            "application.manage"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/environments/{environment_id}/agent-call-applications",
    },
    "revokeAgentCallApplication": {
        "auth_required": true,
        "grants": [
            "application.manage"
        ],
        "idempotency": "required",
        "method": "DELETE",
        "pagination": "none",
        "path": "/environments/{environment_id}/agent-call-applications/{application_id}",
    },
    "grantVisitorContentConsent": {
        "auth_required": false,
        "grants": [],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/agent-calls/visitor-consent/grant",
    },
    "withdrawVisitorContentConsent": {
        "auth_required": false,
        "grants": [],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/agent-calls/visitor-consent/withdraw",
    },
    "grantAgentCallVisitorContentConsent": {
        "auth_required": true,
        "grants": [
            "agent.call.start"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/agent-calls/{agent_call_link_id}/visitor-consent/grant",
    },
    "withdrawAgentCallVisitorContentConsent": {
        "auth_required": true,
        "grants": [
            "agent.call.start"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/agent-calls/{agent_call_link_id}/visitor-consent/withdraw",
    },
    "createWebhookEndpoint": {
        "auth_required": true,
        "grants": [
            "webhook.manage"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/webhook-endpoints",
    },
    "listWebhookEndpoints": {
        "auth_required": true,
        "grants": [
            "webhook.manage"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "cursor",
        "path": "/webhook-endpoints",
    },
    "getWebhookEndpoint": {
        "auth_required": true,
        "grants": [
            "webhook.manage"
        ],
        "idempotency": "not-applicable",
        "method": "GET",
        "pagination": "none",
        "path": "/webhook-endpoints/{webhook_endpoint_id}",
    },
    "updateWebhookEndpoint": {
        "auth_required": true,
        "grants": [
            "webhook.manage"
        ],
        "idempotency": "required",
        "method": "PATCH",
        "pagination": "none",
        "path": "/webhook-endpoints/{webhook_endpoint_id}",
    },
    "deleteWebhookEndpoint": {
        "auth_required": true,
        "grants": [
            "webhook.manage"
        ],
        "idempotency": "required",
        "method": "DELETE",
        "pagination": "none",
        "path": "/webhook-endpoints/{webhook_endpoint_id}",
    },
    "rotateWebhookEndpointSecret": {
        "auth_required": true,
        "grants": [
            "webhook.manage"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/webhook-endpoints/{webhook_endpoint_id}/rotate-secret",
    },
    "disableWebhookEndpoint": {
        "auth_required": true,
        "grants": [
            "webhook.manage"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/webhook-endpoints/{webhook_endpoint_id}/disable",
    },
    "enableWebhookEndpoint": {
        "auth_required": true,
        "grants": [
            "webhook.manage"
        ],
        "idempotency": "required",
        "method": "POST",
        "pagination": "none",
        "path": "/webhook-endpoints/{webhook_endpoint_id}/enable",
    },
};
export const ROOM_EVENTS = {
    "Connected": "room.connected",
    "Disconnected": "room.disconnected",
    "Reconnecting": "room.reconnecting",
    "Reconnected": "room.reconnected",
    "ParticipantJoined": "participant.joined",
    "ParticipantLeft": "participant.left",
    "SignalOpened": "signal.opened",
    "SignalEnded": "signal.ended",
    "Error": "error"
};
export const TASK_EVENTS = {
    "Created": "task.created",
    "Started": "task.started",
    "TranscriptPartial": "artifact.delta",
    "TranscriptFinal": "artifact.finalized",
    "Completed": "task.completed",
    "Failed": "task.failed",
    "Cancelled": "task.cancelled"
};
export const CONNECTION_STATES = [
    "idle",
    "connecting",
    "connected",
    "reconnecting",
    "disconnected",
    "failed",
    "closed"
];
export const BROWSER_FORBIDDEN_CREDENTIAL_PREFIXES = [
    "osp_"
];
export const SDK_AUDIO_CONTRACT = {
    "input_boundary": "caller-supplied-canonical-pcm",
    "acquisition_owner": "caller",
    "capture_implementation": "forbidden",
    "sdk_microphone_permission_request": "forbidden",
    "conversion": "pure-supplied-sample-buffer",
    "max_message_samples": 4096,
    "sample_rate_hz": 16000,
    "channels": 1,
    "sample_format": "pcm_s16le",
    "default_frame_ms": 40,
    "silent_drop": "forbidden"
};
export const SDK_RECONNECT_CONTRACT = {
    "default_max_attempts": 5,
    "bounded_exponential_backoff": true,
    "jitter": true,
    "authentication_failure_retry": false,
    "permission_failure_retry": false,
    "resume_rejected_default": "fail"
};
