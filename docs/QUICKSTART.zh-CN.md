# 快速入门：在浏览器里进行AI Agent通话

[English](QUICKSTART.md) | [简体中文](QUICKSTART.zh-CN.md)

先完成浏览器到OneSay房间的连接准入，再启动AI Agent、加入房间并发布麦克风，然后播放Agent的声音；也可以使用`connectGuestAgentCall`让网页访客免登录接入AI Agent通话。

## 准备工作

- 拥有Agent额度的OneSay账号和项目。客户端默认连接OneSay生产环境，无需配置URL；连接其他地域节点时通过`setCustomEndpoints`配置自定义地址。
- 用于已认证通话（`OneSayClient`）：由Token提供器返回的短期用户访问Token（切勿在浏览器中存放API密钥或平台密钥），以及已创建的房间、AppSession（默认接口协议5的`SPEC_SHA256`）和麦克风音频源。

## 1. 创建客户端

```ts
import { OneSayClient } from "@onesay/sdk";

const client = new OneSayClient({
  tokenProvider: async () => fetchTokenFromYourServer(),
});
```

客户端使用OneSay生产环境，所以不需要填写地址（见[README](../README.zh-CN.md#快速入门)）。示例代码使用顶层`await`（ES模块）；在CommonJS（`require("@onesay/sdk")`）中，请将其放入`async`函数内。

## 2. 完成连接和麦克风的准入

```ts
const prepared = await client.rtc.prepare({
  roomId,
  appSessionId,
  microphoneSourceId: sourceId,
  idempotencyKey: connectionRequestKey,
  timeoutMs: 15000,
});
```

`client.rtc.prepare`的选项与`client.rtc.connect`相同，它在连接准入后、加入房间之前停下。传入`microphoneSourceId`会让这次准入同时覆盖麦克风，并在`prepared.microphonePublicationId`上返回音轨ID。如果`prepare`要求对`rtc.connection.create`进行用户同意确认，请使用`createProtocolConsentRequest`和`decideProtocolConsentRequest`完成确认后，以相同的`idempotencyKey`重试。不启动Agent的通话可以直接用`client.rtc.connect`，一次完成准入和加入。

## 3. 启动Agent

```ts
if (prepared.microphonePublicationId === null) {
  prepared.discard(); // nothing to start the Agent on: drop the admission without joining
  throw new Error("Connection admission did not return a microphonePublicationId.");
}

const agent = await client.rtc.agents.create({
  roomId,
  appSessionId,
  mode: "realtime",
  publicationIds: [prepared.microphonePublicationId],
  idempotencyKey: agentCreateKey,
});
```

OneSay在每次操作时均校验授权、用户同意、音频源、模型与预算。若要求用户同意，请确认后使用相同的`idempotencyKey`重试。Agent在加入房间之前启动，通话开始后就不再等待OneSay。

## 4. 加入房间并发布麦克风

```ts
const session = await prepared.join();
const microphone = await session.audio.publishLocalMicrophone();
```

`join()`通过LiveKit加入房间，返回的会话与`client.rtc.connect`返回的相同，`session.microphonePublicationId`也相同。准入后请尽快加入：加入Token自身的有效期限制这次加入，过期后`join()`返回`grant_missing`（403，不可重试）；这时请先停止Agent，再用新的`idempotencyKey`重新调用`client.rtc.prepare`。`publishLocalMicrophone()`直接采集并发布浏览器麦克风，无需额外服务端调用。

## 5. 播放Agent的声音

在浏览器自动播放策略要求时，请在用户手势回调中调用：

```ts
await session.audio.enablePlayback();
```

LiveKit按加入Token的默认订阅将Agent音频送达当前连接，SDK自动播放，无需单独发起订阅请求。通过`session.audio.onAgentStatesChanged`了解Agent的状态；通话期间不要轮询，通话结束后再用`client.rtc.agents.get`读取一次。

## 6. 停止和关闭

```ts
await microphone.stop();
await client.rtc.agents.stop(roomId, agent.agentExecutionId, { idempotencyKey: agentStopKey });
await session.close();
```

`create`与`stop`请使用不同的幂等键。所有中枢API请求共享每用户速率上限（`429 rate_limited`可稍后退避重试）。可通过`agents.get`读取`observedState`与`effectiveStoppedAt`确认停止完成。`session.close()`仅在本地断开连接；如需在服务端撤销连接，请调用`client.rtc.revoke`。

## 浏览器访客通话（免登录）

面向未登录的公开网页访客，建议由后端签发短期访客Token，并在浏览器端调用`connectGuestAgentCall`：

```ts
import { connectGuestAgentCall } from "@onesay/sdk";

const call = await connectGuestAgentCall({
  tokenSource: async () => {
    const res = await fetch("/api/onesay/guest-token", { method: "POST" });
    return res.json();
  },
  publishMicrophone: true,
});

await call.enableAudioPlayback();
// 可通过 call.setAgentAudioMuted(true) 或 call.setMicrophoneMuted(true) 在本地静音
await call.close();
```

## 常见问题

| 错误 / 现象 | 含义与处理 |
| --- | --- |
| 要求用户同意的错误 | 完成用户同意确认后，使用相同的`idempotencyKey`重试 |
| `connect`返回`grant_missing`（403）或`room_closed`（409） | 入会被拒绝或房间已关闭——请先重新获取授权，不要直接重试 |
| `connect`返回可重试的`client_network_unavailable`并携带`resourceId` | 网络不可达——使用新的`idempotencyKey`重新连接，并撤销之前的准入或待其过期 |
| `publishLocalMicrophone`返回`client_permission_denied`或`client_device_not_found` | 麦克风权限被拒绝或未检测到麦克风——待用户调整后再重试 |
| `publishLocalMicrophone`返回可重试的`resource_busy` | 麦克风正被其他采集占用 |
| `publishLocalMicrophone`返回可重试的`client_audio_capture_failed` | 其他采集失败原因（例如指定的`deviceId`已断开） |

## 下一步

- [SDK参考（英文）](REFERENCE.md)
- [OneSay JavaScript SDK文档](https://developers.onesay.com/zh-CN/docs/reference/javascript-sdk/)
- [`examples/rtc-agents.ts`](../examples/rtc-agents.ts)
- [OneSay ESP32 SDK](https://github.com/OneSay-AI/onesay-esp32-sdk)
