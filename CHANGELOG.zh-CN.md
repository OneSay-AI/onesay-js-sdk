# 更新日志

[English](CHANGELOG.md) | [简体中文](CHANGELOG.zh-CN.md)

## 0.5.0（预览版）

### 新增

- **新增已发布的错误码`sandbox_not_configured`**。在`ERROR_CODES`中补充`sandbox_not_configured`（HTTP 503、不可重试、`resource`），用于未配置Agent沙箱运行时的环境。默认接口协议5（`SPEC_SHA256`）及已提供服务的接口协议5–8保持不变。

### 修复

- **生成的用户同意辅助函数现已接收并遵循`region`**。`createConsentRequest`、`getConsentRequest`与`decideConsentRequest`现可在`ConsentClientContext`中传入可选的`region`（与`createProtocolConsentRequest`、`getProtocolConsentRequest`、`decideProtocolConsentRequest`一致），将同意请求发送至目标区域的中枢API端点，并在发出任何中枢请求前拒绝未声明或冲突的区域设置。
- **快速入门与参考文档对齐**。`docs/QUICKSTART.md`与`docs/QUICKSTART.zh-CN.md`改为先调用`client.rtc.prepare()`再启动Agent并调用`prepared.join()`的顺序（过期后加入返回`grant_missing`），通过`session.audio.onAgentStatesChanged`跟踪Agent状态而非每2秒轮询`client.rtc.agents.get`，并从示例中移除`maxDurationSeconds`；`docs/REFERENCE.md`在启动Agent前补充对`prepared.microphonePublicationId`的严格空值检查。

### 已知问题

- `mute()`或`unmute()`失败时，麦克风的发布会结束：请重新发布。

## 0.4.0（预览版）

### 新增

- **可选生产环境区域选择（`SDK_REGIONS`）**。新增导出`SDK_REGIONS`、`SdkRegion`、`SdkRegionFor`、`SdkRegionEndpoints`、`isDeclaredSdkRegion`、`isKnownSdkRegion`、`resolveSdkRegion`、`resolveSdkRegionEndpoints`与`defaultAllowedRealtimeOrigins`。可在`OneSayClient`、`BrowserControlClient`、`ServerControlClient`、`TaskClient`、`RealtimeClient`、`buildRealtimeConnectPlan`、中枢请求计划、设备交换、同意辅助函数以及已登录用户模式`createOneSayTokenSource`中传入`region: "primary"`（默认，`https://api.onesay.com/v1`与`wss://realtime.onesay.com/v1`）或`region: "cell2"`（`https://api.onesay.cloud/v1`与`wss://realtime.onesay.cloud/v1`）；无效区域或`region`与`environment: "custom"`、显式URL冲突的组合会以`message_invalid`失败关闭。
- **可选接口协议7与协议8标识**。新增`CONTRACT_PROTOCOL_IDENTITIES[7]`（`24a36dbdc049996010ac0bfe5a209967d9f23dc7f7915a7f979363eb9f1fedd5`）与`CONTRACT_PROTOCOL_IDENTITIES[8]`（`4f49b0e27f0fd7c3e158ea8b64a6b3225de862aed4745483342ffbc789b60227`），将`getRTCMediaKeys`加入`CONTRACT_PROTOCOL_DECLARATION_OPERATIONS`，并在`GRANTS`与`ERROR_CODES`中补充已发布的Agent预设条目（`agent.profile.read`、`agent.profile.update`、`agent_profile_version_stale`、`agent_profile_invalid`、`agent_profile_binding_requires_republish`）。接口协议5（`SPEC_SHA256`）仍为默认协议以保持向后兼容。
- **加入前RTC准备拆分（`client.rtc.prepare()`）**。导出`RTCPreparedConnection`与`client.rtc.prepare()`，支持调用方先完成服务端准入与连接材料准备，再通过`join()`入会（或调用`discard()`干净取消）。
- **已登录用户模式的Token源新增`agent`选项**。`createOneSayTokenSource({ mode: "authenticated", ... })`可传入`agent: { mode: "realtime" }`，请OneSay在建立连接的同时启动房间的实时Agent，与Android、C++和Flutter的Token源一致。它需要同时提供`microphoneSourceId`，并且只能由用户本人直接发起：带有`delegationId`或形状不符时，会在发出任何网络请求之前被拒绝。同时导出类型`OneSayRTCConnectionAgentOptions`。
- **随入会下发的E2EE密钥与服务端可靠推送轮换**。E2EE会话现于入会时直接获取初始密钥，并通过LiveKit `DataReceived`（`onesay.e2ee.rotate`）接收服务端可靠推送的密钥轮换，遵循先接收端后发送端安装顺序、合并连续轮换并提供有上限的自愈退避，同时移除原有的15秒媒体密钥轮询循环与客户端本地时钟过期拦截。

### 变更

