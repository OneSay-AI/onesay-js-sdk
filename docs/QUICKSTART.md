# Quickstart: AI Agent call in the browser

[English](QUICKSTART.md) | [简体中文](QUICKSTART.zh-CN.md)

Connect a browser to a OneSay Room, publish the microphone, start an AI Agent, and play its voice — or connect browser visitors directly with `connectGuestAgentCall`.

## Prerequisites

- A OneSay account and project with an Agent allowance. The client targets OneSay Production by default with no URL configuration; for another regional node, configure custom URLs via `setCustomEndpoints`.
- For authenticated calls (`OneSayClient`): a short-lived user access token returned by your token provider (never an API key or platform secret in browser code), plus a Room, AppSession (Contract Protocol 5 default `SPEC_SHA256`), and microphone Source.

## 1. Create the client

```ts
import { OneSayClient } from "@onesay/sdk";

const client = new OneSayClient({
  tokenProvider: async () => fetchTokenFromYourServer(),
});
```

The client uses OneSay Production, so it needs no URL (see the [README](../README.md#quick-start)). These snippets use top-level `await` (ES module); in CommonJS (`require("@onesay/sdk")`), wrap them inside an `async` function.

## 2. Join the room and publish the microphone

```ts
const session = await client.rtc.connect({
  roomId,
  appSessionId,
  microphoneSourceId: sourceId,
  idempotencyKey: connectionRequestKey,
  timeoutMs: 15000,
});

const microphone = await session.audio.publishLocalMicrophone();
```

Passing `microphoneSourceId` admits microphone publishing during connection setup and returns the publication ID on `session.microphonePublicationId`. If `connect` returns a Consent-required error for `rtc.connection.create`, confirm it with `createProtocolConsentRequest` and `decideProtocolConsentRequest`, then retry with the same `idempotencyKey`. `publishLocalMicrophone()` captures and publishes the browser microphone directly with no extra server call.

## 3. Start the Agent

```ts
if (!session.microphonePublicationId) {
  throw new Error("Connection admission did not return a microphonePublicationId.");
}

const agent = await client.rtc.agents.create({
  roomId,
  appSessionId,
  mode: "realtime",
  publicationIds: [session.microphonePublicationId],
  maxDurationSeconds: 120,
  idempotencyKey: agentCreateKey,
});
```

OneSay verifies Grant, Consent, Source, model, and budget on every operation. If Consent is required, confirm and retry with the same `idempotencyKey`.

## 4. Play the Agent's voice

Enable playback directly from a user gesture when required by browser autoplay policies:

```ts
await session.audio.enablePlayback();
```

LiveKit delivers the Agent's audio automatically under the join token's default subscription and the SDK plays it without a separate subscription request. Poll `client.rtc.agents.get` at most once every 2 seconds if you inspect Agent state.

## 5. Stop and close

```ts
await microphone.stop();
await client.rtc.agents.stop(roomId, agent.agentExecutionId, { idempotencyKey: agentStopKey });
await session.close();
```

Use distinct idempotency keys for `create` and `stop`. Control API requests share a per-user rate limit (`429 rate_limited` is retryable after a short backoff). Check `observedState` and `effectiveStoppedAt` via `agents.get` to confirm stop completion. `session.close()` disconnects locally; call `client.rtc.revoke` to revoke the connection on the server.

## Browser guest calls (no user login)

For public web visitors without OneSay accounts, mint a short-lived guest call token on your backend and connect via `connectGuestAgentCall`:

```ts
import { connectGuestAgentCall } from "@onesay/sdk";

const call = await connectGuestAgentCall({
  tokenSource: async () => {
    const res = await fetch("/api/onesay/guest-token", { method: "POST" });
    return res.json();
  },
  publishMicrophone: true,
});

await call.enableAudioPlayback();
// Control audio locally with call.setAgentAudioMuted(true) or call.setMicrophoneMuted(true)
await call.close();
```

## Troubleshooting

| Error / symptom | Meaning and action |
| --- | --- |
| Consent-required error | Complete Consent confirmation and retry with the same `idempotencyKey` |
| `grant_missing` (403) or `room_closed` (409) from `connect` | Join refused or Room closed — obtain fresh authorization instead of retrying |
| Retryable `client_network_unavailable` from `connect` with `resourceId` | Network unreachable — reconnect with a new `idempotencyKey` and revoke or let expire the earlier admission |
| `client_permission_denied` or `client_device_not_found` from `publishLocalMicrophone` | Browser microphone permission denied or no microphone present — do not retry until resolved by the user |
| Retryable `resource_busy` from `publishLocalMicrophone` | Another capture owns the microphone |
| Retryable `client_audio_capture_failed` from `publishLocalMicrophone` | Capture failed for another reason (for example a requested `deviceId` was disconnected) |

## Next

- [SDK reference](REFERENCE.md)
- [OneSay JavaScript SDK documentation](https://developers.onesay.com/docs/reference/javascript-sdk/)
- [`examples/rtc-agents.ts`](../examples/rtc-agents.ts)
- [OneSay ESP32 SDK](https://github.com/OneSay-AI/onesay-esp32-sdk)
