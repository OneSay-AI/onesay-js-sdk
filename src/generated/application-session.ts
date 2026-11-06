// Generated from canonical specs 72b893daba963adf5bc0dcb81ab01349f55f8b7822e2737e935c7660836fa8bf. DO NOT EDIT.
import type { AuthorityRevision } from "./authority-revision.js";
export const APPLICATION_SESSION_SPEC_SHA256 = "72b893daba963adf5bc0dcb81ab01349f55f8b7822e2737e935c7660836fa8bf";
export const APPLICATION_SESSION_CONTRACT_DEPENDENCIES = {
  "device": {
    "symbol": "device"
  },
  "observations": {
    "symbol": "observations"
  },
  "application_capability_requirements": {
    "symbol": "application_capability_requirements"
  },
  "app_session": {
    "symbol": "app_session"
  },
  "application_device_grant_constraints": {
    "symbol": "application_device_grant_constraints"
  },
  "revision_policy": {
    "symbol": "revision_policy"
  },
  "errors": {
    "symbol": "errors"
  },
  "application_user_grant_constraints": {
    "symbol": "application_user_grant_constraints"
  }
} as const;
export const APPLICATION_SESSION_LIMITS = {
  "report_max_age_seconds": 300,
  "app_session_max_ttl_seconds": 1200,
  "max_policy_actions": 16,
  "max_authorizing_grants": 32,
  "max_delegation_depth": 8,
  "max_request_bytes": 16384,
  "max_response_bytes": 32768,
  "native_json_tokens": 512,
  "native_json_depth": 16,
  "time_representation": "existing-canonical-rfc3339-utc-up-to-nanoseconds-no-leap-second",
  "time_authority": "server-only",
  "expiry_boundary": "now-greater-than-or-equal-to-expiry",
  "limit_overflow": "reject-no-truncation"
} as const;
export type DeviceCapabilityReport = { "protocol_version": "1"; "registry_digest": string; "capabilities": Array<{ "id": "audio.input"; "state": "present" | "absent" | "unknown" | "degraded"; "signal_profiles": Array<"audio.pcm_s16le.v1"> }> };
export type RegistryDigest = string;
export type AuthorityTimestamp = string;
export type DeviceCapabilityResource = { "device_id": string; "project_id": string; "environment_id": string; "report": DeviceCapabilityReport; "revision": AuthorityRevision; "accepted_at": string; "expires_at": string; "content_sha256": string; "evidence_kind": "authenticated-device-self-report" };
export type CapabilityRequirement = { "id": "audio.input"; "signal_profiles": Array<"audio.pcm_s16le.v1"> };
export type ApplicationActionRequirement = { "action_id": "room.create" | "room.close" | "task.cancel" | "signal.open"; "capability_id": "audio.input" | null };
export type ReplaceApplicationRequirementsRequest = { "expected_revision": AuthorityRevision | null; "registry_digest": string; "required_capabilities": Array<CapabilityRequirement>; "optional_capabilities": Array<CapabilityRequirement>; "required_actions": Array<ApplicationActionRequirement>; "optional_actions": Array<ApplicationActionRequirement> };
export type ApplicationRequirementsResource = { "application_id": string; "project_id": string; "revision": AuthorityRevision; "registry_digest": string; "required_capabilities": Array<CapabilityRequirement>; "optional_capabilities": Array<CapabilityRequirement>; "required_actions": Array<ApplicationActionRequirement>; "optional_actions": Array<ApplicationActionRequirement>; "created_at": string };
export type CapabilityAssessmentEntry = { "id": "audio.input"; "requirement": "required" | "optional"; "observation": "present" | "absent" | "unknown" | "degraded"; "fresh": boolean; "technically_available": boolean; "reason": "satisfied" | "absent" | "unknown" | "degraded" | "stale" | "profile_unsupported" };
export type ApplicationCompatibilityResource = { "application_id": string; "device_id": string; "project_id": string; "environment_id": string; "requirement_revision": AuthorityRevision; "report_revision": AuthorityRevision | null; "registry_digest": string; "evaluated_at": string; "evidence_expires_at": string | null; "compatible": boolean; "degraded": boolean; "capabilities": Array<CapabilityAssessmentEntry> };
export type GrantRevisionBinding = { "grant_id": string; "revision": AuthorityRevision };
export type ApplicationDeviceGrantTargets = { "application_id": string; "device_id": string };
export type CreateAppSessionRequest = { "application_id": string; "device_id": string | null; "environment_id": string; "expected_requirement_revision": AuthorityRevision | null; "expected_report_revision": AuthorityRevision | null; "registry_digest": string; "ttl_seconds": number };
export type AppSessionResource = { "id": string; "actor_principal_id": string | string | string | string; "application_id": string; "device_id": string | null; "project_id": string; "environment_id": string; "requirement_revision": AuthorityRevision | null; "report_revision_at_admission": AuthorityRevision | null; "registry_digest": string; "authorizing_grants": Array<GrantRevisionBinding>; "delegation_chain": Array<string>; "created_at": string; "expires_at": string; "state": "active" | "closed" | "revoked" | "expired"; "terminal_at": string | null; "client_registration_revision": AuthorityRevision | null };
export type AppSessionAdmissionResource = { "session": AppSessionResource; "assessment": ApplicationCompatibilityResource | null };
export type CloseAppSessionRequest = {  };
export type RevokeAppSessionRequest = {  };
export type AppSessionActionAvailability = { "action_id": "room.create" | "room.close" | "task.cancel" | "signal.open"; "requirement": "required" | "optional"; "capability_id": "audio.input" | null; "technically_available": boolean; "grant_authorized": boolean; "consent_status": "not_required" | "required" | "satisfied" | "denied"; "available": boolean; "reason": "available" | "capability_unavailable" | "grant_missing" | "consent_required" | "consent_denied" };
export type AppSessionCapabilitiesResource = { "app_session_id": string; "assessment": ApplicationCompatibilityResource | null; "actions": Array<AppSessionActionAvailability> };
export type DeviceCapabilityEnvelope = { "data": DeviceCapabilityResource };
export type ApplicationRequirementsEnvelope = { "data": ApplicationRequirementsResource };
export type ApplicationCompatibilityEnvelope = { "data": ApplicationCompatibilityResource };
export type AppSessionEnvelope = { "data": AppSessionResource };
export type AppSessionAdmissionEnvelope = { "data": AppSessionAdmissionResource };
export type AppSessionCapabilitiesEnvelope = { "data": AppSessionCapabilitiesResource };
export type GetApplicationRequirementsInput = { "application_id": string };
export type ReplaceApplicationRequirementsInput = { "application_id": string; "expected_revision": AuthorityRevision | null; "registry_digest": string; "required_capabilities": Array<CapabilityRequirement>; "optional_capabilities": Array<CapabilityRequirement>; "required_actions": Array<ApplicationActionRequirement>; "optional_actions": Array<ApplicationActionRequirement> };
export type EvaluateApplicationCompatibilityInput = { "application_id": string; "device_id": string; "environment_id": string; "expected_requirement_revision": AuthorityRevision };
export type AppSessionSelector = { "app_session_id": string };
export type AppSessionAuditReference = { "app_session_id": string | null };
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

