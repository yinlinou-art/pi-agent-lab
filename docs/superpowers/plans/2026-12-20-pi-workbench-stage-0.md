# Pi Workbench 阶段 0 桌面技术验证实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 创建一个 Electron 技术验证应用，在主进程内集成 Pi SDK，选择项目目录后发送任务，流式显示模型文本和工具事件，并支持停止任务。

**Architecture:** Electron Renderer 只负责界面，通过 preload 暴露受限 IPC API。Electron Main Process 创建并管理 Pi `AgentSession`，将 Pi 事件转换成稳定的桌面事件，再转发给 Renderer。阶段 0 只启用 Pi 的 `read` 工具，避免在尚未完成审批桥接前执行文件写入或 Shell 命令。

**Tech Stack:** Electron 45、`@earendil-works/pi-coding-agent` 1.10、原生 HTML/CSS/JavaScript、Node.js 内置测试。

**Spec:** `docs/superpowers/specs/2026-12-20-pi-desktop-agent-design.md`

## Global Constraints

- 阶段 0 不实现浏览器操作、权限审批、历史会话和安装包
- 直接复用 Pi SDK，不复制 Pi 的 Agent Loop
- 第一版只做单项目、单活动任务
- 不新增数据库
- 不引入云端服务
- Renderer 不直接访问文件系统或执行命令
- 阶段 0 只向 Pi 暴露 `read` 工具
- Pi SDK 的 Session 适配器放在主进程的独立模块中
- 所有 Agent Session 都必须有释放和异常处理

## Review Focus

- 用户在没有选择项目目录时发送任务，界面应拒绝请求并给出明确提示。由 Task 3 的 Renderer 验收检查覆盖。
- Pi SDK 初始化或模型凭证缺失，界面应显示错误并保持可重新选择项目。由 Task 2 的错误事件测试和 Task 3 的集成检查覆盖。
- 模型流式文本包含多段更新时，界面应追加内容而不是覆盖。由 Task 2 的事件映射测试和 Task 3 的手动启动检查覆盖。
- 用户重复点击发送或在运行中再次发送，应用应拒绝第二个并发任务。由 Task 2 的 Session 控制测试覆盖。
- 用户停止任务后，状态应在 Pi 结束事件到达后变为 stopped，不能因为点击立即假报完成。由 Task 2 的生命周期测试覆盖。

---

### Task 1: 创建 Electron 最小应用壳

**Files:**
- Create: `package.json`
- Create: `desktop/main.mjs`
- Create: `desktop/preload.mjs`
- Create: `desktop/renderer.mjs`
- Create: `desktop/index.html`
- Create: `desktop/styles.css`
- Modify: `.gitignore`

**Interfaces:**
- Produces an Electron application entrypoint at `desktop/main.mjs` and a preload API named `window.piWorkbench`.
- The preload API exposes `chooseProject()`, `sendPrompt(message)`, `stopTask()`, and `onEvent(listener)`.
- Task 3 consumes these APIs without accessing Node.js APIs from Renderer.

- [ ] **Step 1: Create `package.json` with scripts and dependencies**

  Add `start` using `electron .`, `test` using `node --test tests/*.test.mjs`, and runtime dependencies `electron@^45.8.2` and `@earendil-works/pi-coding-agent@^1.10.0`. Keep the package as ESM with `desktop/main.mjs` as the Electron entrypoint.

- [ ] **Step 2: Write the failing application smoke command**

  Run `npm install`, then run `npm start -- --headless` with a bounded timeout. The check must establish that Electron can load `desktop/main.mjs` without a module or preload error. It may report that no model is configured later when a session is created, but application startup itself must remain alive until the bounded test ends.

- [ ] **Step 3: Implement the minimal BrowserWindow and preload bridge**

  `desktop/main.mjs` creates a `BrowserWindow` with `contextIsolation: true` and `nodeIntegration: false`, loads `desktop/index.html`, and registers placeholder IPC handlers. `desktop/preload.mjs` exposes only the four named methods through `contextBridge`. `desktop/renderer.mjs` renders the initial empty state and does not import Node modules.

- [ ] **Step 4: Verify the shell**

  Run `npm test` and repeat the bounded Electron startup check. Expected result is a clean app startup and no Renderer access to `require`, `process`, or filesystem APIs.

- [ ] **Step 5: Commit**

  ```bash
  git add package.json package-lock.json desktop .gitignore
  git commit -m "feat: 创建 Pi Workbench Electron 应用壳"
  ```

### Task 2: 实现 Pi SDK Session 适配器和事件映射

**Files:**
- Create: `desktop/pi-session.mjs`
- Create: `desktop/pi-events.mjs`
- Create: `tests/pi-events.test.mjs`
- Create: `tests/pi-session.test.mjs`

**Interfaces:**
- `mapPiEvent(event) -> WorkbenchEvent | null` in `desktop/pi-events.mjs`.
- `createPiSession({ cwd, onEvent }) -> Promise<{ prompt(message): Promise<void>, stop(): Promise<void>, dispose(): void }>` in `desktop/pi-session.mjs`.
- `WorkbenchEvent` uses only these types in stage 0: `session_ready`, `status`, `text_delta`, `tool_start`, `tool_end`, `task_end`, `error`.
- `createPiSession` creates `createAgentSession({ cwd, resourceLoader, initialActiveToolNames: ["read"] })` and configures `DefaultResourceLoader` with `noExtensions: true`, `noSkills: true`, `noPromptTemplates: true`, and `noThemes: true`.

