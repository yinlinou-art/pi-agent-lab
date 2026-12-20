import { constants } from "node:fs";
import { access, lstat, open, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import {
  createAgentSession,
  createReadToolDefinition,
  DefaultResourceLoader,
  getAgentDir,
  SessionManager,
} from "@earendil-works/pi-coding-agent";
import { mapPiEvent } from "./pi-events.mjs";
import { classifyToolCall } from "./permission-rules.mjs";

export function isPathWithinRoot(root, target) {
  const rootPath = resolve(root);
  const targetPath = resolve(target);
  const pathFromRoot = relative(rootPath, targetPath);
  return pathFromRoot === ""
    || (!pathFromRoot.startsWith("..") && !isAbsolute(pathFromRoot));
}

export async function resolveSafeReadPath(cwd, requestedPath) {
  const rootPath = await realpath(cwd);
  const requestedAbsolutePath = isAbsolute(requestedPath)
    ? resolve(requestedPath)
    : resolve(rootPath, requestedPath);
  const canonicalPath = await realpath(requestedAbsolutePath);
  if (!isPathWithinRoot(rootPath, canonicalPath)) {
    throw new Error("只能读取当前项目目录中的文件");
  }
  const fileInfo = await lstat(canonicalPath);
  if (fileInfo.isFile() && fileInfo.nlink > 1) {
    throw new Error("不允许读取硬链接文件");
  }
  return canonicalPath;
}

export async function isReadPathAllowed(cwd, requestedPath) {
  try {
    await resolveSafeReadPath(cwd, requestedPath);
    return true;
  } catch {
    return false;
  }
}

function createSafeReadToolDefinition(cwd) {
  return createReadToolDefinition(cwd, {
    operations: {
      access: async (absolutePath) => {
        await resolveSafeReadPath(cwd, absolutePath);
        await access(absolutePath);
      },
      readFile: async (absolutePath) => {
        const safePath = await resolveSafeReadPath(cwd, absolutePath);
        const handle = await open(safePath, constants.O_RDONLY | constants.O_NOFOLLOW);
        try {
          const fileInfo = await handle.stat();
          if (fileInfo.isFile() && fileInfo.nlink > 1) {
            throw new Error("不允许读取硬链接文件");
          }
          return handle.readFile();
        } finally {
          await handle.close();
        }
      },
    },
  });
}
export function createApprovalGate({ requestApproval, onEvent = () => {}, signal }) {
  let aborted = false;
  const gate = async (toolName, input, cwd) => {
    const decision = await classifyToolCall({ toolName, input, cwd });
    if (decision.action === "allow") return undefined;
    if (decision.action === "deny") {
      onEvent({ type: "approval_result", toolName, approved: false, reason: decision.reason });
      return { block: true, reason: decision.reason };
    }
    onEvent({ type: "approval_request", toolName, summary: decision.summary, input });
    let approval;
    try {
      approval = await requestApproval({ toolName, input, summary: decision.summary });
    } catch {
      approval = { approved: false, reason: "审批请求失败" };
    }
    if (aborted) {
      onEvent({ type: "approval_result", toolName, approved: false, reason: "任务已停止，操作未执行" });
      return { block: true, reason: "任务已停止，操作未执行" };
    }
    const approved = approval?.approved === true;
    const reason = approved ? undefined : (approval?.reason || "用户拒绝了本次操作");
    onEvent({ type: "approval_result", toolName, approved, reason });
    if (!approved) return { block: true, reason };
    return undefined;
  };
  gate.abort = () => {
    if (signal) signal.aborted = true;
    aborted = true;
  };
  gate.reset = () => {
    aborted = false;
    if (signal) signal.aborted = false;
  };
  return gate;
}

export function createReadBoundaryExtension(cwd) {
  return (pi) => {
    pi.on("tool_call", async (event) => {
      if (event.toolName !== "read") return;
      const requestedPath = event.input?.path;
      if (typeof requestedPath !== "string") {
        return { block: true, reason: "只能读取当前项目目录中的文件" };
      }
      try {
        event.input.path = await resolveSafeReadPath(cwd, requestedPath);
      } catch {
        return { block: true, reason: "只能读取当前项目目录中的文件" };
      }
    });
  };
}

export async function createPiSession({
  cwd,
  onEvent,
  createSession = createDefaultSession,
  announceReady = true,
  requestApproval,
  tools = ["read"],
}) {
  const { session } = await createSession({ cwd, requestApproval, tools, onEvent });
  let disposed = false;
  let activeRun;
  let runSequence = 0;

  const unsubscribe = session.subscribe((event) => {
    const mapped = mapPiEvent(event);
    const run = activeRun;
    if (!mapped || !run) return;
    if (mapped.type === "error") run.failed = true;
    if (mapped.type === "retry") {
      run.failed = false;
      onEvent(mapped);
      return;
    }
    if (mapped.type === "task_end") {
      run.sawTaskEnd = true;
      const taskEnd = {
        type: "task_end",
        stopped: run.stopRequested || mapped.aborted === true,
      };
      if (run.failed) taskEnd.failed = true;
      onEvent(taskEnd);
      return;
    }
    onEvent(mapped);
  });

  if (announceReady) onEvent({ type: "session_ready" });

  return {
    async prompt(message) {
      if (disposed) throw new Error("Session 已释放");
      if (activeRun && !activeRun.sawTaskEnd) throw new Error("任务正在执行");

      const run = {
        id: ++runSequence,
        stopRequested: false,
        sawTaskEnd: false,
        failed: false,
      };
      activeRun = run;
      try {
        await session.prompt(message);
      } catch (error) {
        run.failed = true;
        onEvent({ type: "error", message: error instanceof Error ? error.message : String(error) });
      } finally {
        if (activeRun === run) {
          if (!run.sawTaskEnd) {
            const taskEnd = { type: "task_end", stopped: run.stopRequested };
            if (run.failed) taskEnd.failed = true;
            onEvent(taskEnd);
          }
          activeRun = undefined;
        }
      }
    },

    async stop() {
      const run = activeRun;
      if (!run || run.sawTaskEnd || disposed) return;
      run.stopRequested = true;
      try {
        await session.abort();
      } catch (error) {
        run.failed = true;
        onEvent({ type: "error", message: error instanceof Error ? error.message : String(error) });
        this.dispose();
        throw error;
      }
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe?.();
      session.dispose();
    },
  };
}

async function createDefaultSession({ cwd, requestApproval, tools, onEvent }) {
  const approvalGate = requestApproval
    ? createApprovalGate({ requestApproval, onEvent })
    : null;

  const extensionFactory = (pi) => {
    pi.on("tool_call", async (event) => {
      if (event.toolName === "read") {
        const requestedPath = event.input?.path;
        if (typeof requestedPath !== "string") {
          return { block: true, reason: "只能读取当前项目目录中的文件" };
        }
        try {
          event.input.path = await resolveSafeReadPath(cwd, requestedPath);
        } catch {
          return { block: true, reason: "只能读取当前项目目录中的文件" };
        }
        return undefined;
      }

      if (!approvalGate) {
        return { block: true, reason: `工具 ${event.toolName} 未开放` };
      }
      return approvalGate(event.toolName, event.input, cwd);
    });
  };

  const resourceLoader = new DefaultResourceLoader({
    cwd,
    agentDir: getAgentDir(),
    noExtensions: true,
    noSkills: true,
    noPromptTemplates: true,
    noThemes: true,
    noContextFiles: true,
    extensionFactories: [extensionFactory],
  });
  await resourceLoader.reload();

  return createAgentSession({
    cwd,
    agentDir: getAgentDir(),
    resourceLoader,
    sessionManager: SessionManager.inMemory(cwd),
    customTools: [createSafeReadToolDefinition(cwd)],
    tools,
  });
}