const wireDefinitions: Record<string, WireSchema> = {
  "DeviceCapabilityReport": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "required": [
      "protocol_version",
      "registry_digest",
      "capabilities"
    ],
    "properties": {
      "protocol_version": {
        "type": "string",
        "const": "1"
      },
      "registry_digest": {
        "type": "string",
        "minLength": 64,
        "maxLength": 64,
        "pattern": "^[a-f0-9]{64}(?![\\s\\S])"
      },
      "capabilities": {
        "type": "array",
        "minItems": 0,
        "maxItems": 1,
        "uniqueItems": true,
        "items": {
          "type": "object",
          "required": [
            "id",
            "state",
            "signal_profiles"
          ],
          "properties": {
            "id": {
              "type": "string",
              "enum": [
                "audio.input"
              ]
            },
            "state": {
              "type": "string",
              "enum": [
                "present",
                "absent",
                "unknown",
                "degraded"
              ]
            },
            "signal_profiles": {
              "type": "array",
              "minItems": 0,
              "maxItems": 1,
              "uniqueItems": true,
              "items": {
                "type": "string",
                "enum": [
                  "audio.pcm_s16le.v1"
                ]
              }
            }
          },
          "additionalProperties": false,
          "allOf": [
            {
              "if": {
                "properties": {
                  "state": {
                    "const": "present"
                  }
                }
              },
              "then": {
                "properties": {
                  "signal_profiles": {
                    "minItems": 1,
                    "type": "array"
                  }
                }
              }
            },
            {
              "if": {
                "properties": {
                  "state": {
                    "enum": [
                      "absent",
                      "unknown"
                    ]
                  }
                }
              },
              "then": {
                "properties": {
                  "signal_profiles": {
                    "maxItems": 0,
                    "type": "array"
                  }
                }
              }
            }
          ]
        }
      }
    },
    "additionalProperties": false
  },
  "AuthorityRevision": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "title": "Platform authority revision",
    "description": "Server-issued positive decimal revision, exact across all consumers; this value alone grants no authority.",
    "type": "string",
    "minLength": 1,
    "maxLength": 19,
    "pattern": "^(?:[1-9][0-9]{0,17}|[1-8][0-9]{18}|9[0-1][0-9]{17}|92[0-1][0-9]{16}|922[0-2][0-9]{15}|9223[0-2][0-9]{14}|92233[0-6][0-9]{13}|922337[0-1][0-9]{12}|92233720[0-2][0-9]{10}|922337203[0-5][0-9]{9}|9223372036[0-7][0-9]{8}|92233720368[0-4][0-9]{7}|922337203685[0-3][0-9]{6}|9223372036854[0-6][0-9]{5}|92233720368547[0-6][0-9]{4}|922337203685477[0-4][0-9]{3}|9223372036854775[0-7][0-9]{2}|922337203685477580[0-6]|9223372036854775807)(?![\\s\\S])"
  },
  "RegistryDigest": {
    "type": "string",
    "minLength": 64,
    "maxLength": 64,
    "pattern": "^[a-f0-9]{64}(?![\\s\\S])"
  },
  "AuthorityTimestamp": {
    "type": "string",
    "minLength": 20,
    "maxLength": 30,
    "format": "date-time",
    "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"
  },
  "DeviceCapabilityResource": {
    "type": "object",
    "required": [
      "device_id",
      "project_id",
      "environment_id",
      "report",
      "revision",
      "accepted_at",
      "expires_at",
      "content_sha256",
      "evidence_kind"
    ],
    "properties": {
      "device_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "project_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^prj_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "environment_id": {
        "type": "string",
        "minLength": 31,
        "maxLength": 31,
        "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "report": {
        "$ref": "../devices/capabilities.schema.json"
      },
      "revision": {
        "$ref": "#/$defs/AuthorityRevision"
      },
      "accepted_at": {
        "type": "string",
        "minLength": 20,
        "maxLength": 30,
        "format": "date-time",
        "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"
      },
      "expires_at": {
        "type": "string",
        "minLength": 20,
        "maxLength": 30,
        "format": "date-time",
        "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"
      },
      "content_sha256": {
        "type": "string",
        "minLength": 64,
        "maxLength": 64,
        "pattern": "^[a-f0-9]{64}(?![\\s\\S])"
      },
      "evidence_kind": {
        "type": "string",
        "const": "authenticated-device-self-report"
      }
    },
    "additionalProperties": false
  },
  "CapabilityRequirement": {
    "type": "object",
    "required": [
      "id",
      "signal_profiles"
    ],
    "properties": {
      "id": {
        "type": "string",
        "enum": [
          "audio.input"
        ]
      },
      "signal_profiles": {
        "type": "array",
        "minItems": 1,
        "maxItems": 1,
        "uniqueItems": true,
        "items": {
          "type": "string",
          "enum": [
            "audio.pcm_s16le.v1"
          ]
        }
      }
    },
    "additionalProperties": false
  },
  "ApplicationActionRequirement": {
    "type": "object",
    "required": [
      "action_id",
      "capability_id"
    ],
    "properties": {
      "action_id": {
        "type": "string",
        "enum": [
          "room.create",
          "room.close",
          "task.cancel",
          "signal.open"
        ]
      },
      "capability_id": {
        "anyOf": [
          {
            "type": "string",
            "enum": [
              "audio.input"
            ]
          },
          {
            "type": "null"
          }
        ]
      }
    },
    "additionalProperties": false,
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "action_id": {
            "const": "room.create"
          },
          "capability_id": {
            "const": null
          }
        },
        "required": [
          "action_id",
          "capability_id"
        ]
      },
      {
        "type": "object",
        "properties": {
          "action_id": {
            "const": "room.close"
          },
          "capability_id": {
            "const": null
          }
        },
        "required": [
          "action_id",
          "capability_id"
        ]
      },
      {
        "type": "object",
        "properties": {
          "action_id": {
            "const": "task.cancel"
          },
          "capability_id": {
            "const": null
          }
        },
        "required": [
          "action_id",
          "capability_id"
        ]
      },
      {
        "type": "object",
        "properties": {
          "action_id": {
            "const": "signal.open"
          },
          "capability_id": {
            "const": "audio.input"
          }
        },
        "required": [
          "action_id",
          "capability_id"
        ]
      }
    ]
  },
  "ReplaceApplicationRequirementsRequest": {
    "type": "object",
    "required": [
      "expected_revision",
      "registry_digest",
      "required_capabilities",
      "optional_capabilities",
      "required_actions",
      "optional_actions"
    ],
    "properties": {
      "expected_revision": {
        "anyOf": [
          {
            "$ref": "#/$defs/AuthorityRevision"
          },
          {
            "type": "null"
          }
        ]
      },
      "registry_digest": {
        "type": "string",
        "minLength": 64,
        "maxLength": 64,
        "pattern": "^[a-f0-9]{64}(?![\\s\\S])"
      },
      "required_capabilities": {
        "type": "array",
        "minItems": 0,
        "maxItems": 1,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/CapabilityRequirement"
        }
      },
      "optional_capabilities": {
        "type": "array",
        "minItems": 0,
        "maxItems": 1,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/CapabilityRequirement"
        }
      },
      "required_actions": {
        "type": "array",
        "minItems": 0,
        "maxItems": 16,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/ApplicationActionRequirement"
        }
      },
      "optional_actions": {
        "type": "array",
        "minItems": 0,
        "maxItems": 16,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/ApplicationActionRequirement"
        }
      }
    },
    "additionalProperties": false
  },
  "ApplicationRequirementsResource": {
    "type": "object",
    "required": [
      "application_id",
      "project_id",
      "revision",
      "registry_digest",
      "required_capabilities",
      "optional_capabilities",
      "required_actions",
      "optional_actions",
      "created_at"
    ],
    "properties": {
      "application_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^app_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "project_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^prj_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "revision": {
        "$ref": "#/$defs/AuthorityRevision"
      },
      "registry_digest": {
        "type": "string",
        "minLength": 64,
        "maxLength": 64,
        "pattern": "^[a-f0-9]{64}(?![\\s\\S])"
      },
      "required_capabilities": {
        "type": "array",
        "minItems": 0,
        "maxItems": 1,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/CapabilityRequirement"
        }
      },
      "optional_capabilities": {
        "type": "array",
        "minItems": 0,
        "maxItems": 1,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/CapabilityRequirement"
        }
      },
      "required_actions": {
        "type": "array",
        "minItems": 0,
        "maxItems": 16,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/ApplicationActionRequirement"
        }
      },
      "optional_actions": {
        "type": "array",
        "minItems": 0,
        "maxItems": 16,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/ApplicationActionRequirement"
        }
      },
      "created_at": {
        "type": "string",
        "minLength": 20,
        "maxLength": 30,
        "format": "date-time",
        "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"
      }
    },
    "additionalProperties": false
  },
  "CapabilityAssessmentEntry": {
    "type": "object",
    "required": [
      "id",
      "requirement",
      "observation",
      "fresh",
      "technically_available",
      "reason"
    ],
    "properties": {
      "id": {
        "type": "string",
        "enum": [
          "audio.input"
        ]
      },
      "requirement": {
        "type": "string",
        "enum": [
          "required",
          "optional"
        ]
      },
      "observation": {
        "type": "string",
        "enum": [
          "present",
          "absent",
          "unknown",
          "degraded"
        ]
      },
      "fresh": {
        "type": "boolean"
      },
      "technically_available": {
        "type": "boolean"
      },
      "reason": {
        "type": "string",
        "enum": [
          "satisfied",
          "absent",
          "unknown",
          "degraded",
          "stale",
          "profile_unsupported"
        ]
      }
    },
    "additionalProperties": false,
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "observation": {
            "const": "present"
          },
          "fresh": {
            "const": true
          },
          "technically_available": {
            "const": true
          },
          "reason": {
            "const": "satisfied"
          }
        },
        "required": [
          "observation",
          "fresh",
          "technically_available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "observation": {
            "const": "present"
          },
          "fresh": {
            "const": true
          },
          "technically_available": {
            "const": false
          },
          "reason": {
            "const": "profile_unsupported"
          }
        },
        "required": [
          "observation",
          "fresh",
          "technically_available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "observation": {
            "const": "absent"
          },
          "fresh": {
            "const": true
          },
          "technically_available": {
            "const": false
          },
          "reason": {
            "const": "absent"
          }
        },
        "required": [
          "observation",
          "fresh",
          "technically_available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "observation": {
            "const": "unknown"
          },
          "fresh": {
            "const": true
          },
          "technically_available": {
            "const": false
          },
          "reason": {
            "const": "unknown"
          }
        },
        "required": [
          "observation",
          "fresh",
          "technically_available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "observation": {
            "const": "degraded"
          },
          "fresh": {
            "const": true
          },
          "technically_available": {
            "const": false
          },
          "reason": {
            "const": "degraded"
          }
        },
        "required": [
          "observation",
          "fresh",
          "technically_available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "observation": {
            "const": "unknown"
          },
          "fresh": {
            "const": false
          },
          "technically_available": {
            "const": false
          },
          "reason": {
            "const": "unknown"
          }
        },
        "required": [
          "observation",
          "fresh",
          "technically_available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "observation": {
            "const": "present"
          },
          "fresh": {
            "const": false
          },
          "technically_available": {
            "const": false
          },
          "reason": {
            "const": "stale"
          }
        },
        "required": [
          "observation",
          "fresh",
          "technically_available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "observation": {
            "const": "absent"
          },
          "fresh": {
            "const": false
          },
          "technically_available": {
            "const": false
          },
          "reason": {
            "const": "stale"
          }
        },
        "required": [
          "observation",
          "fresh",
          "technically_available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "observation": {
            "const": "unknown"
          },
          "fresh": {
            "const": false
          },
          "technically_available": {
            "const": false
          },
          "reason": {
            "const": "stale"
          }
        },
        "required": [
          "observation",
          "fresh",
          "technically_available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "observation": {
            "const": "degraded"
          },
          "fresh": {
            "const": false
          },
          "technically_available": {
            "const": false
          },
          "reason": {
            "const": "stale"
          }
        },
        "required": [
          "observation",
          "fresh",
          "technically_available",
          "reason"
        ]
      }
    ]
  },
  "ApplicationCompatibilityResource": {
    "type": "object",
    "required": [
      "application_id",
      "device_id",
      "project_id",
      "environment_id",
      "requirement_revision",
      "report_revision",
      "registry_digest",
      "evaluated_at",
      "evidence_expires_at",
      "compatible",
      "degraded",
      "capabilities"
    ],
    "properties": {
      "application_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^app_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "device_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "project_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^prj_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "environment_id": {
        "type": "string",
        "minLength": 31,
        "maxLength": 31,
        "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "requirement_revision": {
        "$ref": "#/$defs/AuthorityRevision"
      },
      "report_revision": {
        "anyOf": [
          {
            "$ref": "#/$defs/AuthorityRevision"
          },
          {
            "type": "null"
          }
        ]
      },
      "registry_digest": {
        "type": "string",
        "minLength": 64,
        "maxLength": 64,
        "pattern": "^[a-f0-9]{64}(?![\\s\\S])"
      },
      "evaluated_at": {
        "type": "string",
        "minLength": 20,
        "maxLength": 30,
        "format": "date-time",
        "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"
      },
      "evidence_expires_at": {
        "anyOf": [
          {
            "type": "string",
            "minLength": 20,
            "maxLength": 30,
            "format": "date-time",
            "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"
          },
          {
            "type": "null"
          }
        ]
      },
      "compatible": {
        "type": "boolean"
      },
      "degraded": {
        "type": "boolean"
      },
      "capabilities": {
        "type": "array",
        "minItems": 0,
        "maxItems": 1,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/CapabilityAssessmentEntry"
        }
      }
    },
    "additionalProperties": false,
    "allOf": [
      {
        "if": {
          "type": "object",
          "properties": {
            "capabilities": {
              "type": "array",
              "contains": {
                "type": "object",
                "properties": {
                  "requirement": {
                    "const": "required"
                  },
                  "technically_available": {
                    "const": false
                  }
                },
                "required": [
                  "requirement",
                  "technically_available"
                ]
              }
            }
          },
          "required": [
            "capabilities"
          ]
        },
        "then": {
          "type": "object",
          "properties": {
            "compatible": {
              "const": false
            }
          },
          "required": [
            "compatible"
          ]
        },
        "else": {
          "type": "object",
          "properties": {
            "compatible": {
              "const": true
            }
          },
          "required": [
            "compatible"
          ]
        }
      },
      {
        "if": {
          "type": "object",
          "properties": {
            "capabilities": {
              "type": "array",
              "contains": {
                "type": "object",
                "properties": {
                  "requirement": {
                    "const": "optional"
                  },
                  "technically_available": {
                    "const": false
                  }
                },
                "required": [
                  "requirement",
                  "technically_available"
                ]
              }
            }
          },
          "required": [
            "capabilities"
          ]
        },
        "then": {
          "type": "object",
          "properties": {
            "degraded": {
              "const": true
            }
          },
          "required": [
            "degraded"
          ]
        },
        "else": {
          "type": "object",
          "properties": {
            "degraded": {
              "const": false
            }
          },
          "required": [
            "degraded"
          ]
        }
      },
      {
        "if": {
          "type": "object",
          "properties": {
            "report_revision": {
              "const": null
            }
          },
          "required": [
            "report_revision"
          ]
        },
        "then": {
          "type": "object",
          "properties": {
            "evidence_expires_at": {
              "type": "null"
            },
            "capabilities": {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "observation": {
                    "const": "unknown"
                  },
                  "fresh": {
                    "const": false
                  },
                  "technically_available": {
                    "const": false
                  },
                  "reason": {
                    "const": "unknown"
                  }
                },
                "required": [
                  "observation",
                  "fresh",
                  "technically_available",
                  "reason"
                ]
              }
            }
          },
          "required": [
            "evidence_expires_at"
          ]
        },
        "else": {
          "type": "object",
          "properties": {
            "evidence_expires_at": {
              "type": "string",
              "minLength": 20,
              "maxLength": 30,
              "format": "date-time",
              "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"
            }
          }
        }
      }
    ]
  },
  "GrantRevisionBinding": {
    "type": "object",
    "required": [
      "grant_id",
      "revision"
    ],
    "properties": {
      "grant_id": {
        "type": "string",
        "minLength": 32,
        "maxLength": 32,
        "pattern": "^grant_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "revision": {
        "$ref": "#/$defs/AuthorityRevision"
      }
    },
    "additionalProperties": false
  },
  "ApplicationDeviceGrantTargets": {
    "type": "object",
    "required": [
      "application_id",
      "device_id"
    ],
    "properties": {
      "application_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^app_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "device_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      }
    },
    "additionalProperties": false
  },
  "CreateAppSessionRequest": {
    "type": "object",
    "required": [
      "application_id",
      "device_id",
      "environment_id",
      "expected_requirement_revision",
      "expected_report_revision",
      "registry_digest",
      "ttl_seconds"
    ],
    "properties": {
      "application_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^app_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "device_id": {
        "anyOf": [
          {
            "type": "string",
            "minLength": 30,
            "maxLength": 30,
            "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
          },
          {
            "type": "null"
          }
        ]
      },
      "environment_id": {
        "type": "string",
        "minLength": 31,
        "maxLength": 31,
        "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "expected_requirement_revision": {
        "anyOf": [
          {
            "$ref": "#/$defs/AuthorityRevision"
          },
          {
            "type": "null"
          }
        ]
      },
      "expected_report_revision": {
        "anyOf": [
          {
            "$ref": "#/$defs/AuthorityRevision"
          },
          {
            "type": "null"
          }
        ]
      },
      "registry_digest": {
        "type": "string",
        "minLength": 64,
        "maxLength": 64,
        "pattern": "^[a-f0-9]{64}(?![\\s\\S])"
      },
      "ttl_seconds": {
        "type": "integer",
        "minimum": 1,
        "maximum": 1200
      }
    },
    "additionalProperties": false,
    "allOf": [
      {
        "if": {
          "type": "object",
          "properties": {
            "device_id": {
              "type": "null"
            }
          },
          "required": [
            "device_id"
          ]
        },
        "then": {
          "type": "object",
          "properties": {
            "device_id": {
              "type": "null"
            },
            "expected_requirement_revision": {
              "type": "null"
            },
            "expected_report_revision": {
              "type": "null"
            }
          },
          "required": [
            "device_id",
            "expected_requirement_revision",
            "expected_report_revision"
          ]
        },
        "else": {
          "type": "object",
          "properties": {
            "device_id": {
              "type": "string",
              "minLength": 30,
              "maxLength": 30,
              "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
            },
            "expected_requirement_revision": {
              "$ref": "#/$defs/AuthorityRevision"
            }
          },
          "required": [
            "device_id",
            "expected_requirement_revision"
          ]
        }
      }
    ]
  },
  "AppSessionResource": {
    "type": "object",
    "required": [
      "id",
      "actor_principal_id",
      "application_id",
      "device_id",
      "project_id",
      "environment_id",
      "requirement_revision",
      "report_revision_at_admission",
      "registry_digest",
      "authorizing_grants",
      "delegation_chain",
      "created_at",
      "expires_at",
      "state",
      "terminal_at",
      "client_registration_revision"
    ],
    "properties": {
      "id": {
        "type": "string",
        "minLength": 34,
        "maxLength": 34,
        "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "actor_principal_id": {
        "anyOf": [
          {
            "type": "string",
            "minLength": 30,
            "maxLength": 30,
            "pattern": "^usr_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
          },
          {
            "type": "string",
            "minLength": 30,
            "maxLength": 30,
            "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
          },
          {
            "type": "string",
            "minLength": 30,
            "maxLength": 30,
            "pattern": "^svc_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
          },
          {
            "type": "string",
            "minLength": 30,
            "maxLength": 30,
            "pattern": "^agt_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
          }
        ]
      },
      "application_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^app_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "device_id": {
        "anyOf": [
          {
            "type": "string",
            "minLength": 30,
            "maxLength": 30,
            "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
          },
          {
            "type": "null"
          }
        ]
      },
      "project_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^prj_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "environment_id": {
        "type": "string",
        "minLength": 31,
        "maxLength": 31,
        "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "requirement_revision": {
        "anyOf": [
          {
            "$ref": "#/$defs/AuthorityRevision"
          },
          {
            "type": "null"
          }
        ]
      },
      "report_revision_at_admission": {
        "anyOf": [
          {
            "$ref": "#/$defs/AuthorityRevision"
          },
          {
            "type": "null"
          }
        ]
      },
      "registry_digest": {
        "type": "string",
        "minLength": 64,
        "maxLength": 64,
        "pattern": "^[a-f0-9]{64}(?![\\s\\S])"
      },
      "authorizing_grants": {
        "type": "array",
        "minItems": 1,
        "maxItems": 32,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/GrantRevisionBinding"
        }
      },
      "delegation_chain": {
        "type": "array",
        "minItems": 0,
        "maxItems": 8,
        "uniqueItems": true,
        "items": {
          "type": "string",
          "minLength": 30,
          "maxLength": 30,
          "pattern": "^dlg_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
        }
      },
      "created_at": {
        "type": "string",
        "minLength": 20,
        "maxLength": 30,
        "format": "date-time",
        "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"
      },
      "expires_at": {
        "type": "string",
        "minLength": 20,
        "maxLength": 30,
        "format": "date-time",
        "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"
      },
      "state": {
        "type": "string",
        "enum": [
          "active",
          "closed",
          "revoked",
          "expired"
        ]
      },
      "terminal_at": {
        "anyOf": [
          {
            "type": "string",
            "minLength": 20,
            "maxLength": 30,
            "format": "date-time",
            "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"
          },
          {
            "type": "null"
          }
        ]
      },
      "client_registration_revision": {
        "anyOf": [
          {
            "$ref": "#/$defs/AuthorityRevision"
          },
          {
            "type": "null"
          }
        ]
      }
    },
    "additionalProperties": false,
    "allOf": [
      {
        "if": {
          "properties": {
            "state": {
              "const": "active"
            }
          }
        },
        "then": {
          "properties": {
            "terminal_at": {
              "type": "null"
            }
          }
        },
        "else": {
          "properties": {
            "terminal_at": {
              "type": "string",
              "minLength": 20,
              "maxLength": 30,
              "format": "date-time",
              "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-5][0-9](?:\\.[0-9]{1,9})?Z(?![\\s\\S])"
            }
          }
        }
      },
      {
        "if": {
          "type": "object",
          "properties": {
            "device_id": {
              "type": "null"
            }
          },
          "required": [
            "device_id"
          ]
        },
        "then": {
          "type": "object",
          "properties": {
            "device_id": {
              "type": "null"
            },
            "requirement_revision": {
              "type": "null"
            },
            "report_revision_at_admission": {
              "type": "null"
            },
            "client_registration_revision": {
              "$ref": "#/$defs/AuthorityRevision"
            },
            "actor_principal_id": {
              "type": "string",
              "minLength": 30,
              "maxLength": 30,
              "pattern": "^usr_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
            },
            "delegation_chain": {
              "type": "array",
              "maxItems": 0
            }
          },
          "required": [
            "device_id",
            "requirement_revision",
            "report_revision_at_admission",
            "client_registration_revision",
            "actor_principal_id",
            "delegation_chain"
          ]
        },
        "else": {
          "type": "object",
          "properties": {
            "device_id": {
              "type": "string",
              "minLength": 30,
              "maxLength": 30,
              "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
            },
            "requirement_revision": {
              "$ref": "#/$defs/AuthorityRevision"
            },
            "client_registration_revision": {
              "type": "null"
            }
          },
          "required": [
            "device_id",
            "requirement_revision",
            "client_registration_revision"
          ]
        }
      }
    ]
  },
  "AppSessionAdmissionResource": {
    "type": "object",
    "required": [
      "session",
      "assessment"
    ],
    "properties": {
      "session": {
        "$ref": "#/$defs/AppSessionResource"
      },
      "assessment": {
        "anyOf": [
          {
            "$ref": "#/$defs/ApplicationCompatibilityResource"
          },
          {
            "type": "null"
          }
        ]
      }
    },
    "additionalProperties": false,
    "allOf": [
      {
        "type": "object",
        "properties": {
          "session": {
            "type": "object",
            "properties": {
              "state": {
                "const": "active"
              }
            },
            "required": [
              "state"
            ]
          }
        },
        "required": [
          "session"
        ]
      },
      {
        "if": {
          "type": "object",
          "properties": {
            "session": {
              "type": "object",
              "properties": {
                "device_id": {
                  "type": "null"
                }
              },
              "required": [
                "device_id"
              ]
            }
          },
          "required": [
            "session"
          ]
        },
        "then": {
          "type": "object",
          "properties": {
            "assessment": {
              "type": "null"
            }
          },
          "required": [
            "assessment"
          ]
        },
        "else": {
          "type": "object",
          "properties": {
            "assessment": {
              "allOf": [
                {
                  "$ref": "#/$defs/ApplicationCompatibilityResource"
                },
                {
                  "type": "object",
                  "properties": {
                    "compatible": {
                      "const": true
                    }
                  },
                  "required": [
                    "compatible"
                  ]
                }
              ]
            }
          },
          "required": [
            "assessment"
          ]
        }
      }
    ]
  },
  "CloseAppSessionRequest": {
    "type": "object",
    "required": [],
    "properties": {},
    "additionalProperties": false
  },
  "RevokeAppSessionRequest": {
    "type": "object",
    "required": [],
    "properties": {},
    "additionalProperties": false
  },
  "AppSessionActionAvailability": {
    "type": "object",
    "required": [
      "action_id",
      "requirement",
      "capability_id",
      "technically_available",
      "grant_authorized",
      "consent_status",
      "available",
      "reason"
    ],
    "properties": {
      "action_id": {
        "type": "string",
        "enum": [
          "room.create",
          "room.close",
          "task.cancel",
          "signal.open"
        ]
      },
      "requirement": {
        "type": "string",
        "enum": [
          "required",
          "optional"
        ]
      },
      "capability_id": {
        "anyOf": [
          {
            "type": "string",
            "enum": [
              "audio.input"
            ]
          },
          {
            "type": "null"
          }
        ]
      },
      "technically_available": {
        "type": "boolean"
      },
      "grant_authorized": {
        "type": "boolean"
      },
      "consent_status": {
        "type": "string",
        "enum": [
          "not_required",
          "required",
          "satisfied",
          "denied"
        ]
      },
      "available": {
        "type": "boolean"
      },
      "reason": {
        "type": "string",
        "enum": [
          "available",
          "capability_unavailable",
          "grant_missing",
          "consent_required",
          "consent_denied"
        ]
      }
    },
    "additionalProperties": false,
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "technically_available": {
            "const": false
          },
          "available": {
            "const": false
          },
          "reason": {
            "const": "capability_unavailable"
          }
        },
        "required": [
          "technically_available",
          "available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "technically_available": {
            "const": true
          },
          "grant_authorized": {
            "const": false
          },
          "available": {
            "const": false
          },
          "reason": {
            "const": "grant_missing"
          }
        },
        "required": [
          "technically_available",
          "grant_authorized",
          "available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "technically_available": {
            "const": true
          },
          "grant_authorized": {
            "const": true
          },
          "consent_status": {
            "const": "required"
          },
          "available": {
            "const": false
          },
          "reason": {
            "const": "consent_required"
          }
        },
        "required": [
          "technically_available",
          "grant_authorized",
          "consent_status",
          "available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "technically_available": {
            "const": true
          },
          "grant_authorized": {
            "const": true
          },
          "consent_status": {
            "const": "denied"
          },
          "available": {
            "const": false
          },
          "reason": {
            "const": "consent_denied"
          }
        },
        "required": [
          "technically_available",
          "grant_authorized",
          "consent_status",
          "available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "technically_available": {
            "const": true
          },
          "grant_authorized": {
            "const": true
          },
          "consent_status": {
            "const": "not_required"
          },
          "available": {
            "const": true
          },
          "reason": {
            "const": "available"
          }
        },
        "required": [
          "technically_available",
          "grant_authorized",
          "consent_status",
          "available",
          "reason"
        ]
      },
      {
        "type": "object",
        "properties": {
          "technically_available": {
            "const": true
          },
          "grant_authorized": {
            "const": true
          },
          "consent_status": {
            "const": "satisfied"
          },
          "available": {
            "const": true
          },
          "reason": {
            "const": "available"
          }
        },
        "required": [
          "technically_available",
          "grant_authorized",
          "consent_status",
          "available",
          "reason"
        ]
      }
    ],
    "allOf": [
      {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "action_id": {
                "const": "room.create"
              },
              "capability_id": {
                "const": null
              }
            },
            "required": [
              "action_id",
              "capability_id"
            ]
          },
          {
            "type": "object",
            "properties": {
              "action_id": {
                "const": "room.close"
              },
              "capability_id": {
                "const": null
              }
            },
            "required": [
              "action_id",
              "capability_id"
            ]
          },
          {
            "type": "object",
            "properties": {
              "action_id": {
                "const": "task.cancel"
              },
              "capability_id": {
                "const": null
              }
            },
            "required": [
              "action_id",
              "capability_id"
            ]
          },
          {
            "type": "object",
            "properties": {
              "action_id": {
                "const": "signal.open"
              },
              "capability_id": {
                "const": "audio.input"
              }
            },
            "required": [
              "action_id",
              "capability_id"
            ]
          }
        ]
      },
      {
        "if": {
          "type": "object",
          "properties": {
            "capability_id": {
              "const": null
            }
          },
          "required": [
            "capability_id"
          ]
        },
        "then": {
          "type": "object",
          "properties": {
            "technically_available": {
              "const": true
            }
          },
          "required": [
            "technically_available"
          ]
        }
      }
    ]
  },
  "AppSessionCapabilitiesResource": {
    "type": "object",
    "required": [
      "app_session_id",
      "assessment",
      "actions"
    ],
    "properties": {
      "app_session_id": {
        "type": "string",
        "minLength": 34,
        "maxLength": 34,
        "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "assessment": {
        "anyOf": [
          {
            "$ref": "#/$defs/ApplicationCompatibilityResource"
          },
          {
            "type": "null"
          }
        ]
      },
      "actions": {
        "type": "array",
        "minItems": 0,
        "maxItems": 16,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/AppSessionActionAvailability"
        }
      }
    },
    "additionalProperties": false,
    "allOf": [
      {
        "if": {
          "type": "object",
          "properties": {
            "assessment": {
              "type": "null"
            }
          },
          "required": [
            "assessment"
          ]
        },
        "then": {
          "type": "object",
          "properties": {
            "actions": {
              "type": "array",
              "maxItems": 0
            }
          },
          "required": [
            "actions"
          ]
        }
      }
    ]
  },
  "DeviceCapabilityEnvelope": {
    "type": "object",
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "$ref": "#/$defs/DeviceCapabilityResource"
      }
    },
    "additionalProperties": false
  },
  "ApplicationRequirementsEnvelope": {
    "type": "object",
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "$ref": "#/$defs/ApplicationRequirementsResource"
      }
    },
    "additionalProperties": false
  },
  "ApplicationCompatibilityEnvelope": {
    "type": "object",
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "$ref": "#/$defs/ApplicationCompatibilityResource"
      }
    },
    "additionalProperties": false
  },
  "AppSessionEnvelope": {
    "type": "object",
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "$ref": "#/$defs/AppSessionResource"
      }
    },
    "additionalProperties": false
  },
  "AppSessionAdmissionEnvelope": {
    "type": "object",
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "$ref": "#/$defs/AppSessionAdmissionResource"
      }
    },
    "additionalProperties": false
  },
  "AppSessionCapabilitiesEnvelope": {
    "type": "object",
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "$ref": "#/$defs/AppSessionCapabilitiesResource"
      }
    },
    "additionalProperties": false
  },
  "GetApplicationRequirementsInput": {
    "type": "object",
    "required": [
      "application_id"
    ],
    "properties": {
      "application_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^app_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      }
    },
    "additionalProperties": false
  },
  "ReplaceApplicationRequirementsInput": {
    "type": "object",
    "required": [
      "application_id",
      "expected_revision",
      "registry_digest",
      "required_capabilities",
      "optional_capabilities",
      "required_actions",
      "optional_actions"
    ],
    "properties": {
      "application_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^app_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "expected_revision": {
        "anyOf": [
          {
            "$ref": "#/$defs/AuthorityRevision"
          },
          {
            "type": "null"
          }
        ]
      },
      "registry_digest": {
        "type": "string",
        "minLength": 64,
        "maxLength": 64,
        "pattern": "^[a-f0-9]{64}(?![\\s\\S])"
      },
      "required_capabilities": {
        "type": "array",
        "minItems": 0,
        "maxItems": 1,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/CapabilityRequirement"
        }
      },
      "optional_capabilities": {
        "type": "array",
        "minItems": 0,
        "maxItems": 1,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/CapabilityRequirement"
        }
      },
      "required_actions": {
        "type": "array",
        "minItems": 0,
        "maxItems": 16,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/ApplicationActionRequirement"
        }
      },
      "optional_actions": {
        "type": "array",
        "minItems": 0,
        "maxItems": 16,
        "uniqueItems": true,
        "items": {
          "$ref": "#/$defs/ApplicationActionRequirement"
        }
      }
    },
    "additionalProperties": false
  },
  "EvaluateApplicationCompatibilityInput": {
    "type": "object",
    "required": [
      "application_id",
      "device_id",
      "environment_id",
      "expected_requirement_revision"
    ],
    "properties": {
      "application_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^app_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "device_id": {
        "type": "string",
        "minLength": 30,
        "maxLength": 30,
        "pattern": "^dev_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "environment_id": {
        "type": "string",
        "minLength": 31,
        "maxLength": 31,
        "pattern": "^penv_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      },
      "expected_requirement_revision": {
        "$ref": "#/$defs/AuthorityRevision"
      }
    },
    "additionalProperties": false
  },
  "AppSessionSelector": {
    "type": "object",
    "required": [
      "app_session_id"
    ],
    "properties": {
      "app_session_id": {
        "type": "string",
        "minLength": 34,
        "maxLength": 34,
        "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
      }
    },
    "additionalProperties": false
  },
  "AppSessionAuditReference": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "app_session_id"
    ],
    "properties": {
      "app_session_id": {
        "anyOf": [
          {
            "type": "string",
            "minLength": 34,
            "maxLength": 34,
            "pattern": "^appsess_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])"
          },
          {
            "type": "null"
          }
        ]
      }
    }
  }
};
const wirePolicy = {
  "tokens": 512,
  "depth": 16,
  "request_bytes": 16384,
  "response_bytes": 32768,
  "actions_max": 16,
  "capabilities": {
    "audio.input": [
      "audio.pcm_s16le.v1"
    ]
  },
  "actions": {
    "room.create": [],
    "room.close": [],
    "task.cancel": [],
    "signal.open": [
      "audio.input"
    ]
  },
  "requests": [
    "DeviceCapabilityReport",
    "ReplaceApplicationRequirementsRequest",
    "CreateAppSessionRequest",
    "CloseAppSessionRequest",
    "RevokeAppSessionRequest",
    "GetApplicationRequirementsInput",
    "ReplaceApplicationRequirementsInput",
    "EvaluateApplicationCompatibilityInput",
    "AppSessionSelector"
  ],
  "policy_types": [
    "ReplaceApplicationRequirementsRequest",
    "ApplicationRequirementsResource",
    "ReplaceApplicationRequirementsInput"
  ],
  "identity_sets": {
    "DeviceCapabilityReport": {
      "capabilities": "id"
    },
    "AppSessionResource": {
      "authorizing_grants": "grant_id"
    },
    "ApplicationCompatibilityResource": {
      "capabilities": "id"
    },
    "AppSessionCapabilitiesResource": {
      "actions": "action_id"
    }
  },
  "equal_fields": {
    "AppSessionAdmissionResource": [
      [
        "session.application_id",
        "assessment.application_id"
      ],
      [
        "session.device_id",
        "assessment.device_id"
      ],
      [
        "session.project_id",
        "assessment.project_id"
      ],
      [
        "session.environment_id",
        "assessment.environment_id"
      ],
      [
        "session.requirement_revision",
        "assessment.requirement_revision"
      ],
      [
        "session.registry_digest",
        "assessment.registry_digest"
      ],
      [
        "session.report_revision_at_admission",
        "assessment.report_revision"
      ]
    ]
  },
  "relation_presence": {
    "AppSessionAdmissionResource": "assessment",
    "AppSessionCapabilitiesResource": "assessment"
  },
  "time_rules": {
    "DeviceCapabilityResource": [
      {
        "start": "accepted_at",
        "end": "expires_at",
        "relation": "duration_eq",
        "seconds": 300
      }
    ],
    "AppSessionResource": [
      {
        "when_absent": "device_id",
        "start": "created_at",
        "end": "expires_at",
        "relation": "positive_at_most",
        "seconds": 1200
      },
      {
        "when_present": "device_id",
        "start": "created_at",
        "end": "expires_at",
        "relation": "lt"
      },
      {
        "when": {
          "state": "expired"
        },
        "start": "expires_at",
        "end": "terminal_at",
        "relation": "eq"
      },
      {
        "when": {
          "state": "closed"
        },
        "start": "created_at",
        "end": "terminal_at",
        "relation": "lte"
      },
      {
        "when": {
          "state": "closed"
        },
        "start": "terminal_at",
        "end": "expires_at",
        "relation": "lt"
      },
      {
        "when": {
          "state": "revoked"
        },
        "start": "created_at",
        "end": "terminal_at",
        "relation": "lte"
      },
      {
        "when": {
          "state": "revoked"
        },
        "start": "terminal_at",
        "end": "expires_at",
        "relation": "lte"
      }
    ],
    "AppSessionAdmissionResource": [
      {
        "start": "session.created_at",
        "end": "assessment.evaluated_at",
        "relation": "eq"
      }
    ]
  },
  "freshness_rules": {
    "ApplicationCompatibilityResource": {
      "report": "report_revision",
      "expiry": "evidence_expires_at",
      "evaluated": "evaluated_at",
      "entries": "capabilities"
    }
  },
  "action_assessment_rules": {
    "AppSessionCapabilitiesResource": {
      "actions": "actions",
      "capabilities": "assessment.capabilities"
    }
  },
  "snapshot_transitions": {
    "scope": "consecutive-session-response-consistency-only-not-current-authority-or-admission",
    "first_observation": "any-valid-state-with-trusted-observation-time; historical-terminal-read-is-allowed",
    "immutable_fields": [
      "id",
      "actor_principal_id",
      "application_id",
      "device_id",
      "project_id",
      "environment_id",
      "requirement_revision",
      "report_revision_at_admission",
      "registry_digest",
      "authorizing_grants",
      "delegation_chain",
      "created_at",
      "expires_at",
      "client_registration_revision"
    ],
    "time_fields": [
      "created_at",
      "expires_at"
    ],
    "nondecreasing_when_present": {
      "expires_at": "device_id"
    },
    "unordered_grant_field": "authorizing_grants",
    "same_state": "allowed-only-with-unchanged-immutable-bindings-and-terminal-time",
    "failed_observation": "retain-last-accepted-snapshot-no-overwrite-or-refresh",
    "observation_time": "caller-supplied-trusted-time-validates-value-consistency-never-grants-use",
    "active_snapshot": "created-at-or-before-observation-and-observation-strictly-before-expiry",
    "terminal_snapshot": "effective-terminal-time-at-or-before-observation",
    "independent_domain_effects": "none",
    "initial_states": [
      "active",
      "closed",
      "revoked",
      "expired"
    ],
    "transitions": {
      "absent": [
        "active"
      ],
      "active": [
        "closed",
        "revoked",
        "expired"
      ],
      "closed": [],
      "revoked": [],
      "expired": []
    },
    "terminal_states": [
      "closed",
      "revoked",
      "expired"
    ]
  }
};
const wireInvalid = (): never => { throw new RangeError("message_invalid"); };
const own = (value: object, key: PropertyKey): boolean => Object.prototype.hasOwnProperty.call(value, key);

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


