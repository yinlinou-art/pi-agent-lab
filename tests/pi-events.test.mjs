import test from "node:test";
import assert from "node:assert/strict";
import { mapPiEvent } from "../desktop/pi-events.mjs";
import { createReadBoundaryExtension, isPathWithinRoot, isReadPathAllowed } from "../desktop/pi-session.mjs";

test("mapPiEvent maps text deltas without exposing the raw Pi event", () => {
  const result = mapPiEvent({
    type: "message_update",
    message: { role: "assistant" },
    assistantMessageEvent: { type: "text_delta", delta: "正在读取" },
  });

  assert.deepEqual(result, { type: "text_delta", delta: "正在读取" });
});

test("mapPiEvent maps tool lifecycle events", () => {
  assert.deepEqual(
    mapPiEvent({ type: "tool_execution_start", toolCallId: "call-1", toolName: "read", args: { path: "README.md" } }),
    { type: "tool_start", toolCallId: "call-1", toolName: "read" },
  );
  assert.deepEqual(
    mapPiEvent({ type: "tool_execution_end", toolCallId: "call-1", toolName: "read", isError: false, durationMs: 12 }),
    { type: "tool_end", toolCallId: "call-1", toolName: "read", isError: false, durationMs: 12 },
  );
});

test("mapPiEvent marks a retry without ending the task", () => {
  assert.deepEqual(mapPiEvent({ type: "agent_end", willRetry: true, messages: [] }), { type: "retry" });
});
test("mapPiEvent waits for agent_settled before ending a task", () => {
  assert.equal(mapPiEvent({ type: "agent_end", willRetry: false, messages: [] }), null);
  assert.deepEqual(mapPiEvent({ type: "agent_settled", aborted: false }), {
    type: "task_end",
    aborted: false,
  });
});

test("mapPiEvent reports assistant model errors", () => {
  assert.deepEqual(
    mapPiEvent({
      type: "agent_end",
      willRetry: false,
      messages: [{ role: "assistant", stopReason: "error", errorMessage: "认证失败" }],
    }),
    { type: "error", message: "认证失败" },
  );
});

test("the read boundary extension blocks outside paths and canonicalizes project paths", async () => {
  let handler;
  createReadBoundaryExtension(process.cwd())({
    on(eventName, callback) {
      assert.equal(eventName, "tool_call");
      handler = callback;
    },
  });

  const inside = { toolName: "read", input: { path: "README.md" } };
  assert.equal(await handler(inside), undefined);
  assert.equal(inside.input.path.endsWith("/README.md"), true);

  const outside = { toolName: "read", input: { path: "/etc/hosts" } };
  assert.deepEqual(await handler(outside), {
    block: true,
    reason: "只能读取当前项目目录中的文件",
  });
});
test("isReadPathAllowed rejects an existing file outside the project", async () => {
  assert.equal(await isReadPathAllowed(process.cwd(), "README.md"), true);
  assert.equal(await isReadPathAllowed(process.cwd(), "/etc/hosts"), false);
});


test("isReadPathAllowed supports a symlink-form project root", async () => {
  assert.equal(await isReadPathAllowed("/tmp", "."), true);
});

test("isReadPathAllowed rejects a hard-linked file", async () => {
  const { mkdtemp, writeFile, link, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const directory = await mkdtemp(join(tmpdir(), "pi-workbench-read-"));
  const original = join(directory, "original.txt");
  const hardLink = join(directory, "linked.txt");
  await writeFile(original, "private");
  await link(original, hardLink);
  try {
    assert.equal(await isReadPathAllowed(directory, "linked.txt"), false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("isPathWithinRoot blocks paths outside the selected project", () => {
  assert.equal(isPathWithinRoot("/tmp/project", "/tmp/project/src/App.tsx"), true);
  assert.equal(isPathWithinRoot("/tmp/project", "/tmp/project-other/file.txt"), false);
  assert.equal(isPathWithinRoot("/tmp/project", "/etc/hosts"), false);
});
