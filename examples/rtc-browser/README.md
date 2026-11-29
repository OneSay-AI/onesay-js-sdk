# RTC browser example

A plain browser page on the public OneSay API: one named button per operation, with its options in a JSON field. It imports no native Room, track or token API.

**It has not been run in a browser as published.** Packets and data tracks are not offered by OneSay's server today, so those buttons report a refusal.

## Run

Put the URLs OneSay gave you at the top of `app.mjs`, then:

```bash
npm install
npm start
```

`npm install` fetches the private SDK over HTTPS with your Git credentials, which must have access to it.

Use existing authorized Room, AppSession, Source and publication IDs. Get a short-lived token from your own application's login, and paste it into the page. Never put a long-lived secret in a page.

## Explicit operations

Paste one operation's options into the JSON field, then click that named button. Replace every `YOUR_*` placeholder with the existing resource ID or a retained operation-specific key. The SDK validates actual canonical IDs, versions, scopes and limits. No example default grants permission.

### Room, app session and Consent

There is no list of app sessions to pick from, so create the Room and the app session here first. Every step that creates something needs the Human's confirmation (Consent) of exactly the input it sends: click `prepareConsent` with the step's Action and input, show the returned `presentation` to the Human, then click `decideConsent` with the decision the Human chose. Run the step with the same input after `allow`; without a decision it answers `consent_required`. The order and the inputs are those of the JavaScript quickstart's RTC section and of the console's voice call test.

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
5. The microphone: Action `rtc.publication.create` with `{"room_id":"YOUR_ROOM_ID","app_session_id":"YOUR_APP_SESSION_ID","connection_id":"YOUR_CONNECTION_ID","connection_generation":1,"source_id":"YOUR_AUTHORIZED_MICROPHONE_SOURCE_ID","profile":"audio.rtc.v1","media_direction":"input"}` (the `generation` that `connect` returned), then `publishMicrophone` (below).
6. Listening: where `session.capabilities.autoSubscribe` is `true`, `enablePlayback` is enough and this step only chooses among the people. Otherwise: Action `rtc.subscription.update` with `room_id`, `app_session_id`, `connection_id`, `connection_generation`, `expected_policy_version` and `publication_ids`, then `subscriptions` with the same publication IDs and version.

A failed or unanswered step keeps its Consent request; prepare a new one only for a new input.

Connect with an explicit initial receive set (empty receives nobody, except an Agent where `session.capabilities.autoSubscribe` is `true`), then click `publishMicrophone` if capture is desired:

```json
{"roomId":"YOUR_ROOM_ID","appSessionId":"YOUR_APP_SESSION_ID","idempotencyKey":"YOUR_CONNECT_KEY","initialSubscriptions":{"publicationIds":[],"expectedPolicyVersion":0,"idempotencyKey":"YOUR_INITIAL_SUBSCRIPTION_KEY"}}
```

```json
{"sourceId":"YOUR_AUTHORIZED_MICROPHONE_SOURCE_ID","idempotencyKey":"YOUR_PUBLISH_KEY"}
```

The separate local connection state display reads the original public SDK session state and follows `onStateChanged`; it does not overwrite operation receipts. Wait for `connected` after signaling recovery before a new explicit operation. A reconnect keeps the accepted receive set; no request is needed. If a selected publication stays silent after a full reconnect, use `subscriptions` again with the version the page last returned and a new key, which needs a new confirmation. Closed sessions require the normal authorized connection workflow. The display is UI information, not authorization or proof of effective revoke.

Use `mute`, `unmute` and `enablePlayback` with `{}`. Playback is called directly from the button gesture. Use `subscriptions` to replace the entire desired receive set, retaining the server-returned policy version:

```json
{"publicationIds":["YOUR_SELECTED_PUBLICATION_ID"],"expectedPolicyVersion":1,"idempotencyKey":"YOUR_SUBSCRIPTION_UPDATE_KEY"}
```

Both audio and data-track reception share this complete policy. `endMicrophone` and `endData` use `{"idempotencyKey":"YOUR_END_KEY"}`. `close` takes `{"idempotencyKey":"YOUR_CLOSE_KEY"}`, which this page asks for and the SDK no longer uses: it stops local media and disconnects, sends no revoke request and asks for no confirmation. Local closure does not prove a server revoke; an application that needs one calls `client.rtc.revoke`. Closing an RTC session does not request stop for an independent Agent execution.