const wireReferenceName = (reference: string): string => reference === "authority-revision.schema.json" ? "AuthorityRevision" : reference === "../devices/capabilities.schema.json" ? "DeviceCapabilityReport" : reference.slice("#/$defs/".length);
const matchesWireSchema = createWireSchemaMatcher(wireDefinitions,
  reference => { const name = wireReferenceName(reference); return own(wireDefinitions, name) ? wireDefinitions[name] : undefined; },
  (reference, value) => {
    const name = wireReferenceName(reference);
    if (wirePolicy.policy_types.includes(name) && !validWirePolicySets(value as Record<string, unknown>)) return false;
    return validWireIdentitySets(name, value as Record<string, unknown>) && validWireRelations(name, value as Record<string, unknown>);
  }, validAuthorityTimestamp);

function validWireIdentitySets(name: string, value: Record<string, unknown>): boolean {
  const sets = wirePolicy.identity_sets as Record<string, Record<string, string>>;
  if (!own(sets, name)) return true;
  for (const [field, identity] of Object.entries(sets[name]!)) {
    const values = (value[field] as Record<string, unknown>[]).map(item => item[identity]);
    if (new Set(values).size !== values.length) return false;
  }
  return true;
}

function validWirePolicySets(value: Record<string, unknown>): boolean {
  type Capability = { id: string; signal_profiles: string[] };
  type Action = { action_id: string; capability_id: string | null };
  const capabilities = [value.required_capabilities, value.optional_capabilities] as Capability[][];
  const actions = [value.required_actions, value.optional_actions] as [Action[], Action[]];
  const declared = new Map<string, number>(), seen = new Set<string>();
  for (const [index, items] of capabilities.entries()) {
    for (const item of items) {
      const profiles = (wirePolicy.capabilities as Record<string, string[]>)[item.id];
      if (!profiles || declared.has(item.id) || item.signal_profiles.some(profile => !profiles.includes(profile))) return false;
      declared.set(item.id, index);
    }
  }
  if (actions[0].length + actions[1].length > wirePolicy.actions_max) return false;
  for (const [index, items] of actions.entries()) {
    for (const item of items) {
      if (!own(wirePolicy.actions, item.action_id) || seen.has(item.action_id)) return false;
      seen.add(item.action_id);
      const associated = (wirePolicy.actions as Record<string, string[]>)[item.action_id]!;
      if (!associated.length) { if (item.capability_id !== null) return false; }
      else if (item.capability_id === null || !associated.includes(item.capability_id) || !declared.has(item.capability_id) || (index === 0 && declared.get(item.capability_id) !== 0)) return false;
    }
  }
  return true;
}

