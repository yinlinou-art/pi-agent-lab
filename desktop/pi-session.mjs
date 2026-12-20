import {
  createAgentSession,
  DefaultResourceLoader,
  getAgentDir,
  SessionManager,
} from "@earendil-works/pi-coding-agent";
import { mapPiEvent } from "./pi-events.mjs";

export async function createPiSession({ cwd, onEvent, createSession = createDefaultSession }) {
  const { session } = await createSession({ cwd });
  let running = false;
  let stopRequested = false;
  let disposed = false;
  let sawTaskEnd = false;

  const unsubscribe = session.subscribe((event) => {
    const mapped = mapPiEvent(event);
    if (!mapped) return;
    if (mapped.type === "task_end") {
      sawTaskEnd = true;
      onEvent({ ...mapped, stopped: stopRequested });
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
      try {
        await session.prompt(message);
      } catch (error) {
        onEvent({ type: "error", message: error instanceof Error ? error.message : String(error) });
      } finally {
        running = false;
        if (!sawTaskEnd) {
          onEvent({ type: "task_end", stopped: stopRequested });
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
