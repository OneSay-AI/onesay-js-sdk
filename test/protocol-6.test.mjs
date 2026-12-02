import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import * as esmSdk from "@onesay/sdk";

const require = createRequire(import.meta.url);
const cjsSdk = require("@onesay/sdk");

const PROTOCOL_5_DIGEST = "b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7";
const PROTOCOL_6_DIGEST = "a4c96fea09f5a2f0b9dd7587208f2d85a7c51db65a6b53a283a3960d8460c24b";

const PROTOCOL_6_OPERATIONS = [
  "createAgentDefinition",
  "listAgentDefinitions",
  "getAgentDefinition",
  "updateAgentDefinition",
  "listAgentDefinitionVersions",
  "setAgentDefinitionBrainSecret",
  "clearAgentDefinitionBrainSecret",
  "archiveAgentDefinition",
  "sayAgentExecution",
  "registerAgentCallApplication",
  "revokeAgentCallApplication",
  "startAgentCall",
  "joinAgentCall",
  "grantVisitorContentConsent",
  "withdrawVisitorContentConsent",
  "grantAgentCallVisitorContentConsent",
  "withdrawAgentCallVisitorContentConsent",
  "createWebhookEndpoint",
  "listWebhookEndpoints",
  "getWebhookEndpoint",
  "updateWebhookEndpoint",
  "deleteWebhookEndpoint",
  "rotateWebhookEndpointSecret",
  "disableWebhookEndpoint",
  "enableWebhookEndpoint",
];

const PROTOCOL_6_GRANTS = [
  "agent.definition.read",
  "agent.definition.manage",
  "agent.control.say",
  "webhook.manage",
  "application.manage",
  "agent.call.start",
];

const PROTOCOL_6_ERRORS = [
  "agent_busy",
  "agent_execution_not_active",
  "agent_verbatim_speech_unsupported",
  "agent_output_disabled",
  "agent_control_timeout",
  "agent_control_unsupported",
];

test("ESM and CommonJS exports expose Protocol 6 identity, operations, grants, errors, and guest call facade", () => {
  assert.equal(cjsSdk.connectGuestAgentCall, esmSdk.connectGuestAgentCall);
  assert.equal(cjsSdk.grantVisitorContentConsent, esmSdk.grantVisitorContentConsent);
  assert.equal(cjsSdk.withdrawVisitorContentConsent, esmSdk.withdrawVisitorContentConsent);
  assert.equal(cjsSdk.CONTRACT_PROTOCOL_IDENTITIES, esmSdk.CONTRACT_PROTOCOL_IDENTITIES);

  assert.equal(esmSdk.SPEC_SHA256, PROTOCOL_5_DIGEST);
  assert.equal(esmSdk.CONTRACT_PROTOCOL_IDENTITIES[5], PROTOCOL_5_DIGEST);
  assert.equal(esmSdk.CONTRACT_PROTOCOL_IDENTITIES[6], PROTOCOL_6_DIGEST);
  assert.equal(esmSdk.contractProtocolIdentity(6), PROTOCOL_6_DIGEST);
  assert.deepEqual(
    esmSdk.resolveContractProtocolDeclaration({ contractProtocol: 6 }),
    { protocol: 6, registryDigest: PROTOCOL_6_DIGEST },
  );
  assert.deepEqual(
    esmSdk.resolveContractProtocolDeclaration({ registryDigest: PROTOCOL_6_DIGEST }),
    { protocol: 6, registryDigest: PROTOCOL_6_DIGEST },
  );
  assert.equal(esmSdk.resolveContractProtocolDeclaration(undefined), null);

  for (const op of PROTOCOL_6_OPERATIONS) {
    assert.ok(Object.hasOwn(esmSdk.SDK_PUBLIC_API_OPERATIONS, op), `SDK_PUBLIC_API_OPERATIONS missing ${op}`);
    assert.ok(esmSdk.CONTRACT_PROTOCOL_DECLARATION_OPERATIONS.has(op), `CONTRACT_PROTOCOL_DECLARATION_OPERATIONS missing ${op}`);
  }
  for (const grant of PROTOCOL_6_GRANTS) {
    assert.ok(esmSdk.GRANTS.includes(grant), `GRANTS missing ${grant}`);
  }
  for (const code of PROTOCOL_6_ERRORS) {
    assert.ok(esmSdk.ERROR_CODES.includes(code), `ERROR_CODES missing ${code}`);
  }
});

