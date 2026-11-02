# Examples

[English](README.md) | [简体中文](README.zh-CN.md)

Short TypeScript files that show one part of the SDK each. Importing one starts no media and makes no request. They import from `../src/index.js`, so read them inside this repository, and use the package's name in your own app.

| Example | Shows | Needs |
| --- | --- | --- |
| [`canonical-pcm.ts`](canonical-pcm.ts) | A browser token provider, and converting float samples to PCM16LE | Nothing |
| [`node-raw-pcm.ts`](node-raw-pcm.ts) | Wrapping raw PCM as a source, and the signal backlog's acknowledgements | Nothing |
| [`rtc-agents.ts`](rtc-agents.ts) | Creating an Agent, requesting its stop and reading back what the server observed | A client, and an authorized Room, AppSession and publications from your app |

[`rtc-browser/`](rtc-browser) is a whole page you can run, with its own README. It has not been run in a browser as published.

`rtc-agents.ts` neither grants nor confirms Consent, and uses separate keys for create and stop. An accepted stop is not reported as stopped.
