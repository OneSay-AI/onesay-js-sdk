# Quickstart: an AI Agent call in the browser

[English](QUICKSTART.md) | [简体中文](QUICKSTART.zh-CN.md)

This guide connects a browser to a room, publishes the microphone, starts an AI Agent and plays its voice.

**Where this stands.** This snippet shows the calls in order. It has not been run as written against the published package, so read it as the shape of a call, not as a tested sample.

## What you need

- A OneSay account and project with an Agent allowance, and the Control API and Realtime URLs OneSay gives you.
- The signed-in person's short-lived access token, which your sign-in flow obtains from OneSay's sign-in service, never an API key (see the [README](../README.md#quick-start)). A browser must never hold a platform secret. Signing in from your own page is not offered yet: ask OneSay about it with your account.
- A Room, an AppSession and a Source for the microphone, created through the Console or the API.

## 1. Create the client

```ts
import { OneSayClient, setCustomEndpoints } from "@onesay/sdk";

setCustomEndpoints({ controlApi: yourControlApiUrl, realtime: yourRealtimeUrl });

const client = new OneSayClient({
  environment: "custom",
  tokenProvider: async () => fetchTokenFromYourServer(),
});
```

Both URLs end in `/v1`, as OneSay gives them (see the [README](../README.md#quick-start)). The steps use top-level `await`, so they run in an ES module; the package also loads from CommonJS (`require("@onesay/sdk")`), where the same lines go inside an `async` function.

## 2. Join the room and publish the microphone

```ts
const session = await client.rtc.connect({
  roomId,
  appSessionId,
  idempotencyKey: connectionRequestKey,
  timeoutMs: 15000,
});

const microphone = await session.audio.publishMicrophone({ sourceId });
```

`publishMicrophone` first asks for current publication authority, and then uses the browser's microphone.

## 3. Start the Agent

```ts
const agent = await client.rtc.agents.create({
  roomId,
  appSessionId,
  mode: "realtime",
  publicationIds: [microphone.publication.publicationId],
  maxDurationSeconds: 120,
  idempotencyKey: agentCreateKey,
});
```

The server checks Grant, Consent, Source, model and budget on every operation. If it answers that Consent is required, complete the confirmation, then retry with the same key.

## 4. Play the Agent's voice

Read the Agent's output publication from its `playback`, and subscribe to it. `expectedPolicyVersion` is `0` before your first subscription, and after that the `policyVersion` the last call returned:

```ts
const current = await client.rtc.agents.get(roomId, agent.agentExecutionId);
const output = current.playback?.facts.outputPublicationId;

if (output) {
  await session.audio.setSubscriptions({
    publicationIds: [output],
    expectedPolicyVersion,
    idempotencyKey: subscriptionKey,
  });
}
```

Call `session.audio.enablePlayback()` directly from a user gesture when the browser requires it. `playback` can be null, and null means not known yet, so read again until it is there.

## 5. Stop and close

```ts
await client.rtc.agents.stop(roomId, agent.agentExecutionId, { idempotencyKey: agentStopKey });
await session.close();
```

During a call, read the Agent's state no more often than about every 10 seconds, or rely on the events: frequent reads have been seen to end calls. Use a different key for create and for stop. An accepted stop request does not mean the Agent has stopped: read `observedState` and `effectiveStoppedAt` from `agents.get`. A local `closed` does not mean the server has revoked the connection.

## If something goes wrong

| What you see | What it means |
| --- | --- |
| A Consent-required error | Complete the Consent confirmation, then retry |
| Retryable `client_network_unavailable`, with `resourceId` | The join was refused. Use a new key for a new connect, and revoke or let expire the previous admission |
| Retryable `resource_busy` from `publishMicrophone` | Another capture holds the microphone. The SDK never takes it over |

## Next

- [SDK reference](REFERENCE.md)
- [`examples/rtc-agents.ts`](../examples/rtc-agents.ts)
- [OneSay ESP32 SDK](https://github.com/OneSay-AI/onesay-esp32-sdk), to make a device the Agent's microphone and speaker. It is private too, with its own access