test("ServerControlClient attaches OneSay-Registry-Digest for Protocol 6 admitting ops and omits it by default or on non-admitting ops", async () => {
  esmSdk.setCustomEndpoints({
    controlApi: "https://api.example.invalid/v1",
    realtime: "wss://rtc.example.invalid/v1",
  });

  const captured = [];
  const fakeFetch = async (url, init) => {
    captured.push({ url, method: init.method, headers: init.headers, body: init.body });
    return new Response(JSON.stringify({ data: { ok: true } }), { status: 200 });
  };

  const p6Server = new esmSdk.ServerControlClient(
    { tokenProvider: async () => "test-server-bearer" },
    { contractProtocol: 6, fetch: fakeFetch },
  );

  await p6Server.request({
    operationId: "createAgentDefinition",
    environment: "custom",
    idempotencyKey: "k-create-adef-1",
    body: { environment_id: `penv_${"0".repeat(26)}`, name: "Demo Agent" },
  });
  assert.equal(captured[0].url, "https://api.example.invalid/v1/agent-definitions");
  assert.equal(captured[0].method, "POST");
  assert.equal(captured[0].headers[esmSdk.CONTRACT_PROTOCOL_HEADER], PROTOCOL_6_DIGEST);
  assert.equal(captured[0].headers["idempotency-key"], "k-create-adef-1");

  await p6Server.request({
    operationId: "clearAgentDefinitionBrainSecret",
    environment: "custom",
    path: { agent_definition_id: `adef_${"0".repeat(26)}` },
    idempotencyKey: "k-clear-secret-1",
  });
  assert.equal(captured[1].method, "DELETE");
  assert.equal(captured[1].body, undefined);
  assert.equal(captured[1].headers[esmSdk.CONTRACT_PROTOCOL_HEADER], PROTOCOL_6_DIGEST);

  await p6Server.request({
    operationId: "createWebhookEndpoint",
    environment: "custom",
    idempotencyKey: "k-create-whep-1",
    body: { environment_id: `penv_${"0".repeat(26)}`, url: "https://hooks.example.invalid/onesay", topics: ["call.completed"] },
  });
  assert.equal(captured[2].url, "https://api.example.invalid/v1/webhook-endpoints");
  assert.equal(captured[2].headers[esmSdk.CONTRACT_PROTOCOL_HEADER], PROTOCOL_6_DIGEST);

  // Non-admitting operation must never receive OneSay-Registry-Digest even on a Protocol 6 client.
  await p6Server.request({
    operationId: "getRTCConnection",
    environment: "custom",
    path: { connection_id: `conn_${"0".repeat(26)}` },
  });
  assert.equal(Object.hasOwn(captured[3].headers, esmSdk.CONTRACT_PROTOCOL_HEADER), false);

  // Default client omits OneSay-Registry-Digest (Protocol 5 default).
  const p5Server = new esmSdk.ServerControlClient(
    { tokenProvider: async () => "test-server-bearer" },
    { fetch: fakeFetch },
  );
  await p5Server.request({
    operationId: "startAgentCall",
    environment: "custom",
    idempotencyKey: "k-start-call-1",
    body: { environment_id: `penv_${"0".repeat(26)}`, agent_profile: "voice.realtime.v1" },
  });
  assert.equal(Object.hasOwn(captured[4].headers, esmSdk.CONTRACT_PROTOCOL_HEADER), false);
});
