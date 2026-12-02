import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import {
  CONTRACT_PROTOCOL_HEADER,
  CONTRACT_PROTOCOL_IDENTITIES,
  OneSayError,
  connectGuestAgentCall,
  grantVisitorContentConsent,
  withdrawVisitorContentConsent,
} from "../dist/index.js";
import { connectGuestAgentCallWithRuntime } from "../dist/rtc/guest-agent-call.js";

const JOIN_SECRET = "A".repeat(43);
const REJOIN_SECRET = "B".repeat(43);
const API_BASE_URL = "https://api.example.invalid/v1";
const RTC_WSS_URL = "wss://rtc.example.invalid";

function buildTestJwt(payload) {
  const encode = (obj) => Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.sig`;
}

const DENIED_JWT = buildTestJwt({
  sub: "0123456789abcdef0123456789abcdef",
  video: { roomJoin: true, room: `room_${"0".repeat(26)}`, canSubscribe: true },
  attributes: { "onesay.consent.content_delivery": "denied", "onesay.consent.epoch": "1" },
});

const GRANTED_JWT = buildTestJwt({
  sub: "0123456789abcdef0123456789abcdef",
  video: { roomJoin: true, room: `room_${"0".repeat(26)}`, canSubscribe: true },
  attributes: { "onesay.consent.content_delivery": "granted", "onesay.consent.epoch": "1" },
});

const FAKE_SDK = Object.freeze({
  RoomEvent: Object.freeze({
    Reconnecting: "reconnecting",
    Reconnected: "reconnected",
    Disconnected: "disconnected",
    TrackSubscribed: "trackSubscribed",
    TrackUnsubscribed: "trackUnsubscribed",
    TrackUnmuted: "trackUnmuted",
    ParticipantDisconnected: "participantDisconnected",
    ParticipantAttributesChanged: "participantAttributesChanged",
  }),
  DisconnectReason: Object.freeze({
    UNKNOWN_REASON: 0,
    CLIENT_INITIATED: 1,
    DUPLICATE_IDENTITY: 2,
    PARTICIPANT_REMOVED: 4,
    ROOM_DELETED: 5,
    JOIN_FAILURE: 7,
    SIGNAL_CLOSE: 9,
    ROOM_CLOSED: 10,
    USER_REJECTED: 12,
  }),
  ConnectionErrorReason: Object.freeze({
    NotAllowed: 0,
    LeaveRequest: 4,
  }),
});

function createFakeRoom() {
  const emitter = new EventEmitter();
  const remoteParticipants = new Map();
  const localPubs = new Map();
  let connected = false;
  const localParticipant = {
    identity: "0123456789abcdef0123456789abcdef",
    attributes: {},
    audioTrackPublications: localPubs,
    async setMicrophoneEnabled(enabled) {
      if (enabled) {
        const pub = { isMuted: false, async mute() { pub.isMuted = true; }, async unmute() { pub.isMuted = false; } };
        localPubs.set("local-mic", pub);
        return pub;
      }
      localPubs.clear();
      return undefined;
    },
  };
  const room = {
    canPlaybackAudio: true,
    localParticipant,
    remoteParticipants,
    on: (ev, fn) => { emitter.on(ev, fn); return room; },
    off: (ev, fn) => { emitter.off(ev, fn); return room; },
    emit: (ev, ...args) => emitter.emit(ev, ...args),
    async connect(_url, token) {
      const parts = String(token).split(".");
      if (parts.length === 3) {
        const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
        if (claims.attributes) localParticipant.attributes = { ...claims.attributes };
      }
      connected = true;
    },
    async disconnect() {
      if (connected) {
        connected = false;
        emitter.emit(FAKE_SDK.RoomEvent.Disconnected, FAKE_SDK.DisconnectReason.CLIENT_INITIATED);
      }
    },
    async startAudio() {
      room.canPlaybackAudio = true;
    },
    addRemoteAudio(identity, audio) {
      const participant = { identity, attributes: { "lk.agent.state": "speaking" }, audioTrackPublications: new Map() };
      const pub = { sid: "TR_A1", track: audio, audioTrack: audio };
      participant.audioTrackPublications.set(pub.sid, pub);
      remoteParticipants.set(identity, participant);
      emitter.emit(FAKE_SDK.RoomEvent.TrackSubscribed, audio, pub, participant);
    },
    simulateDisconnect(reason) {
      connected = false;
      localPubs.clear();
      emitter.emit(FAKE_SDK.RoomEvent.Disconnected, reason);
    },
  };
  return room;
}

function makeJoinPayload(overrides = {}) {
  return {
    data: {
      agent_call_link_id: `aclink_${"0".repeat(26)}`,
      connection_id: `conn_${"0".repeat(26)}`,
      room_id: `room_${"0".repeat(26)}`,
      participant_id: `part_${"0".repeat(26)}`,
      service_kind: "rtc",
      connection_generation: 1,
      state: "active",
      expires_at: new Date(Date.now() + 600_000).toISOString(),
      revoked_at: null,
      connection_material: {
        type: "livekit.v1",
        server_url: RTC_WSS_URL,
        access_token: DENIED_JWT,
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      },
      capabilities: { audio: true, data_packets: false, data_tracks: false, e2ee: false },
      rejoin_secret: REJOIN_SECRET,
      ...overrides,
    },
  };
}

function makeConsentPayload(state, epoch) {
  const now = new Date().toISOString();
  return {
    data: {
      visitor_content_consent_id: `vcons_${"0".repeat(26)}`,
      room_id: `room_${"0".repeat(26)}`,
      agent_call_link_id: `aclink_${"0".repeat(26)}`,
      purpose: "conversation.content_delivery",
      state,
      consent_epoch: epoch,
      notice_version: "2026-12-v1",
      granted_at: state === "granted" ? now : null,
      withdrawn_at: state === "withdrawn" ? now : null,
      updated_at: now,
    },
  };
}

test("guest call facade is exported from dist and connects in tokenSource and direct modes", async () => {
  assert.equal(typeof connectGuestAgentCall, "function");
  assert.equal(typeof grantVisitorContentConsent, "function");
  assert.equal(typeof withdrawVisitorContentConsent, "function");

  const room1 = createFakeRoom();
  const s1 = await connectGuestAgentCallWithRuntime(
    {
      tokenSource: async () => ({
        serverUrl: RTC_WSS_URL,
        participantToken: GRANTED_JWT,
        roomId: `room_${"0".repeat(26)}`,
      }),
    },
    async () => ({ room: room1, sdk: FAKE_SDK }),
  );
  assert.equal(s1.state, "connected");
  assert.deepEqual(s1.contentConsent, { state: "granted", epoch: 1 });

  const attached = [];
  const remoteAudio = {
    kind: "audio",
    attachedElements: attached,
    volumes: [],
    setVolume(v) { this.volumes.push(v); for (const el of attached) el.volume = v; },
    attach() {
      const el = { muted: false, volume: 1, srcObject: null, pause() {}, remove() {}, addEventListener() {}, removeEventListener() {} };
      attached.push(el);
      return el;
    },
    detach() {},
  };
  room1.addRemoteAudio("agent-1", remoteAudio);
  assert.equal(s1.agentState, "speaking");
  s1.setAgentAudioMuted(true);
  assert.equal(remoteAudio.volumes.at(-1), 0);
  assert.equal(attached[0].muted, true);
  await s1.close();
  assert.equal(s1.state, "disconnected");
});

test("direct guest call and visitor consent reject protocol 1-5 digests and accept protocol 6 digest", async () => {
  const requests = [];
  const fakeFetch = async (url, init) => {
    requests.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    if (url.endsWith("/agent-calls/join")) {
      return new Response(JSON.stringify(makeJoinPayload({ content_consent_state: "granted", content_consent_epoch: 1 })), { status: 201 });
    }
    if (url.endsWith("/agent-calls/visitor-consent/grant")) {
      return new Response(JSON.stringify(makeConsentPayload("granted", 2)), { status: 200 });
    }
    if (url.endsWith("/agent-calls/visitor-consent/withdraw")) {
      return new Response(JSON.stringify(makeConsentPayload("withdrawn", 3)), { status: 200 });
    }
    throw new Error(`unexpected URL ${url}`);
  };

  for (const [ver, digest] of Object.entries(CONTRACT_PROTOCOL_IDENTITIES)) {
    if (Number(ver) > 5) continue;
    await assert.rejects(
      () => grantVisitorContentConsent({
        baseUrl: API_BASE_URL,
        joinSecret: JOIN_SECRET,
        rejoinSecret: REJOIN_SECRET,
        protocolDigest: digest,
        fetch: fakeFetch,
      }),
      (err) => err instanceof OneSayError && err.code === "message_invalid",
    );
    await assert.rejects(
      () => withdrawVisitorContentConsent({
        baseUrl: API_BASE_URL,
        joinSecret: JOIN_SECRET,
        rejoinSecret: REJOIN_SECRET,
        protocolDigest: digest,
        fetch: fakeFetch,
      }),
      (err) => err instanceof OneSayError && err.code === "message_invalid",
    );
  }
  assert.equal(requests.length, 0);

  const p6Digest = CONTRACT_PROTOCOL_IDENTITIES[6];
  const room = createFakeRoom();
  const session = await connectGuestAgentCallWithRuntime(
    {
      baseUrl: API_BASE_URL,
      joinSecret: JOIN_SECRET,
      displayName: "Visitor",
      visitorContentConsent: { decision: "granted", noticeVersion: "2026-12-v1" },
      protocolDigest: p6Digest,
      fetch: fakeFetch,
    },
    async () => ({ room, sdk: FAKE_SDK }),
  );
  assert.equal(requests[0].headers[CONTRACT_PROTOCOL_HEADER], p6Digest);
  assert.equal("authorization" in requests[0].headers, false);
  assert.deepEqual(session.contentConsent, { state: "granted", epoch: 1 });

  const granted = await session.grantContentConsent({ noticeVersion: "2026-12-v1", idempotencyKey: "grant-0001" });
  assert.equal(granted.state, "granted");
  assert.equal(granted.consentEpoch, 2);
  assert.equal(requests[1].headers[CONTRACT_PROTOCOL_HEADER], p6Digest);

  const withdrawn = await session.withdrawContentConsent({ idempotencyKey: "withdraw-0001" });
  assert.equal(withdrawn.state, "withdrawn");
  assert.equal(withdrawn.consentEpoch, 3);
  assert.deepEqual(session.contentConsent, { state: "withdrawn", epoch: 3 });

  const reasons = [];
  const roomTerm = createFakeRoom();
  const sTerm = await connectGuestAgentCallWithRuntime(
    {
      tokenSource: async () => ({ serverUrl: RTC_WSS_URL, participantToken: DENIED_JWT }),
      onDisconnected: (reason) => reasons.push(reason),
    },
    async () => ({ room: roomTerm, sdk: FAKE_SDK }),
  );
  roomTerm.simulateDisconnect(FAKE_SDK.DisconnectReason.ROOM_DELETED);
  assert.equal(sTerm.state, "disconnected");
  assert.deepEqual(reasons, ["room_deleted"]);

  await session.close();
});