`packetPolicy` accepts the existing complete `RTCSessionPacketPolicyOptions`: `expectedPolicyVersion`, distinct `idempotencyKey`, explicit `sendTopics`, `receiveTopics`, `sendToParticipantIds`, `receiveFromParticipantIds`, `reliableMaxWireBytes`, `lossyMaxWireBytes`, `packetsPerSecond`, `packetBurst`, `bytesPerSecond`, `byteBurst`, and optional complete `streams`/`rpc` limits. Copy the explicit policy approved for your application; omitting streams or RPC disables that mode. Peer IDs and topics do not grant authority. A returned policy is accepted intent, not proof of effective installation.

After that policy is effective, `receivePackets` with `{}` registers a metadata-only observer. `sendPacket` uses explicit peers and converts the example text to UTF-8 bytes:

```json
{"text":"hello","topic":"app.chat","participantIds":["YOUR_PEER_PARTICIPANT_ID"],"reliable":true}
```

`sendText` takes `{"text":"hello","topic":"app.files","participantIds":["YOUR_PEER_PARTICIPANT_ID"]}`. `sendBytes` takes the same shape and converts text to UTF-8; it can also take the public optional `name`/`mimeType` fields. At the receiving endpoint, `receiveStreams` with `{"topic":"app.files"}` registers text/byte readers and reports completed byte counts without retaining content. The official SDK owns stream framing and backpressure. If a policy or connection change removes a registration, register again explicitly after reauthorization.

On the receiving endpoint, `registerRPC` with `{"method":"app.echo"}` installs a harmless echo handler. `callRPC` on the sender takes `{"method":"app.echo","participantId":"YOUR_PEER_PARTICIPANT_ID","payload":"hello"}`. RPC responses are not privileged Action receipts, and cancellation cannot retract remote execution. Registration requires an already accepted receive policy and is removed on policy/runtime changes or close; register again explicitly after reauthorization.

`publishData` takes `{"sourceId":"YOUR_AUTHORIZED_DATA_SOURCE_ID","idempotencyKey":"YOUR_DATA_PUBLISH_KEY"}`; `pushData` takes `{"text":"one opaque frame"}`. At the other endpoint, select the returned data publication with `subscriptions`, then call `nextDataFrame` with `{"publicationId":"YOUR_SELECTED_DATA_PUBLICATION_ID"}`. It observes one frame and closes its reader; no extra queue or replay is added. The result reports only byte length and the optional sender tag, not guaranteed delivery or a sampling clock.

`createAgent` calls the existing public facade with the complete selection:

```json
{"roomId":"YOUR_ROOM_ID","appSessionId":"YOUR_APP_SESSION_ID","mode":"pipeline","publicationIds":["YOUR_SELECTED_AUDIO_PUBLICATION_ID"],"maxDurationSeconds":45,"idempotencyKey":"YOUR_AGENT_CREATE_KEY"}
```

`getAgent` takes `{"roomId":"YOUR_ROOM_ID","agentExecutionId":"YOUR_AGENT_EXECUTION_ID"}`. `stopAgent` adds a distinct `idempotencyKey`. Mode `realtime` is explicit; add `resultProfile:"rtc.transcription.v1"` only when you deliberately request pipeline transcript results. An accepted Agent stop does not prove effective stop. Returned playback is an expiring observation: null stays unknown; native drain and speech completion do not establish human hearing. No Agent is created automatically from a microphone publication.

Each button has one pending operation and a 15-second local observation bound. **Cancel local waiting** does not roll back a server commit. Errors remain failed or indeterminate; there is no retry, policy-version chasing, fallback or implicit Consent decision. Reconcile the original resource and retained mutation key with the application's existing explicit Consent flow.

## Diagnosing an explicit operation

Keep the failing operation, returned code, resource ID, original mutation key and expected policy version together. Do not paste tokens or connection material into a report. A rejected publication must be reconciled against the original Source, participant and current Room authority; changing the Source or automatically creating another publication is not recovery. A receiver must both select the publication and invoke its reader. In this sample, `nextDataFrame` starts that bounded reader; selecting a data publication alone does not consume a frame.

An accepted subscription or packet policy is not evidence of effective native installation. When an operation is indeterminate, query the original resource and use the application's explicit Consent flow. Do not chase newer policy versions or change keys to make an error disappear. `close` releases local session resources; independently created Agent executions still need their own explicit stop and readback.
