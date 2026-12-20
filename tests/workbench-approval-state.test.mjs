import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, reduceWorkbenchState } from "../desktop/workbench-state.mjs";

test("reduceWorkbenchState tracks approval requests and results", () => {
  let state = reduceWorkbenchState(
    { ...createInitialState(), status: "running" },
    { type: "approval_request", toolName: "write", summary: "写入 notes.txt", input: { path: "notes.txt", content: "x" } },
  );
  assert.equal(state.status, "waiting_for_approval");
  assert.equal(state.pendingApproval.toolName, "write");
  assert.match(state.pendingApproval.summary, /notes\.txt/);

  state = reduceWorkbenchState(state, { type: "approval_result", toolName: "write", approved: true });
  assert.equal(state.status, "running");
  assert.equal(state.pendingApproval, undefined);

  state = reduceWorkbenchState(
    { ...createInitialState(), status: "running" },
    { type: "approval_request", toolName: "bash", summary: "bash npm test", input: { command: "npm test" } },
  );
  state = reduceWorkbenchState(state, { type: "approval_result", toolName: "bash", approved: false, reason: "用户拒绝" });
  assert.equal(state.status, "running");
  assert.equal(state.pendingApproval, undefined);
});
