<picture><source media="(prefers-color-scheme: dark) and (max-width: 600px)" srcset="assets/banner-dark-640.png"><source media="(prefers-color-scheme: light) and (max-width: 600px)" srcset="assets/banner-light-640.png"><source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark-1280.png"><img alt="OneSay JavaScript SDK：面向Web和Node.js应用的实时语音" src="assets/banner-light-1280.png" width="100%"></picture>

# OneSay JavaScript SDK

为你的Web或Node.js应用加上OneSay语音：语音任务、RTC实时会话和AI Agent控制，使用TypeScript编写。

**预览版** · TypeScript · [English](README.md) | [简体中文](README.zh-CN.md)

> 预览期间API可能变化。

## 功能

| 能力 | 内容 |
| --- | --- |
| 语音任务 | Realtime WebSocket传输，提供带类型的事件和错误、确认、积压与重放，以及有上限的重连 |
| 音频 | 发送你已经采集好的PCM16LE音频；转换工具处理你提供的采样缓冲区 |
| RTC会话 | 连接时一并准入麦克风并加入房间，按加入令牌权限直接发布浏览器麦克风，通过LiveKit默认订阅接收音频，本地按对端静音或限制订阅权限，以及关闭会话 |
| RTC数据、流、RPC和数据轨道 | 按加入令牌的`canPublishData`权限通过媒体连接直接收发房间数据包、文本与字节流、对端RPC和命名数据轨道，无需额外服务端调用 |
| AI Agent | 在房间里创建、读取和停止Agent |
| 访客AI Agent通话 | 用`connectGuestAgentCall`让浏览器访客免登录接入AI Agent通话（支持后端`tokenSource`或直接通话链接模式，浏览器不持有API密钥），支持本地静音Agent音频、自动重连，以及实时观察和更新访客内容同意（`grantVisitorContentConsent`、`withdrawVisitorContentConsent`） |
| 中枢API | 环境选择、Token提供器与服务端凭据认证、默认接口协议5（`SPEC_SHA256`）、可选接口协议6声明（`CONTRACT_PROTOCOL_IDENTITIES[6]`，涵盖Agent定义、语音控制、通话应用注册、访客内容同意和Webhook端点）以及有上限的请求 |

## 环境要求

- **Node.js 22.12或更高版本。** 我用Node.js 24测试。语音任务和RTC使用全局`WebSocket`，Node.js 22及以上版本提供这个对象。
- **ES模块或CommonJS。** 这个包以ES模块构建，两种方式都能加载：在ES模块中用`import`导入，或在CommonJS中用`require("@onesay/sdk")`（Node.js 22.12及以上版本会通过`require`加载ES模块构建）。下面的快速入门用到顶层`await`，这需要ES模块（在`package.json`中设置`"type": "module"`，或使用`.mjs`或`.mts`文件）；在CommonJS文件中，请把这些代码放进一个`async`函数。TypeScript在`moduleResolution`为`nodenext`、`bundler`或`node10`时都能解析这个包的类型。通过`require`加载ES模块需要Node.js 20.19或22.12及以上版本（我只在Node.js 24上测试过）；在CommonJS项目中使用TypeScript的`--module nodenext`需要TypeScript 5.8及以上版本。
- **浏览器：** 这个包自带的测试在Node.js中运行。`examples/rtc-browser`尚未按发布形态在浏览器中运行过。
- **OneSay账号和项目，以及OneSay提供给你的中枢API和Realtime地址。** 请把它们传给`setCustomEndpoints`，并使用`environment: "custom"`。生产环境目前尚未开放。

## 安装

**这个仓库是私有的**。访问权限由OneSay提供，`npm install`会通过HTTPS用你的Git凭据获取它，这些凭据必须具备该权限（例如在Git凭据助手中保存的GitHub个人访问Token）。

```bash
npm install git+https://github.com/OneSay-AI/onesay-js-sdk.git#v0.3.0
```

npm更短的`github:OneSay-AI/onesay-js-sdk`写法通过SSH获取，需要在你的GitHub账号上配置SSH密钥。

