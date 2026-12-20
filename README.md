# Pi Agent Lab

一个基于 [Pi](https://github.com/badlogic/pi-mono) 学习和实验 Agent 工程的开源项目。

项目从一个可运行的最小 Agent 开始，当前正在验证 Pi SDK 在桌面应用中的集成方式。后续再加入权限审批、浏览器操作、上下文管理和评测方法。这里既记录可运行的实验，也记录实现过程中的技术决策和学习笔记。

> 当前状态：实验阶段，API 和目录结构都可能变化。

## 当前方向

- 使用 AI 设计和实现 Agent 产品
- 使用 Pi SDK 构建桌面端 Agent
- 设计工具权限、任务状态和结果验收
- 后续研究上下文管理和浏览器操控

## 学习路线

1. 用 AI 描述 Agent 场景、架构、约束和验收条件
2. 用 Pi SDK 接入桌面应用
3. 加入文件修改和命令执行审批
4. 增加会话记录和任务评测
5. 研究上下文管理和浏览器工具

## 项目结构

```text
pi-agent-lab/
├── desktop/
│   ├── main.mjs
│   ├── pi-events.mjs
│   ├── pi-session.mjs
│   ├── preload.mjs
│   ├── renderer.mjs
│   ├── workbench-state.mjs
│   ├── index.html
│   └── styles.css
├── mini-agent/
│   ├── agent-loop.mjs
│   └── demo.mjs
├── docs/
│   ├── lessons/
│   │   ├── 01-agent-loop.md
│   │   ├── 02-mini-agent.md
│   │   └── 03-desktop-agent.md
│   └── learning-roadmap.md
├── src/
│   └── context-stats.mjs
├── .pi/extensions/
│   └── context-inspector.ts
├── tests/
│   ├── agent-loop.test.mjs
│   ├── context-stats.test.mjs
│   ├── pi-events.test.mjs
│   ├── pi-session.test.mjs
│   └── workbench-state.test.mjs
├── package.json
├── package-lock.json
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

## 桌面应用阶段 1：可控开发 Agent

当前桌面应用在阶段 0 基础上启用了开发工具：

```bash
cd /Users/yinlin/pi-agent-lab
npm install
npm start
```

启动后选择项目目录，可以发送涉及以下工具的任务：

- `read` 读取项目文件（默认允许）
- `edit` / `write` 修改和写入文件（每次弹出确认）
- `bash` 执行开发命令（每次弹出确认，高风险命令直接阻止）

Agent 请求修改文件或执行命令时，界面会显示审批面板，包含操作摘要和详情，用户点击“允许”或“拒绝”后才会继续。项目目录外的写入会被直接拒绝。

当前限制：

- 审批逐次确认，不提供“记住授权”
- 审批超时 5 分钟后自动拒绝
- 没有实现 Git 检查点和修改撤销
- 没有浏览器操作

详细说明见 [第三课：把 Pi SDK 接入桌面应用](./docs/lessons/03-desktop-agent.md)。

## 桌面应用阶段 0

当前桌面验证版本使用 Electron 主进程直接集成 Pi SDK：

```bash
cd /Users/yinlin/pi-agent-lab
npm install
npm start
```

启动后选择项目目录，输入只读任务即可查看模型输出和工具事件。

详细说明见 [第三课：把 Pi SDK 接入桌面应用](./docs/lessons/03-desktop-agent.md)。

当前版本只启用 `read` 工具，不会修改文件，也不会执行 Shell 命令。文件修改和命令执行会在后续阶段加入审批桥接后再开放。

## 上下文统计实验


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

下一步是实现文件修改和 Shell 命令的人工确认，再让 Agent 执行完整的软件开发任务。


## 许可证

本项目使用 MIT License，详见 [LICENSE](./LICENSE)。
