# 更新日志

[English](CHANGELOG.md) | [简体中文](CHANGELOG.zh-CN.md)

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
- **已知问题**已按我们在当前服务上的测试更新。

### 新增

- **`service_unavailable`**：服务可以回答它暂时不可用，客户端现在认识这个错误码。

### 已知问题

- **续期错误仍会出现**。较长的通话在运行中会续期它的授权。在当前服务上，上述七次通话中有两次出现续期错误，都没有导致通话结束；在上一个服务版本上，续期迟到让七次长通话中的四次提前结束。请处理好通话提前结束的情况，例如提示用户重新开始一次。
- **通话期间读取Agent状态**。在上一个服务版本上，约每0.65秒读取一次Agent状态的两次通话都提前结束。在当前服务上，约每10秒读取一次的六次通话都跑到了计划的结束。通话期间，读取Agent状态请不要比约每10秒一次更频繁，或者改用事件。
- **通话时长**。通话不能超过设备当前授权的有效期，这个授权持续900秒，目前在通话中不会续期。请求的时长超过剩余时间时，Agent会被截到剩余时间：在我们的测试中，请求840秒，实际得到797到826秒。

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
- **续期迟到时通话可能提前结束**。较长的通话在运行中会续期它的授权；续期迟到时，服务端会在计划结束之前断开通话。在我们服务的上一个版本上，七次较长的通话中有四次这样结束，在166到460秒之后，其中包括只约每10秒读取一次Agent状态的通话。当前版本上那一次较长的通话没有提前结束，但一次通话不能说明这个问题已经消失。请处理好通话提前结束的情况，例如提示用户重新开始一次。
- **通话期间频繁读取可能导致提前结束**。在我们的测试中，通话期间每秒多次读取Agent状态会让提前结束更容易发生：约每0.65秒读取一次，两次通话都没有跑到计划的结束；约每10秒一次，三次中有一次跑到；不读取，四次中有三次跑到，第四次在Agent启动7秒后结束，原因我们还没有找到。样本很小。通话期间请避免读取Agent状态，改用事件。
- **通话时长**。通话不能超过设备当前授权的有效期，这个授权持续900秒，目前在通话中不会续期。请求的时长超过剩余时间时，Agent会被截到剩余时间：在我们的测试中，请求840秒，实际得到826秒。