- **设备模式默认使用Agent预设`call`**。省略`agentProfile`时，`createOneSayTokenSource({ mode: "device" })`现在发送`call`，即所在环境的实时AI Agent，也是OneSay提供的唯一Agent预设。之前的默认值`voice.realtime.v1`不是Agent预设，所以这类通话不会有Agent加入。对于其他预设，服务会在创建任何内容之前拒绝，返回404 `resource_not_found`（`details.resource`为`agent_profile`）。
- **`client.rtc.agents.create()`不再要求传入`maxDurationSeconds`**。通话由挂断、显式停止或余额耗尽结束，不再强制客户端设置时长上限。
- **移除客户端本地时钟过期拒绝**。`client.ts`入会流程不再依据本地`Date.now()`拒绝连接材料（由LiveKit与OneSay服务端判断过期）；用户同意快照状态迁移校验将`observedAt`改为可选，省略时不做本地时钟过期拒绝。
- **运行环境要求不变**。`livekit-client`仍为2.22.3，最低运行环境仍为Node.js 22.12或更高版本（`engines`）。

### 已弃用

- **`OneSayTokenSourceFetchOptions`中LiveKit的Agent相关字段**。`agentName`、`agentMetadata`和`deployment`仍保留声明，并标记为`@deprecated`：Agent由OneSay在入会前于服务端决定，因此`fetch()`一如既往地忽略这些字段。写入这些字段的代码仍可通过编译；如需请求房间的实时Agent，请使用已登录用户模式Token源的`agent`选项。

### 已知问题

- `mute()`或`unmute()`失败时，麦克风的发布会结束：请重新发布。

## 0.3.1（预览版）

### 新增

- **纯增量新增`createOneSayTokenSource`以对接上游LiveKit `TokenSource`组合。** 新增导出`createOneSayTokenSource`以及`OneSayTokenSource`、`OneSayTokenSourceOptions`、`OneSayGuestTokenSourceOptions`、`OneSayAuthenticatedTokenSourceOptions`、`OneSayDeviceTokenSourceOptions`、`OneSayTokenSourceFetchOptions`、`OneSayTokenSourceResponse`与`OneSayTokenSourceAdmission`。支持访客通话链接（`POST /v1/agent-calls/join`，支持内存态`rejoin_secret`轮换与`clearSecrets()`）、已认证房间（`POST /v1/rtc/connections`，支持HTTP 202准备重试与`BrowserControlClient`）以及设备发起通话（`POST /v1/devices/{deviceId}/agent-calls`），供`@onesay/react-native`等上游LiveKit `TokenSource`调用方直接复用，零`livekit-client`运行时耦合且不以本地系统时钟校验JWT过期。
- **RFC 8628硬件配对错误码。** `ERROR_CODES`新增`pairing_code_invalid`、`pairing_session_expired`与`device_already_claimed`。

### 变更

- **生产环境成为默认环境（`environment`改为可选）。** `OneSayClient`、`buildBrowserControlRequest`、`buildServerControlRequest`、设备交换辅助函数和`buildRealtimeConnectPlan`在省略`environment`时默认连接OneSay生产环境（`DEFAULT_SDK_ENVIRONMENT`给出这个默认值）。显式传入`environment`时行为与之前一致，未知值仍会被拒绝。`examples/rtc-browser`不再调用`setCustomEndpoints`或指定`environment`；连接其他地域的节点时，仍可使用`setCustomEndpoints`配合`environment: "custom"`。
- **用户同意客户端辅助函数不再要求在上下文中传入`environment`。** `getConsentRequest`、`createConsentRequest`、`decideConsentRequest`、`getProtocolConsentRequest`、`createProtocolConsentRequest`和`decideProtocolConsentRequest`接受`{}`或`{ idempotencyKey }`，省略`environment`时默认使用生产环境。
- **兼容TypeScript的`exactOptionalPropertyTypes`。** SDK接受的可选配置属性现在允许显式传入`undefined`，效果与省略相同；运行时行为不变。
- **完全向后兼容0.3.0。** 既有全部`OneSayClient`、`client.rtc`、`connectGuestAgentCall`、默认接口协议5（`SPEC_SHA256`）与可选接口协议6接口保持不变。`livekit-client`仍为2.22.3，最低运行环境仍为Node.js 22.12或更高版本（`engines`）。

### 修复

- **`createConsentRequest`支持校验带有服务端绑定值的确认请求。** 当服务端为确认请求绑定了具体值（通过`presentation.server_bound`返回，例如保留期限）并将其计入`request_digest`时，`createConsentRequest`现在会把该值纳入摘要校验，不再将有效响应误判为无效。

### 已知问题

- `mute()`或`unmute()`失败时，麦克风的发布会结束：请重新发布。

## 0.3.0（预览版）

### 新增

