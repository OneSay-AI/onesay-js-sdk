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

## RTC connections

Create a client with `new OneSayClient({ environment, tokenProvider })` and use
its `rtc` entry. Connect with an existing `roomId`, `appSessionId` and an
idempotency key. `rtc.connect` returns a OneSay session with `connection`,
`capabilities`, `state`, `peers`, `microphonePublicationId`, `audio`, `data`,
`dataTracks` and `close()` (plus deprecated `refresh()`); it never returns native
objects or connection material. From v0.1.12, `close()` is LiveKit's own
disconnect: it sends no revoke request, needs no confirmation and returns the
session's last connection snapshot, whose `state` is not refreshed (it may still
read `active`); options passed to it are ignored. In v0.1.10 and v0.1.11, `close()` disconnects and then
revokes the connection, which can ask for the `rtc.connection.revoke` confirmation. When LiveKit reports that the participant
left and it has not reconnected within about a minute, the connection is ended.
To end another connection, use `rtc.revoke`. A Consent-required response needs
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

### Contract protocol declaration and microphone at connect (optional)

By default the SDK operates on contract protocol 1 (`SPEC_SHA256`) and sends no
`OneSay-Registry-Digest` header. To opt into contract protocol 2 or later, pass
`contractProtocol` (for example `2`) or `registryDigest` (from
`CONTRACT_PROTOCOL_IDENTITIES` / `contractProtocolIdentity`) to
`new OneSayClient(...)` or `buildBrowserControlRequest(...)` (as well as the
protocol Consent helpers below). The SDK
sends `OneSay-Registry-Digest` only on operations that accept protocol
declaration (`createConsentRequest`, `getConsentRequest`,
`decideConsentRequest`, `createDelegation`, `createRTCConnection`) and refuses
unknown protocol values before any request.

