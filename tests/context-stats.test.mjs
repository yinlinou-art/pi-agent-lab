import test from "node:test";
import assert from "node:assert/strict";
import { buildDiagnosis, summarizeMessages, formatRoleCounts, formatUsage } from "../src/context-stats.mjs";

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
    formatRoleCounts({ system: 1, user: 2, assistant: 1, toolResult: 3, unknown: 1 }, {
      system: "系统文本",
      user: "用户文本",
      assistant: "助手文本",
      toolResult: "工具文本",
      unknown: "其他文本",
    }),
    "系统文本: 1，用户文本: 2，助手文本: 1，工具文本: 3，其他文本: 1",
  );
});


test("buildDiagnosis explains the dominant context source and current usage", () => {
  const diagnosis = buildDiagnosis(
    {
      messageCountByRole: { system: 1, user: 2, assistant: 4, toolResult: 5 },
      charactersByRole: { system: 0, user: 38, assistant: 419, toolResult: 2420 },
      totalCharacters: 2877,
    },
    { percent: 4.67 },
  );

  assert.deepEqual(diagnosis, [
    "上下文状态：当前占用较低，距离自动压缩还有空间。",
    "主要占用：工具结果，占已统计文本的 84.12%。",
    "建议：优先检查工具输出是否过长或重复。",
  ]);
});