- **访客AI Agent通话门面与访客内容同意辅助方法。** `connectGuestAgentCall`支持浏览器访客免账号登录、零浏览器API密钥加入AI Agent通话，提供客户后端`tokenSource`模式（推荐）与直接通话链接模式（`baseUrl`、`joinSecret`、`displayName`）。返回的`GuestAgentCallSession`内置有上限的自动完全重连、房间关闭或删除时干净终止、零额外服务端请求的本地Agent音频静音（`setAgentAudioMuted`）、实时`agentState`与单调`contentConsent`状态观察，以及会话绑定的`grantContentConsent()` / `withdrawContentConsent()`。独立的`grantVisitorContentConsent`和`withdrawVisitorContentConsent`可在不发送`Authorization`头的情况下直接从访客席位更新同意状态，支持传入`protocolDigest: CONTRACT_PROTOCOL_IDENTITIES[6]`并在本地拒绝协议1至5的摘要。
- **可选接口协议6支持与服务端中枢操作。** `CONTRACT_PROTOCOL_IDENTITIES[6]`（`a4c96fea09f5a2f0b9dd7587208f2d85a7c51db65a6b53a283a3960d8460c24b`）、`contractProtocolIdentity(6)`和`CONTRACT_PROTOCOL_DECLARATION_OPERATIONS`现已加入接口协议6及其公开API操作（以及`startAgentCall`和`joinAgentCall`）。`SDK_PUBLIC_API_OPERATIONS`、`GRANTS`和`ERROR_CODES`完整包含Agent定义管理（`createAgentDefinition`、`listAgentDefinitions`、`getAgentDefinition`、`updateAgentDefinition`、`listAgentDefinitionVersions`、`setAgentDefinitionBrainSecret`、`clearAgentDefinitionBrainSecret`、`archiveAgentDefinition`）、Agent语音控制（`sayAgentExecution`）、通话应用注册（`registerAgentCallApplication`、`revokeAgentCallApplication`）、`startAgentCall`、`joinAgentCall`、访客内容同意（`grantVisitorContentConsent`、`withdrawVisitorContentConsent`、`grantAgentCallVisitorContentConsent`、`withdrawAgentCallVisitorContentConsent`）以及Webhook端点管理（`createWebhookEndpoint`、`listWebhookEndpoints`、`getWebhookEndpoint`、`updateWebhookEndpoint`、`deleteWebhookEndpoint`、`rotateWebhookEndpointSecret`、`disableWebhookEndpoint`、`enableWebhookEndpoint`）。向`ServerControlClient`、`BrowserControlClient`、`OneSayClient`、`buildServerControlRequest`或`buildBrowserControlRequest`传入`{ contractProtocol: 6 }`（或`{ registryDigest: CONTRACT_PROTOCOL_IDENTITIES[6] }`），即可在支持协议声明的操作上自动携带`OneSay-Registry-Digest`请求头。

### 变更

- **接口协议5继续作为默认协议，保持完全向后兼容。** 省略`contractProtocol`与`registryDigest`时，`SPEC_SHA256`仍保持为接口协议5（`b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7`）且不发送`OneSay-Registry-Digest`头，0.2.0调用方无需修改即可继续使用。
- **运行环境要求不变。** `livekit-client`仍为2.22.3，最低运行环境仍为Node.js 22.12或更高版本（`engines`；我用Node.js 24测试）。

### 已知问题

- `mute()`或`unmute()`失败时，麦克风的发布会结束：请重新发布。

## 0.2.0（预览版）

### 破坏性变更

- **接口协议5成为SDK默认协议（`SPEC_SHA256`已更新）。** `SPEC_SHA256`、`CONTRACT_PROTOCOL_IDENTITIES[5]`和`CONSENT_DEFINING_REGISTRY_DIGEST`现已更新为接口协议5的注册表摘要（`b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7`）。随服务端更新，更早的接口协议已停用；请使用0.2.0重新创建AppSession并升级客户端。
- **移除所有已弃用的加入后中枢调用接口。** 0.1.13中标记为`@deprecated`的通话中中枢包装方法已全部删除：包括`client.rtc.connect`的`initialSubscriptions`、`session.refresh()`、`session.packets`、`client.rtc.packets`、`session.audio.publishMicrophone`、`session.audio.setSubscriptions`、`session.audio.subscriptionPolicy`、`session.dataTracks.publish`、`session.dataTracks.frames`、`session.dataTracks.setSubscriptions`和`session.dataTracks.subscriptionPolicy`，以及已停用的中枢操作`createRTCPublication`、`updateRTCSubscriptions`和`updateRTCPacketPolicy`。请迁移至0.1.13新增的直接接口：`client.rtc.connect({ ..., microphoneSourceId })`（或带`delegationId`的委托设备连接）配合`session.audio.publishLocalMicrophone()`、`session.audio.setPeerSubscribed()`、`session.audio.setTrackSubscriptionPermissions()`、`session.data`（数据包、`streams`、`rpc`）以及`session.dataTracks.publishTrack()` / `subscribeTrack()`。
- **始终使用LiveKit标准`autoSubscribe`。** `client.rtc.connect`固定以LiveKit标准的`autoSubscribe: true`连接，移除了旧的`{ autoSubscribe: false }`回退路径。

### 变更

- **保留的中枢操作。** `client.rtc.endPublication`、`client.rtc.get`、`client.rtc.revoke`和`client.rtc.agents`（`create`、`get`、`stop`）继续支持。在接口协议5下，通过`input_connection`启动Agent时`AgentExecutionResource.publication_ids`为可选字段。
- **连接准入中的麦克风字段严格校验。** 非委托连接未传入`microphoneSourceId`时，如果准入响应意外携带`microphone_publication`，SDK会直接拒绝而不是静默接受。
- **示例与运行环境要求。** `examples/rtc-browser`与`docs/QUICKSTART.zh-CN.md`已更新为默认接口协议5与直接RTC接口，不再包含旧包装调用。`livekit-client`仍为2.22.3，最低运行环境仍为Node.js 22.12或更高版本（`engines`；我用Node.js 24测试）。

### 已知问题

