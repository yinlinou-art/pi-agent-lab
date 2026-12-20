import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, reduceWorkbenchState } from "../desktop/workbench-state.mjs";

test("reduceWorkbenchState appends text and tracks tool execution", () => {
  let state = createInitialState();
  state = reduceWorkbenchState(state, { type: "session_ready" });
  state = reduceWorkbenchState(state, { type: "text_delta", delta: "第一段" });
  state = reduceWorkbenchState(state, { type: "text_delta", delta: "第二段" });
  state = reduceWorkbenchState(state, { type: "tool_start", toolCallId: "1", toolName: "read" });
  state = reduceWorkbenchState(state, { type: "tool_end", toolCallId: "1", toolName: "read", isError: false, durationMs: 8 });

  assert.equal(state.status, "running");
  assert.equal(state.assistantText, "第一段第二段");
  assert.deepEqual(state.tools, [{ toolCallId: "1", toolName: "read", status: "completed", isError: false, durationMs: 8 }]);
});

test("reduceWorkbenchState clears a failed attempt when Pi retries", () => {
  let state = reduceWorkbenchState(
    { ...createInitialState(), status: "running", assistantText: "失败尝试" },
    { type: "retry" },
  );
  state = reduceWorkbenchState(state, { type: "text_delta", delta: "成功尝试" });
  assert.equal(state.status, "running");
  assert.equal(state.assistantText, "成功尝试");
});
test("reduceWorkbenchState keeps failed status after task_end", () => {
  let state = reduceWorkbenchState(
    { ...createInitialState(), status: "running" },
    { type: "error", message: "模型失败" },
  );
  state = reduceWorkbenchState(state, { type: "task_end", failed: true, stopped: false });
  assert.equal(state.status, "failed");
});

test("reduceWorkbenchState distinguishes stopped and failed tasks", () => {
  const stopped = reduceWorkbenchState(
    { ...createInitialState(), status: "stopping" },
    { type: "task_end", stopped: true },
  );
  const failed = reduceWorkbenchState(
    { ...createInitialState(), status: "running" },
    { type: "error", message: "模型认证失败" },
  );

  assert.equal(stopped.status, "stopped");
  assert.equal(failed.status, "failed");
  assert.equal(failed.error, "模型认证失败");
});
