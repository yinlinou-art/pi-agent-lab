# Pi Agent Lab

一个基于 [Pi](https://github.com/badlogic/pi-mono) 学习和实验 Agent 工程的开源项目。

项目从一个可运行的最小 Agent 开始，逐步探索 Agent Runtime、上下文管理、工具调用、浏览器操控和评测方法。这里既记录可运行的实验，也记录实现过程中的技术决策和学习笔记。

> 当前状态：实验阶段，API 和目录结构都可能变化。

## 当前方向

- 观察 Agent 上下文的组成和变化
- 记录上下文压缩的耗时、Token 使用和结果
- 对比不同的上下文压缩策略
- 研究如何让浏览器工具以更少的上下文完成可靠操作

## 学习路线

1. 理解 Agent Loop、消息结构和工具调用
2. 使用 Pi 扩展接口读取和调整上下文
3. 实现 Context Inspector
4. 建立压缩策略评测
5. 研究浏览器页面信息提取和操作恢复

## 项目结构

```text
pi-agent-lab/
├── mini-agent/
│   ├── agent-loop.mjs
│   └── demo.mjs
├── docs/
│   ├── lessons/
│   │   ├── 01-agent-loop.md
│   │   └── 02-mini-agent.md
│   └── learning-roadmap.md
├── src/
│   └── context-stats.mjs
├── .pi/extensions/
│   └── context-inspector.ts
├── tests/
│   ├── agent-loop.test.mjs
│   └── context-stats.test.mjs
├── .gitignore
├── LICENSE
└── README.md
```

## 第一课：使用 AI 开发 Agent 应用

先阅读 [第二课：使用 AI 开发 Agent 应用](./docs/lessons/02-mini-agent.md)。这一阶段不要求手写代码，重点是学习如何描述场景、确定架构、设定约束、要求 AI 实现，并通过测试和实验验收结果。

仓库里的 `mini-agent` 是 AI 生成的参考实现。你可以运行它观察流程，也可以直接让我解释、修改或扩展它：

```bash
cd /Users/yinlin/pi-agent-lab
node mini-agent/demo.mjs
```


项目当前提供一个 Pi Extension，用于观察最近一次发送给模型的上下文。

在项目目录中启动 Pi 时加载项目扩展：

```bash
cd /Users/yinlin/pi-agent-lab
pi --approve
```

发送一条消息后，输入：

```text
/context-stats
```

需要查看最近一次压缩时，输入：

```text
/compact-stats
```

命令会展示：

- 各类消息的数量
- 各类消息中的文本字符数
- 文本字符总数
- Pi 当前报告的上下文 Token 使用量
- 当前占用状态、主要占用来源和一条建议
- 最近一次压缩的成功状态、触发原因和耗时
- 最近一次压缩前后的 Token 数量，以及可计算时的减少比例

## 当前限制

当前版本只保存最近一次模型请求和最近一次压缩的统计结果，不保存历史趋势。压缩完成后 Pi 可能暂时没有可用的上下文 Token 估算，插件会显示“暂不可用”。文本字符数用于理解上下文组成，不能替代模型实际 Token 统计。

全局安装版本是项目扩展的复制版本。修改项目中的扩展后，需要再次同步到 `~/.pi/agent/extensions/pi-agent-lab-context-inspector/`，否则其他目录启动的 Pi 仍会使用旧版本。

## 下一步实验

下一步是保存多次压缩记录，绘制上下文增长和压缩耗时趋势，再使用固定任务比较默认压缩与提前裁剪的效果。


## 许可证

本项目使用 MIT License，详见 [LICENSE](./LICENSE)。