- `mute()`或`unmute()`失败时，麦克风的发布会结束：请重新发布。

## 0.1.13（预览版）

### 新增

- **加入后无需额外服务端调用即可直接发布麦克风。** `session.audio.publishLocalMicrophone({ deviceId })`按加入令牌的`session.capabilities.canPublishMicrophone`权限直接发布浏览器麦克风，并返回`{ state, mute(), unmute(), stop() }`。调用`stop()`会直接停止本地采集并取消发布，采集错误码保持一致（`client_permission_denied`、`client_device_not_found`、`resource_busy`和`client_audio_capture_failed`）。
- **不透明的远端对端句柄与本地音频控制。** `session.peers`和`session.onPeersChanged`为当前已连接的远端参与者提供会话作用域的`RTCPeerId`句柄（绝不暴露原生对象或原生身份）。`session.audio.setPeerSubscribed(peer, subscribed)`在本地静音或取消静音指定对端的音频，`session.audio.setTrackSubscriptionPermissions({ allowAll, allowedPeers })`控制哪些对端可以订阅你发布的音轨，两者都直接在媒体连接上执行，不发额外的服务端请求。
- **直接收发房间数据、流、RPC和数据轨道。** 在加入令牌的`session.capabilities.canPublishData`权限下，`session.data`直接收发房间数据包（`send`、`onMessage`）、文本与字节流（`session.data.streams`：`sendText`、`sendBytes`、`streamText`、`streamBytes`、`onTextStream`、`onByteStream`）以及对端RPC（`session.data.rpc`：`call`、`register`），省略`peers`时默认向整个房间广播。`session.dataTracks`新增`publishTrack({ name })`、`listRemoteTracks()`、`onRemoteTracksChanged`和`subscribeTrack({ peer, name })`，同样直接通过媒体连接收发，无需额外服务端调用。
- **可选的接口协议声明与连接时麦克风准入（直接用户与委托设备）。** `OneSayClient`和`buildBrowserControlRequest`支持传入`contractProtocol`（例如`2`）或`registryDigest`（配合`CONTRACT_PROTOCOL_HEADER`、`CONTRACT_PROTOCOL_IDENTITIES`、`CONTRACT_PROTOCOL_DECLARATION_OPERATIONS`、`contractProtocolIdentity`和`resolveContractProtocolDeclaration`），只在接受协议声明的操作上发送`OneSay-Registry-Digest`头（`createConsentRequest`、`getConsentRequest`、`decideConsentRequest`、`createDelegation`和`createRTCConnection`）。声明`contractProtocol: 2`或更高版本时，直接用户的`client.rtc.connect({ ..., microphoneSourceId })`会在连接准入时一并申请麦克风覆盖，并在`session.microphonePublicationId`上返回准入的`pub_` ID（或`null`）；委托设备的`client.rtc.connect({ roomId, appSessionId, delegationId, idempotencyKey })`不在请求体中传`microphoneSourceId`，同样可在`session.microphonePublicationId`上接收由所有者委托覆盖的麦克风准入ID，并直接调用`session.audio.publishLocalMicrophone()`发布。配套的用户同意辅助函数`normalizeProtocolConsentAction`、`prepareProtocolConsentRequest`、`protocolConsentActionDigest`、`parseProtocolConsentRequestResponseJSON`、`createProtocolConsentRequest`、`getProtocolConsentRequest`和`decideProtocolConsentRequest`同时支持直接用户和委托设备的`rtc.connection.create`（带`microphone_source_id`），在`OneSay-Registry-Digest`头中发送声明的协议，同时保持用户同意JSON请求体中的`registry_digest`为协议1的`SPEC_SHA256`。

### 变更

- **旧的通话中服务端调用接口保留并标记为`@deprecated`。** `publishMicrophone`、`setSubscriptions`、`subscriptionPolicy`、`initialSubscriptions`、`session.packets`、`dataTracks.publish`、`dataTracks.setSubscriptions`、`dataTracks.frames`和`session.refresh`继续保留以维持兼容；新代码请改用`publishLocalMicrophone`、`setPeerSubscribed`、`setTrackSubscriptionPermissions`、`session.data`以及`session.dataTracks.publishTrack`/`subscribeTrack`。
- **浏览器示例与文档修正。** `examples/rtc-browser`从默认连接输入中去掉了空的`initialSubscriptions`，并更新为使用`publishLocalMicrophone`、`setPeerSubscribed`、`session.data`和`session.dataTracks.publishTrack`。同时合入了0.1.12遗留的六处文本修正（涉及`docs/REFERENCE.md`、`CHANGELOG.md`、`CHANGELOG.zh-CN.md`、`src/rtc/media-keys.ts`和`examples/rtc-browser`）。
- **公开接口的变化。** 0.1.12的公开函数和类型没有删除，也没有改名。自己构造`RTCSession`、`RTCAudioSession`或`RTCDataTracks`的代码（例如测试中的模拟对象）需要补上新成员（`peers`、`onPeersChanged`、`data`、`microphonePublicationId`、`capabilities.canPublishMicrophone`、`capabilities.canPublishData`、`publishLocalMicrophone`、`setPeerSubscribed`、`setTrackSubscriptionPermissions`、`publishTrack`、`listRemoteTracks`、`onRemoteTracksChanged`和`subscribeTrack`），才能通过类型检查。
- **默认协议没有变化。** 未传`contractProtocol`的请求仍使用协议1（`SPEC_SHA256`未变），所以0.1.12在当前服务上仍可正常使用。`livekit-client`仍为2.22.3，最低运行环境仍为Node.js 22.12或更高版本（`engines`；我用Node.js 24测试）。

