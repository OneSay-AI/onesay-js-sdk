# RTC browser example

A plain browser page on the public OneSay API: one named button per operation, with its options in a JSON field. It imports no native Room, track or token API.

**It has not been run in a browser as published.** Direct packets, streams, RPC and named data tracks run directly on the media connection under the join token's `canPublishData` grant with no extra server call.

## Run

Put the URLs OneSay gave you at the top of `app.mjs`, then:

```bash
npm install
npm start
```

`npm install` fetches the private SDK over HTTPS with your Git credentials, which must have access to it.

Use existing authorized Room, AppSession, Source and publication IDs. Get a short-lived token from your own application's login, and paste it into the page. Never put a long-lived secret in a page.

## Explicit operations

Paste one operation's options into the JSON field, then click that named button. Replace every `YOUR_*` placeholder with the existing resource ID or a retained operation-specific key. The SDK validates actual canonical IDs, scopes and limits. No example default grants permission.

### Room, app session and Consent

There is no list of app sessions to pick from, so create the Room and the app session here first. Every pre-join step that creates a server resource needs the Human's confirmation (Consent) of exactly the input it sends: click `prepareConsent` with the step's Action and input, show the returned `presentation` to the Human, then click `decideConsent` with the decision the Human chose. Run the step with the same input after `allow`; without a decision it answers `consent_required`. After `connect`, local audio, peer subscription controls, direct data/streams/RPC and named data tracks run under the join token's grants with zero Control API calls.

1. `currentUser` with `{}` returns your user ID, the `actorId` of every Consent request.
2. The Room: `prepareConsent`, `decideConsent`, then `createRoom` with the same input as `body`:

```json
{"actorId":"YOUR_USER_ID","projectId":"YOUR_PROJECT_ID","environmentId":"YOUR_ENVIRONMENT_ID","actionId":"room.create","input":{"project_id":"YOUR_PROJECT_ID","environment_id":"YOUR_ENVIRONMENT_ID","name":"RTC call","max_participants":2,"ttl_seconds":900,"metadata":{}},"idempotencyKey":"YOUR_CONSENT_KEY"}
```

```json
{"decision":"allow","idempotencyKey":"YOUR_DECISION_KEY"}
```

```json
{"body":{"project_id":"YOUR_PROJECT_ID","environment_id":"YOUR_ENVIRONMENT_ID","name":"RTC call","max_participants":2,"ttl_seconds":900,"metadata":{}},"idempotencyKey":"YOUR_ROOM_KEY"}
```

3. The app session: Action `app.session.create` with `{"application_id":"YOUR_APPLICATION_ID","device_id":null,"environment_id":"YOUR_ENVIRONMENT_ID","expected_requirement_revision":null,"expected_report_revision":null,"ttl_seconds":900}`, then `createAppSession` with that input as `body`. The page adds the SDK's `registry_digest` to both when the input omits it. The result names `appSessionId`.
4. The connection: Action `rtc.connection.create` with `{"room_id":"YOUR_ROOM_ID","app_session_id":"YOUR_APP_SESSION_ID"}`, then `connect` (below). It returns `connectionId` and `generation`.

A failed or unanswered pre-join step keeps its Consent request; prepare a new one only for a new input.

### Connect, microphone and peer audio

Connect with your Room, app session and retained key; where `session.capabilities.autoSubscribe` is `true`, `enablePlayback` plays every connected participant's and Agent's audio with no additional server call:

```json
{"roomId":"YOUR_ROOM_ID","appSessionId":"YOUR_APP_SESSION_ID","idempotencyKey":"YOUR_CONNECT_KEY"}
```

After connecting, click `publishLocalMicrophone` with `{}` (or `{"deviceId":"YOUR_BROWSER_MIC_DEVICE_ID"}`) to publish browser audio directly under the join token's grant with no Control call. Use `mute`, `unmute`, `stopLocalMicrophone` and `enablePlayback` with `{}`. Playback is called directly from the button gesture.

The separate local connection state display reads the original public SDK session state and follows `onStateChanged`; it does not overwrite operation receipts. Wait for `connected` after signaling recovery before a new explicit operation. Closed sessions require the normal authorized connection workflow. The display is UI information, not authorization or proof of effective revoke.

