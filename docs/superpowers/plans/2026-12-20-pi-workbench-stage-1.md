# Pi Workbench 阶段 1 可控开发 Agent 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 Pi Workbench 从只读 Agent 升级为可控开发 Agent：Agent 可以修改文件和执行命令，但每次写操作与命令执行都必须经过用户在界面上的批准。

**Architecture:** 继续使用 Electron 主进程内嵌 Pi SDK。权限判断在主进程完成：通过 Pi 的 `tool_call` 拦截器捕获 `edit`、`write`、`bash` 调用，经 IPC 推送审批请求到 Renderer，用户允许或拒绝后由主进程放行或阻止工具执行。Renderer 只展示审批信息，不接触文件系统。

**Tech Stack:** 现有原生 HTML/CSS/JavaScript（阶段 0 栈）、Pi SDK 1.10、Node.js 内置测试。

**Spec:** `docs/superpowers/specs/2026-12-20-pi-workbench-agent-application-plan.md`

## Global Constraints

- 阶段 1 不引入 React、Vite、Zustand 等新依赖
- 写入和命令操作必须逐次人工确认，不提供记住授权
- 权限判断只在 Electron 主进程与工具执行层完成
- 项目目录外路径全部拒绝；符号链接与硬链接沿用现有安全边界
- Renderer 不直接访问文件系统或执行命令
- 一次只允许一个活动任务；审批期间任务保持运行状态
- 用户拒绝后把拒绝原因交回模型，由模型决定改道或结束
- 最终交付必须真实启动应用并完成一次含审批的完整任务流程

## Review Focus

- 审批请求在模型流式输出期间到达时，界面不能卡死或丢失流式文本；由 Task 2 的 reducer 测试与 Task 3 真实运行验收覆盖
- 用户拒绝 `bash` 后，模型收到的是可理解的拒绝信息而不是崩溃；由 Task 2 拒绝回传测试覆盖
- `write` 试图写项目外路径或 `bash` 命令含高风险前缀时直接阻止，不弹审批；由 Task 1 权限规则测试覆盖
- 审批等待期间点击“停止任务”必须仍然有效；由 Task 2 停止与审批并发测试覆盖
- 审批面板长 Diff 或长命令显示完整且可滚动；由 Task 3 真实窗口验收覆盖

---

### Task 1: 主进程权限规则模块

**Files:**
- Create: `desktop/permission-rules.mjs`
- Create: `tests/permission-rules.test.mjs`

**Interfaces:**
- `classifyToolCall({ toolName, input, cwd }) -> { action: "allow" | "deny" | "confirm", reason?: string, summary: string }`
- `action: "allow"` 用于 `read`；`"deny"` 用于项目外写入、危险命令前缀；`"confirm"` 用于项目内 `edit`/`write`/`bash`
- `summary` 是给用户看的一行说明（文件路径或命令），Renderer 直接展示
- 高风险命令前缀黑名单：`rm -rf`、`sudo`、`chmod`、`chown`、`mkfs`、`dd if=`、`shutdown`、`reboot`

- [ ] **Step 1: 写失败测试**

  覆盖：`read` 返回 allow；`edit` 项目内返回 confirm 并带路径摘要；`write` 项目外返回 deny；`bash` 中 `npm test` 返回 confirm、`sudo xxx` 返回 deny；`bash` 缺少 command 字段返回 deny。

- [ ] **Step 2: 运行测试确认失败**

  Run: `node --test tests/permission-rules.test.mjs`，期望模块不存在错误。

- [ ] **Step 3: 实现 `classifyToolCall`**

  复用 `desktop/pi-session.mjs` 中的路径边界函数；命令黑名单用前缀匹配。不引入新依赖。

- [ ] **Step 4: 运行测试确认通过**

- [ ] **Step 5: 提交**

  ```bash
  git add desktop/permission-rules.mjs tests/permission-rules.test.mjs
  git commit -m "feat: 添加开发 Agent 工具权限规则"
  ```

### Task 2: 审批桥接与事件流扩展

**Files:**
- Modify: `desktop/pi-session.mjs`
- Modify: `desktop/pi-events.mjs`
- Modify: `desktop/workbench-state.mjs`
- Modify: `desktop/preload.cjs`
- Create: `tests/approval-flow.test.mjs`