### 已知问题

- 与0.1.12相同。`mute()`或`unmute()`失败时，麦克风的发布会结束：请重新发布。
- 已弃用的设备端`publishMicrophone({ sourceId, delegationId })`在标准媒体服务器上不会被记录：请在设备的`rtc.connection.create`委托与用户同意中指定设备的麦克风音频源，并改用`publishLocalMicrophone()`。

## 0.1.12（预览版）

### 变更

- **Node.js 22.12或更高版本。** 这个包要求的Node.js版本（`engines`）从24降为22.12：在这个版本上同样可以通过`require`加载，语音任务和RTC使用的全局`WebSocket`
  在Node.js 22中也已提供。我用Node.js 24测试。
- **通话收到的就是LiveKit投递的内容。** 连接的访问令牌允许LiveKit为它订阅时，`connect`使用LiveKit自己的连接设置，`session.audio.enablePlayback()`直接播放LiveKit已订阅的内容，包括Agent的声音，不需要调用`setSubscriptions`。v0.1.11只接收`setSubscriptions`选中的内容。其他连接仍然如此。
- **`setSubscriptions`只在其他参与者之间选择。** 在这样的连接上，第一次调用成功之前，你会收到所有人的声音；之后，其他参与者中只收到你点名的，传入空列表则全部停止。在这样的连接上，Agent的声音不受影响。`autoSubscribe`为`false`时，只有Agent的音轨在集合中被接受，你才会收到它；目前，在房间里启动的Agent会被拒绝（`resource_state_invalid`）。`session.dataTracks.setSubscriptions`是同一个调用，所以只点名数据音轨的集合会停止所有人的声音。在这样的连接上，被拒绝的调用什么都不改变；在0.1.11中，被拒绝的替换已经停止了接收。
- **重复一次调用。** 请传入自己的`idempotencyKey`。如果响应丢失，请立刻用同一个键和同一个`expectedPolicyVersion`再调用一次：大约45秒内（空列表为60秒）会得到响应。超过这个时间后，请用新的`idempotencyKey`和`subscriptionPolicy`显示的版本调用；如果返回`resource_state_invalid`，再换一个新的键，用这个版本加一；换了版本的调用需要新的确认。如果响应到达，但在这台设备上无法使用（时钟不准，或者响应到达时调用被取消、到了时限），调用会失败，没有点名的人仍然会立刻停止；时钟不准时，请先校准时钟再调用。无效的响应按丢失处理，不会停止任何人的声音；目前，连接记录已经过期时的响应也是如此。如果读取媒体密钥失败，调用会失败，之前的选择保持不变。`subscriptionPolicy`显示的是已被接受的内容，在这些情况下与正在播放的不同。`session.close()`会停止全部接收。
- **`enablePlayback()`失败时**（浏览器拒绝，或者超过时限），`autoSubscribe`为`true`的连接不会结束任何订阅：请在用户点击时再调用一次。其他连接仍然会结束已选的订阅。
- **`session.close()`就是LiveKit自己的断开连接。** 不再发送撤销请求，也不需要确认，返回最后一次读取到的连接快照，传给它的选项不起作用。如果你在大约一分钟内没有重新连接，服务端会结束这个连接。v0.1.10和v0.1.11会先断开再撤销；依赖这次撤销的应用需要自己调用`client.rtc.revoke`。
- **加入被拒绝时会明确说明。** 服务端拒绝加入时，`connect`返回`grant_missing`（403）或`room_closed`（409），两者都不可重试；`client_network_unavailable`表示之后再试可能成功的失败（网络或服务端无法连通、超时、服务端正在关闭），也表示调用被取消或到了时限，这种情况不可重试。
- **麦克风失败有了自己的错误码。** 用户或浏览器拒绝麦克风时，`publishMicrophone`返回`client_permission_denied`；没有麦克风时返回`client_device_not_found`，两者都不可重试；麦克风被其他采集占用时返回`resource_busy`（可重试）。其他采集失败与以前一样，都是`client_audio_capture_failed`（可重试），包括用`deviceId`选定的麦克风已经不在了；原生发布失败、绑定过期或请求被拒绝保留各自的错误码。
- **连接和发布使用`livekit-client`自己的超时和重试**，不再使用SDK更短的时限。浏览器连接、请求麦克风、采集或发布期间，`timeoutMs`暂停计时，所以`connect`和`publishMicrophone`可能比它更久。
- **端到端加密：读取媒体密钥失败不再结束通话**，读取被拒绝，或者密钥已不覆盖当前时间，也不会结束。已安装的密钥会保留，下一次读取成功后恢复；在这之前，这一方没有密钥的音频帧听不到。服务端通过移出参与者来结束访问。在0.1.11中，读取被拒绝或已下发密钥不再覆盖当前时间会结束通话（单次瞬时读取失败不会）：依赖这一点的应用需要自己调用`session.close()`。读取失败仍然会让发起这次读取的`connect`、`publishMicrophone`或`setSubscriptions`调用失败。
- **结束时间距创建超过1,200秒的连接可以正常读取。** v0.1.11会拒绝这样的响应。本版本没有进行过超过这个时长的通话。
- **`session.audio.agentStates`还会列出LiveKit已订阅的Agent**，其中`publicationId`和`sourceId`为空，generation为0。你选中的音轨保留自己的ID。按`publicationId`查找条目的代码需要考虑空值。
- **`autoSubscribe`为`true`时，`initialSubscriptions`** 与`setSubscriptions`一样只在其他人之间选择：空列表不再让Agent静音。
- **公开接口的变化。** 0.1.11的公开函数和类型没有删除，也没有改名。自己构造`RTCSession`的代码（例如测试中的模拟对象）需要补上新成员，才能通过类型检查。新增：类型`RTCRoomPresence`和`RTCParticipantLeftReason`，会话的`presence`、`onPresenceChanged`和`onParticipantLeft`，以及`capabilities.autoSubscribe`。`setSubscriptions`、`enablePlayback`、`close`和`agentStates`的行为变化见上文。
- **协议没有变化。** 0.1.12与0.1.11使用同一个接口约定版本，所以0.1.11在当前服务上仍可正常使用。`livekit-client`与0.1.11相同。操作表新增`getBillingBalance`、`listBillingDocuments`、`listBillingOrders`、`listBillingProducts`和`listUsageEvents`，错误和授权列表也加入了当前接口约定中的名称；本版本没有调用过这些操作。