发布版本自带构建好的文件（`dist/`），安装时不会构建，也不会运行安装脚本。

这个包没有发布到npm。

## 快速入门

用一个返回当前Token的函数创建客户端，然后连接到已经创建好的房间。

```ts
import { OneSayClient, setCustomEndpoints } from "@onesay/sdk";

setCustomEndpoints({ controlApi: yourControlApiUrl, realtime: yourRealtimeUrl });

const client = new OneSayClient({
  environment: "custom",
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

在调用`setCustomEndpoints`之前，`environment: "custom"`会被拒绝，错误信息会说明这一点。

两个地址都按OneSay提供的形式传入，带上`/v1`路径：`https://<中枢API主机>/v1`和`wss://<Realtime主机>/v1`，末尾不要加斜杠。SDK会把每个请求的路径（例如`/rooms`）直接接在中枢API地址后面，所以没有`/v1`的地址找不到任何接口。

`fetchTokenFromYourServer`由你实现：浏览器绝不能持有平台密钥。在浏览器中，`tokenProvider`返回已登录用户的短期访问Token，由你的登录流程从OneSay的登录服务获取（授权码加PKCE，通过你所在环境的登录客户端）。它绝不能是API密钥：`OneSayClient`会拒绝`apiKey`选项（`authentication_required`），`tokenProvider`返回API密钥时会以`token_invalid`失败。SDK每次发起中枢API请求都会重新调用`tokenProvider`，所以请返回当前有效的Token；过期的Token会以`token_expired`失败。**目前还不支持在你自己的页面上登录**：现在用户在OneSay控制台中登录，所以需要这种Token的代码还不能单独在你自己的页面上运行。请随账号向OneSay咨询。`close()`只断开连接：不发送撤销请求，也不需要确认，返回结果中的`state`是最后一次读到的状态。要自己在服务器上结束连接，请调用`client.rtc.revoke`；`revoking`状态并不表示撤销已经生效。需要用户同意的操作会返回要求用户同意的响应：完成确认后再重试。

如需了解一次AI Agent通话从启动到停止的全过程，请阅读[快速入门](docs/QUICKSTART.zh-CN.md)。

## 示例

请见[`examples`](examples)：

| 示例 | 内容 |
| --- | --- |
| [`examples/canonical-pcm.ts`](examples/canonical-pcm.ts) | 准备待发送的PCM |
| [`examples/node-raw-pcm.ts`](examples/node-raw-pcm.ts) | 从Node.js发送原始PCM |
| [`examples/rtc-agents.ts`](examples/rtc-agents.ts) | 创建和停止Agent |

## 文档

- [快速入门：在浏览器里进行AI Agent通话](docs/QUICKSTART.zh-CN.md)
- [SDK参考（英文）](docs/REFERENCE.md)
- [更新日志](CHANGELOG.zh-CN.md)

`SDK_PUBLIC_API_OPERATIONS`描述中枢API的请求结构，不代表这个包封装的范围：有类型的客户端见“功能”一节，其他操作在这里没有类型化的客户端。

## 安全

请假定SDK、它的协议和它处理的所有连接材料都是公开的，都可能被不受信任的客户端复现。SDK里的检查不授予任何权限：OneSay服务器对每个客户端都执行相同的检查，包括绕过这个SDK的客户端。

绝不要把平台或服务商的密钥写进应用，也不要在日志里记录真实凭据。

报告安全漏洞请见[SECURITY.zh-CN.md](SECURITY.zh-CN.md)。

## 参与贡献

请见[CONTRIBUTING.zh-CN.md](CONTRIBUTING.zh-CN.md)。

## 联系方式

关于这个SDK的问题：`sdk@onesay.com`。报告安全问题：`security@onesay.com`，见[SECURITY.zh-CN.md](SECURITY.zh-CN.md)。

## 许可证

OneSay自己的源代码采用Apache License 2.0，详见[LICENSE](LICENSE)和[NOTICE](NOTICE)。

这个SDK使用的第三方软件包保留各自的许可证，其中包括`livekit-client`，并列在[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)中。
