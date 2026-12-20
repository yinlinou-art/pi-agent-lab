import { realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import {
  createAgentSession,
  DefaultResourceLoader,
  getAgentDir,
  SessionManager,
} from "@earendil-works/pi-coding-agent";
import { mapPiEvent } from "./pi-events.mjs";

export function isPathWithinRoot(root, target) {
  const rootPath = resolve(root);
  const targetPath = resolve(target);
  const pathFromRoot = relative(rootPath, targetPath);
  return pathFromRoot === ""
    || (!pathFromRoot.startsWith("..") && !isAbsolute(pathFromRoot));
}

export async function isReadPathAllowed(cwd, requestedPath) {
  try {
    const rootPath = await realpath(cwd);
    const targetPath = await realpath(resolve(cwd, requestedPath));
    return isPathWithinRoot(rootPath, targetPath);
  } catch {
    return false;
  }
}

export async function createPiSession({ cwd, onEvent, createSession = createDefaultSession }) {
  const { session } = await createSession({ cwd });
  let running = false;
  let stopRequested = false;
  let disposed = false;
  let sawTaskEnd = false;
  let failed = false;

  const unsubscribe = session.subscribe((event) => {
    const mapped = mapPiEvent(event);
    if (!mapped) return;
    if (mapped.type === "error") failed = true;
    if (mapped.type === "task_end") {
      sawTaskEnd = true;
      const taskEnd = {
        type: "task_end",
        stopped: stopRequested || mapped.aborted === true,
      };
      if (failed) taskEnd.failed = true;
      onEvent(taskEnd);
      return;
    }
    onEvent(mapped);
  });

  onEvent({ type: "session_ready" });

  return {
    async prompt(message) {
      if (disposed) throw new Error("Session 已释放");
      if (running) throw new Error("任务正在执行");

      running = true;
      stopRequested = false;
      sawTaskEnd = false;
      failed = false;
      try {
        await session.prompt(message);
      } catch (error) {
        failed = true;
        onEvent({ type: "error", message: error instanceof Error ? error.message : String(error) });
      } finally {
        running = false;
        if (!sawTaskEnd) {
          const taskEnd = { type: "task_end", stopped: stopRequested };
          if (failed) taskEnd.failed = true;
          onEvent(taskEnd);
        }
      }
    },

    async stop() {
      if (!running || disposed) return;
      stopRequested = true;
      await session.abort();
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe?.();
      session.dispose();
    },
  };
}

async function createDefaultSession({ cwd }) {
  const resourceLoader = new DefaultResourceLoader({
    cwd,
    agentDir: getAgentDir(),
    noExtensions: true,
    noSkills: true,
    noPromptTemplates: true,
    noThemes: true,
    noContextFiles: true,
    extensionFactories: [
      (pi) => {
        pi.on("tool_call", async (event) => {
          if (event.toolName !== "read") return;
          const requestedPath = event.input?.path;
          if (typeof requestedPath !== "string" || !(await isReadPathAllowed(cwd, requestedPath))) {
            return {
              block: true,
              reason: "只能读取当前项目目录中的文件",
            };
          }
        });
      },
    ],
  });
  await resourceLoader.reload();

  return createAgentSession({
    cwd,
    agentDir: getAgentDir(),
    resourceLoader,
    sessionManager: SessionManager.inMemory(cwd),
    tools: ["read"],
  });
}
