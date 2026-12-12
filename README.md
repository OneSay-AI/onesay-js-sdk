<picture><source media="(prefers-color-scheme: dark) and (max-width: 600px)" srcset="assets/banner-dark-640.png"><source media="(prefers-color-scheme: light) and (max-width: 600px)" srcset="assets/banner-light-640.png"><source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark-1280.png"><img alt="OneSay JavaScript SDK: realtime voice for web and Node.js apps" src="assets/banner-light-1280.png" width="100%"></picture>

# OneSay JavaScript SDK

Add OneSay voice to web and Node.js applications: realtime RTC sessions, guest AI Agent calls, voice tasks, and Control API clients in TypeScript.

**Preview** · TypeScript · Contract Protocol 5 (opt-in 6–8) · [English](README.md) | [简体中文](README.zh-CN.md)

> APIs may change while this SDK is in preview.

## Features

| Capability | Summary |
| --- | --- |
| Guest Agent calls | Connect browser visitors via `connectGuestAgentCall` (backend `tokenSource` or direct call link, with no login and no browser API key), control local Agent audio mute, reconnect automatically, and observe or update visitor content consent (`grantVisitorContentConsent`, `withdrawVisitorContentConsent`) |
| LiveKit `TokenSource` bridge | Create a pre-join `OneSayTokenSource` via `createOneSayTokenSource` (guest, authenticated with HTTP 202 retry, or device modes) for direct composition with upstream LiveKit `TokenSource` consumers such as `@onesay/react-native` |
| RTC sessions | Join Rooms with microphone admission at connect, publish browser microphones directly under join token grants, receive audio via default subscription, mute or restrict peers locally, and close cleanly |
| RTC data, streams, RPC & data tracks | Send and receive Room packets, text/byte streams, peer RPC, and named data tracks directly over the media connection under the join token's `canPublishData` grant |
| AI Agents | Create, inspect, and stop AI Agents in a Room |
| Voice tasks | Realtime WebSocket transport with typed events and errors, acknowledgements, replay backlog, and bounded reconnect |
| Audio utilities | Send captured PCM16LE audio and convert sample buffers |
| Control API | Token-provider and server-credential clients defaulting to Contract Protocol 5 (`SPEC_SHA256`), with opt-in Contract Protocols 6–8 (`CONTRACT_PROTOCOL_IDENTITIES[6]`–`[8]`) for Agent definitions, profiles, speech control, call-link applications, visitor content consent, hardware pairing, and webhooks |

## Requirements

- **Node.js 22.12 or later.** Tested on Node.js 24. Voice tasks and RTC use the global `WebSocket` API.
- **ES modules or CommonJS.** Built as an ES module and loadable via `import` or `require("@onesay/sdk")`. The quick start uses top-level `await`, which requires an ES module (`"type": "module"` in `package.json`, or `.mjs`/`.mts`); in CommonJS, place those lines inside an `async` function. TypeScript types resolve under `moduleResolution` `nodenext` (TypeScript 5.8 or later for CommonJS), `bundler`, or `node10`.
- **OneSay account and project.** The client targets OneSay Production (`primary` region) by default with no URL required. Pass `region: "cell2"` (from `SDK_REGIONS`) to use `https://api.onesay.cloud/v1` and `wss://realtime.onesay.cloud/v1`. To target custom `/v1` URLs instead, call `setCustomEndpoints` and pass `environment: "custom"` (without `region`).

## Installation

Install directly from GitHub over HTTPS:

```bash
npm install git+https://github.com/OneSay-AI/onesay-js-sdk.git#v0.4.0
```

Using `git+https://` avoids requiring a GitHub SSH key (npm's shorter `github:` syntax fetches over SSH).

The release carries its built files (`dist/`), so installing runs no build and no install script.

The package is not published on npm.

## Quick start

### Browser guest AI Agent call

Connect a browser visitor without user login or browser-side API keys (recommended: mint short-lived tokens from your backend):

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

// ...

await call.close();
```

### Authenticated RTC session (`OneSayClient`)

Create a client with a token provider and connect to an authorized Room:

```ts
import { OneSayClient } from "@onesay/sdk";

const client = new OneSayClient({
  tokenProvider: async () => fetchTokenFromYourServer(),
});

const session = await client.rtc.connect({
  roomId,
  appSessionId,
  idempotencyKey: connectionRequestKey,
  timeoutMs: 15000,
});

// ...

await session.close();
```

Key notes:

- **Default environment and optional region:** Omitting `environment` targets OneSay Production automatically; omitting `region` selects `primary`. Pass `region: "cell2"` to connect to the `api.onesay.cloud` / `realtime.onesay.cloud` endpoints from `SDK_REGIONS`. Invalid or conflicting `region` options fail closed with `message_invalid`.
- **Short-lived tokens only:** Browsers must never hold platform secrets or API keys. `OneSayClient` invokes `tokenProvider` on every Control API request (`apiKey` is rejected with `authentication_required`, API keys returned by `tokenProvider` fail with `token_invalid`, and expired tokens fail with `token_expired`).
- **Consent confirmations:** Operations requiring user consent return a Consent-required error; complete confirmation and retry with the same `idempotencyKey`.
- **Disconnect vs. revoke:** `session.close()` disconnects locally without revoking server-side admission. Call `client.rtc.revoke` to revoke a connection on the server.

For a full walkthrough, see the [Quickstart](docs/QUICKSTART.md).

## Examples

See [`examples`](examples):

| Example | Shows |
| --- | --- |
| [`examples/canonical-pcm.ts`](examples/canonical-pcm.ts) | Preparing PCM16LE audio for sending |
| [`examples/node-raw-pcm.ts`](examples/node-raw-pcm.ts) | Streaming raw PCM from Node.js |
| [`examples/rtc-agents.ts`](examples/rtc-agents.ts) | Creating, inspecting, and stopping an AI Agent |

## Documentation

- [Quickstart: AI Agent call in the browser](docs/QUICKSTART.md)
- [SDK reference](docs/REFERENCE.md)
- [OneSay Developer Portal & API Reference](https://developers.onesay.com)
- [Changelog](CHANGELOG.md)

`SDK_PUBLIC_API_OPERATIONS` describes Control API request shapes; high-level typed clients are listed under [Features](#features).

## Security

Assume the SDK, its protocols, and any connection material it handles are public and reproducible by untrusted clients. Client-side checks grant no authority; OneSay enforces all authorization, consent, delegation, and quota checks on the server.

Never embed platform or provider secrets in an application, and never log real credentials.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Contact

- SDK questions: `sdk@onesay.com`
- Security reports: `security@onesay.com` (see [SECURITY.md](SECURITY.md))

## License

OneSay's own source code is licensed under the Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

Third-party packages retain their own licenses (including `livekit-client`) and are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
