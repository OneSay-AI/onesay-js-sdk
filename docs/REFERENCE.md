# OneSay JavaScript SDK reference

Preview package. It implements environment selection, token-provider
authentication, bounded Control API requests, the Realtime WebSocket transport,
typed events and errors, SignalStream ACK, backlog and replay, bounded
reconnect, and RTC sessions. Submit already-captured PCM16LE audio; the
conversion utilities operate only on sample buffers you supply.

Start with the [quickstart](QUICKSTART.md). Never embed or log real credentials.

## Security model

Assume the SDK, its protocols and any connection material it handles are public
and can be reproduced by untrusted clients. Local validation, capability flags
and the SDK's private objects grant no authorization: OneSay's servers apply the
same checks to every client, including clients that bypass this SDK. The SDK
keeps native objects private only to keep its public contract stable. Never
embed platform or provider secrets in an application.

## Region selection (optional)

Omitting `environment` targets Production, and omitting `region` uses that environment's `defaultRegion` from `SDK_REGIONS`. Pass `region` (`"primary"` default, or `"cell2"` for `https://api.onesay.cloud/v1` and `wss://realtime.onesay.cloud/v1`) to `new OneSayClient(...)`, `new BrowserControlClient(...)`, `new ServerControlClient(...)`, `buildBrowserControlRequest(...)`, `buildServerControlRequest(...)`, `buildDeviceAccessTokenExchangeRequest(...)`, `buildDeviceProvisioningExchangeRequest(...)`, `buildRealtimeConnectPlan(environment, ticket, region)`, `new RealtimeClient({ environment, region })`, `createOneSayTokenSource(...)` (authenticated mode), or the context of the Consent helpers (`createConsentRequest`, `getConsentRequest`, `decideConsentRequest` and their `createProtocolConsentRequest`, `getProtocolConsentRequest`, `decideProtocolConsentRequest` forms). Unknown, empty, or cross-environment `region` values — and combining `region` with an explicit `baseUrl` or `allowedRealtimeOrigins` — fail closed with `message_invalid`. RTC media connections continue to use the `server_url` returned by the selected region's admission response.

## RTC connections

Create a client with `new OneSayClient({ environment, tokenProvider })` and use
its `rtc` entry. Connect with an existing `roomId`, `appSessionId` and an
idempotency key. `rtc.connect` returns a OneSay session with `connection`,
`capabilities`, `state`, `peers`, `microphonePublicationId`, `audio`, `data`,
`dataTracks` and `close()`; it never returns native objects or connection
material. `close()` is LiveKit's own disconnect: it sends no revoke request,
needs no confirmation and returns the session's last connection snapshot, whose
`state` is not refreshed (it may still read `active`); options passed to it are
ignored. When LiveKit reports that the participant left and it has not
reconnected within about a minute, the connection is ended. To query or end a
connection out of band, use `rtc.get` or `rtc.revoke`; to end an out-of-band
publication record, use `rtc.endPublication`. A Consent-required response needs
the Consent confirmation workflow and then a retry.

```ts
const session = await client.rtc.connect({
  roomId,
  appSessionId,
  idempotencyKey: connectionRequestKey,
  signal,
  timeoutMs: 15000,
});
```

### Deciding before the join