With `contractProtocol: 2` (or later), pass `microphoneSourceId` on a Human
`client.rtc.connect(...)` call (after creating the AppSession with
`registry_digest: contractProtocolIdentity(2)` and confirming
`rtc.connection.create` with `microphone_source_id` via
`normalizeProtocolConsentAction`, `prepareProtocolConsentRequest`,
`createProtocolConsentRequest`, and `decideProtocolConsentRequest`, which send
the declared protocol in `OneSay-Registry-Digest` while keeping the Consent JSON
body `registry_digest` at protocol 1's `SPEC_SHA256`). When the server covers
the microphone at join admission, `session.microphonePublicationId` holds its
`pub_` ID (or `null` when the server omits it) and
`session.audio.publishLocalMicrophone()` publishes browser audio directly with
no extra server call; passing `microphoneSourceId` without `contractProtocol >= 2`
or together with `delegationId` is rejected locally. For a delegated Device
connection, the owner names the Device's microphone Source in the
`rtc.connection.create` Delegation and delegated Consent (using the same
protocol 2+ Consent helpers with `actor_principal_id: dev_...` and
`delegation_id: dlg_...`), and the Device calls
`client.rtc.connect({ roomId, appSessionId, delegationId, idempotencyKey })`
without `microphoneSourceId` in the request body; under `contractProtocol >= 2`
the SDK reads the server's covered `microphone_publication` into
`session.microphonePublicationId` and publishes via
`session.audio.publishLocalMicrophone()`.

For legacy policy-subscribed sessions, `initialSubscriptions` (deprecated) can
still be passed to `rtc.connect` with its own idempotency key (`publicationIds`,
`expectedPolicyVersion`, `idempotencyKey`) sharing the outer deadline and
cancellation. The SDK validates and copies the selected set before
any request, obtains connection admission, has the subscription policy
accepted, then joins. A rejected or expired initial policy never starts the
join. Omitting the option joins without a receiving policy; an explicit empty
set receives nobody, except an Agent where `session.capabilities.autoSubscribe`
is true. The promise resolves only after the join succeeds. An
accepted policy is the server's intent; it does not confirm that media flows.

If the Room is still being prepared, the Control API accepts the connection
request (`202`, `state: "preparing"`) and the same key keeps returning that
accepted result. `rtc.connect` waits the advertised `retry_after_ms` and asks
again with a derived key (`<key>:ready-<n>`) within the same deadline. A
delegated request (`delegationId`) is not retried, because the next key needs its
own Consent; the SDK throws a retryable `resource_state_invalid` error instead.

After an ambiguous result, retry with the original keys and the original
expected version. The SDK does not retry a failed initial connect, chase policy
versions or retry authorization. A failure may leave a durable admission: use
`error.resourceId` to query or revoke it.

### Join refusals

When the server refuses the join, `connect` fails with `grant_missing` (403), or
with `room_closed` (409) when the Room no longer exists. Neither is retryable:
ask for authorization again before another `connect` (read the Room and the app
session back, and confirm the Consent again if it is needed). During the join
itself, `message_invalid` (not retryable) reports that the admission material or
initial subscription expired or that the Room disconnected during the join, and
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
Consent-bound `idempotencyKey` on each delegated connection, publication,
subscription or Packet policy change. Media operations, including
`initialSubscriptions`, never inherit the connection's selector. Selecting an ID
grants nothing: the server checks the original Delegation, Grant, Consent,
resource scope and remaining lifetime. Agent APIs do not accept the Device
selector.

To publish a Device's microphone from JavaScript, name the Device's active
microphone Source in the Device's `rtc.connection.create` Delegation and
confirm that delegated Consent with `microphone_source_id` under
`contractProtocol: 2` (via `createProtocolConsentRequest` and
`decideProtocolConsentRequest`). The Device then calls `client.rtc.connect`
with `delegationId` and `idempotencyKey` (omitting `microphoneSourceId` in the
connect request body), reads `session.microphonePublicationId` when declaring
`contractProtocol: 2` or later, and calls `session.audio.publishLocalMicrophone()`
with no extra server call. Legacy deprecated `publishMicrophone({ sourceId,
delegationId })` is not recorded on the stock media server.

## Microphone publication

Where the join token permits microphone publishing
(`session.capabilities.canPublishMicrophone`), prefer
`session.audio.publishLocalMicrophone({ deviceId })`: it captures and publishes
the browser microphone directly on the media connection with no extra server
request, and returns `{ state, mute(), unmute(), stop() }`. Calling `stop()`
stops local capture and unpublishes directly.

For legacy server-admitted publications, `session.audio.publishMicrophone({ sourceId })`
(deprecated) first requests current OneSay publication authority, then uses the
browser microphone. `mute`, `unmute` and `end` expose only OneSay resources. Ending, cancellation, deadlines and session
closure stop local capture; a local success never stands in for a
server-observed publication or termination. A refused microphone permission
fails with `client_permission_denied` and a missing microphone with
`client_device_not_found`; neither is retryable. A microphone held by another
capture fails with retryable `resource_busy`; the SDK never takes it over or
stops the other capture. Other capture start failures are retryable
`client_audio_capture_failed`; a microphone chosen with `deviceId` that is gone is
one of them. A failed publish, expired binding or refused request keeps its own
error code.

For new Human audio, the first-use `binding_material.expires_at` is at most 60
seconds away and within current quota; capture and publication must finish while
that material is still valid. After it is used, the published microphone keeps
running until you stop it, the session closes, or the publication or the call
ends (for example when the money runs out or access is revoked);
`authorityExpiresAt` bounds admission only. Saved material cannot be refreshed by
replaying a request.

The publisher uses the `audio/opus` profile with RED disabled; codec overrides
are not exposed. Public types require no native SDK types; there is no public
AudioNode, AudioWorklet or native Track/Room API.

## Receiving audio

When `session.capabilities.autoSubscribe` is `true`, LiveKit subscribes the
session to every member's audio at join; call `session.audio.enablePlayback()`
from a user gesture to play it. To mute or unmute one remote peer locally
without a server request, read opaque session-scoped handles from
`session.peers` (or `session.onPeersChanged`) and call
`session.audio.setPeerSubscribed(peer, subscribed)`. To restrict which peers can
subscribe to tracks you publish, call
`session.audio.setTrackSubscriptionPermissions({ allowAll, allowedPeers })`.

`session.audio.setSubscriptions({ publicationIds, expectedPolicyVersion })`
(deprecated) replaces the set of the other participants' publications you receive, through
current OneSay authority; an empty list stops all of them. Where the join token lets LiveKit subscribe the
session (`session.capabilities.autoSubscribe`), you receive everyone until your
first accepted `setSubscriptions`, then, of the other participants, only what
you named. There, an Agent's audio is not affected by it, whatever you name;
without `autoSubscribe` you receive an Agent only if the server accepts its
publication in the set, and today it does not accept that of an Agent started in
the Room (`resource_state_invalid`). `session.dataTracks.setSubscriptions` is the same call, so
a set that names only data tracks ends all people's audio.

A call that the server refuses changes nothing there (without `autoSubscribe`, a
replacement ends the previous selection before the request). Pass your own
`idempotencyKey`, so that you can repeat a call. If its answer is lost, this side
cannot know that the server accepted it, and with `autoSubscribe` the previous choice
stays: repeat it at once with the same `idempotencyKey` and the same
`expectedPolicyVersion`. The server answers the repeat for about 45 seconds (60 for an
empty list). After that, call with a new `idempotencyKey` and the version
`subscriptionPolicy` shows (0 while it is `null`) and, if that is refused with `resource_state_invalid`, with
another new `idempotencyKey` and that version plus one. A call with another version
needs a new confirmation.

With `autoSubscribe`, a call can also fail after its answer arrived. If the answer
cannot be used here (a wrong clock on this device, or the call was aborted or reached
its deadline as the answer came), everyone you did not name is ended all the same, and
of those you named only who was already selected goes on playing. If the media keys
cannot be read, the previous choice stays in effect. In both cases `subscriptionPolicy`
shows what the server accepted, which is then not what plays: call again with its
version and a new `idempotencyKey`. With a wrong clock such a call fails again and asks
for another confirmation each time: correct the clock first. An answer that is not a
valid one is treated as lost and ends nobody; today that is also the answer for a
connection whose record has passed. If you still receive someone you left out,
`session.close()` ends all reception.

Call `session.audio.enablePlayback()` directly from a user gesture when the
browser requires it. If it fails (the browser refuses, or its deadline passes),
nothing plays; with `autoSubscribe` no subscription ends, and calling it again
plays what you receive. Without `autoSubscribe` the selection ends and has to be
requested again. `playbackEnabled` reports local browser playback only. Closure discards the private native mappings. A
LiveKit reconnect keeps them, as LiveKit's own client keeps its subscriptions:
a resumed session keeps every selected publication, and when LiveKit rebuilds a
selected publication (a full reconnect) or its sender republishes it, the SDK
selects it again with no new request. The server still decides delivery: today
it admits a rebuilt or republished subscription only within the first-use
window (about 60 seconds after the request), so after that window a full
reconnect or a republish can leave a selected publication silent until you
request the subscriptions again.

When `initialSubscriptions` is omitted, the server may keep one bounded first
preparation for the live connection. The first explicit nonempty
`setSubscriptions` uses it once. An accepted empty policy receives nobody (except
an Agent with `autoSubscribe`); it is not a deferred permission. Replacement, expiry, reconnect and closure invalidate it.
The SDK does not retry authorization or chase policy versions.

### Subscription first use and original authority

For eligible new Human audio subscriptions, the server separates short first-use
subscription material from the original authority ceiling. The SDK applies that
distinction only to a nonempty audio-only selection; empty, DataTrack and mixed
selections keep their joint deadline. First-use material must be live, at most
60 seconds away, and no later than the policy authority or the original
connection expiry.

Initial subscription material is checked before and after the join. A late
first mapping of a publication never selected cannot use expired material. An
already selected mapping stays attached, and follows a rebuilt or republished
publication with the same accepted binding, until the session closes or the
server ends it; current quota, Grant, Consent, revocation and (for a new native
subscription) the first-use window above still decide whether media is
permitted. Saved material is never renewed locally.

After a successful join, no local timer ends the session: it lasts until you
close it or the server disconnects it. The connection's `expiresAt` and the short
connection material bound the join only and are checked at every initial join
step. `session.refresh()` ends the session only when the read says the
connection is revoking, revoked or closed, when the answer is not this
connection, or when the answer says the connection or its access is gone:
`resource_not_found`, `room_closed`, `resource_owner_mismatch`,
`project_environment_mismatch`, `principal_suspended`, `device_revoked`,
`app_session_revoked` or `app_session_closed`. Any other failure is thrown and
the call continues: a network error, a cancellation, an invalid argument, a 5xx,
408 or 429 answer, a reply that is not a OneSay error (such as a gateway's error
page), and any 401 about your own credential, which the call does not depend on.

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
  `RTCPeerId` handles.
- **Data tracks (`session.dataTracks`):** `publishTrack({ name })` publishes a
  named local track (`{ name, state, push(), flush(), stop() }`),
  `listRemoteTracks()` and `onRemoteTracksChanged` list remote non-E2EE tracks,
  and `subscribeTrack({ peer, name, bufferSize?, signal? })` reads frames.

## Explicit RTC RPC (deprecated)

Packets, streams and RPC share one explicit connection policy. The short-lived
packet material must still be live when that policy is first installed. After
installation, the policy lasts until the session closes or the policy is
replaced; material expiry alone does not reset an active writer, handler, rate
budget or invocation limit. A peer replacement or revocation ends it. A LiveKit
reconnect keeps the policy and its peer mapping (usable again once the session
is `connected`), but stops in-flight packets, streams and RPC calls and drops
your stream and RPC handlers; register them again (no new request is needed).
The server's rolling quota checks still apply and may stop traffic. The SDK
neither renews authority nor fetches fresh material automatically.

`session.packets.rpc` exposes `register(method, handler)` and `call(options)`
under that packet and RPC policy. Packet or stream rights never grant RPC or
Action authority, and an RPC reply is not a durable Action receipt. Authorize
each Action separately.

## Explicit RTC Agents

Use `client.rtc.agents.create({ roomId, appSessionId, mode, publicationIds,
maxDurationSeconds, idempotencyKey })` with an explicit input set. The optional
`resultProfile: "rtc.transcription.v1"` requests transcript results as metadata
only; omitting it disables durable results. The server checks current Grant,
Consent, Source, model and budget authority on every operation; a local flag
grants nothing.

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

Notifications run in one pending microtask after the SDK's own event handling,
so packet and subscription invalidation happens before your listeners run.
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
before each microphone publication and the receiver keys before each accepted
subscription, and reads the keys again every 15 seconds. Each read re-checks
current server authority. A read that fails or is denied, or a lapse of the issued
coverage, does not close the session: the keys already installed stay, the SDK goes
on reading, and frames under a key it does not have are not heard until the next
good read. Access ends when OneSay removes the participant. Keys rotate every 30 seconds, so a revoked member cannot obtain keys
for media sent more than about 60 seconds after revocation.
`session.capabilities.e2ee` is `true` only in this mode; the server capability
alone only advertises support. A connection without encryption cannot select an
encrypted publication.

Other fields such as `e2ee`, `encryption`, `keyProvider` or native Room options
are rejected before any token lookup, Control request or connection. Do not send
keys in RTC options or metadata. ESP32 devices report `e2ee: false`.

## Subscribed Agent UI state

Read `session.audio.agentStates`. Each immutable observation contains a
`publicationId`, a publication `generation`, a `sourceId` and a reported state:
`initializing`, `idle`, `listening`, `thinking`, `speaking` or `unknown`. No
native identity or metadata is returned. The list has two kinds of entries:

- The audio publications you selected with `setSubscriptions` (or at `connect`),
  each with its public ids. Missing, ambiguous, non-Agent or replaced
  participants and publications report `unknown`.
- When the join token lets this session hear the others
  (`session.capabilities.autoSubscribe`), LiveKit subscribes it at the join, and
  each Agent audio it is subscribed to that you did not select is listed as
  well: with an empty `publicationId` and `sourceId` and generation 0, because
  LiveKit's subscription names no OneSay publication. Read
  `client.rtc.agents.get` for the Agent's execution. Such an entry is never
  `unknown`: an Agent that has reported no state yet, and any other participant,
  is not listed. At most eight are.

`setSubscriptions` does not end an Agent's audio there, so an Agent you no longer
name moves from the first kind to the second. An entry goes when the Agent leaves
or is unsubscribed; the entry of a publication you no longer name goes when the
next selection is accepted. A closed session returns an empty array.

Use `session.audio.onAgentStatesChanged(listener)` for later changes and call the
returned function to unsubscribe. Registering does not deliver an initial event.
Up to 32 listeners share one observer and one pending microtask; bursts coalesce
to the latest snapshot. Exceptions are isolated, and `close()` releases the
listeners. There is no polling, automatic reauthorization or event log. A
returned snapshot stays immutable and may be stale.

These observations are untrusted UI hints. They cannot start or stop an Agent,
grant access, change model selection, charge Usage or prove that a person heard
audio. Use the Agent execution and Action APIs for server authority, and the
playback readback for its separately timed facts. An accepted policy change
cannot restore a revoked connection.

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

