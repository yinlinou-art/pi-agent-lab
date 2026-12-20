import test from "node:test";
import assert from "node:assert/strict";
import { createPiSession } from "../desktop/pi-session.mjs";

function createFakeSession({ abortError = false } = {}) {
  const listeners = new Set();
  let releasePrompt;
  const promptPromise = new Promise((resolve) => {
    releasePrompt = resolve;
  });
  const session = {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    prompt: async () => promptPromise,
    abortCalls: 0,
    abort: async () => {
      session.abortCalls += 1;
      if (abortError) {
        releasePrompt();
        throw new Error("停止失败");
      }
      releasePrompt();
    },
    disposeCalls: 0,
    dispose: () => {
      session.disposeCalls += 1;
    },
    emit(event) {
      for (const listener of listeners) listener(event);
    },
    finish() {
      releasePrompt();
    },
  };
  return session;
}

test("createPiSession rejects concurrent prompts and stops the active session", async () => {
  const fakeSession = createFakeSession();
  const events = [];
  const controller = await createPiSession({
    cwd: "/tmp/project",
    onEvent: (event) => events.push(event),
    createSession: async () => ({ session: fakeSession }),
  });

  const firstPrompt = controller.prompt("读取 README.md");
  await assert.rejects(() => controller.prompt("再做一件事"), /任务正在执行/);

  await controller.stop();
  await firstPrompt;
  assert.equal(fakeSession.abortCalls, 1);
  assert.deepEqual(events, [
    { type: "session_ready" },
    { type: "task_end", stopped: true },
  ]);
});

test("createPiSession keeps errors from becoming successful completion", async () => {
  const fakeSession = createFakeSession();
  const events = [];
  const controller = await createPiSession({
    cwd: "/tmp/project",
    onEvent: (event) => events.push(event),
    createSession: async () => ({ session: fakeSession }),
  });

  const prompt = controller.prompt("读取文件");
  fakeSession.emit({
    type: "agent_end",
    willRetry: false,
    messages: [{ role: "assistant", stopReason: "error", errorMessage: "模型失败" }],
  });
  fakeSession.emit({ type: "agent_settled", aborted: false });
  fakeSession.finish();
  await prompt;

  assert.deepEqual(events.slice(-2), [
    { type: "error", message: "模型失败" },
    { type: "task_end", stopped: false, failed: true },
  ]);
});

test("createPiSession reports a failed stop instead of hanging", async () => {
  const fakeSession = createFakeSession({ abortError: true });
  const events = [];
  const controller = await createPiSession({
    cwd: "/tmp/project",
    onEvent: (event) => events.push(event),
    createSession: async () => ({ session: fakeSession }),
  });

  const prompt = controller.prompt("读取文件");
  await assert.rejects(() => controller.stop(), /停止失败/);
  assert.deepEqual(events.slice(-2), [
    { type: "error", message: "停止失败" },
    { type: "task_end", stopped: true, failed: true },
  ]);
  await prompt;
});
test("createPiSession allows a new prompt after agent_settled", async () => {
  const fakeSession = createFakeSession();
  const controller = await createPiSession({
    cwd: "/tmp/project",
    onEvent: () => {},
    createSession: async () => ({ session: fakeSession }),
  });

  const firstPrompt = controller.prompt("第一项");
  fakeSession.emit({ type: "agent_settled", aborted: false });
  fakeSession.finish();
  await firstPrompt;
  const secondPrompt = controller.prompt("第二项");
  fakeSession.finish();
  await secondPrompt;
});
test("createPiSession disposes the SDK session only once", async () => {
  const fakeSession = createFakeSession();
  const controller = await createPiSession({
    cwd: "/tmp/project",
    onEvent: () => {},
    createSession: async () => ({ session: fakeSession }),
  });

  controller.dispose();
  controller.dispose();
  assert.equal(fakeSession.disposeCalls, 1);
});
