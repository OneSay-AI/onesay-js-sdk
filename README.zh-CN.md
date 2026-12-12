<picture><source media="(prefers-color-scheme: dark) and (max-width: 600px)" srcset="assets/banner-dark-640.png"><source media="(prefers-color-scheme: light) and (max-width: 600px)" srcset="assets/banner-light-640.png"><source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark-1280.png"><img alt="OneSay JavaScript SDK：面向Web和Node.js应用的实时语音" src="assets/banner-light-1280.png" width="100%"></picture>

# OneSay JavaScript SDK

为Web与Node.js应用接入OneSay语音能力：RTC实时会话、访客AI Agent通话、语音任务及中枢API客户端，使用TypeScript编写。

**预览版** · TypeScript · 接口协议5（可选协议6–8） · [English](README.md) | [简体中文](README.zh-CN.md)

> 预览期间API可能变化。

## 功能

| 能力 | 说明 |
| --- | --- |
| 访客AI Agent通话 | 通过`connectGuestAgentCall`让浏览器访客免登录接入AI Agent通话（支持后端`tokenSource`或直接通话链接，浏览器不持有API密钥），支持本地静音Agent音频、自动重连，以及观察和更新访客内容同意（`grantVisitorContentConsent`、`withdrawVisitorContentConsent`） |
| LiveKit `TokenSource`桥接 | 通过`createOneSayTokenSource`创建加入前`OneSayTokenSource`（支持访客、带HTTP 202重试的已认证模式与设备模式），供`@onesay/react-native`等上游LiveKit `TokenSource`调用方直接组合 |
| RTC会话 | 连接时一并准入麦克风并加入房间，按加入令牌权限直接发布浏览器麦克风，通过默认订阅接收音频，支持本地静音或限制对端订阅并干净关闭会话 |
| RTC数据、流、RPC与数据轨道 | 按加入令牌的`canPublishData`权限通过媒体连接直接收发房间数据包、文本/字节流、对端RPC与命名数据轨道 |
| AI Agent | 在房间内创建、读取与停止AI Agent |
| 语音任务 | Realtime WebSocket传输，提供带类型的事件和错误、确认、重放积压与有上限的重连 |
| 音频工具 | 发送已采集的PCM16LE音频及采样缓冲区格式转换 |
| 中枢API | 支持Token提供器与服务端凭据认证，默认接口协议5（`SPEC_SHA256`），支持按需声明接口协议6–8（`CONTRACT_PROTOCOL_IDENTITIES[6]`–`[8]`，涵盖Agent定义与预设、语音控制、通话应用注册、访客内容同意、硬件配对与Webhook端点） |

## 环境要求

- **Node.js 22.12或更高版本。** 在Node.js 24上完成测试；语音任务与RTC使用全局`WebSocket`对象。
- **ES模块或CommonJS。** 本包构建为ES模块，可通过`import`或`require("@onesay/sdk")`加载。下方快速入门使用了顶层`await`，需要ES模块（在`package.json`中设置`"type": "module"`或使用`.mjs`/`.mts`）；在CommonJS中请将其放入`async`函数内。TypeScript在`moduleResolution`为`nodenext`（CommonJS项目需TypeScript 5.8及以上版本）、`bundler`或`node10`时均可解析类型。
- **OneSay账号和项目。** 客户端默认连接OneSay生产环境（`primary`区域），无需填写地址。如需使用`cell2`区域（`https://api.onesay.cloud/v1`与`wss://realtime.onesay.cloud/v1`），传入`region: "cell2"`（来自`SDK_REGIONS`）。如需连接自定义`/v1`地址，请先调用`setCustomEndpoints`，再传入`environment: "custom"`（不要同时传入`region`）。

## 安装

直接通过HTTPS从GitHub安装：

```bash
npm install git+https://github.com/OneSay-AI/onesay-js-sdk.git#v0.4.0
```

使用`git+https://`无需配置GitHub SSH密钥（npm简写`github:`通过SSH拉取）。

发布版本自带构建好的文件（`dist/`），安装时不会构建，也不会运行安装脚本。

这个包没有发布到npm。

## 快速入门

### 浏览器访客AI Agent通话

无需用户登录、浏览器端不持有API密钥即可接入AI Agent通话（推荐由自有后端签发短期Token）：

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

// ...

await call.close();
```

### 已认证RTC会话（`OneSayClient`）

使用返回当前有效Token的函数创建客户端并加入已授权房间：

```ts
import { OneSayClient } from "@onesay/sdk";

const client = new OneSayClient({
  tokenProvider: async () => fetchTokenFromYourServer(),
});

const session = await client.rtc.connect({
  roomId,
  appSessionId,
  idempotencyKey: connectionRequestKey,
  timeoutMs: 15000,
});

// ...

await session.close();
```

关键说明：

- **默认环境与可选区域：** 省略`environment`时自动连接OneSay生产环境；省略`region`时默认使用`primary`。传入`region: "cell2"`可切换至`SDK_REGIONS`中的`api.onesay.cloud`/`realtime.onesay.cloud`端点；无效或与显式端点冲突的`region`会以`message_invalid`失败关闭。
- **仅使用短期Token：** 浏览器切勿持有平台密钥或API密钥。每次发起中枢API请求都会调用`tokenProvider`（`OneSayClient`会拒绝`apiKey`选项并返回`authentication_required`，返回API密钥会以`token_invalid`失败，过期Token会以`token_expired`失败）。
- **用户同意确认：** 需要用户同意的操作会返回要求用户同意的错误；完成确认后使用相同的`idempotencyKey`重试。
- **本地断开与服务端撤销：** `session.close()`仅在本地断开连接；如需在服务端撤销连接，请调用`client.rtc.revoke`。

完整通话步骤请阅读[快速入门](docs/QUICKSTART.zh-CN.md)。

## 示例

请见[`examples`](examples)：

| 示例 | 说明 |
| --- | --- |
| [`examples/canonical-pcm.ts`](examples/canonical-pcm.ts) | 准备待发送的PCM16LE音频 |
| [`examples/node-raw-pcm.ts`](examples/node-raw-pcm.ts) | 从Node.js发送原始PCM |
| [`examples/rtc-agents.ts`](examples/rtc-agents.ts) | 创建、读取与停止AI Agent |

## 文档

- [快速入门：在浏览器里进行AI Agent通话](docs/QUICKSTART.zh-CN.md)
- [SDK参考（英文）](docs/REFERENCE.md)
- [OneSay开发者文档与API参考](https://developers.onesay.com/zh-CN/)
- [更新日志](CHANGELOG.zh-CN.md)

`SDK_PUBLIC_API_OPERATIONS`描述中枢API的请求结构；高层类型化客户端见[功能](#功能)。

## 安全

请假定SDK、协议及连接材料均可被不受信任的客户端观察和复现。SDK内的检查不授予任何权限，所有鉴权、用户同意、委托与额度检查均由OneSay服务端统一执行。

切勿在应用中嵌入平台或服务商密钥，也不要在日志中输出真实凭据。

报告安全漏洞请见[SECURITY.zh-CN.md](SECURITY.zh-CN.md)。

## 参与贡献

请见[CONTRIBUTING.zh-CN.md](CONTRIBUTING.zh-CN.md)。

## 联系方式

- SDK咨询：`sdk@onesay.com`
- 安全报告：`security@onesay.com`（见[SECURITY.zh-CN.md](SECURITY.zh-CN.md)）

## 许可证

OneSay自身源代码采用Apache License 2.0，详见[LICENSE](LICENSE)与[NOTICE](NOTICE)。

第三方软件包保留各自许可证（包括`livekit-client`），列于[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
