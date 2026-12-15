# Quickstart: AI Agent call in the browser

[English](QUICKSTART.md) | [简体中文](QUICKSTART.zh-CN.md)

Admit a browser's connection to a OneSay Room, start an AI Agent, join and publish the microphone, and play the Agent's voice — or connect browser visitors directly with `connectGuestAgentCall`.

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

## 2. Admit the connection and the microphone

```ts
const prepared = await client.rtc.prepare({
  roomId,
  appSessionId,
  microphoneSourceId: sourceId,
  idempotencyKey: connectionRequestKey,
  timeoutMs: 15000,
});
```

`client.rtc.prepare` takes the same options as `client.rtc.connect` and stops after the connection's admission, before the join. Passing `microphoneSourceId` admits microphone publishing during that admission and returns the publication ID on `prepared.microphonePublicationId`. If `prepare` returns a Consent-required error for `rtc.connection.create`, confirm it with `createProtocolConsentRequest` and `decideProtocolConsentRequest`, then retry with the same `idempotencyKey`. For a call without an Agent, `client.rtc.connect` admits and joins in one call.

## 3. Start the Agent

```ts
if (prepared.microphonePublicationId === null) {
  prepared.discard(); // nothing to start the Agent on: drop the admission without joining
  throw new Error("Connection admission did not return a microphonePublicationId.");
}

const agent = await client.rtc.agents.create({
  roomId,
  appSessionId,
  mode: "realtime",
  publicationIds: [prepared.microphonePublicationId],
  idempotencyKey: agentCreateKey,
});
```

OneSay verifies Grant, Consent, Source, model, and budget on every operation. If Consent is required, confirm and retry with the same `idempotencyKey`. The Agent is started before the join, so nothing waits on OneSay once the call runs.

## 4. Join the room and publish the microphone

```ts
const session = await prepared.join();
const microphone = await session.audio.publishLocalMicrophone();
```

`join()` joins the Room through LiveKit and returns the session `client.rtc.connect` would have returned, with the same `session.microphonePublicationId`. Join soon after the admission: the join token's own lifetime bounds the join, and a later `join()` fails with `grant_missing` (403, not retryable); then stop the Agent and call `client.rtc.prepare` again with a new `idempotencyKey`. `publishLocalMicrophone()` captures and publishes the browser microphone directly with no extra server call.

## 5. Play the Agent's voice

Enable playback directly from a user gesture when required by browser autoplay policies:

```ts
await session.audio.enablePlayback();
```

LiveKit delivers the Agent's audio automatically under the join token's default subscription and the SDK plays it without a separate subscription request. Follow the Agent with `session.audio.onAgentStatesChanged`; read it with `client.rtc.agents.get` once after the call instead of polling during it.

## 6. Stop and close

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