### 新增

- **加入即听到所有人。** 连接的访问令牌允许LiveKit为它订阅其他每位成员的音频时（OneSay已开放此功能的语音房间的成员，以及AI Agent的通话方），`session.capabilities.autoSubscribe`为`true`。这样的连接使用LiveKit自己的连接设置，不需要调用`setSubscriptions`。这个值只从令牌读取，实际投递由服务端决定。其他连接都报告`false`，收到的内容不变。
- **房间在场信息（预览，稳定之前可能变化）。** `session.presence`给出房间里的参与者人数、其中发布麦克风的人数，以及本参与者按加入时间的位次；`session.onPresenceChanged`报告变化，`session.onParticipantLeft`报告其他参与者离开及原因（`left`、`removed`、`room_closed`或`other`）。这些信息来自LiveKit自身的事件，不含任何身份或原生ID，也不代表任何权限。只有确定的离开（参与者自己离开、房间被删除或参与者被拒绝）会立即报告；其他离开要等5秒，同一身份仍未回来才报告，所以参与者重连或被转到另一台服务器时不会报告。本会话自己重连或房间整体迁移时暂时不见的参与者，也不会报告。

### 已知问题

- 与0.1.11相同。`mute()`或`unmute()`失败时，麦克风的发布会结束，0.1.11也是如此：请重新发布。

## 0.1.11（预览版）

### 变更

- **已加入的通话不再因为本地计时器而结束**。SDK会一直保持通话，直到你关闭它，或者LiveKit断开它（例如账号的费用用完或访问权限被撤销）。连接的`expiresAt`只限制加入。
- **`session.refresh()`只在连接确实失效时结束会话**。也就是读取结果表明连接正在撤销、已撤销或已关闭，返回的不是这个连接，或者返回表明连接或它的访问权限已经失效时。网络错误、无效参数、5xx、408或429响应、网关的错误页面，以及任何关于你自己凭据的401，都只会抛出错误，通话继续。
- 返回的不是这个连接时，读取现在会以`message_invalid`失败，类型为新的`sdk.rtc_connection_mismatch`，可以和其他`sdk.rtc_invalid`错误区分开。
- **LiveKit重连不会再丢掉你已选中的订阅和packet policy**。恢复连接后，会话保持原样；完全重连后，或者发送方重新发布已选中的音轨时，SDK会自动重新选中，不需要再发请求。重连仍然会结束正在读取的帧读取器、流和RPC调用，并清除你注册的流和RPC处理函数，需要重新注册。
- 是否送达仍由服务端决定。目前，服务端只在订阅请求后约60秒内接受重建或重新发布的订阅，所以超过这个时间后发生完全重连，已选中的音轨可能没有声音，需要你重新请求订阅。
- **操作表新增四个仅有接口约定的操作**。`createRoomInvitation`、`revokeRoomInvitation`、`createRoomInvitationConnection`和`getRTCConnectionPresence`已在接口约定中定义，所以出现在`SDK_PUBLIC_API_OPERATIONS`中，但OneSay服务暂未提供，请先不要调用。服务提供后，更新日志会说明。
- **接口约定没有变化**。0.1.11与0.1.10、0.1.9、0.1.8使用同一个接口约定版本，所以这些版本在当前服务上仍可正常使用。`livekit-client`与0.1.10相同。
- 从源码打包SDK的应用现在能找到端到端加密的worker：`src/rtc/livekit-e2ee-worker.mjs`通过`livekit-client/e2ee-worker`加载LiveKit自己的worker。构建好的包和以前一样，启动LiveKit构建好的worker。
- 浏览器示例会在连接之前，一步步创建Room、AppSession和它们的用户同意。

### 已知问题

- 与0.1.10相同。

