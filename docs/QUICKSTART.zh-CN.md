# 快速入门：在浏览器里进行AI Agent通话

[English](QUICKSTART.md) | [简体中文](QUICKSTART.zh-CN.md)

本指南把浏览器连接到房间，发布麦克风，启动AI Agent并播放它的声音。

**当前状态。** 下面的代码按顺序展示这些调用。它还没有按原样在发布后的包上运行过，请把它看作一次通话的大致结构，而不是经过测试的示例。

## 准备工作

- OneSay账号和项目，并有Agent额度，以及OneSay提供给你的中枢API和Realtime地址。
- 已登录用户的短期访问Token，由你的登录流程从OneSay的登录服务获取，绝不能是API密钥（见[README](../README.zh-CN.md#快速入门)）。浏览器绝不能持有平台密钥。目前还不支持在你自己的页面上登录，请随账号向OneSay咨询。
- 通过控制台或API创建的房间、AppSession和麦克风的音频源。

## 1. 创建客户端

```ts
import { OneSayClient, setCustomEndpoints } from "@onesay/sdk";

setCustomEndpoints({ controlApi: yourControlApiUrl, realtime: yourRealtimeUrl });

const client = new OneSayClient({
  environment: "custom",
  tokenProvider: async () => fetchTokenFromYourServer(),
});
```

两个地址都以`/v1`结尾，按OneSay提供的形式传入（见[README](../README.zh-CN.md#快速入门)）。这些步骤用到顶层`await`，所以要在ES模块中运行；这个包也能在CommonJS中加载（`require("@onesay/sdk")`），这时请把同样的代码放进一个`async`函数。

## 2. 加入房间并发布麦克风

```ts
const session = await client.rtc.connect({
  roomId,
  appSessionId,
  idempotencyKey: connectionRequestKey,
  timeoutMs: 15000,
});

const microphone = await session.audio.publishMicrophone({ sourceId });
```

`publishMicrophone`会先请求当前的发布权限，然后才使用浏览器的麦克风。

## 3. 启动Agent

```ts
const agent = await client.rtc.agents.create({
  roomId,
  appSessionId,
  mode: "realtime",
  publicationIds: [microphone.publication.publicationId],
  maxDurationSeconds: 120,
  idempotencyKey: agentCreateKey,
});
```

服务器在每次操作时都会检查授权、用户同意、音频源、模型和预算。如果它要求用户同意，请完成确认，然后用同一个Key重试。

## 4. 播放Agent的声音

从Agent的`playback`读取它的输出音轨，并订阅。第一次订阅前`expectedPolicyVersion`为`0`，之后使用上一次调用返回的`policyVersion`：

```ts
const current = await client.rtc.agents.get(roomId, agent.agentExecutionId);
const output = current.playback?.facts.outputPublicationId;

if (output) {
  await session.audio.setSubscriptions({
    publicationIds: [output],
    expectedPolicyVersion,
    idempotencyKey: subscriptionKey,
  });
}
```

如果浏览器有要求，请在用户手势中直接调用`session.audio.enablePlayback()`。`playback`可能为null，表示暂时未知，请再次读取，直到它出现。

## 5. 停止和关闭

```ts
await client.rtc.agents.stop(roomId, agent.agentExecutionId, { idempotencyKey: agentStopKey });
await session.close();
```

通话期间读取Agent状态请不要比约每10秒一次更频繁，或者改用事件：频繁读取时曾观察到通话提前结束。创建和停止要使用不同的Key。停止请求被接受，不表示Agent已经停止：请从`agents.get`读取`observedState`和`effectiveStoppedAt`。本地`closed`也不表示服务器已经撤销连接。

## 常见问题

| 现象 | 含义 |
| --- | --- |
| 要求用户同意的错误 | 完成用户同意确认，然后重试 |
| 可重试的`client_network_unavailable`，带`resourceId` | 加入被拒绝。新的连接要使用新的Key，并撤销之前的准入或让它过期 |
| `publishMicrophone`返回可重试的`resource_busy` | 麦克风被其他采集占用。SDK不会抢占它 |

## 下一步

- [SDK参考（英文）](REFERENCE.md)
- [`examples/rtc-agents.ts`](../examples/rtc-agents.ts)
- [OneSay ESP32 SDK](https://github.com/OneSay-AI/onesay-esp32-sdk)，让设备成为Agent的麦克风和扬声器。它也是私有仓库，访问权限单独提供
