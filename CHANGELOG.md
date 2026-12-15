# Changelog

[English](CHANGELOG.md) | [简体中文](CHANGELOG.zh-CN.md)

## 0.5.0 (preview)

### Added

- **Published `sandbox_not_configured` error code.** Added `sandbox_not_configured` (HTTP 503, non-retryable, `resource`) to `ERROR_CODES` for environments without a configured Agent sandbox runtime. Default Contract Protocol 5 (`SPEC_SHA256`) and served Contract Protocols 5–8 remain unchanged.

### Fixed

- **Generated Consent helpers accept and honor `region`.** `createConsentRequest`, `getConsentRequest`, and `decideConsentRequest` now accept an optional `region` in `ConsentClientContext` (matching `createProtocolConsentRequest`, `getProtocolConsentRequest`, and `decideProtocolConsentRequest`) and route Consent requests to that region's Control API endpoint, refusing undeclared or conflicting regions before any Control request is sent.
- **Quickstart and reference alignment.** `docs/QUICKSTART.md` and `docs/QUICKSTART.zh-CN.md` now follow the pre-join `client.rtc.prepare()` + `prepared.join()` order (handling late joins as `grant_missing`), subscribe to `session.audio.onAgentStatesChanged` instead of polling `client.rtc.agents.get` every 2 seconds, and omit `maxDurationSeconds` from samples; `docs/REFERENCE.md` adds a strict-null-safe check on `prepared.microphonePublicationId` before starting the Agent.

### Known issues

- A `mute()` or `unmute()` that fails ends the microphone's publication: publish it again.

## 0.4.0 (preview)

### Added

- **Optional Production region selection (`SDK_REGIONS`).** Exported `SDK_REGIONS`, `SdkRegion`, `SdkRegionFor`, `SdkRegionEndpoints`, `isDeclaredSdkRegion`, `isKnownSdkRegion`, `resolveSdkRegion`, `resolveSdkRegionEndpoints`, and `defaultAllowedRealtimeOrigins`. Pass `region: "primary"` (default, `https://api.onesay.com/v1` and `wss://realtime.onesay.com/v1`) or `region: "cell2"` (`https://api.onesay.cloud/v1` and `wss://realtime.onesay.cloud/v1`) across `OneSayClient`, `BrowserControlClient`, `ServerControlClient`, `TaskClient`, `RealtimeClient`, `buildRealtimeConnectPlan`, Control request plans, Device exchanges, Consent helpers, and authenticated `createOneSayTokenSource`. Invalid regions or conflicting `region` + `environment: "custom"` / explicit URL combinations fail closed with `message_invalid`.
- **Opt-in Contract Protocol 7 and 8 identities.** Added `CONTRACT_PROTOCOL_IDENTITIES[7]` (`24a36dbdc049996010ac0bfe5a209967d9f23dc7f7915a7f979363eb9f1fedd5`) and `CONTRACT_PROTOCOL_IDENTITIES[8]` (`4f49b0e27f0fd7c3e158ea8b64a6b3225de862aed4745483342ffbc789b60227`), added `getRTCMediaKeys` to `CONTRACT_PROTOCOL_DECLARATION_OPERATIONS`, and updated `GRANTS` and `ERROR_CODES` with published Agent Profile entries (`agent.profile.read`, `agent.profile.update`, `agent_profile_version_stale`, `agent_profile_invalid`, `agent_profile_binding_requires_republish`). Contract Protocol 5 (`SPEC_SHA256`) remains the default for backwards compatibility.
- **Pre-join RTC preparation split (`client.rtc.prepare()`).** Exported `RTCPreparedConnection` and `client.rtc.prepare()` so callers can complete server admission and obtain connection material before invoking `join()` (or cancel cleanly with `discard()`).
- **`agent` option of the authenticated token source.** `createOneSayTokenSource({ mode: "authenticated", ... })` takes `agent: { mode: "realtime" }` to ask OneSay to start the Room's realtime Agent together with the connection, as the Android, C++ and Flutter token sources already do. It needs `microphoneSourceId` and a request the user makes directly: with `delegationId`, or in any other shape, it is refused before any network call. The type `OneSayRTCConnectionAgentOptions` is exported.
- **Join-issued E2EE keys with server-pushed reliable rotation.** E2EE sessions now receive initial key material at join and apply server-pushed reliable rotations over LiveKit `DataReceived` (`onesay.e2ee.rotate`), installing receiver keys before sender keys with coalesced rotation and bounded self-heal backoff while retiring the legacy 15-second media-key polling loop and client-clock expiry checks.

