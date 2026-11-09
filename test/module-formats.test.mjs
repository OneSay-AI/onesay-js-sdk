import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

// The package loads by its own name, as an app loads it: through require from CommonJS and through import from an ES module.
const require = createRequire(import.meta.url);

test("require and import load the package as one module", async () => {
  let required;
  try {
    required = require("@onesay/sdk");
  } catch (error) {
    // A top-level await anywhere in the build stops require(): CommonJS apps could not load the package.
    assert.fail(error?.code === "ERR_REQUIRE_ASYNC_MODULE" ? "ERR_REQUIRE_ASYNC_MODULE: the build has a top-level await, so require() cannot load it" : error);
  }
  const imported = await import("@onesay/sdk");
  assert.equal(typeof required.OneSayClient, "function");
  assert.equal(typeof required.setCustomEndpoints, "function");
  assert.equal(required.OneSayClient, imported.OneSayClient, "one module instance for require and import");
});
