<picture><source media="(prefers-color-scheme: dark) and (max-width: 600px)" srcset="assets/banner-dark-640.png"><source media="(prefers-color-scheme: light) and (max-width: 600px)" srcset="assets/banner-light-640.png"><source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark-1280.png"><img alt="OneSay JavaScript SDK: realtime voice for web and Node.js apps" src="assets/banner-light-1280.png" width="100%"></picture>

# OneSay JavaScript SDK

Add OneSay voice to your web or Node.js app: voice tasks, realtime RTC sessions and control of AI Agents, in TypeScript.

**Preview** · TypeScript · [English](README.md) | [简体中文](README.zh-CN.md)

> APIs may change while this SDK is in preview.

## Features

| Capability | What you get |
| --- | --- |
| Voice tasks | The Realtime WebSocket transport, with typed events and errors, acknowledgements, backlog and replay, and bounded reconnect |
| Audio | Send PCM16LE audio you have already captured; conversion utilities work on the sample buffers you supply |
| RTC sessions | Join a room with microphone admission at connect, publish a browser microphone directly under the join token's grants, receive audio via LiveKit's default subscription, mute or restrict peers locally, and close the session |
| RTC data, streams, RPC and data tracks | Send and receive Room packets, text and byte streams, peer RPC and named data tracks directly over the media connection under the join token's `canPublishData` grant with no extra server call |
| AI Agents | Create, read and stop an Agent in a room |
| Guest Agent calls | Connect a browser visitor with `connectGuestAgentCall` (via a backend `tokenSource` or a direct call link, with no login and no browser API key), mute Agent audio locally, reconnect automatically, and observe or update visitor content consent (`grantVisitorContentConsent`, `withdrawVisitorContentConsent`) |
| Control API | Environment selection, token-provider and server-credential authentication, contract protocol 5 default (`SPEC_SHA256`), opt-in contract protocol 6 declaration (`CONTRACT_PROTOCOL_IDENTITIES[6]`) covering Agent definitions, speech control, call-link applications, visitor content consent and webhook endpoints, and bounded requests |

## Requirements

- **Node.js 22.12 or later.** I test with Node.js 24. Task Voice and RTC use the global `WebSocket`, which Node.js 22 and later provide.
- **ES modules or CommonJS.** The package is built as an ES module and loads from both: `import` it from an ES module, or `require("@onesay/sdk")` from CommonJS (Node.js 22.12 and later load the ES module build through `require`). The quick start below uses top-level `await`, which needs an ES module (`"type": "module"` in your `package.json`, or a `.mjs` or `.mts` file); in a CommonJS file, put those lines inside an `async` function. TypeScript resolves the package's types with `moduleResolution` `nodenext`, `bundler` or `node10`. `require` of an ES module needs Node.js 20.19 or later, or 22.12 or later (I test with Node.js 24 only); in a CommonJS project, TypeScript's `--module nodenext` needs TypeScript 5.8 or later.
- **Browsers:** this package's own tests run in Node.js. `examples/rtc-browser` has not been run in a browser as published.
- **A OneSay account and project, and the Control API and Realtime URLs OneSay gives you.** Pass them to `setCustomEndpoints`, and use `environment: "custom"`. Production is not offered yet.

## Installation

**This repository is private.** OneSay gives you access, and `npm install` fetches it over HTTPS with your Git credentials, which must have that access (for example a GitHub personal access token in your Git credential helper).

```bash
npm install git+https://github.com/OneSay-AI/onesay-js-sdk.git#v0.3.0
```

npm's shorter `github:OneSay-AI/onesay-js-sdk` form fetches over SSH, so it needs an SSH key on your GitHub account.

The release carries its built files (`dist/`), so installing runs no build and no install script.

The package is not on npm.

## Quick start

Create a client with a function that returns a current token, then connect to a room you have already created.

```ts
import { OneSayClient, setCustomEndpoints } from "@onesay/sdk";

setCustomEndpoints({ controlApi: yourControlApiUrl, realtime: yourRealtimeUrl });

const client = new OneSayClient({
  environment: "custom",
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

Until you call `setCustomEndpoints`, `environment: "custom"` is refused with an error that names it.

Pass both URLs with their `/v1` path, as OneSay gives them: `https://<Control API host>/v1` and `wss://<Realtime host>/v1`, with no trailing slash. The SDK appends each request's path (for example `/rooms`) to the Control API URL, so a URL without `/v1` reaches no route.

`fetchTokenFromYourServer` is yours: browsers must never hold a platform secret. In a browser, `tokenProvider` returns the signed-in person's short-lived access token, which your sign-in flow obtains from OneSay's sign-in service (Authorization Code with PKCE, through the sign-in client of your environment). It is never an API key: `OneSayClient` refuses an `apiKey` option (`authentication_required`), and a `tokenProvider` that returns an API key fails with `token_invalid`. The SDK asks `tokenProvider` again for each Control API request, so return a current token; an expired one fails with `token_expired`. **Signing in from your own page is not offered yet:** today a person signs in through OneSay's Console, so code that needs such a token cannot yet run from your own page alone. Ask OneSay about it with your account. `close()` only disconnects: it sends no revoke request and asks for no confirmation, and its result's `state` is the last one read. To end the connection on the server yourself, call `client.rtc.revoke`; a `revoking` state does not yet mean the revocation has taken effect. An action that needs user consent answers with a Consent-required response: complete the confirmation, then retry.

For a call with an AI Agent from start to stop, read the [quickstart](docs/QUICKSTART.md).

## Examples

See [`examples`](examples):

| Example | Shows |
| --- | --- |
| [`examples/canonical-pcm.ts`](examples/canonical-pcm.ts) | Preparing PCM for sending |
| [`examples/node-raw-pcm.ts`](examples/node-raw-pcm.ts) | Sending raw PCM from Node.js |
| [`examples/rtc-agents.ts`](examples/rtc-agents.ts) | Creating and stopping an Agent |

## Documentation

- [Quickstart: an AI Agent call in the browser](docs/QUICKSTART.md)
- [SDK reference](docs/REFERENCE.md)
- [Changelog](CHANGELOG.md)

`SDK_PUBLIC_API_OPERATIONS` describes the Control API's request shapes. It is not a list of what this package wraps: the typed clients are those under Features, and any other operation has no typed client here.

## Security

Assume the SDK, its protocols and any connection material it handles are public and can be reproduced by untrusted clients. Checks in the SDK grant no authorization: OneSay's servers apply the same checks to every client, including clients that bypass this SDK.

Never embed platform or provider secrets in an application, and never log real credentials.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Contact

Questions about this SDK: `sdk@onesay.com`. Security reports: `security@onesay.com`, as [SECURITY.md](SECURITY.md) says.

## License

OneSay's own source is under the Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

This SDK uses third-party packages under their own licences, among them `livekit-client`. They are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
