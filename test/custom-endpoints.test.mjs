import assert from "node:assert/strict";
import test from "node:test";
import { OneSayClient, SDK_ENVIRONMENTS, setCustomEndpoints } from "../dist/index.js";

test("custom endpoints take https and wss only, and a client uses them", () => {
  assert.throws(() => setCustomEndpoints({ controlApi: "http://example.test/v1", realtime: "wss://example.test/v1" }), TypeError);
  assert.throws(() => setCustomEndpoints({ controlApi: "https://example.test/v1", realtime: "ws://example.test/v1" }), TypeError);
  assert.throws(() => setCustomEndpoints({ controlApi: "https://example.test/v1?x=1", realtime: "wss://example.test/v1" }), TypeError);
  setCustomEndpoints({ controlApi: "https://example.test/v1", realtime: "wss://example.test/v1" });
  assert.equal(SDK_ENVIRONMENTS.custom.controlApi, "https://example.test/v1");
  assert.ok(new OneSayClient({ environment: "custom", tokenProvider: async () => "t" }));
});