### Changed

- **Device mode defaults to the Agent profile `call`.** `createOneSayTokenSource({ mode: "device" })` now sends `agentProfile` `call` when you omit it: the Environment's realtime AI Agent and the one Agent profile OneSay offers. The earlier default, `voice.realtime.v1`, is not an Agent profile, so no Agent joined those calls. The service refuses any other profile with 404 `resource_not_found` (`details.resource` is `agent_profile`) before it creates anything.
- **`client.rtc.agents.create()` no longer requires `maxDurationSeconds`.** Calls end on hang-up, explicit stop, or balance exhaustion rather than a mandatory client duration cap.
- **Removed client-clock expiry refusals.** Join admission in `client.ts` no longer rejects connection material against local `Date.now()` (LiveKit and OneSay servers judge expiry), and Consent snapshot transition validation makes `observedAt` optional without local-clock expiry rejection when omitted.
- **Runtime requirements unchanged.** `livekit-client` remains 2.22.3, and the minimum runtime remains Node.js 22.12 or later (`engines`).

### Deprecated

- **LiveKit's agent members of `OneSayTokenSourceFetchOptions`.** `agentName`, `agentMetadata` and `deployment` stay declared and are marked `@deprecated`: OneSay chooses the Agent on the server before the join, so `fetch()` ignores them, as it always has. Code that writes them keeps compiling; to ask for the Room's realtime Agent, use the authenticated source's `agent` option.

### Known issues

- A `mute()` or `unmute()` that fails ends the microphone's publication: publish it again.

## 0.3.1 (preview)

### Added

- **Additive `createOneSayTokenSource` bridge for upstream LiveKit `TokenSource` composition.** Exported `createOneSayTokenSource` together with `OneSayTokenSource`, `OneSayTokenSourceOptions`, `OneSayGuestTokenSourceOptions`, `OneSayAuthenticatedTokenSourceOptions`, `OneSayDeviceTokenSourceOptions`, `OneSayTokenSourceFetchOptions`, `OneSayTokenSourceResponse`, and `OneSayTokenSourceAdmission`. Supports guest call links (`POST /v1/agent-calls/join` with in-memory `rejoin_secret` rotation and `clearSecrets()`), authenticated Rooms (`POST /v1/rtc/connections` with HTTP 202 preparation retry and `BrowserControlClient` support), and device-initiated calls (`POST /v1/devices/{deviceId}/agent-calls`) for direct reuse by `@onesay/react-native` and upstream LiveKit `TokenSource` consumers, with zero `livekit-client` coupling and zero local wall-clock JWT expiry checks.
- **RFC 8628 hardware pairing error codes.** `ERROR_CODES` includes `pairing_code_invalid`, `pairing_session_expired`, and `device_already_claimed`.

### Changed

- **Production is now the default environment (`environment` is optional).** `OneSayClient`, `buildBrowserControlRequest`, `buildServerControlRequest`, the Device exchange helpers and `buildRealtimeConnectPlan` target OneSay Production when `environment` is omitted (`DEFAULT_SDK_ENVIRONMENT` names this default). Passing an explicit `environment` works as before, and unknown values are still refused. `examples/rtc-browser` no longer calls `setCustomEndpoints` or sets `environment`; `setCustomEndpoints` with `environment: "custom"` remains available for another regional node.
- **Consent client helpers no longer require `environment` in context.** `getConsentRequest`, `createConsentRequest`, `decideConsentRequest`, `getProtocolConsentRequest`, `createProtocolConsentRequest` and `decideProtocolConsentRequest` accept `{}` or `{ idempotencyKey }` and default to Production when `environment` is omitted.
- **TypeScript `exactOptionalPropertyTypes` compatibility.** Optional SDK option properties accept an explicit `undefined` with the same effect as omitting them; runtime behavior is unchanged.
- **Full backwards compatibility with 0.3.0.** All existing `OneSayClient`, `client.rtc`, `connectGuestAgentCall`, default Contract Protocol 5 (`SPEC_SHA256`), and opt-in Contract Protocol 6 APIs remain unchanged. `livekit-client` remains 2.22.3, and the minimum runtime remains Node.js 22.12 or later (`engines`).

