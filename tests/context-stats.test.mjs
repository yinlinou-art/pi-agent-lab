import test from "node:test";
import assert from "node:assert/strict";
import { summarizeMessages, formatRoleCounts, formatUsage } from "../src/context-stats.mjs";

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


test("formatRoleCounts translates context roles into Chinese labels", () => {
  assert.equal(
    formatRoleCounts({ system: 1, user: 2, assistant: 1, toolResult: 3, unknown: 1 }),
    "系统消息: 1，用户消息: 2，助手消息: 1，工具结果: 3，其他消息: 1",
  );
});

test("formatUsage formats token usage and percentage", () => {
  assert.equal(formatUsage({ tokens: 10981, contextWindow: 272000, percent: 4.0371323529411764 }), "Token 使用量: 10,981 / 272,000（4.04%）");
  assert.equal(formatUsage(undefined), "Token 使用量: 暂不可用");
});