`rtc.connect` is two stages, as LiveKit's own clients are: the connection's
admission (the token) and the join (`Room.connect`). `rtc.prepare` takes the same
options and stops after the admission. It returns the admitted `connection`,
the covered `microphonePublicationId` (`null` when the admission covered no
microphone) and the join token's `grants`
(`autoSubscribe`, `canPublishMicrophone`, `canPublishData`: the values the
session's `capabilities` will report), never connection material. Decide
what belongs before the join, for example an Agent on that publication, then
call `join()` once; it returns the session `rtc.connect` would have. `discard()`
drops an admission you will not join (no request is sent; the connection stays
revocable with `rtc.revoke`). While the admission waits for `join()` the
`timeoutMs` deadline pauses and `signal` still cancels it. The join token's own
lifetime bounds the join, and LiveKit judges it. `rtc.prepare` is OneSay's
admission (Consent and the join token); it is not LiveKit's
`Room.prepareConnection`, which only warms the network connection to the server
and admits nothing. This release does not call `Room.prepareConnection` during
the wait.

```ts
const prepared = await client.rtc.prepare({ roomId, appSessionId, microphoneSourceId, idempotencyKey });
if (prepared.microphonePublicationId === null) {
  prepared.discard(); // nothing to start the Agent on: drop the admission without joining
  throw new Error("Connection admission did not return a microphonePublicationId.");
}
await client.rtc.agents.create({ roomId, appSessionId, mode: "realtime",
  publicationIds: [prepared.microphonePublicationId], idempotencyKey: agentKey });
const session = await prepared.join();
const microphone = await session.audio.publishLocalMicrophone();
```

### Contract protocol declaration and microphone at connect (optional)

By default the SDK operates on contract protocol 5 (`SPEC_SHA256`) and sends no
`OneSay-Registry-Digest` header. To declare a contract protocol explicitly, pass
`contractProtocol` (for example `5` or `6`) or `registryDigest` (from
`CONTRACT_PROTOCOL_IDENTITIES` / `contractProtocolIdentity`) to
`new OneSayClient(...)`, `new ServerControlClient(...)`,
`new BrowserControlClient(...)`, `buildServerControlRequest(...)`, or
`buildBrowserControlRequest(...)` (as well as the protocol Consent helpers below).
The SDK sends `OneSay-Registry-Digest` only on operations listed in
`CONTRACT_PROTOCOL_DECLARATION_OPERATIONS` — including `createConsentRequest`,
`getConsentRequest`, `decideConsentRequest`, `createDelegation`,
`createRTCConnection`, `startAgentCall`, `joinAgentCall`, and the contract
protocol 6 operations (`createAgentDefinition`, `listAgentDefinitions`,
`getAgentDefinition`, `updateAgentDefinition`, `listAgentDefinitionVersions`,
`setAgentDefinitionBrainSecret`, `clearAgentDefinitionBrainSecret`,
`archiveAgentDefinition`, `sayAgentExecution`, `registerAgentCallApplication`,
`revokeAgentCallApplication`, `grantVisitorContentConsent`,
`withdrawVisitorContentConsent`, `grantAgentCallVisitorContentConsent`,
`withdrawAgentCallVisitorContentConsent`, `createWebhookEndpoint`,
`listWebhookEndpoints`, `getWebhookEndpoint`, `updateWebhookEndpoint`,
`deleteWebhookEndpoint`, `rotateWebhookEndpointSecret`,
`disableWebhookEndpoint`, and `enableWebhookEndpoint`) — and refuses unknown
protocol values before any request.

By default (contract protocol 5, `SPEC_SHA256`), pass `microphoneSourceId` on a Human
`client.rtc.connect(...)` call (after creating the AppSession with
`registry_digest: SPEC_SHA256` and confirming
`rtc.connection.create` with `microphone_source_id` via
`normalizeProtocolConsentAction`, `prepareProtocolConsentRequest`,
`createProtocolConsentRequest`, and `decideProtocolConsentRequest`, which use
`SPEC_SHA256` as the Consent JSON body `registry_digest` and send
`OneSay-Registry-Digest` whenever a protocol is explicitly declared). When the
server covers the microphone at join admission, `session.microphonePublicationId`
holds its `pub_` ID (or `null` when the server omits it) and
`session.audio.publishLocalMicrophone()` publishes browser audio directly with
no extra server call; passing `microphoneSourceId` with an explicit
`contractProtocol: 1` or together with `delegationId` is rejected locally. For a
delegated Device connection, the owner names the Device's microphone Source in
the `rtc.connection.create` Delegation and delegated Consent (using the same
protocol Consent helpers with `actor_principal_id: dev_...` and
`delegation_id: dlg_...`), and the Device calls
`client.rtc.connect({ roomId, appSessionId, delegationId, idempotencyKey })`
without `microphoneSourceId` in the request body; under default contract
protocol 5 (or any declared `contractProtocol >= 2`) the SDK reads the server's
covered `microphone_publication` into `session.microphonePublicationId` and
publishes via `session.audio.publishLocalMicrophone()`.

If the Room is still being prepared, the Control API accepts the connection
request (`202`, `state: "preparing"`) and the same key keeps returning that
accepted result. `rtc.connect` waits the advertised `retry_after_ms` and asks
again with a derived key (`<key>:ready-<n>`) within the same deadline. A
delegated request (`delegationId`) is not retried, because the next key needs its
own Consent; the SDK throws a retryable `resource_state_invalid` error instead.

After an ambiguous result, retry with the original key. The SDK does not retry a
failed initial connect or retry authorization. A failure may leave a durable
admission: use `error.resourceId` to query or revoke it.

### Join refusals

When the server refuses the join, `connect` fails with `grant_missing` (403), or
with `room_closed` (409) when the Room no longer exists. Neither is retryable:
ask for authorization again before another `connect` (read the Room and the app
session back, and confirm the Consent again if it is needed). During the join
itself, `message_invalid` (not retryable) reports that the admission material
expired or that the Room disconnected during the join, and
`resource_state_invalid` (not retryable, type `sdk.rtc_encryption`) reports that
selected end-to-end encryption could not be enabled. Every other failure of the
join itself is retryable `client_network_unavailable`: the network or the server
out of reach, a timeout, or a server that shuts down; it carries no further
reason. In each case `resourceId` is the admitted connection. A call that you
cancelled or that ran out of `timeoutMs` is `client_network_unavailable` too, and
not retryable. Errors of the requests before the join keep OneSay's own codes.

`retryable` does not mean a retry will succeed. Before retrying:

- Use a new idempotency key for each new connect (the original key replays the
  earlier admission).
- Read `client.rtc.get(error.resourceId)`, or call `rtc.connect` again: the
  Control API answers with typed errors, such as a revoked Grant or missing
  Consent.
- Revoke the previous admission with `client.rtc.revoke(error.resourceId, {
  idempotencyKey })`, or let it expire. Each new connect creates a new durable
  admission, which can again meet capacity or backpressure.

### Reconnects

- The first connect uses LiveKit's own client bounds: 15-second signal and
  media timeouts, and one more attempt when the server cannot be reached.
- `timeoutMs` bounds the SDK's own steps (requests to OneSay, waiting for a
  Room to be prepared, loading the media library). It pauses while the browser
  connects, asks for microphone permission, captures or publishes the microphone, so a user
  who takes a while to allow the microphone is not cut off.
