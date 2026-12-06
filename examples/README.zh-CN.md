# 示例

[English](README.md) | [简体中文](README.zh-CN.md)

每个示例均为简短的TypeScript文件，分别演示SDK的一项能力。导入这些文件不会启动媒体或发出网络请求。仓库内示例从`../src/index.js`导入；在自有应用中请从`@onesay/sdk`导入。

| 示例 | 说明 | 前置条件 |
| --- | --- | --- |
| [`canonical-pcm.ts`](canonical-pcm.ts) | 浏览器Token提供器与浮点采样转PCM16LE | 无 |
| [`node-raw-pcm.ts`](node-raw-pcm.ts) | 将原始PCM包装为音频源并处理信号积压确认 | 无 |
| [`rtc-agents.ts`](rtc-agents.ts) | 创建Agent、请求停止并读回服务端观察到的状态 | 已认证客户端及已授权房间、AppSession与音轨 |

[`rtc-browser/`](rtc-browser)是一个独立可运行的完整浏览器示例页面，附带独立README。

`rtc-agents.ts`不授予也不确认用户同意，创建与停止使用不同的幂等键，并且不会将已受理的停止请求直接视作已停止。