### 服务端变化（SDK未变）

- **未开通试用的环境会以403 `capability_not_enabled`拒绝，且不可重试。** 环境没有为某个操作开通试用（缺少用户同意设置）时，OneSay服务现在返回`capability_not_enabled`，不再返回可重试的503 `capability_authority_unavailable`，例如为`room.create`调用`createConsentRequest`时。错误的`details.required_setup`（`consent_cleanup_scope`、`consent_cleanup_service`或`consent_policy`）和`details.action_id`说明缺少的设置和对应的操作，`OneSayError`会把它们保留在`details`中。0.1.9和0.1.10已经把这个错误码视为不可重试：请显示为“尚未开通”，并联系OneSay为此环境开通试用。503 `capability_authority_unavailable`现在只表示服务暂时繁忙。

## 0.1.10（预览版）

### 变更

- **操作表新增了公开API中的七个操作**。`getCurrentUser`、`listProjects`、`listProjectEnvironments`、`listApplications`、`createSource`、`listSources`和`getUsageSummary`由OneSay服务提供，快速入门会调用其中几个；0.1.9的`SDK_PUBLIC_API_OPERATIONS`里没有它们，所以请求这些操作时还没发出就以`message_invalid`结束。现在服务提供的每个操作都在表里。
- **浏览器连接更快**。`connect`在准入请求进行的同时加载实时运行时（`livekit-client`），准入一返回就能创建Room。Room仍然只在准入之后创建，也不会提前建立任何连接。
- **接口约定没有变化**。0.1.10与0.1.9、0.1.8使用同一个接口约定版本，所以这两个版本在当前服务上仍可正常使用。`livekit-client`与0.1.9相同。
- 浏览器示例改用开发者网站当前的配色和字体。

### 已知问题

- 与0.1.9相同。

## 0.1.9（预览版）

### 变更

- **现在可以用`require("@onesay/sdk")`加载**。这个包既能从ES模块加载，也能从CommonJS加载，两种方式得到的是同一个模块实例（`main`、`types`，以及带`import`和`require`的`exports`，与`livekit-client`的写法相同）。用`require()`加载需要Node.js 20.19或22.12及以上版本；README说明了哪些TypeScript设置能解析它的类型。
- **发布版本自带构建好的文件，安装时不再构建**。标签里包含`dist/`。从标签执行`npm install`时不会运行安装脚本，不会下载编译器（`typescript`、`@types/node`），也不会出现npm关于安装脚本的提示。构建脚本是`npm run build:dist`；`npm test`仍会先构建。
- **接口约定没有变化**。0.1.9与0.1.8使用同一个接口约定版本，所以0.1.8在当前服务上仍可正常使用；如需上面两项变化，请更新。
- 快速入门说明了自定义URL以`/v1`结尾；浏览器示例增加了深色模式的配色。`livekit-client`与0.1.8相同。

### 已知问题

- 与0.1.8相同。

## 0.1.8（预览版）

版本号与ESP32 SDK保持一致。

### 变更

- **请更新到这个版本**。它跟随OneSay服务当前的接口约定版本。0.1.8要和服务一起切换：更新之前的服务会拒绝0.1.8的请求，更新之后的服务会拒绝0.1.7的请求，两种情况都返回409 `capability_registry_mismatch`，重试也无法解决。请在OneSay更新服务时更新，服务更新紧接在本版本发布之后。
- **接口约定新增长期委托和设备发起的Agent通话**。生成的操作表（`spec-meta.ts`、`sdk-contract.ts`）列出了`createStandingDelegation`、`revokeStandingDelegation`、`startDeviceAgentCall`和`getDeviceAgentCall`，`delegation.ts`包含长期委托的类型和解析函数（`CreateStandingDelegationRequest`、`StandingDelegationResource`、`StandingDelegationResponse`）。SDK没有为它们提供客户端方法：设备用ESP32 SDK自己发起通话，设备的所有者用`createStandingDelegation`允许一次；此后每次通话都按用量从所有者的账号扣费，直到所有者撤销。
- **信号流的`profile`也可以是`audio.rtc.v1`或`data.rtc.v1`**，即服务对RTC已经返回的值。`client.rtc`此前已经使用这两个值。
- 代码没有其他变化：生成的接口约定文件换成了新的版本，`livekit-client`与0.1.7相同。

### 已知问题

- 与0.1.7相同。

## 0.1.7（预览版）

JavaScript没有发布0.1.6，版本号与ESP32 SDK保持一致。

### 变更

- **请更新到这个版本：以设备身份连接时接受LiveKit默认的6小时加入Token**。它跟随OneSay服务当前的契约版本。`client.rtc`接受有效期不超过契约上限（`RTC_CONNECTION_LIMITS.max_material_ttl_seconds`，现在是21600秒）加5秒时钟偏差的RTC连接凭据，且不会晚于连接本身的`expires_at`。0.1.5会拒绝有效期超过60秒的凭据，所以以设备身份连接的客户端会拒绝服务给设备签发的6小时加入Token。0.1.7要和服务一起切换：更新之前的服务会拒绝0.1.7的请求，更新之后的服务会拒绝0.1.5的请求，两种情况都返回409 `capability_registry_mismatch`，重试也无法解决。请在OneSay更新服务时更新，服务更新紧接在本版本发布之后。用户的加入Token仍最长有效60秒。
- 代码没有其他变化：生成的契约文件换成了新的版本。