### Fixed

- **`createConsentRequest` accepts confirmations with server-bound values.** When the server binds a value on the confirmation itself (returned in `presentation.server_bound`, such as a retention period) and includes it in `request_digest`, `createConsentRequest` now includes that value when verifying the digest instead of rejecting the response as invalid.

### Known issues

- A `mute()` or `unmute()` that fails ends the microphone's publication: publish it again.

## 0.3.0 (preview)

### Added

- **Guest AI Agent call facade and visitor content consent helpers.** `connectGuestAgentCall` joins a browser visitor to an AI Agent call with no account login and no API key in the browser, supporting both customer-backend `tokenSource` providers (recommended) and direct call-link mode (`baseUrl`, `joinSecret`, `displayName`). The returned `GuestAgentCallSession` provides bounded automatic full reconnect, clean terminal handling when a room closes or is deleted, local Agent audio muting (`setAgentAudioMuted`) with zero extra server requests, live `agentState` and monotonic `contentConsent` observation, and session-bound `grantContentConsent()` / `withdrawContentConsent()`. Standalone `grantVisitorContentConsent` and `withdrawVisitorContentConsent` helpers perform direct-seat consent updates with no `Authorization` header and accept `protocolDigest: CONTRACT_PROTOCOL_IDENTITIES[6]` while rejecting protocol 1–5 digests locally.
- **Opt-in contract protocol 6 support and server Control API operations.** `CONTRACT_PROTOCOL_IDENTITIES[6]` (`a4c96fea09f5a2f0b9dd7587208f2d85a7c51db65a6b53a283a3960d8460c24b`), `contractProtocolIdentity(6)`, and `CONTRACT_PROTOCOL_DECLARATION_OPERATIONS` now include contract protocol 6 and its public API operations alongside `startAgentCall` and `joinAgentCall`. `SDK_PUBLIC_API_OPERATIONS` and `GRANTS` / `ERROR_CODES` now expose the full set of Agent Definition operations (`createAgentDefinition`, `listAgentDefinitions`, `getAgentDefinition`, `updateAgentDefinition`, `listAgentDefinitionVersions`, `setAgentDefinitionBrainSecret`, `clearAgentDefinitionBrainSecret`, `archiveAgentDefinition`), Agent speech control (`sayAgentExecution`), Agent Call Application registration (`registerAgentCallApplication`, `revokeAgentCallApplication`), `startAgentCall`, `joinAgentCall`, Visitor Content Consent (`grantVisitorContentConsent`, `withdrawVisitorContentConsent`, `grantAgentCallVisitorContentConsent`, `withdrawAgentCallVisitorContentConsent`), and Webhook Endpoints (`createWebhookEndpoint`, `listWebhookEndpoints`, `getWebhookEndpoint`, `updateWebhookEndpoint`, `deleteWebhookEndpoint`, `rotateWebhookEndpointSecret`, `disableWebhookEndpoint`, `enableWebhookEndpoint`). Pass `{ contractProtocol: 6 }` (or `{ registryDigest: CONTRACT_PROTOCOL_IDENTITIES[6] }`) to `ServerControlClient`, `BrowserControlClient`, `OneSayClient`, `buildServerControlRequest`, or `buildBrowserControlRequest` to attach `OneSay-Registry-Digest` on admitting operations.

### Changed

- **Contract protocol 5 stays the default for full backwards compatibility.** Omitting `contractProtocol` and `registryDigest` keeps `SPEC_SHA256` at contract protocol 5 (`b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7`) and sends no `OneSay-Registry-Digest` header, so 0.2.0 callers keep working unchanged.
- **Runtime requirements unchanged.** `livekit-client` remains 2.22.3, and the minimum runtime remains Node.js 22.12 or later (`engines`; I test with Node.js 24).

### Known issues

- A `mute()` or `unmute()` that fails ends the microphone's publication: publish it again.

## 0.2.0 (preview)