- After a successful connect, a dropped connection is retried up to 10 times,
  from 0 ms to about 8 s apart. Meanwhile the session reports `reconnecting`; it
  becomes `closed` if every attempt fails.

## Device operations

Device operations use the same short-token client with their Device AppSession
and server-owned resources. Pass an explicit `delegationId` and the original
Consent-bound `idempotencyKey` on each delegated connection or out-of-band
control mutation (`connect`, `revoke`, `endPublication`). Selecting an ID grants
nothing: the server checks the original Delegation, Grant, Consent, resource
scope and remaining lifetime. Agent APIs do not accept the Device selector.

To publish a Device's microphone from JavaScript, name the Device's active
microphone Source in the Device's `rtc.connection.create` Delegation and
confirm that delegated Consent with `microphone_source_id` (via
`createProtocolConsentRequest` and `decideProtocolConsentRequest`, using the
default contract protocol 5 or an explicit `contractProtocol: 5`). The Device
then calls `client.rtc.connect` with `delegationId` and `idempotencyKey`
(omitting `microphoneSourceId` in the connect request body), reads
`session.microphonePublicationId`, and calls
`session.audio.publishLocalMicrophone()` with no extra server call.

## Microphone publication

Where the join token permits microphone publishing
(`session.capabilities.canPublishMicrophone`), call
`session.audio.publishLocalMicrophone({ deviceId })`: it captures and publishes
the browser microphone directly on the media connection with no extra server
request, and returns `{ state, mute(), unmute(), stop() }`. Calling `stop()`
stops local capture and unpublishes directly.

