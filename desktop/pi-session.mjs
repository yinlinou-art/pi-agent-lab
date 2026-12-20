import { access, readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import {
  createAgentSession,
  createReadTool,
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
    return isPathWithinRoot(rootPath, targetPath) && resolve(cwd, requestedPath) === targetPath;
  } catch {
    return false;
  }
}

function createSafeReadTool(cwd) {
  const safePath = async (absolutePath) => {
    const rootPath = await realpath(cwd);
    const canonicalPath = await realpath(absolutePath);
    if (!isPathWithinRoot(rootPath, canonicalPath) || resolve(absolutePath) !== canonicalPath) {
      throw new Error("只能读取当前项目目录中的文件");
    }
    return canonicalPath;
  };

  return createReadTool(cwd, {
    operations: {
      access: async (absolutePath) => access(await safePath(absolutePath)),
      readFile: async (absolutePath) => readFile(await safePath(absolutePath)),
    },
  });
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
    if (mapped.type === "retry") {
      failed = false;
      onEvent(mapped);
      return;
    }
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
      try {
        await session.abort();
      } catch (error) {
        failed = true;
        onEvent({ type: "error", message: error instanceof Error ? error.message : String(error) });
        this.dispose();
        sawTaskEnd = true;
        onEvent({ type: "task_end", stopped: true, failed: true });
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

async function createDefaultSession({ cwd }) {
  const resourceLoader = new DefaultResourceLoader({
    cwd,
    agentDir: getAgentDir(),
    noExtensions: true,
    noSkills: true,
    noPromptTemplates: true,
    noThemes: true,
    noContextFiles: true,
  });
  await resourceLoader.reload();

  return createAgentSession({
    cwd,
    agentDir: getAgentDir(),
    resourceLoader,
    sessionManager: SessionManager.inMemory(cwd),
    baseToolsOverride: { read: createSafeReadTool(cwd) },
    tools: ["read"],
  });
}
