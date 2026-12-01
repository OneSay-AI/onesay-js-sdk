// Unit contracts for JavaScript SDK microphone publication (publishLocalMicrophone)
// and out-of-band publication projection.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

const sdk=await import('../dist/index.js');
sdk.setCustomEndpoints({controlApi:'https://custom.invalid/v1',realtime:'wss://custom.invalid/v1'});
const pubMod = await import("../dist/rtc/publication.js");
const { createAudioSession, projectPublication } = pubMod;
const id = (p, last = "0") => `${p}_${"0".repeat(25)}${last}`;

test("retired publishMicrophone and validatePublicationAdmission are absent; projectPublication stays intact", () => {
  assert.equal("validatePublicationAdmission" in pubMod, false, "validatePublicationAdmission must be retired");
  const audio = createAudioSession({ room: { captureMicrophone: async () => { throw new Error("unused"); } }, closed: () => false });
  try {
    assert.equal("publishMicrophone" in audio.api, false, "retired publishMicrophone must not exist");
    assert.equal(typeof audio.api.publishLocalMicrophone, "function");
  } finally { audio.dispose(); }
  const now = new Date().toISOString();
  const projected = projectPublication({
    publication_id: id("pub"), signal_id: id("sig"), room_id: id("room"), participant_id: id("part"), source_id: id("src"),
    connection_id: id("conn"), connection_generation: 1, publication_generation: 2, profile: "audio.rtc.v1",
    media_direction: "input", desired_state: "ended", state: "ended", authority_expires_at: now,
    requested_end_at: now, started_at: now, ended_at: now,
  });
  assert.equal(Object.isFrozen(projected), true);
  assert.equal(projected.publicationId, id("pub"));
  assert.equal(projected.desiredState, "ended");
});

test("publishLocalMicrophone publishes, mutes, unmutes, and stops directly with zero Control calls", async () => {
  const calls = [];
  let beforePublishCalls = 0;
  const slots = new Set();
  const room = {
    async captureMicrophone(deviceId) {
      calls.push(["capture", deviceId]);
      return Object.freeze({
        stop() { calls.push(["stop"]); },
        async publish(name) { calls.push(["publish", name]); },
        async unpublish() { calls.push(["unpublish"]); },
        async mute() { calls.push(["mute"]); },
        async unmute() { calls.push(["unmute"]); },
      });
    },
  };
  const audio = createAudioSession({
    room, closed: () => false, publicationSlots: slots,
    beforePublish: async () => { beforePublishCalls += 1; },
  });
  try {
    const mic = await audio.api.publishLocalMicrophone({ deviceId: "mic-exact-1" });
    assert.equal(beforePublishCalls, 1, "E2EE beforePublish hook still runs before native publish");
    assert.equal(mic.state, "publishing");
    assert.equal(slots.size, 1);
    await mic.mute();
    assert.equal(mic.state, "muted");
    await mic.unmute();
    assert.equal(mic.state, "publishing");
    await mic.stop();
    assert.equal(mic.state, "stopped");
    assert.equal(slots.size, 0);
    assert.deepEqual(calls, [
      ["capture", "mic-exact-1"], ["publish", undefined], ["mute"], ["unmute"], ["stop"], ["unpublish"],
    ]);
  } finally { audio.dispose(); }
});

test("publishLocalMicrophone rejects invalid options, closed sessions, excess capacity, and classifies capture failures", async () => {
  const slots = new Set();
  const room = {
    async captureMicrophone() {
      return Object.freeze({ stop() {}, async publish() {}, async unpublish() {}, async mute() {}, async unmute() {} });
    },
  };
  const audio = createAudioSession({ room, closed: () => false, publicationSlots: slots });
  try {
    await assert.rejects(() => audio.api.publishLocalMicrophone({ sourceId: id("src") }), { code: "message_invalid" });
    await assert.rejects(() => audio.api.publishLocalMicrophone({ deviceId: "" }), { code: "message_invalid" });
    await assert.rejects(() => audio.api.publishLocalMicrophone({ deviceId: "x".repeat(513) }), { code: "message_invalid" });
    for (let i = 0; i < 8; i++) slots.add(`slot-${i}`);
    await assert.rejects(() => audio.api.publishLocalMicrophone(), { code: "quota_exceeded", retryable: false });
    slots.clear();
  } finally { audio.dispose(); }
  await assert.rejects(() => audio.api.publishLocalMicrophone(), { code: "message_invalid" });
  for (const [failure, code, retryable] of [
    ["PermissionDenied", "client_permission_denied", false],
    ["NotFound", "client_device_not_found", false],
    ["DeviceInUse", "resource_busy", true],
    ["Other", "client_audio_capture_failed", true],
  ]) {
    const failing = createAudioSession({
      room: { async captureMicrophone() { throw Object.freeze({ failure }); } },
      closed: () => false,
    });
    try {
      await assert.rejects(() => failing.api.publishLocalMicrophone(), (e) => e.code === code && e.retryable === retryable, failure);
    } finally { failing.dispose(); }
  }
});

test("client.rtc.endPublication forwards OneSay-Delegation-Id and idempotency-key headers", async () => {
  const seen = [];
  const now = new Date().toISOString();
  const roomId = id("room"), publicationId = id("pub"), delegationId = id("dlg");
  const client = new sdk.OneSayClient({
    environment:'custom',
    tokenProvider: async () => "synthetic-token",
    fetch: async (url, init) => {
      seen.push({ url: String(url), method: init.method, headers: init.headers });
      return new Response(JSON.stringify({
        data: {
          publication_id: publicationId, signal_id: id("sig"), room_id: roomId, participant_id: id("part"), source_id: id("src"),
          connection_id: id("conn"), connection_generation: 1, publication_generation: 1, profile: "audio.rtc.v1",
          media_direction: "input", desired_state: "ended", state: "ended", authority_expires_at: now,
          requested_end_at: now, started_at: now, ended_at: now,
        },
      }), { status: 200, headers: { "content-type": "application/json" } });
    },
  });
  const ended = await client.rtc.endPublication(roomId, publicationId, {
    delegationId,
    idempotencyKey: "delegated-end-pub-key",
  });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].method, "POST");
  assert.match(seen[0].url, new RegExp(`/rooms/${roomId}/rtc/publications/${publicationId}/end$`, "u"));
  assert.equal(seen[0].headers["OneSay-Delegation-Id"], delegationId);
  assert.equal(seen[0].headers["idempotency-key"], "delegated-end-pub-key");
  assert.equal(ended.publicationId, publicationId);
  assert.equal(ended.desiredState, "ended");
});