Cancellation, deadlines and session closure stop local capture; a local success
never stands in for a server-observed publication or termination. A refused
microphone permission fails with `client_permission_denied` and a missing
microphone with `client_device_not_found`; neither is retryable. A microphone
held by another capture fails with retryable `resource_busy`; the SDK never
takes it over or stops the other capture. Other capture start failures are
retryable `client_audio_capture_failed`; a microphone chosen with `deviceId`
that is gone is one of them. A failed publish keeps its own error code.

The publisher uses the `audio/opus` profile with RED disabled; codec overrides
are not exposed. Public types require no native SDK types; there is no public
AudioNode, AudioWorklet or native Track/Room API.

## Receiving audio

LiveKit connects with its stock auto-subscribe defaults and enforces the join
token's grants server-side. When `session.capabilities.autoSubscribe` is `true`,
LiveKit subscribes the session to every member's audio at join; call
`session.audio.enablePlayback()` directly from a user gesture when browser
playback policy requires it. If `enablePlayback()` fails (the browser refuses,
or its deadline passes), nothing plays and no subscription ends; calling it
again plays what you receive. `playbackEnabled` reports local browser playback
only.

To mute or unmute one remote peer locally without a server request, read opaque
session-scoped handles from `session.peers` (or `session.onPeersChanged`) and
call `session.audio.setPeerSubscribed(peer, subscribed)`. To restrict which
peers can subscribe to tracks you publish, call
`session.audio.setTrackSubscriptionPermissions({ allowAll, allowedPeers })`.

After a successful join, no local timer ends the session: it lasts until you
close it or the server disconnects it. The connection's `expiresAt` and the
short connection material bound the join only and are checked at every initial
join step. Observe `session.onStateChanged` for `"closed"` disconnects, or call
`client.rtc.get(connectionId)` out of band to inspect durable server state.

## Direct Room data, streams, RPC and data tracks

When the join token permits data publishing (`session.capabilities.canPublishData`),
`session.data` and `session.dataTracks` operate directly on the media connection
with no extra server requests after join:

- **Packets (`session.data`):** `send({ topic, payload, reliable?, peers? })`
  broadcasts to the whole Room when `peers` is omitted, or targets specific
  opaque `RTCPeerId` handles from `session.peers`. `onMessage(listener)` delivers
  `{ peer, topic, reliable, payload }`; the receiving application validates peer,
  topic and payload.
- **Streams (`session.data.streams`):** `sendText`, `sendBytes`, `streamText`,
  `streamBytes`, `onTextStream` and `onByteStream` send and receive Room text or
  byte streams with optional `peers` targeting (broadcast when omitted).
- **RPC (`session.data.rpc`):** `call({ method, peer, payload, timeoutMs? })`
  and `register(method, handler)` invoke and handle peer RPC directly with opaque
  `RTCPeerId` handles. An RPC reply is not a durable Action receipt; authorize
  privileged Actions separately.
- **Data tracks (`session.dataTracks`):** `publishTrack({ name })` publishes a
  named local track (`{ name, state, push(), flush(), stop() }`),
  `listRemoteTracks()` and `onRemoteTracksChanged` list remote non-E2EE tracks,
  and `subscribeTrack({ peer, name, bufferSize?, signal? })` reads frames.

## Explicit RTC Agents

Use `client.rtc.agents.create({ roomId, appSessionId, mode, publicationIds,
idempotencyKey })` with an explicit input set. A call has no length: it ends
when someone hangs up or its money runs out. `maxDurationSeconds` is optional,
ends nothing and is best left out. The optional
`resultProfile: "rtc.transcription.v1"` requests transcript results as metadata
only; omitting it disables durable results. The server checks current Grant,
Consent, Source, model and budget authority on every operation; a local flag
grants nothing. Create a call's Agent before the join (see "Deciding before the
join"), so nothing waits on Control once the call runs.