- [ ] **Step 1: Write event mapping tests**

  Add tests that map `message_update` text deltas to `{ type: "text_delta", delta }`, `tool_execution_start` to `tool_start`, `tool_execution_end` to `tool_end`, `agent_settled` to `task_end`, and an assistant error in `agent_end.messages` to `error`. Unknown events map to `null`.

- [ ] **Step 2: Run event tests to verify they fail**

  Run `node --test tests/pi-events.test.mjs`. Expected result is a missing-module or missing-function failure for `mapPiEvent`.

- [ ] **Step 3: Implement `mapPiEvent(event)`**

  Keep only the stable fields needed by the UI. Do not pass raw Pi event objects through IPC. Text deltas must preserve order and tool events must include the tool name and optional error status.

- [ ] **Step 4: Write Session lifecycle tests**

  Test that a session wrapper rejects a second prompt while one prompt is active, calls `session.abort()` from `stop()`, and calls `session.dispose()` exactly once. Use a fake session factory so tests do not call a real model provider.

- [ ] **Step 5: Run lifecycle tests to verify they fail**

  Run `node --test tests/pi-session.test.mjs`. Expected result is a missing-module or missing-function failure for `createPiSession`.

- [ ] **Step 6: Implement `createPiSession({ cwd, onEvent })`**

  Create the SDK session, subscribe before sending prompts, map every received event, and emit `session_ready` after initialization. Keep an internal `running` flag, reject concurrent prompts, translate prompt failures to `error`, emit `task_end` after the run settles, and dispose the session in a safe idempotent method.

- [ ] **Step 7: Run the Session tests and full existing suite**

  Run `node --test tests/pi-events.test.mjs tests/pi-session.test.mjs tests/*.test.mjs`. Expected result is all tests passing without provider network access.

- [ ] **Step 8: Commit**

  ```bash
  git add desktop/pi-session.mjs desktop/pi-events.mjs tests/pi-events.test.mjs tests/pi-session.test.mjs
  git commit -m "feat: 集成 Pi SDK 会话适配器"
  ```

### Task 3: 连接 IPC 和桌面界面

**Files:**
- Modify: `desktop/main.mjs`
- Modify: `desktop/preload.mjs`
- Modify: `desktop/renderer.mjs`
- Modify: `desktop/index.html`
- Modify: `desktop/styles.css`
- Create: `tests/workbench-state.test.mjs`

**Interfaces:**
- Main process handles `choose-project`, `send-prompt`, and `stop-task` IPC calls.
- Renderer receives mapped `WorkbenchEvent` values only.
- Renderer state uses `idle | selecting | running | stopping | completed | failed | stopped`.

- [ ] **Step 1: Write state transition tests**

  Cover `session_ready -> idle`, `text_delta` appending to the current assistant text, `tool_start -> running`, `task_end` with success -> `completed`, `task_end` after stop -> `stopped`, and `error -> failed`.

- [ ] **Step 2: Run state tests to verify they fail**

  Run `node --test tests/workbench-state.test.mjs`. Expected result is a missing-module or missing-function failure for the state reducer.

- [ ] **Step 3: Implement the minimal main-process IPC handlers**

  `choose-project` uses Electron's directory picker and creates one Pi session for the selected directory. `send-prompt` rejects when no session exists or a task is running. `stop-task` changes the internal status to stopping and awaits the Session wrapper's `stop()` method. Renderer receives only mapped events through `webContents.send`.

- [ ] **Step 4: Implement the Renderer interface**

  Show project path, task input, send button, stop button, current status, assistant text, and a chronological tool event list. Disable send while running and disable stop while idle. Display session and model errors in the same event area.

- [ ] **Step 5: Implement and test the state reducer**

  Add `desktop/workbench-state.mjs` with a pure `reduceWorkbenchState(state, event)` function. Renderer uses this reducer for every event instead of mutating UI state ad hoc.

- [ ] **Step 6: Run the full test suite and launch check**

  Run `npm test`. Then run the Electron app in an isolated headless or background check, select no project, and verify the initial window state loads without errors. A visible UI inspection is outside this background verification and will be reported separately if unavailable.

- [ ] **Step 7: Commit**

  ```bash
  git add desktop tests/workbench-state.test.mjs
  git commit -m "feat: 连接 Pi Agent 桌面界面"
  ```

### Task 4: 阶段 0 验收和文档

**Files:**
- Modify: `README.md`
- Modify: `docs/learning-roadmap.md`
- Create: `docs/lessons/03-desktop-agent.md`

**Interfaces:**
- Documentation provides the exact commands to install dependencies and start the desktop app.
- Documentation states that stage 0 only enables the read tool and does not provide approval for writes or shell commands.

- [ ] **Step 1: Document the desktop verification workflow**

  Explain project selection, prompt sending, event timeline, stop behavior, the Pi SDK integration boundary, and the stage 0 read-only limitation.

- [ ] **Step 2: Run the documented commands**

  Run `npm install`, `npm test`, and `npm start`. Record any platform limitation without claiming an unrun verification passed.

- [ ] **Step 3: Commit and push the verified stage**

  ```bash
  git add README.md docs/learning-roadmap.md docs/lessons/03-desktop-agent.md
  git commit -m "docs: 记录 Pi Workbench 桌面验证流程"
  git push
  ```
