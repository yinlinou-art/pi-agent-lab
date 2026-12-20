import test from "node:test";
import assert from "node:assert/strict";
import { classifyToolCall } from "../desktop/permission-rules.mjs";

const cwd = process.cwd();

test("read inside the project is allowed without confirmation", async () => {
  assert.deepEqual(await classifyToolCall({ toolName: "read", input: { path: "README.md" }, cwd }), {
    action: "allow",
    summary: "读取 README.md",
  });
});

test("edit inside the project requires confirmation with a path summary", async () => {
  const result = await classifyToolCall({ toolName: "edit", input: { path: "src/App.tsx", edits: [] }, cwd });
  assert.equal(result.action, "confirm");
  assert.match(result.summary, /src\/App\.tsx/);
});

test("write outside the project is denied", async () => {
  const result = await classifyToolCall({ toolName: "write", input: { path: "/etc/hosts", content: "x" }, cwd });
  assert.equal(result.action, "deny");
  assert.match(result.reason, /项目目录/);
});

test("safe bash commands require confirmation and dangerous prefixes are denied", async () => {
  const safe = await classifyToolCall({ toolName: "bash", input: { command: "npm test" }, cwd });
  assert.equal(safe.action, "confirm");
  assert.match(safe.summary, /npm test/);

  const dangerous = await classifyToolCall({ toolName: "bash", input: { command: "sudo rm -rf /" }, cwd });
  assert.equal(dangerous.action, "deny");
  assert.match(dangerous.reason, /高风险/);
});

test("invalid tool input is denied", async () => {
  assert.equal((await classifyToolCall({ toolName: "bash", input: {}, cwd })).action, "deny");
  assert.equal((await classifyToolCall({ toolName: "unknown", input: {}, cwd })).action, "deny");
});
