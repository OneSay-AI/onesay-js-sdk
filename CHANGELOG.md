# Changelog

[English](CHANGELOG.md) | [简体中文](CHANGELOG.zh-CN.md)

## 0.1.11 (preview)

### Changed

- **A joined call no longer ends on a local timer.** The SDK keeps the call until you close it or LiveKit disconnects it (for example when the account's money runs out or access is revoked). The connection's `expiresAt` bounds the join only.
- **`session.refresh()` ends the session only when the connection is really gone.** That is when the read says the connection is revoking, revoked or closed, when the answer is not this connection, or when the answer says the connection or its access is gone. A network error, an invalid argument, a 5xx, 408 or 429 answer, a gateway's error page and any 401 about your own credential are thrown, and the call continues.
- A read whose answer is not this connection now fails with `message_invalid` of the new type `sdk.rtc_connection_mismatch`, so it can be told apart from other `sdk.rtc_invalid` errors.
- **A LiveKit reconnect no longer drops your selected subscriptions or your packet policy.** After a resume the session keeps them as they were; after a full reconnect, or when the sender republishes a selected track, the SDK selects it again with no new request. A reconnect still ends open frame readers, streams and RPC calls, and drops your stream and RPC handlers: register them again.
- The server still decides delivery. Today it admits a rebuilt or republished subscription only within about 60 seconds of the subscription request, so a full reconnect after that can leave a selected track silent until you request the subscriptions again.
- **Four operations are in the operation table as contract only.** `createRoomInvitation`, `revokeRoomInvitation`, `createRoomInvitationConnection` and `getRTCConnectionPresence` are in `SDK_PUBLIC_API_OPERATIONS` because the contract defines them, but OneSay's service does not provide them yet, so do not call them yet. The CHANGELOG says when the service provides them.
- **No contract change.** 0.1.11 follows the same contract revision as 0.1.10, 0.1.9 and 0.1.8, so they keep working with the current service. `livekit-client` is the version 0.1.10 shipped.
- An application that bundles the SDK from source now finds the end-to-end encryption worker: `src/rtc/livekit-e2ee-worker.mjs` loads LiveKit's own worker through `livekit-client/e2ee-worker`. The built package starts LiveKit's built worker as before.
- The browser example walks through creating the Room, the AppSession and their Consent before it connects.

### Known issues

- As in 0.1.10.

### Service change (no SDK change)

- **An Environment without the trial is refused with 403 `capability_not_enabled`, which is not retryable.** When the Environment does not have the trial switched on for an Action (no Consent setup), OneSay's service now answers `capability_not_enabled` instead of the retryable 503 `capability_authority_unavailable`, for example on `createConsentRequest` for `room.create`. The error's `details.required_setup` (`consent_cleanup_scope`, `consent_cleanup_service` or `consent_policy`) and `details.action_id` say what is missing; `OneSayError` keeps them in `details`. 0.1.9 and 0.1.10 already know the code as not retryable: show it as "not enabled yet" and contact OneSay to switch the trial on. A 503 `capability_authority_unavailable` now always means that the service is briefly busy.

## 0.1.10 (preview)

### Changed

- **Seven more operations of the public API are in the operation table.** `getCurrentUser`, `listProjects`, `listProjectEnvironments`, `listApplications`, `createSource`, `listSources` and `getUsageSummary` are served by OneSay's service, and the quick starts call some of them; 0.1.9 left them out of `SDK_PUBLIC_API_OPERATIONS`, so a request for one stopped with `message_invalid` before it was sent. Every operation the service serves is now in the table.
- **The browser connects sooner.** `connect` loads the realtime runtime (`livekit-client`) while the admission request is in flight, so the Room is created as soon as admission answers. The Room is still created only after admission, and nothing connects earlier.
- **No contract change.** 0.1.10 follows the same contract revision as 0.1.9 and 0.1.8, so both keep working with the current service. `livekit-client` is the version 0.1.9 shipped.
- The browser example takes the developer site's current colours and fonts.

### Known issues

- As in 0.1.9.

## 0.1.9 (preview)

### Changed

- **`require("@onesay/sdk")` works.** The package loads from CommonJS as well as from ES modules, with one module instance for both (`main`, `types` and `exports` with `import` and `require`, the shape `livekit-client` uses). `require()` of the package needs Node.js 20.19 or later, or 22.12 or later; the README says which TypeScript settings resolve its types.
- **The release carries its built files, so installing builds nothing.** The tag holds `dist/`. `npm install` from the tag runs no install script, downloads no compiler (`typescript`, `@types/node`) and shows no npm notice about install scripts. The build script is `npm run build:dist`; `npm test` still builds first.
- **No contract change.** 0.1.9 follows the same contract revision as 0.1.8, so 0.1.8 keeps working with the current service; update for the two changes above.
- The quick start says the custom URLs end in `/v1`; the browser example gains dark-mode colours. `livekit-client` is the version 0.1.8 shipped.

### Known issues

- As in 0.1.8.

## 0.1.8 (preview)

The version number follows the ESP32 SDK's.

### Changed

- **Update to this version.** It follows the current contract revision of OneSay's service. 0.1.8 and the service change together: the service before its update refuses 0.1.8's requests, and the updated service refuses 0.1.7's, both with 409 `capability_registry_mismatch`, which retrying does not fix. Update when OneSay updates the service, which comes right after this release.
- **The contract adds the standing Delegation and the device-initiated Agent call.** The generated operation table (`spec-meta.ts`, `sdk-contract.ts`) lists `createStandingDelegation`, `revokeStandingDelegation`, `startDeviceAgentCall` and `getDeviceAgentCall`, and `delegation.ts` has the standing Delegation's types and parsers (`CreateStandingDelegationRequest`, `StandingDelegationResource`, `StandingDelegationResponse`). The SDK has no client method for them: a Device starts its own call with the ESP32 SDK, and the person who owns the Device allows it, once, with `createStandingDelegation`; from then on each call is charged to their account by usage, until they revoke it.
- **A SignalStream's `profile` can also be `audio.rtc.v1` or `data.rtc.v1`**, the values the service already returns for RTC. `client.rtc` already uses both.
- Nothing else in the code changed: the generated contract files carry the new revision, and `livekit-client` is the version 0.1.7 shipped.

### Known issues

- As in 0.1.7.

## 0.1.7 (preview)

0.1.6 was not released for JavaScript; the version number follows the ESP32 SDK's.

### Changed

- **Update to this version: a device connection accepts LiveKit's default six-hour join token.** It follows the current contract revision of OneSay's service. `client.rtc` accepts RTC connection material up to the contract's limit (`RTC_CONNECTION_LIMITS.max_material_ttl_seconds`, now 21600 seconds) plus 5 seconds of clock skew, and never past the connection's own `expires_at`. 0.1.5 refuses material that lives longer than 60 seconds, so a client that connects as a device refuses the six-hour join token the service issues to devices. 0.1.7 and the service change together: the service before its update refuses 0.1.7's requests, and the updated service refuses 0.1.5's, both with 409 `capability_registry_mismatch`, which retrying does not fix. Update when OneSay updates the service, which comes right after this release. A user's join token still lives at most 60 seconds.
- Nothing else in the code changed: the generated contract files carry the new revision.

### Known issues

- As in 0.1.5.

## 0.1.5 (preview)

This is the first JavaScript release after 0.1.2: 0.1.3 and 0.1.4 were not released for JavaScript, and the version number follows the ESP32 SDK's. It carries the change prepared as 0.1.3 and one fix.

### Changed

- **Update to this version.** It follows the current contract revision of OneSay's service. A device's AppSession is no longer limited to 1,200 seconds, and its expiry can move later while it runs; 0.1.2 refuses such an AppSession when it reads one. Until you update, the current service also refuses requests that carry the package's `SPEC_SHA256` with 409 `capability_registry_mismatch`, which retrying does not fix.

### Fixed

- **An Agent whose expiry is later than the length you asked for is accepted.** `client.rtc.agents.create` accepted an Agent only when its `expires_at` was no later than its `created_at` plus the `max_duration_seconds` you asked for. It now accepts a later `expires_at` up to 1,200 seconds after `created_at`, as the service may give an Agent more time than asked. A reply past that limit is still refused.
- Nothing else in the code changed.

### Known issues

- **The Agent can leave in the middle of a call.** On the current service, renewing the Agent's authorization during a call occasionally fails (the service answers `unavailable`), and when the current authorization runs out the Agent is removed from the Room. End the call and start a new one. A service update that removes this in-call renewal is planned.
- **What you say to an Agent is transcribed, and the text appears in the Room.**
- Renewal errors and reading an Agent's state during a call are as in 0.1.1.

## 0.1.2 (preview)

### Changed

- **Update to this version.** It follows the current contract revision of OneSay's service; until you update, the current service refuses requests that carry the package's `SPEC_SHA256` with 409 `capability_registry_mismatch`, which retrying does not fix.
- The SDK's APIs and behaviour are unchanged from 0.1.1, and so are its known issues.

## 0.1.1 (preview)

### Changed

- **Update to this version.** It follows the current contract revision of OneSay's service.
- **Known issues** are updated to our tests on the current service.

### Added

- **`service_unavailable`:** the service can answer that it is briefly unavailable, and the client now knows this error code.

### Known issues

- **Renewal errors still occur.** A long call's authority is renewed while it runs. On the current service, renewal errors occurred in two of the seven calls above and none of them ended a call; on the previous service, late renewals ended four of seven long calls early. Handle a call that ends early, for example by offering to start a new one.
- **Reading an Agent's state during a call.** On the previous service, calls that read the Agent's state about every 0.65 seconds both ended early. On the current service, six calls that read it about every 10 seconds reached their planned end. During a call, read an Agent's state no more often than about every 10 seconds, or rely on the events.
- **Call length.** A call cannot outlast the device's current authorization, which lasts 900 seconds and is not yet renewed during a call. An Agent asked for longer than the time left is cut to it: in our tests, 840 seconds asked gave between 797 and 826.

## 0.1.0 (preview)

The first version. APIs may change during 0.x.

### Added

- **Voice tasks:** the Realtime WebSocket transport, with typed events and errors, acknowledgements, backlog and replay, and bounded reconnect.
- **Audio:** send PCM16LE audio you have already captured, with conversion utilities for the sample buffers you supply.
- **RTC sessions:** join a room, publish a microphone, receive audio, and refresh and close the session.
- **RTC RPC and data tracks** in a room: the code is here, and OneSay's server reports packets and data tracks as not offered today.
- **AI Agents:** create, read and stop an Agent in a room.
- **Control API:** environment selection, token-provider authentication and bounded requests.

### Known limits

- Use the URLs OneSay gives you: `setCustomEndpoints`, with `environment: "custom"`. Production is not offered yet.
- This package's own tests run on Node.js 24. It has not been run in a browser as published.
- The package is not on npm.
- **Calls can end early when a renewal is late.** A long call's authority is renewed while it runs; when a renewal is late, the call ends before its planned end. On the previous version of our service this happened in four of seven long calls, after 166 to 460 seconds, including calls that read the Agent's state only about every 10 seconds. The one long call on the current version did not end early, but one call does not show the issue is gone. Handle a call that ends early, for example by offering to start a new one.
- **Frequent reads during a call may end it early.** Reading an Agent's state many times a second during a call made early ends more likely in our tests: reading about every 0.65 seconds, neither of two calls reached its planned end; about every 10 seconds, one of three; with no reads, three of four, the fourth ending 7 seconds after the Agent started for a reason we have not found. These are small samples. During a call, avoid reading an Agent's state; rely on the events.
- **Call length.** A call cannot outlast the device's current authorization, which lasts 900 seconds, and it is not yet renewed during a call. An Agent asked for longer than the time left is cut to it: in our test, 840 seconds asked gave 826.
