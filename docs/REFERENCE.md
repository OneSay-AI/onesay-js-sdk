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
`capabilities`, `state`, `refresh()` and `close()`; it never returns native
objects or connection material. `close()` disconnects locally before it asks the
server to revoke the connection; a `revoking` state does not yet mean the
revocation is effective. A Consent-required response needs the Consent
confirmation workflow and then a retry.

To set an initial receiving policy, pass `initialSubscriptions` to the same
call:

```ts
const session = await client.rtc.connect({
  roomId,
  appSessionId,
  idempotencyKey: connectionRequestKey,
  initialSubscriptions: {
    publicationIds,
    expectedPolicyVersion: 0,
    idempotencyKey: subscriptionRequestKey,
  },
  signal,
  timeoutMs: 15000,
});
```

If the Room is still being prepared, the Control API accepts the connection
request (`202`, `state: "preparing"`) and the same key keeps returning that
accepted result. `rtc.connect` waits the advertised `retry_after_ms` and asks
again with a derived key (`<key>:ready-<n>`) within the same deadline. A
delegated request (`delegationId`) is not retried, because the next key needs its
own Consent; the SDK throws a retryable `resource_state_invalid` error instead.

The subscription request has its own idempotency key and shares the outer
deadline and cancellation. The SDK validates and copies the selected set before
any request, obtains connection admission, has the subscription policy
accepted, then joins. A rejected or expired initial policy never starts the
join. Omitting the option joins without a receiving policy; an explicit empty
set accepts deny-all. The promise resolves only after the join succeeds. An
accepted policy is the server's intent; it does not confirm that media flows.

After an ambiguous result, retry with the original keys and the original
expected version. The SDK does not retry a failed initial connect, chase policy
versions or retry authorization. A failure may leave a durable admission: use
`error.resourceId` to query or revoke it.

### Join refusals

A refused join surfaces as retryable `client_network_unavailable`, with
`resourceId` set to the admitted connection. The same error covers a OneSay
denial (a denied or revoked identity, or no eligible route), capacity or
backpressure, and a temporarily unavailable admission check; the error carries
no further reason.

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

- The first connect is attempted once.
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

## Microphone publication

`session.audio.publishMicrophone({ sourceId })` first requests current OneSay
publication authority, then uses the browser microphone. `mute`, `unmute` and
`end` expose only OneSay resources. Ending, cancellation, deadlines and session
closure stop local capture; a local success never stands in for a
server-observed publication or termination. A microphone held by another capture
fails with retryable `resource_busy`; the SDK never takes it over or stops the
other capture. Other start failures are `client_audio_capture_failed`.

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

`session.audio.setSubscriptions({ publicationIds, expectedPolicyVersion })`
replaces the exact set of publications you receive, through current OneSay
authority. An empty list stops reception. Call `session.audio.enablePlayback()`
directly from a user gesture when the browser requires it. `subscriptionPolicy`
reports the policy the server accepted; `playbackEnabled` reports local browser
playback only. Expiry and closure discard the private native mappings. A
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
`setSubscriptions` uses it once. An accepted empty policy is deny-all, not a
deferred permission. Replacement, expiry, reconnect and closure invalidate it.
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

## Explicit RTC RPC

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
current server authority; a denial, or a lapse of the issued coverage, closes the
session. Keys rotate every 30 seconds, so a revoked member cannot obtain keys
for media sent more than about 60 seconds after revocation.
`session.capabilities.e2ee` is `true` only in this mode; the server capability
alone only advertises support. A connection without encryption cannot select an
encrypted publication.

Other fields such as `e2ee`, `encryption`, `keyProvider` or native Room options
are rejected before any token lookup, Control request or connection. Do not send
keys in RTC options or metadata. ESP32 devices report `e2ee: false`.

## Subscribed Agent UI state

Read `session.audio.agentStates` after selecting authorized audio publications.
Each immutable observation contains its public `publicationId`, publication
`generation`, `sourceId` and a reported state: `initializing`, `idle`,
`listening`, `thinking`, `speaking` or `unknown`. Only the current
server-issued subscription bindings are used; no native identity or metadata
is returned. Missing, ambiguous, non-Agent or replaced participants and
publications report `unknown`. Expired, reconnecting or closed subscriptions
return an empty array until they are requested again.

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