### 已知问题

- 与0.1.5相同。

## 0.1.5（预览版）

这是0.1.2之后的第一个JavaScript版本：JavaScript没有发布0.1.3和0.1.4，版本号与ESP32 SDK保持一致。它包含原先为0.1.3准备的变更和一项修复。

### 变更

- **请更新到这个版本**。它跟随OneSay服务当前的契约版本。设备的AppSession不再限制在1200秒以内，它的到期时间也可以在运行中延后；0.1.2读到这样的AppSession时会拒绝它。更新之前，当前服务还会拒绝带着这个包`SPEC_SHA256`的请求并返回409 `capability_registry_mismatch`，重试也无法解决。

### 修复

- **Agent的到期时间晚于你请求的时长时也会被接受**。`client.rtc.agents.create`此前只接受`expires_at`不晚于`created_at`加上你请求的`max_duration_seconds`的Agent；现在接受更晚的`expires_at`，上限是`created_at`之后1200秒，因为服务给Agent的时间可以比请求的更长。超过这个上限的应答仍会被拒绝。
- 代码没有其他变化。

### 已知问题

- **Agent可能在通话中途离开**。在当前服务上，通话期间续期Agent的授权偶尔会失败（服务返回`unavailable`），当前授权到期后，Agent会被移出房间。请结束通话，重新开始一次。计划中的服务更新会去掉这种通话中的续期。
- **你对Agent说的话会被转写，转写文本会出现在房间里**。
- 续期错误和通话期间读取Agent状态的情况与0.1.1相同。

## 0.1.2（预览版）

### 变更

- **请更新到这个版本**。它跟随OneSay服务当前的契约版本；更新之前，当前服务会拒绝带着这个包`SPEC_SHA256`的请求并返回409 `capability_registry_mismatch`，重试也无法解决。
- SDK的接口和行为与0.1.1相同，已知问题也相同。

## 0.1.1（预览版）

### 变更

- **请更新到这个版本**。它跟随OneSay服务当前的契约版本。
- **已知问题**已按在当前服务上的测试更新。

### 新增

- **`service_unavailable`**：服务可以回答它暂时不可用，客户端现在认识这个错误码。

### 已知问题

- **续期错误仍会出现**。较长的通话在运行中会续期它的授权。在当前服务上，上述七次通话中有两次出现续期错误，都没有导致通话结束；在上一个服务版本上，续期迟到让七次长通话中的四次提前结束。请处理好通话提前结束的情况，例如提示用户重新开始一次。
- **通话期间读取Agent状态**。在上一个服务版本上，约每0.65秒读取一次Agent状态的两次通话都提前结束。在当前服务上，约每10秒读取一次的六次通话都跑到了计划的结束。通话期间，读取Agent状态请不要比约每10秒一次更频繁，或者改用事件。
- **通话时长**。通话不能超过设备当前授权的有效期，这个授权持续900秒，目前在通话中不会续期。请求的时长超过剩余时间时，Agent会被截到剩余时间：在测试中，请求840秒，实际得到797到826秒。

## 0.1.0（预览版）

第一个版本。0.x期间API可能变化。

### 新增

- **语音任务：** Realtime WebSocket传输，提供带类型的事件和错误、确认、积压与重放，以及有上限的重连。
- **音频：** 发送你已经采集好的PCM16LE音频，并提供处理采样缓冲区的转换工具。
- **RTC会话：** 加入房间，发布麦克风，接收音频，刷新和关闭会话。
- 在房间里使用**RTC RPC和数据轨道**：代码已包含，OneSay服务端目前报告数据包和数据轨道尚未提供。
- **AI Agent：** 在房间里创建、读取和停止Agent。
- **中枢API：** 环境选择、Token提供器认证和有上限的请求。

### 已知限制

- 使用OneSay提供给你的地址：`setCustomEndpoints`，以及`environment: "custom"`。生产环境目前尚未开放。
- 这个包自带的测试在Node.js 24上运行，发布版本还没有在浏览器中运行过。
- 这个包没有发布到npm。
- **续期迟到时通话可能提前结束**。较长的通话在运行中会续期它的授权；续期迟到时，服务端会在计划结束之前断开通话。在服务的上一个版本上，七次较长的通话中有四次这样结束，在166到460秒之后，其中包括只约每10秒读取一次Agent状态的通话。当前版本上那一次较长的通话没有提前结束，但一次通话不能说明这个问题已经消失。请处理好通话提前结束的情况，例如提示用户重新开始一次。
- **通话期间频繁读取可能导致提前结束**。在测试中，通话期间每秒多次读取Agent状态会让提前结束更容易发生：约每0.65秒读取一次，两次通话都没有跑到计划的结束；约每10秒一次，三次中有一次跑到；不读取，四次中有三次跑到，第四次在Agent启动7秒后结束，原因没有找到。样本很小。通话期间请避免读取Agent状态，改用事件。
- **通话时长**。通话不能超过设备当前授权的有效期，这个授权持续900秒，目前在通话中不会续期。请求的时长超过剩余时间时，Agent会被截到剩余时间：在一次测试中，请求840秒，实际得到826秒。