/** Decode an owned, bounded contract value. This confers no caller authority. */
export function parseApplicationSessionJSON(name: string, wire: string | Uint8Array): unknown {
  if (!own(wireDefinitions, name) || wireDefinitions[name]!.type !== "object") return wireInvalid();
  const limit = wirePolicy.requests.includes(name) ? wirePolicy.request_bytes : wirePolicy.response_bytes;
  let text: string;
  if (typeof wire === "string") {
    if (wire.length > limit || new TextEncoder().encode(wire).length > limit) return wireInvalid();
    text = wire;
  } else if (wire instanceof Uint8Array) {
    if (wire.byteLength > limit) return wireInvalid();
    try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(wire); } catch { return wireInvalid(); }
  } else return wireInvalid();
  const value = parseStrictWireJSON(text, wirePolicy);
  if (!matchesWireSchema(value, wireDefinitions[name]!)) return wireInvalid();
  if (wirePolicy.policy_types.includes(name) && !validWirePolicySets(value as Record<string, unknown>)) return wireInvalid();
  if (!validWireIdentitySets(name, value as Record<string, unknown>)) return wireInvalid();
  if (!validWireRelations(name, value as Record<string, unknown>)) return wireInvalid();
  return value;
}

/** Validate both the supplied value and its wire representation. */
export function encodeApplicationSessionJSON(name: string, value: unknown): string {
  let wire: string;
  try {
    if (!own(wireDefinitions, name) || wireDefinitions[name]!.type !== "object" || !matchesWireSchema(value, wireDefinitions[name]!)) return wireInvalid();
    wire = JSON.stringify(value);
  } catch { return wireInvalid(); }
  parseApplicationSessionJSON(name, wire);
  return wire;
}