Query with `agents.get(roomId, agentExecutionId)` and request a stop with
`agents.stop(roomId, agentExecutionId, { idempotencyKey })`. Use distinct keys
for create and stop. An indeterminate response or a local cancellation may
follow a server commit: reconcile with the same key and resource; the SDK never
retries or creates a replacement execution automatically. Handle Consent-required
errors with the Consent confirmation workflow before retrying.

Each return is an immutable snapshot; there is no background poll or state
cache. Keep `desiredState`, `observedState`, `stopRequestedAt` and
`effectiveStoppedAt` apart: an accepted stop request does not mean the
execution has stopped. `playback` is nullable and carries its own observation
and expiry times. Speech completion, source position and generated audio are
different facts; null means unknown, an expired observation is not live
playback, and `remoteHearing` and `speechSourceCorrelation` stay `UNKNOWN`. An
older concurrent query cannot change a returned stop snapshot; reconcile your
own concurrent views with the returned resource times.

`examples/rtc-agents.ts` shows the flow: it uses existing authorized resources
and separate create and stop keys, reads the execution back once, and returns
both the stop request and its readback.

## Guest Agent calls

Use `connectGuestAgentCall` for browser visitors joining an AI Agent call with
no account login and no API key in the browser. Two modes are supported:

- **Token provider mode (recommended):** pass `tokenSource` (a function or a
  `TokenSource`-compatible object with `fetch(options, force)`) that obtains
  short-lived join material from your own backend, keeping all credentials off
  the browser.
- **Direct call-link mode:** pass `baseUrl`, `joinSecret`, and `displayName`
  (with optional `rejoinSecret`, `visitorContentConsent`, and `protocolDigest`,
  such as `CONTRACT_PROTOCOL_IDENTITIES[6]`). Secrets are held strictly in
  memory and cleared on `close()`.

The returned `GuestAgentCallSession` exposes `state`, `contentConsent`,
`agentState`, `setAgentAudioMuted`, `enableAudioPlayback`,
`setMicrophoneEnabled`, `setMicrophoneMuted`, `grantContentConsent`,
`withdrawContentConsent`, and `close()`. Standalone direct-seat helpers
`grantVisitorContentConsent` and `withdrawVisitorContentConsent` also accept
`protocolDigest: CONTRACT_PROTOCOL_IDENTITIES[6]` (rejecting protocol 1–5
digests locally) and send no `Authorization` header.

## Connection quality

Read `session.connectionQuality` for the current local observation and subscribe
with `session.onConnectionQualityChanged(listener)`; the returned function
unsubscribes. Values are `excellent`, `good`, `poor`, `lost` or `unknown`.
Listeners are notified of changes only (read the getter for the initial value),
at most 32 listeners can be registered, and they are removed on close. While
reconnecting or closed, the value is `unknown`. Quality is advisory: it never
grants permission, starts an Agent, changes metadata or guarantees that the
remote side hears audio.

## Room presence (preview)

Preview: this API may change before it is stable. Read `session.presence` for
who is in the Room as this session observes it: `participants` (this one
included), `publishingAudio` (participants with a published microphone) and
`localJoinOrder` (this participant's 0-based place by join time, `null` before
it is known). It carries counts only, never an identity, a native id,
permission or proof of presence. `session.onPresenceChanged(listener)` reports
changes (read the getter for the initial value).

`session.onParticipantLeft(listener)` reports that another participant left,
with one reason: `left`, `removed`, `room_closed` or `other`. Only a leave
whose LiveKit reason is final (the participant left, the Room was deleted, or
the participant was rejected) is reported at once. Any other leave, with or
without a reason, is reported by its class only if the same identity is still
missing five seconds later. A browser that joined again after a failed resume,
or a connection LiveKit moved to another server, is back by then. The
participants the session's own full reconnect or a room move takes out of the
Room are not reported. Both are built from LiveKit's own participant and track
events, observed while a listener is registered. At most 32 listeners each;
listener exceptions are isolated; close removes them.

## Session lifecycle

Read `session.state` for the current local lifecycle state and subscribe with
`session.onStateChanged(listener)` for later changes. The states are
`connected`, `reconnecting` and `closed`; registering does not call the
listener. The SDK reconnects automatically.

