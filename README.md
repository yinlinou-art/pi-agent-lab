# Pi Agent Lab

一个基于 [Pi](https://github.com/badlogic/pi-mono) 学习和实验 Agent 工程的开源项目。

项目从上下文管理开始，逐步探索 Agent Runtime、工具调用、浏览器操控和评测方法。这里既记录可运行的实验，也记录实现过程中的技术决策和学习笔记。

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
├── docs/
│   └── learning-roadmap.md
├── .gitignore
├── LICENSE
└── README.md
```

## 参与方式

项目目前以个人学习和公开实验为主。欢迎通过 Issue 分享问题、实验想法和改进建议。

## 许可证

本项目使用 MIT License，详见 [LICENSE](./LICENSE)。