### Breaking changes

- **Contract protocol 5 is now the SDK default (`SPEC_SHA256` updated).** `SPEC_SHA256`, `CONTRACT_PROTOCOL_IDENTITIES[5]` and `CONSENT_DEFINING_REGISTRY_DIGEST` now carry contract protocol 5's registry digest (`b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7`). Earlier contract protocols are retired by the paired service update; rebuild AppSessions and clients against 0.2.0.
- **Removed deprecated post-join Control API shells.** Every `@deprecated` in-call Control method from 0.1.13 is removed: `initialSubscriptions` on `client.rtc.connect`, `session.refresh()`, `session.packets`, `client.rtc.packets`, `session.audio.publishMicrophone`, `session.audio.setSubscriptions`, `session.audio.subscriptionPolicy`, `session.dataTracks.publish`, `session.dataTracks.frames`, `session.dataTracks.setSubscriptions` and `session.dataTracks.subscriptionPolicy`, together with the retired Control operations `createRTCPublication`, `updateRTCSubscriptions` and `updateRTCPacketPolicy`. Migrate to the direct APIs added in 0.1.13: `client.rtc.connect({ ..., microphoneSourceId })` (or delegated Device `connect` with `delegationId`) + `session.audio.publishLocalMicrophone()`, `session.audio.setPeerSubscribed()`, `session.audio.setTrackSubscriptionPermissions()`, `session.data` (packets, `streams`, `rpc`) and `session.dataTracks.publishTrack()` / `subscribeTrack()`.
- **Stock LiveKit `autoSubscribe` is unconditional.** `client.rtc.connect` always connects with LiveKit's stock `autoSubscribe: true` setting; the legacy `{ autoSubscribe: false }` fallback path is removed.

### Changed

- **Retained Control API operations.** `client.rtc.endPublication`, `client.rtc.get`, `client.rtc.revoke` and `client.rtc.agents` (`create`, `get`, `stop`) remain supported. Under contract protocol 5, `AgentExecutionResource.publication_ids` is optional when an Agent starts from `input_connection`.
- **Fail-closed microphone admission decoding.** When `client.rtc.connect` omits `microphoneSourceId` on a non-delegated connection, an unexpected `microphone_publication` in the admission response is rejected instead of accepted.
- **Examples and runtime requirements.** `examples/rtc-browser` and `docs/QUICKSTART.md` use contract protocol 5 and the direct RTC APIs without legacy wrappers. `livekit-client` remains 2.22.3, and the minimum runtime remains Node.js 22.12 or later (`engines`; I test with Node.js 24).

### Known issues

- A `mute()` or `unmute()` that fails ends the microphone's publication: publish it again.

## 0.1.13 (preview)

### Added