Notifications run in one pending microtask after the SDK's own event handling.
Several quick changes may coalesce to the latest state; this is a UI
observation, not a complete event log.

At most 32 distinct listeners can be registered. The returned unsubscribe
function is idempotent and only releases its own registration; listener errors
are isolated. `close()` delivers a final `closed` notification to the remaining
listeners and then releases them. Registering after closure is rejected, and
late events cannot reopen the session.

A local `closed` does not mean the server has revoked the connection, that
cleanup finished, that audio was heard or that an Agent stopped. Read the
connection resource to see the desired and observed server state. Metadata,
local capabilities and UI callbacks cannot grant permissions or start inference.

## RTC encryption

`rtc.connect({ ..., mediaEncryption: "e2ee" })` selects end-to-end encryption of
audio frames for that connection; any other value is rejected. OneSay derives
and issues the keys, so the platform (and an authorized Agent, once supported)
can decrypt: this is **not** zero-knowledge encryption. Data packets, streams,
RPC and data tracks are not covered. Secure transport without this option is not
end-to-end encryption.

In this mode the SDK first checks that the browser supports frame encryption and
that the packaged encryption worker is available; an unsupported browser fails
with `resource_state_invalid` (`sdk.rtc_encryption`) before admission and never
joins unencrypted. After admission it reads
`GET /v1/rtc/connections/{id}/media-keys`, installs the issued per-participant
keys before joining, enables encryption after joining, installs the sender key
before each microphone publication, and reads the keys again every 15 seconds.
Each read re-checks current server authority. A read that fails or is denied, or
a lapse of the issued coverage, does not close the session: the keys already
installed stay, the SDK goes on reading, and frames under a key it does not have
are not heard until the next good read. Access ends when OneSay removes the
participant. Keys rotate every 30 seconds, so a revoked member cannot obtain keys
for media sent more than about 60 seconds after revocation.
`session.capabilities.e2ee` is `true` only in this mode; the server capability
alone only advertises support.

Other fields such as `e2ee`, `encryption`, `keyProvider` or native Room options
are rejected before any token lookup, Control request or connection. Do not send
keys in RTC options or metadata. ESP32 devices report `e2ee: false`.

## Subscribed Agent UI state

Read `session.audio.agentStates`. Each immutable observation contains a
`publicationId`, a publication `generation`, a `sourceId` and a reported state:
`initializing`, `idle`, `listening`, `thinking`, `speaking` or `unknown`. No
native identity or metadata is returned. Because LiveKit's own subscription
names no OneSay publication, each subscribed Agent audio entry carries an empty
`publicationId` and `sourceId` and generation 0 (read `client.rtc.agents.get`
for the Agent's execution). An Agent that has reported no state yet, and any
other participant, is not listed. At most eight are. An entry goes when the
Agent leaves or is unsubscribed; a closed session returns an empty array.

Use `session.audio.onAgentStatesChanged(listener)` for later changes and call the
returned function to unsubscribe. Registering does not deliver an initial event.
Up to 32 listeners share one observer and one pending microtask; bursts coalesce
to the latest snapshot. Exceptions are isolated, and `close()` releases the
listeners. There is no polling, automatic reauthorization or event log. A
returned snapshot stays immutable and may be stale.

These observations are untrusted UI hints. They cannot start or stop an Agent,
grant access, change model selection, charge Usage or prove that a person heard
audio. Use the Agent execution and Action APIs for server authority, and the
playback readback for its separately timed facts.

## Task audio and resume

On resume, Task checkpoints bind audio admission to the recorded Task and
SignalStream. Finalizing and terminal checkpoints stop new audio and replay for
that stream while other active streams stay usable. Suppressed PCM stays in the
bounded backlog until a contiguous ACK releases it. Checkpoint identity, state
transitions and every retained ACK are validated before the buffer is released;
invalid or missing Task metadata fails closed.

Observed `signal.ended` and `signal.failed` events also stop new audio and replay
for their own stream without freeing unacknowledged PCM. This survives reconnect
and repeated registration; other active streams stay usable. An unknown stream
identity or a conflicting terminal status fails closed.

