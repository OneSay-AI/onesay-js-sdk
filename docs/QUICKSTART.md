# Quickstart: an AI Agent call in the browser

[English](QUICKSTART.md) | [简体中文](QUICKSTART.zh-CN.md)

This guide connects a browser to a room, publishes the microphone, starts an AI Agent and plays its voice.

**Where this stands.** This snippet shows the calls in order. It has not been run as written in a browser with this release, so read it as the shape of a call, not as a tested sample.

## What you need

- A OneSay account and project with an Agent allowance, and the Control API and Realtime URLs OneSay gives you.
- The signed-in person's short-lived access token, which your sign-in flow obtains from OneSay's sign-in service, never an API key (see the [README](../README.md#quick-start)). A browser must never hold a platform secret. Signing in from your own page is not offered yet: ask OneSay about it with your account.
- A Room, an AppSession (created with `registry_digest: contractProtocolIdentity(2)` for protocol 2 microphone admission at connect) and a Source for the microphone, created through the Console or the API.

## 1. Create the client

```ts
import { OneSayClient, setCustomEndpoints } from "@onesay/sdk";

setCustomEndpoints({ controlApi: yourControlApiUrl, realtime: yourRealtimeUrl });

const client = new OneSayClient({
  environment: "custom",
  contractProtocol: 2,
  tokenProvider: async () => fetchTokenFromYourServer(),
});
```

Both URLs end in `/v1`, as OneSay gives them (see the [README](../README.md#quick-start)). The steps use top-level `await`, so they run in an ES module; the package also loads from CommonJS (`require("@onesay/sdk")`), where the same lines go inside an `async` function.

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

With `contractProtocol: 2` and `microphoneSourceId`, connection admission covers the microphone at join and returns its ID on `session.microphonePublicationId`. If `connect` answers that Consent is required for protocol 2 `rtc.connection.create` with `microphone_source_id`, confirm it using `createProtocolConsentRequest` and `decideProtocolConsentRequest` with `contractProtocol: 2`, then retry with the same key. `publishLocalMicrophone()` then captures and publishes the browser microphone directly with no extra server call. (For protocol 1 AppSessions, omit `contractProtocol` and `microphoneSourceId` and use deprecated `session.audio.publishMicrophone({ sourceId })`.)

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

The server checks Grant, Consent, Source, model and budget on every operation. If it answers that Consent is required, complete the confirmation, then retry with the same key.

## 4. Play the Agent's voice

Turn on the sound, directly from a user gesture when the browser requires it:

```ts
await session.audio.enablePlayback();
```

With `session.capabilities.autoSubscribe` `true`, LiveKit delivers the Agent's voice to your connection and the SDK plays it: you do not wait for the Agent or select its voice. If `autoSubscribe` is `false`, the page does not hear the Agent: today `setSubscriptions` is refused for an Agent started in the Room. Read the Agent with `client.rtc.agents.get`, at most once every 2 seconds.

## 5. Stop and close

```ts
await microphone.stop();
await client.rtc.agents.stop(roomId, agent.agentExecutionId, { idempotencyKey: agentStopKey });
await session.close();
```

Every Control API request, reads of the Agent included, counts toward one request limit per user that all requests share; a request over it is refused with `429 rate_limited` and can be retried a little later. The limit is set per environment. Use a different key for create and for stop. An accepted stop request does not mean the Agent has stopped: read `observedState` and `effectiveStoppedAt` from `agents.get`. `close()` only disconnects you: a local `closed` does not mean the server has revoked the connection.

## If something goes wrong

| What you see | What it means |
| --- | --- |
| A Consent-required error | Complete the Consent confirmation, then retry |
| `grant_missing` (403) or `room_closed` (409) from `connect` | The server refused the join, or the Room no longer exists. Do not retry: ask for authorization again first |
| Retryable `client_network_unavailable` from `connect`, with `resourceId` | The network or the server could not be reached. Use a new key for a new connect, and revoke or let expire the previous admission |
| `client_permission_denied` or `client_device_not_found` from `publishLocalMicrophone` | The microphone was refused, or there is none. Do not retry before the person has changed that |
| Retryable `resource_busy` from `publishLocalMicrophone` | Another capture holds the microphone. The SDK never takes it over |
| Retryable `client_audio_capture_failed` from `publishLocalMicrophone` | The capture could not start for another reason, for example the microphone named by `deviceId` is gone |

## Next

- [SDK reference](REFERENCE.md)
- [`examples/rtc-agents.ts`](../examples/rtc-agents.ts)
- [OneSay ESP32 SDK](https://github.com/OneSay-AI/onesay-esp32-sdk), to make a device the Agent's microphone and speaker. It is private too, with its own access