- **Direct microphone publishing with zero server calls after join.** `session.audio.publishLocalMicrophone({ deviceId })` publishes the browser microphone directly under the join token's `session.capabilities.canPublishMicrophone` grant and returns `{ state, mute(), unmute(), stop() }`. Calling `stop()` stops local capture and unpublishes directly. It uses the same capture failure codes (`client_permission_denied`, `client_device_not_found`, `resource_busy` and `client_audio_capture_failed`).
- **Opaque remote peer handles and local audio controls.** `session.peers` and `session.onPeersChanged` expose session-scoped `RTCPeerId` handles for connected remote participants (never native objects or identities). `session.audio.setPeerSubscribed(peer, subscribed)` mutes or unmutes a peer's audio locally, and `session.audio.setTrackSubscriptionPermissions({ allowAll, allowedPeers })` controls who may subscribe to your published tracks, both directly on the media connection with no extra server call.
- **Direct Room data, streams, RPC and data tracks.** Under the join token's `session.capabilities.canPublishData` grant, `session.data` sends and receives Room packets (`send`, `onMessage`), text and byte streams (`session.data.streams`: `sendText`, `sendBytes`, `streamText`, `streamBytes`, `onTextStream`, `onByteStream`), and peer RPC (`session.data.rpc`: `call`, `register`), broadcasting to the whole Room when `peers` is omitted. `session.dataTracks` adds `publishTrack({ name })`, `listRemoteTracks()`, `onRemoteTracksChanged` and `subscribeTrack({ peer, name })` directly over the media connection with no extra server call.
- **Optional contract protocol declaration and microphone admission at connect (Human and delegated Device).** `OneSayClient` and `buildBrowserControlRequest` accept `contractProtocol` (for example `2`) or `registryDigest` (via `CONTRACT_PROTOCOL_HEADER`, `CONTRACT_PROTOCOL_IDENTITIES`, `CONTRACT_PROTOCOL_DECLARATION_OPERATIONS`, `contractProtocolIdentity` and `resolveContractProtocolDeclaration`), sending `OneSay-Registry-Digest` only on admitting operations (`createConsentRequest`, `getConsentRequest`, `decideConsentRequest`, `createDelegation` and `createRTCConnection`). With `contractProtocol: 2` or later, direct user `client.rtc.connect({ ..., microphoneSourceId })` requests microphone coverage at join admission and surfaces the admitted ID on `session.microphonePublicationId` (`pub_` ID or `null`); a delegated Device `client.rtc.connect({ roomId, appSessionId, delegationId, idempotencyKey })` omits `microphoneSourceId` from the connect body, receives the microphone covered by its owner's Delegation on `session.microphonePublicationId`, and publishes directly with `session.audio.publishLocalMicrophone()`. For protocol 2+ Consent flows (both direct user and delegated Device `rtc.connection.create` with `microphone_source_id`), `normalizeProtocolConsentAction`, `prepareProtocolConsentRequest`, `protocolConsentActionDigest`, `parseProtocolConsentRequestResponseJSON`, `createProtocolConsentRequest`, `getProtocolConsentRequest` and `decideProtocolConsentRequest` send the declared protocol in `OneSay-Registry-Digest` while keeping the Consent JSON body `registry_digest` at protocol 1's `SPEC_SHA256`.

### Changed

- **Legacy post-join server-call APIs stay available and are marked `@deprecated`.** `publishMicrophone`, `setSubscriptions`, `subscriptionPolicy`, `initialSubscriptions`, `session.packets`, `dataTracks.publish`, `dataTracks.setSubscriptions`, `dataTracks.frames` and `session.refresh` keep working for compatibility, while new code should use `publishLocalMicrophone`, `setPeerSubscribed`, `setTrackSubscriptionPermissions`, `session.data` and `session.dataTracks.publishTrack`/`subscribeTrack`.
- **Browser example and documentation updates.** `examples/rtc-browser` removes the empty `initialSubscriptions` from its default connect input and uses `publishLocalMicrophone`, `setPeerSubscribed`, `session.data` and `session.dataTracks.publishTrack`. Six text corrections from 0.1.12 are included across `docs/REFERENCE.md`, `CHANGELOG.md`, `CHANGELOG.zh-CN.md`, `src/rtc/media-keys.ts` and `examples/rtc-browser`.
- **What changes in the public surface.** No public function or type of 0.1.12 is removed or renamed. Code of yours that builds an `RTCSession`, `RTCAudioSession` or `RTCDataTracks` itself, such as a mock in a test, has to add the new members (`peers`, `onPeersChanged`, `data`, `microphonePublicationId`, `capabilities.canPublishMicrophone`, `capabilities.canPublishData`, `publishLocalMicrophone`, `setPeerSubscribed`, `setTrackSubscriptionPermissions`, `publishTrack`, `listRemoteTracks`, `onRemoteTracksChanged` and `subscribeTrack`) to type-check.
- **No default protocol change.** Requests without `contractProtocol` stay on contract protocol 1 (`SPEC_SHA256` is unchanged), so 0.1.12 keeps working with the current service. `livekit-client` remains 2.22.3, and the minimum runtime remains Node.js 22.12 or later (`engines`; I test with Node.js 24).

### Known issues

- As in 0.1.12. A `mute()` or `unmute()` that fails ends the microphone's publication: publish it again.
- Legacy deprecated `publishMicrophone({ sourceId, delegationId })` for a Device is not recorded on the stock media server: name the Device's microphone Source in its `rtc.connection.create` Delegation and Consent and publish with `publishLocalMicrophone()`.

## 0.1.12 (preview)

### Changed