**Interfaces:**
- `createPiSession({ cwd, onEvent, requestApproval })`：新增可选 `requestApproval(toolCall) -> Promise<{ approved: boolean, reason?: string }>`
- 新事件 `approval_request`（含 toolName、summary、详情）与 `approval_result`（approved/reason）
- `workbench-state` 新增状态 `waiting_for_approval`，任务结束后回到终态
- preload 新增 `approveTool(requestId, approved, reason?)` IPC 方法

- [ ] **Step 1: 写失败测试**

  覆盖：`edit` 调用触发 `requestApproval`，允许后工具执行、事件流含 `approval_request`/`approval_result`；拒绝后模型收到包含 reason 的工具失败结果且任务继续到 `agent_settled`；审批等待期间 `stop()` 有效。

- [ ] **Step 2: 运行测试确认失败**

- [ ] **Step 3: 在 `tool_call` 拦截器中接入权限规则与审批回调**

  规则为 deny 时直接返回 `{ block: true, reason }`；为 confirm 时 `await requestApproval(...)`，拒绝则同样 block 并带 reason；为 allow（read）直接放行。审批 Promise 要挂接会话的 abort 信号，任务停止时立即以拒绝收尾。

- [ ] **Step 4: 扩展状态与 IPC**

  reducer 处理 `approval_request`（进入 waiting_for_approval 并保存 pendingApproval）与 `approval_result`（回到 running 并清空）；preload 暴露 `approveTool`；主进程把审批回调路由到 Renderer 并等待回应。

- [ ] **Step 5: 运行全部测试确认通过**

- [ ] **Step 6: 提交**

  ```bash
  git add desktop/pi-session.mjs desktop/pi-events.mjs desktop/workbench-state.mjs desktop/preload.cjs tests/approval-flow.test.mjs
  git commit -m "feat: 实现工具审批桥接"
  ```

### Task 3: 审批界面与工具启用

**Files:**
- Modify: `desktop/main.mjs`
- Modify: `desktop/renderer.mjs`
- Modify: `desktop/index.html`
- Modify: `desktop/styles.css`

**Interfaces:**
- 工具集从 `["read"]` 扩展为 `["read", "edit", "write", "bash"]`
- 审批面板显示：工具名、目标路径或命令、edit 的 oldText/newText 摘要、允许/拒绝按钮
- 审批期间禁用发送按钮，停止按钮保持可用

- [ ] **Step 1: 主进程接入审批回调**

  `choose-project`/`initializeProject` 创建 Session 时传入 `requestApproval`：生成 requestId，`webContents.send("approval_request")`，挂起等待 Renderer 的 `approve-tool` IPC 回调或超时（默认 5 分钟拒绝）。窗口关闭或任务停止时未决审批自动拒绝。

- [ ] **Step 2: Renderer 实现审批面板**

  固定在助手输出区上方；`approval_request` 到达时渲染摘要与详情（可滚动 pre），按钮调用 `approveTool`。拒绝时可填原因（默认"用户拒绝了本次操作"）。

- [ ] **Step 3: 样式与布局**

  审批面板适配长文本滚动；审批中状态标签显示"等待确认"；不遮挡任务输入区。

- [ ] **Step 4: 全量测试 + 真实运行验收**

  `npm test` 通过后，启动应用执行完整链路：发送任务"在 notes.txt 追加一行今日日期"，确认审批面板出现 write 请求 → 允许 → 文件真实写入；再发"运行 ls"确认 bash 审批 → 拒绝 → Agent 收到拒绝并收尾。窗口内检查滚动、遮挡、按钮状态。依据 ai-development-rules 记录已验证/未验证。

- [ ] **Step 5: 提交**

  ```bash
  git add desktop
  git commit -m "feat: 启用开发工具与审批界面"
  ```

### Task 4: 文档与收尾

**Files:**
- Modify: `README.md`
- Modify: `docs/lessons/03-desktop-agent.md`
- Modify: `docs/learning-roadmap.md`

- [ ] **Step 1: 更新文档**

  说明阶段 1 能力（edit/write/bash + 逐次审批）、安全边界、运行方式与已知限制；勾选路线图对应项。

- [ ] **Step 2: 全量验证**

  `npm test`、真实应用启动、完整审批任务链路复验一遍。

- [ ] **Step 3: 提交并推送**

  ```bash
  git add README.md docs
  git commit -m "docs: 记录阶段 1 可控开发 Agent"
  git push origin main
  ```