// RFC 3339 calendar/grammar validation, without Date.parse normalization or
// precision loss. This validates a possible leap-second position, not whether
// an authority announced a leap second for that date.
function validAuthorityTimestamp(value: unknown): value is string {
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
function wireField(value: Record<string, unknown>, path: string): unknown {
  let item: unknown = value;
  for (const key of path.split('.')) {
    if (item === null || typeof item !== 'object' || !own(item, key)) return undefined;
    item = (item as Record<string, unknown>)[key];
  }
  return item;
}
// Calendar validation already ran. Keep whole seconds and nanos separate so
// year 0000..9999 remains exact without a floating-point epoch-nanosecond value.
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
function validWireRelations(name: string, value: Record<string, unknown>): boolean {
  const relationPresence = wirePolicy.relation_presence as Record<string, string>;
  if (own(relationPresence, name) && wireField(value, relationPresence[name]!) === null) return true;
  const equalFields = wirePolicy.equal_fields as Record<string, string[][]>;
  const timeRules = wirePolicy.time_rules as Record<string, WireTimeRule[]>;
  for (const [left, right] of (own(equalFields, name) ? equalFields[name]! : [])) {
    if (left === undefined || right === undefined || wireField(value, left) !== wireField(value, right)) return false;
  }
  for (const rule of (own(timeRules, name) ? timeRules[name]! : [])) {
    if (rule.when && !Object.entries(rule.when).every(([path, expected]) => wireField(value, path) === expected)) continue;
    if ((rule.when_present !== undefined && wireField(value, rule.when_present) === null) || (rule.when_absent !== undefined && wireField(value, rule.when_absent) !== null)) continue;
    if (!wireTimeRelation(rule, wireField(value, rule.start), wireField(value, rule.end))) return false;
  }
  const freshnessRules = wirePolicy.freshness_rules as Record<string, { report: string; expiry: string; evaluated: string; entries: string }>;
  if (own(freshnessRules, name)) {
    const rule = freshnessRules[name]!, revision = wireField(value, rule.report);
    const entries = wireField(value, rule.entries) as { fresh: boolean; reason: string }[];
    if (revision !== null) {
      const expiry = wireField(value, rule.expiry), evaluated = wireField(value, rule.evaluated);
      const fresh = wireTimeRelation({ start: '', end: '', relation: 'lt' }, evaluated, expiry);
      if (entries.some(entry => entry.fresh !== fresh || (!fresh && entry.reason !== 'stale'))) return false;
    }
  }
  const actionRules = wirePolicy.action_assessment_rules as Record<string, { actions: string; capabilities: string }>;
  if (own(actionRules, name)) {
    const rule = actionRules[name]!;
    const actions = wireField(value, rule.actions) as { capability_id: string | null; requirement: string; technically_available: boolean }[];
    const capabilities = wireField(value, rule.capabilities) as { id: string; requirement: string; technically_available: boolean }[];
    for (const action of actions) {
      if (action.capability_id === null) continue;
      const capability = capabilities.find(item => item.id === action.capability_id);
      if (!capability || (action.requirement === 'required' && capability.requirement !== 'required') || action.technically_available !== capability.technically_available) return false;
    }
  }
  return true;
}

/** Validate consecutive snapshots, not current authority or permission to use.
 * The caller must retain its last accepted snapshot after any false result. */
export function validateAppSessionSnapshotTransitionJSON(previousWire: string | Uint8Array | null, nextWire: string | Uint8Array, observedAt: string): boolean {
  try {
    if (!matchesWireSchema(observedAt, wireDefinitions.AuthorityTimestamp!)) return false;
    const next = parseAppSessionResourceJSON(nextWire);
    if (!wireTimeRelation({ start: '', end: '', relation: 'lte' }, next.created_at, observedAt)) return false;
    if (next.state === 'active') {
      if (!wireTimeRelation({ start: '', end: '', relation: 'lt' }, observedAt, next.expires_at)) return false;
    } else if (!wireTimeRelation({ start: '', end: '', relation: 'lte' }, next.terminal_at, observedAt)) return false;
    if (previousWire === null) return wirePolicy.snapshot_transitions.initial_states.includes(next.state);
    const previous = parseAppSessionResourceJSON(previousWire);
    const permitted = (wirePolicy.snapshot_transitions.transitions as Record<string, string[]>)[previous.state]!;
    if (previous.state !== next.state && !permitted.includes(next.state)) return false;
    for (const field of wirePolicy.snapshot_transitions.immutable_fields) {
      const left = wireField(previous, field), right = wireField(next, field);
      if (wirePolicy.snapshot_transitions.time_fields.includes(field)) {
        const nondecreasing = (wirePolicy.snapshot_transitions as { nondecreasing_when_present?: Record<string, string> }).nondecreasing_when_present ?? {};
        const relation = Object.hasOwn(nondecreasing, field) && wireField(previous, nondecreasing[field]!) !== null ? 'lte' : 'eq';
        if (!wireTimeRelation({ start: '', end: '', relation }, left, right)) return false;
      } else if (field === wirePolicy.snapshot_transitions.unordered_grant_field) {
        const normalized = (value: unknown) => (value as GrantRevisionBinding[]).map(item => [item.grant_id, item.revision] as const).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
        if (wireStable(normalized(left)) !== wireStable(normalized(right))) return false;
      } else if (wireStable(left) !== wireStable(right)) return false;
    }
    if (wirePolicy.snapshot_transitions.terminal_states.includes(previous.state)) {
      if (!wireTimeRelation({ start: '', end: '', relation: 'eq' }, previous.terminal_at, next.terminal_at)) return false;
    }
    return true;
  } catch { return false; }
}

export function parseDeviceCapabilityReportJSON(wire: string | Uint8Array): DeviceCapabilityReport { return parseApplicationSessionJSON("DeviceCapabilityReport", wire) as DeviceCapabilityReport; }
export function parseDeviceCapabilityResourceJSON(wire: string | Uint8Array): DeviceCapabilityResource { return parseApplicationSessionJSON("DeviceCapabilityResource", wire) as DeviceCapabilityResource; }
export function parseCapabilityRequirementJSON(wire: string | Uint8Array): CapabilityRequirement { return parseApplicationSessionJSON("CapabilityRequirement", wire) as CapabilityRequirement; }
export function parseApplicationActionRequirementJSON(wire: string | Uint8Array): ApplicationActionRequirement { return parseApplicationSessionJSON("ApplicationActionRequirement", wire) as ApplicationActionRequirement; }
export function parseReplaceApplicationRequirementsRequestJSON(wire: string | Uint8Array): ReplaceApplicationRequirementsRequest { return parseApplicationSessionJSON("ReplaceApplicationRequirementsRequest", wire) as ReplaceApplicationRequirementsRequest; }
export function parseApplicationRequirementsResourceJSON(wire: string | Uint8Array): ApplicationRequirementsResource { return parseApplicationSessionJSON("ApplicationRequirementsResource", wire) as ApplicationRequirementsResource; }
export function parseCapabilityAssessmentEntryJSON(wire: string | Uint8Array): CapabilityAssessmentEntry { return parseApplicationSessionJSON("CapabilityAssessmentEntry", wire) as CapabilityAssessmentEntry; }
export function parseApplicationCompatibilityResourceJSON(wire: string | Uint8Array): ApplicationCompatibilityResource { return parseApplicationSessionJSON("ApplicationCompatibilityResource", wire) as ApplicationCompatibilityResource; }
export function parseGrantRevisionBindingJSON(wire: string | Uint8Array): GrantRevisionBinding { return parseApplicationSessionJSON("GrantRevisionBinding", wire) as GrantRevisionBinding; }
export function parseApplicationDeviceGrantTargetsJSON(wire: string | Uint8Array): ApplicationDeviceGrantTargets { return parseApplicationSessionJSON("ApplicationDeviceGrantTargets", wire) as ApplicationDeviceGrantTargets; }
export function parseCreateAppSessionRequestJSON(wire: string | Uint8Array): CreateAppSessionRequest { return parseApplicationSessionJSON("CreateAppSessionRequest", wire) as CreateAppSessionRequest; }
export function parseAppSessionResourceJSON(wire: string | Uint8Array): AppSessionResource { return parseApplicationSessionJSON("AppSessionResource", wire) as AppSessionResource; }
export function parseAppSessionAdmissionResourceJSON(wire: string | Uint8Array): AppSessionAdmissionResource { return parseApplicationSessionJSON("AppSessionAdmissionResource", wire) as AppSessionAdmissionResource; }
export function parseCloseAppSessionRequestJSON(wire: string | Uint8Array): CloseAppSessionRequest { return parseApplicationSessionJSON("CloseAppSessionRequest", wire) as CloseAppSessionRequest; }
export function parseRevokeAppSessionRequestJSON(wire: string | Uint8Array): RevokeAppSessionRequest { return parseApplicationSessionJSON("RevokeAppSessionRequest", wire) as RevokeAppSessionRequest; }
export function parseAppSessionActionAvailabilityJSON(wire: string | Uint8Array): AppSessionActionAvailability { return parseApplicationSessionJSON("AppSessionActionAvailability", wire) as AppSessionActionAvailability; }
export function parseAppSessionCapabilitiesResourceJSON(wire: string | Uint8Array): AppSessionCapabilitiesResource { return parseApplicationSessionJSON("AppSessionCapabilitiesResource", wire) as AppSessionCapabilitiesResource; }
export function parseDeviceCapabilityEnvelopeJSON(wire: string | Uint8Array): DeviceCapabilityEnvelope { return parseApplicationSessionJSON("DeviceCapabilityEnvelope", wire) as DeviceCapabilityEnvelope; }
export function parseApplicationRequirementsEnvelopeJSON(wire: string | Uint8Array): ApplicationRequirementsEnvelope { return parseApplicationSessionJSON("ApplicationRequirementsEnvelope", wire) as ApplicationRequirementsEnvelope; }
export function parseApplicationCompatibilityEnvelopeJSON(wire: string | Uint8Array): ApplicationCompatibilityEnvelope { return parseApplicationSessionJSON("ApplicationCompatibilityEnvelope", wire) as ApplicationCompatibilityEnvelope; }
export function parseAppSessionEnvelopeJSON(wire: string | Uint8Array): AppSessionEnvelope { return parseApplicationSessionJSON("AppSessionEnvelope", wire) as AppSessionEnvelope; }
export function parseAppSessionAdmissionEnvelopeJSON(wire: string | Uint8Array): AppSessionAdmissionEnvelope { return parseApplicationSessionJSON("AppSessionAdmissionEnvelope", wire) as AppSessionAdmissionEnvelope; }
export function parseAppSessionCapabilitiesEnvelopeJSON(wire: string | Uint8Array): AppSessionCapabilitiesEnvelope { return parseApplicationSessionJSON("AppSessionCapabilitiesEnvelope", wire) as AppSessionCapabilitiesEnvelope; }
export function parseGetApplicationRequirementsInputJSON(wire: string | Uint8Array): GetApplicationRequirementsInput { return parseApplicationSessionJSON("GetApplicationRequirementsInput", wire) as GetApplicationRequirementsInput; }
export function parseReplaceApplicationRequirementsInputJSON(wire: string | Uint8Array): ReplaceApplicationRequirementsInput { return parseApplicationSessionJSON("ReplaceApplicationRequirementsInput", wire) as ReplaceApplicationRequirementsInput; }
export function parseEvaluateApplicationCompatibilityInputJSON(wire: string | Uint8Array): EvaluateApplicationCompatibilityInput { return parseApplicationSessionJSON("EvaluateApplicationCompatibilityInput", wire) as EvaluateApplicationCompatibilityInput; }
export function parseAppSessionSelectorJSON(wire: string | Uint8Array): AppSessionSelector { return parseApplicationSessionJSON("AppSessionSelector", wire) as AppSessionSelector; }
export function parseAppSessionAuditReferenceJSON(wire: string | Uint8Array): AppSessionAuditReference { return parseApplicationSessionJSON("AppSessionAuditReference", wire) as AppSessionAuditReference; }