- **Node.js 22.12 or later.** The package asks for Node.js 22.12 or later (`engines`), down from 24: it loads through `require` there too,
  and Task Voice and RTC use the global `WebSocket` that Node.js 22 provides. I test with Node.js 24.
- **A call receives what LiveKit delivers.** Where the connection's access token lets LiveKit subscribe it, `connect` uses LiveKit's own connect settings, and `session.audio.enablePlayback()` plays what it subscribed, the Agent's voice too, with no `setSubscriptions`. v0.1.11 received only what `setSubscriptions` selected. Every other connection still does.
- **`setSubscriptions` chooses among the other participants.** On such a connection you receive everyone until your first accepted call; from then on, of the other participants, only those you named, and an empty list stops all of them. There, an Agent's audio is not affected by it. Without `autoSubscribe` you receive an Agent only if its publication is accepted in the set, and today that of an Agent started in the Room is refused (`resource_state_invalid`). `session.dataTracks.setSubscriptions` is the same call, so a set that names only data tracks ends all people's audio. A call that is refused changes nothing there; in 0.1.11 a refused replacement had already ended reception.
- **Repeating a call.** Pass your own `idempotencyKey`. If an answer is lost, repeat the call at once with the same key and the same `expectedPolicyVersion`: the repeat is answered for about 45 seconds (60 for an empty list). After that, call with a new `idempotencyKey` and the version `subscriptionPolicy` shows and, if that is refused with `resource_state_invalid`, with another new key and that version plus one; a call with another version needs a new confirmation. If an answer arrives and cannot be used on this device (a wrong clock, or the call was aborted or reached its deadline as the answer came), the call fails and everyone you did not name is ended all the same; with a wrong clock, correct the clock before you call again. An answer that is not valid, today also the one for a connection whose record has passed, is treated as lost and ends nobody. If the media keys cannot be read, the call fails and the previous choice stays. `subscriptionPolicy` shows what was accepted, which in these cases is not what plays. `session.close()` ends all reception.
- **An `enablePlayback()` that fails** (the browser refuses it, or its deadline passes) ends no subscription where `autoSubscribe` is `true`: call it again from a click. Elsewhere it still ends the selection.
- **`session.close()` is LiveKit's own disconnect.** It sends no revoke request and asks for no confirmation; it returns the last connection snapshot read, and ignores the options passed to it. The connection is ended when you have not reconnected within about a minute. v0.1.10 and v0.1.11 disconnect and then revoke: an application that relies on the revoke calls `client.rtc.revoke` itself.
- **A refused join says so.** `connect` answers `grant_missing` (403) or `room_closed` (409), neither retryable, when the server refused the join; `client_network_unavailable` stays for what a later attempt can pass (the network or the server out of reach, a timeout, a server that shuts down), and for a call that was cancelled or ran out of time, which is not retryable.
- **Microphone failures have their own codes.** `publishMicrophone` answers `client_permission_denied` when the person or the browser refused the microphone and `client_device_not_found` when there is none, neither retryable; `resource_busy` (retryable) when another capture holds it. Every other capture failure is `client_audio_capture_failed` (retryable), as before: also a microphone chosen with `deviceId` that is gone. A failed native publish, an expired binding or a refused request keeps its own code.
- **Connecting and publishing keep `livekit-client`'s own timeouts and retry**, in place of the SDK's shorter ones. `timeoutMs` pauses while the browser connects, asks for the microphone, captures or publishes, so `connect` and `publishMicrophone` can take longer than it.
- **End-to-end encryption: a failed read of the media keys no longer closes the call**, nor does a denial, or keys that no longer cover the present. The keys already installed stay, and the next good read recovers; until then, frames under a key this side does not have are not heard. Access ends when OneSay removes the participant. In 0.1.11 a denial or a lapse of issued coverage closed the call (not a single transient read failure): an application that relied on that calls `session.close()` itself. A failed read still fails the `connect`, `publishMicrophone` or `setSubscriptions` call that makes it.
- **A connection that ends more than 1,200 seconds after it was created is read.** v0.1.11 rejected such an answer. No call longer than that was made with this release.
- **`session.audio.agentStates` also lists the Agent that LiveKit subscribed**, with an empty `publicationId` and `sourceId` and generation 0. A publication you selected keeps its own ids. Code that looks up an entry by `publicationId` must expect the empty one.
- **`initialSubscriptions`, where `autoSubscribe` is `true`,** chooses among the people as `setSubscriptions` does: an empty list no longer silences an Agent.
- **What changes in the public surface.** No public function or type of 0.1.11 is removed or renamed. Code of yours that builds an `RTCSession` itself, such as a mock in a test, has to add the new members to type-check. Added: the types `RTCRoomPresence` and `RTCParticipantLeftReason`, `presence`, `onPresenceChanged` and `onParticipantLeft` of the session, and `capabilities.autoSubscribe`. The behaviour of `setSubscriptions`, `enablePlayback`, `close` and `agentStates` changes as written above.
- **No protocol change.** 0.1.12 follows the same contract revision as 0.1.11, so 0.1.11 keeps working with the current service. `livekit-client` is the version 0.1.11 shipped. The operation table gains `getBillingBalance`, `listBillingDocuments`, `listBillingOrders`, `listBillingProducts` and `listUsageEvents`, and the error and grant lists gain names of the current contract; none of these operations was called with this release.

