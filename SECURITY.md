# Security

## Reporting a vulnerability

Report it privately to `security@onesay.com`. Please do not open a public issue.

Include the SDK version, the browser or runtime, the steps to reproduce, and the impact. Do not send credentials or access tokens. OneSay acknowledges receipt within 3 working days.

## Supported versions

During the preview, security fixes go to the latest published version only.

| Version | Security fixes |
| --- | --- |
| Latest published version | Yes |
| Earlier versions | No |

## What this SDK assumes

- **The client is public.** Anything in a browser or an app can be read and changed. Every authorization is checked on OneSay's servers, also for a client that bypasses this SDK.
- **No long-lived secret belongs in client code.** Issue short-lived credentials from your own backend.
- **Treat logs with care.** Do not log tokens, connection material or user content.

## Dependencies

This SDK's realtime path uses `livekit-client` and the packages listed in `THIRD_PARTY_NOTICES.md`. `package.json` names the exact version of `livekit-client`, and `package-lock.json` records the tree this package is tested with. An application that installs this package resolves its own tree. If you find a problem that you believe lies in a dependency, report it to OneSay as above; you may also report it to its maintainers.

## Your responsibilities

Your backend's credential issuing, your application's content security policy and your users' data are yours.
