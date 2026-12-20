import test from "node:test";
import assert from "node:assert/strict";
import { mapPiEvent } from "../desktop/pi-events.mjs";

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

test("mapPiEvent maps task completion and ignores unknown events", () => {
  assert.deepEqual(mapPiEvent({ type: "agent_end", willRetry: false, messages: [] }), {
    type: "task_end",
    willRetry: false,
  });
  assert.equal(mapPiEvent({ type: "turn_start" }), null);
});
