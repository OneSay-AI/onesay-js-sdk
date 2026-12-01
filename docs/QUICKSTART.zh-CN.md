# 快速入门：在浏览器里进行AI Agent通话

[English](QUICKSTART.md) | [简体中文](QUICKSTART.zh-CN.md)

本指南把浏览器连接到房间，发布麦克风，启动AI Agent并播放它的声音。

**当前状态。** 下面的代码按顺序展示这些调用。它还没有用本版本按原样在浏览器中运行过，请把它看作一次通话的大致结构，而不是经过测试的示例。

## 准备工作

- OneSay账号和项目，并有Agent额度，以及OneSay提供给你的中枢API和Realtime地址。
- 已登录用户的短期访问Token，由你的登录流程从OneSay的登录服务获取，绝不能是API密钥（见[README](../README.zh-CN.md#快速入门)）。浏览器绝不能持有平台密钥。目前还不支持在你自己的页面上登录，请随账号向OneSay咨询。
- 通过控制台或API创建的房间、AppSession（如在连接时通过协议2准入麦克风，创建AppSession时传入`registry_digest: contractProtocolIdentity(2)`）和麦克风的音频源。

## 1. 创建客户端

```ts
import { OneSayClient, setCustomEndpoints } from "@onesay/sdk";

setCustomEndpoints({ controlApi: yourControlApiUrl, realtime: yourRealtimeUrl });

const client = new OneSayClient({
  environment: "custom",
  contractProtocol: 2,
  tokenProvider: async () => fetchTokenFromYourServer(),
});
```

两个地址都以`/v1`结尾，按OneSay提供的形式传入（见[README](../README.zh-CN.md#快速入门)）。这些步骤用到顶层`await`，所以要在ES模块中运行；这个包也能在CommonJS中加载（`require("@onesay/sdk")`），这时请把同样的代码放进一个`async`函数。

## 2. 加入房间并发布麦克风

```ts
const session = await client.rtc.connect({
  roomId,
  appSessionId,
  microphoneSourceId: sourceId,
  idempotencyKey: connectionRequestKey,
  timeoutMs: 15000,
});

const microphone = await session.audio.publishLocalMicrophone();
```

使用`contractProtocol: 2`和`microphoneSourceId`时，连接准入会在加入时一并覆盖麦克风，并在`session.microphonePublicationId`上返回它的ID。如果`connect`要求对带`microphone_source_id`的协议2 `rtc.connection.create`进行用户同意确认，请使用带`contractProtocol: 2`的`createProtocolConsentRequest`和`decideProtocolConsentRequest`完成确认，然后用同一个Key重试。随后`publishLocalMicrophone()`直接采集并发布浏览器麦克风，无需额外服务端请求。（对于协议1的AppSession，请省略`contractProtocol`和`microphoneSourceId`，并改用已弃用的`session.audio.publishMicrophone({ sourceId })`。）

## 3. 启动Agent

```ts
if (!session.microphonePublicationId) {
  throw new Error("Connection admission did not return a microphonePublicationId.");
}

const agent = await client.rtc.agents.create({
  roomId,
  appSessionId,
  mode: "realtime",
  publicationIds: [session.microphonePublicationId],
  maxDurationSeconds: 120,
  idempotencyKey: agentCreateKey,
});
```

服务器在每次操作时都会检查授权、用户同意、音频源、模型和预算。如果它要求用户同意，请完成确认，然后用同一个Key重试。

## 4. 播放Agent的声音

打开声音；如果浏览器有要求，请在用户手势中直接调用：

```ts
await session.audio.enablePlayback();
```

`session.capabilities.autoSubscribe`为`true`时，LiveKit会把Agent的声音送到你的连接，由SDK播放：不需要等待Agent，也不需要选择它的声音。`autoSubscribe`为`false`时，页面听不到Agent：目前，对在房间里启动的Agent调用`setSubscriptions`会被拒绝。请用`client.rtc.agents.get`读取Agent，最多每2秒一次。

## 5. 停止和关闭

```ts
await microphone.stop();
await client.rtc.agents.stop(roomId, agent.agentExecutionId, { idempotencyKey: agentStopKey });
await session.close();
```

所有Control API请求（包括读取Agent）共用每个用户的同一个请求上限；超出上限的那次请求会以`429 rate_limited`被拒绝，稍后可以重试。上限因环境而异。创建和停止要使用不同的Key。停止请求被接受，不表示Agent已经停止：请从`agents.get`读取`observedState`和`effectiveStoppedAt`。`close()`只断开你的连接：本地`closed`不表示服务器已经撤销连接。

## 常见问题

| 现象 | 含义 |
| --- | --- |
| 要求用户同意的错误 | 完成用户同意确认，然后重试 |
| `connect`返回`grant_missing`（403）或`room_closed`（409） | 服务器拒绝了加入，或者房间已经不存在。不要重试，请先重新申请授权 |
| `connect`返回可重试的`client_network_unavailable`，带`resourceId` | 连不上网络或服务器。新的连接要使用新的Key，并撤销之前的准入或让它过期 |
| `publishLocalMicrophone`返回`client_permission_denied`或`client_device_not_found` | 麦克风被拒绝，或者没有麦克风。在用户改变这一点之前不要重试 |
| `publishLocalMicrophone`返回可重试的`resource_busy` | 麦克风被其他采集占用。SDK不会抢占它 |
| `publishLocalMicrophone`返回可重试的`client_audio_capture_failed` | 由于其他原因无法开始采集，例如`deviceId`指定的麦克风已经不在了 |

## 下一步

- [SDK参考（英文）](REFERENCE.md)
- [`examples/rtc-agents.ts`](../examples/rtc-agents.ts)
- [OneSay ESP32 SDK](https://github.com/OneSay-AI/onesay-esp32-sdk)，让设备成为Agent的麦克风和扬声器。它也是私有仓库，访问权限单独提供
