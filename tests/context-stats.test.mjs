import test from "node:test";
import assert from "node:assert/strict";
import { summarizeMessages } from "../src/context-stats.mjs";

test("summarizeMessages counts roles and text characters", () => {
  const result = summarizeMessages([
    { role: "system", content: "system prompt" },
    { role: "user", content: "hello" },
    { role: "assistant", content: [{ type: "text", text: "answer" }] },
    { role: "toolResult", content: [{ type: "text", text: "tool output" }] },
  ]);

  assert.deepEqual(result.messageCountByRole, {
    system: 1,
    user: 1,
    assistant: 1,
    toolResult: 1,
  });
  assert.deepEqual(result.charactersByRole, {
    system: 13,
    user: 5,
    assistant: 6,
    toolResult: 11,
  });
  assert.equal(result.totalCharacters, 35);
});

test("summarizeMessages treats empty and non-text content as zero characters", () => {
  const result = summarizeMessages([
    { role: "user", content: [] },
    { role: "assistant", content: [{ type: "image", data: "ignored" }] },
  ]);

  assert.deepEqual(result.messageCountByRole, { user: 1, assistant: 1 });
  assert.deepEqual(result.charactersByRole, { user: 0, assistant: 0 });
  assert.equal(result.totalCharacters, 0);
});
