import test from "node:test";
import assert from "node:assert/strict";
import { createApprovalGate } from "../desktop/pi-session.mjs";

test("createApprovalGate allows, denies and confirms through requestApproval", async () => {
  const decisions = [];
  const gate = createApprovalGate({
    requestApproval: async (toolCall) => {
      decisions.push(toolCall.toolName);
      return { approved: toolCall.toolName === "edit", reason: toolCall.toolName === "edit" ? undefined : "用户拒绝了本次操作" };
    },
  });

  assert.deepEqual(await gate("read", { path: "README.md" }, process.cwd()), undefined);
  assert.deepEqual(await gate("write", { path: "/etc/hosts", content: "x" }, process.cwd()), {
    block: true,
    reason: "只能修改当前项目目录中的文件",
  });
  assert.deepEqual(await gate("edit", { path: "README.md", edits: [] }, process.cwd()), undefined);
  assert.deepEqual(await gate("bash", { command: "npm test" }, process.cwd()), {
    block: true,
    reason: "用户拒绝了本次操作",
  });
  assert.deepEqual(decisions, ["edit", "bash"]);
});

test("createApprovalGate rejects pending approvals when aborted", async () => {
  let releaseApproval;
  const gate = createApprovalGate({
    requestApproval: () => new Promise((resolve) => { releaseApproval = resolve; }),
    signal: { aborted: false },
  });

  const pending = gate("bash", { command: "npm test" }, process.cwd());
  await new Promise((resolve) => setImmediate(resolve));
  gate.abort();
  releaseApproval({ approved: true });
  assert.deepEqual(await pending, {
    block: true,
    reason: "任务已停止，操作未执行",
  });
});