Use `listPeers` with `{}` to read opaque session-scoped remote peer handles, or `watchPeers` with `{}` to observe peer joins and departures. Use `setPeerSubscribed` to mute or unmute one peer's audio locally, or `setTrackSubscriptionPermissions` to control who may subscribe to your published tracks (both run directly on the media runtime with no Control call):

```json
{"peer":"YOUR_PEER_HANDLE","subscribed":false}
```

```json
{"allowAll":false,"allowedPeers":["YOUR_PEER_HANDLE"]}
```

`close` takes `{}`: it stops local media, detaches local listeners and disconnects with no revoke request and no confirmation. Local closure does not prove a server revoke; an application that needs one calls `client.rtc.revoke`. Closing an RTC session does not request stop for an independent Agent execution.

### Direct data, streams and RPC

Direct data packets, streams and RPC run on `session.data` under the join token's data-publish grant with no policy PUT. Register a metadata-only packet observer with `receiveData` (`{}`), and send UTF-8 text bytes with `sendData` (omit `peers` to broadcast to the Room):

```json
{"text":"hello","topic":"app.chat","peers":["YOUR_PEER_HANDLE"],"reliable":true}
```

`sendText` takes `{"text":"hello","topic":"app.files","peers":["YOUR_PEER_HANDLE"]}`. `sendBytes` takes the same shape and converts text to UTF-8; it can also take optional `name`/`mimeType` fields. At the receiving endpoint, `receiveStreams` with `{"topic":"app.files"}` registers text/byte readers and reports completed byte counts without retaining content.

On the receiving endpoint, `registerRPC` with `{"method":"app.echo"}` installs a harmless echo handler. `callRPC` on the sender takes `{"method":"app.echo","peer":"YOUR_PEER_HANDLE","payload":"hello"}`. RPC responses are not privileged Action receipts, and cancellation cannot retract remote execution.

### Named data tracks

Publish a named local data track directly under the join token's data-publish grant with `publishDataTrack`:

```json
{"name":"telemetry"}
```

Send frames with `pushDataTrack` (`{"text":"one opaque frame"}`) and unpublish with `stopDataTrack` (`{}`). At the receiving endpoint, call `listDataTracks` or `watchDataTracks` (`{}`) to discover remote tracks by opaque peer handle and name, then call `nextDataTrackFrame`:

```json
{"peer":"YOUR_PEER_HANDLE","name":"telemetry"}
```

It observes one frame and closes its reader; no extra queue or replay is added. The result reports only byte length and the optional sender tag, not guaranteed delivery or a sampling clock.

### Agents

`createAgent` calls the existing public facade with the complete selection:

```json
{"roomId":"YOUR_ROOM_ID","appSessionId":"YOUR_APP_SESSION_ID","mode":"pipeline","publicationIds":["YOUR_SELECTED_AUDIO_PUBLICATION_ID"],"maxDurationSeconds":45,"idempotencyKey":"YOUR_AGENT_CREATE_KEY"}
```

`getAgent` takes `{"roomId":"YOUR_ROOM_ID","agentExecutionId":"YOUR_AGENT_EXECUTION_ID"}`. `stopAgent` adds a distinct `idempotencyKey`. Mode `realtime` is explicit; add `resultProfile:"rtc.transcription.v1"` only when you deliberately request pipeline transcript results. An accepted Agent stop does not prove effective stop. Returned playback is an expiring observation: null stays unknown; native drain and speech completion do not establish human hearing. No Agent is created automatically from a microphone publication.

Each button has one pending operation and a 15-second local observation bound. **Cancel local waiting** does not roll back a server commit. Errors remain failed or indeterminate; there is no retry, fallback or implicit Consent decision. Reconcile the original resource and retained mutation key with the application's existing explicit Consent flow.

## Diagnosing an explicit operation

Keep the failing operation, returned code, resource ID and original mutation key together. Do not paste tokens or connection material into a report. A rejected connect or Agent request must be reconciled against the original Room, app session and current authority. A data-track receiver must invoke a reader on an active remote track; in this sample, `nextDataTrackFrame` starts that bounded reader and closes it after one frame.

When a pre-join server operation is indeterminate, query the original resource and use the application's explicit Consent flow. Do not change keys to make an error disappear. `close` releases local session resources; independently created Agent executions still need their own explicit stop and readback.
