# Examples

[English](README.md) | [简体中文](README.zh-CN.md)

Short TypeScript examples illustrating individual parts of the SDK. Importing them starts no media and sends no network requests. Inside this repository they import from `../src/index.js`; in your own app, import from `@onesay/sdk`.

| Example | Shows | Requirements |
| --- | --- | --- |
| [`canonical-pcm.ts`](canonical-pcm.ts) | Browser token provider and converting float samples to PCM16LE | None |
| [`node-raw-pcm.ts`](node-raw-pcm.ts) | Wrapping raw PCM as an audio source and tracking signal backlog acknowledgements | None |
| [`rtc-agents.ts`](rtc-agents.ts) | Creating an Agent, requesting stop, and reading back observed state | An authenticated client plus an authorized Room, AppSession, and publications |

[`rtc-browser/`](rtc-browser) is a standalone browser page with its own README.

`rtc-agents.ts` neither grants nor confirms Consent, uses separate idempotency keys for create and stop, and treats an accepted stop request as pending until `observedState` confirms stop.
