# 示例

[English](README.md) | [简体中文](README.zh-CN.md)

每个示例都是一个简短的TypeScript文件，展示SDK的一个部分。导入它们不会启动媒体，也不会发出请求。它们从`../src/index.js`导入，所以请在这个仓库里阅读，在你自己的应用里使用包名。

| 示例 | 内容 | 需要 |
| --- | --- | --- |
| [`canonical-pcm.ts`](canonical-pcm.ts) | 浏览器Token提供器，以及把浮点采样转换为PCM16LE | 无 |
| [`node-raw-pcm.ts`](node-raw-pcm.ts) | 把原始PCM包装成音频源，以及信号积压的确认 | 无 |
| [`rtc-agents.ts`](rtc-agents.ts) | 创建Agent、请求停止并读回服务器观察到的状态 | 一个客户端，以及应用提供的已授权房间、AppSession和音轨 |

[`rtc-browser/`](rtc-browser)是一个可以直接运行的完整页面，有自己的README。发布版本还没有在浏览器中运行过。

`rtc-agents.ts`不授予也不确认用户同意，创建和停止使用不同的Key。停止请求被接受，不会被当作已经停止。