### Added

- **Hearing everyone at the join.** `session.capabilities.autoSubscribe` is `true` when the connection's access token lets LiveKit subscribe it to every other member's audio: for a member of a voice room where OneSay has turned this on, and for the caller of an AI Agent. Such a connection uses LiveKit's own connect settings, and needs no `setSubscriptions` call. It is read from the token only; the server decides what is delivered. Every other connection reports `false`, and what it receives is unchanged.
- **Room presence (preview; it may change before it is stable).** `session.presence` gives the number of participants in the Room, how many publish a microphone and this participant's place by join time; `session.onPresenceChanged` reports changes and `session.onParticipantLeft` reports that another participant left, with a reason (`left`, `removed`, `room_closed` or `other`). They come from LiveKit's own events, carry no identity or native id, and are never permission. Only a final leave (the participant left, the Room was deleted, or the participant was rejected) is reported at once; any other leave is reported only if the same identity is still missing five seconds later, so a participant that reconnects or is moved to another server is not reported. When this session itself reconnects or the Room moves, the participants that disappear briefly are not reported either.

### Known issues

- As in 0.1.11. A `mute()` or `unmute()` that fails ends the microphone's publication, as it did in 0.1.11: publish it again.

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
- **Known issues** are updated to the tests on the current service.

### Added

- **`service_unavailable`:** the service can answer that it is briefly unavailable, and the client now knows this error code.

### Known issues

- **Renewal errors still occur.** A long call's authority is renewed while it runs. On the current service, renewal errors occurred in two of the seven calls above and none of them ended a call; on the previous service, late renewals ended four of seven long calls early. Handle a call that ends early, for example by offering to start a new one.
- **Reading an Agent's state during a call.** On the previous service, calls that read the Agent's state about every 0.65 seconds both ended early. On the current service, six calls that read it about every 10 seconds reached their planned end. During a call, read an Agent's state no more often than about every 10 seconds, or rely on the events.
- **Call length.** A call cannot outlast the device's current authorization, which lasts 900 seconds and is not yet renewed during a call. An Agent asked for longer than the time left is cut to it: in tests, 840 seconds asked gave between 797 and 826.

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
- **Calls can end early when a renewal is late.** A long call's authority is renewed while it runs; when a renewal is late, the call ends before its planned end. On the previous version of the service this happened in four of seven long calls, after 166 to 460 seconds, including calls that read the Agent's state only about every 10 seconds. The one long call on the current version did not end early, but one call does not show the issue is gone. Handle a call that ends early, for example by offering to start a new one.
- **Frequent reads during a call may end it early.** Reading an Agent's state many times a second during a call made early ends more likely in tests: reading about every 0.65 seconds, neither of two calls reached its planned end; about every 10 seconds, one of three; with no reads, three of four, the fourth ending 7 seconds after the Agent started for a reason that was not found. These are small samples. During a call, avoid reading an Agent's state; rely on the events.
- **Call length.** A call cannot outlast the device's current authorization, which lasts 900 seconds, and it is not yet renewed during a call. An Agent asked for longer than the time left is cut to it: in a test, 840 seconds asked gave 826.
