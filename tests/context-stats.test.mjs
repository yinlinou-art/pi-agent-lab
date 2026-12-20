import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDiagnosis,
  formatCompactionStats,
  formatRoleCounts,
  formatUsage,
  summarizeMessages,
} from "../src/context-stats.mjs";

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



test("formatUsage formats token usage and percentage", () => {
  assert.equal(formatUsage({ tokens: 10981, contextWindow: 272000, percent: 4.0371323529411764 }), "Token 使用量: 10,981 / 272,000（4.04%）");
  assert.equal(formatUsage(undefined), "Token 使用量: 暂不可用");
});

test("formatCompactionStats shows successful compaction timing and token change", () => {
  assert.deepEqual(
    formatCompactionStats({
      status: "success",
      reason: "manual",
      durationMs: 12340,
      tokensBefore: 98000,
      tokensAfter: 24000,
    }),
    [
      "最近一次压缩：成功",
      "触发原因：手动",
      "压缩耗时：12.34 秒",
      "压缩前 Token：98,000",
      "压缩后 Token：24,000",
      "Token 减少：74,000（75.51%）",
    ],
  );
});

test("formatCompactionStats reports unavailable post-compaction usage", () => {
  assert.deepEqual(
    formatCompactionStats({
      status: "success",
      reason: "threshold",
      durationMs: 500,
      tokensBefore: 1000,
      tokensAfter: null,
    }),
    [
      "最近一次压缩：成功",
      "触发原因：达到阈值",
      "压缩耗时：0.50 秒",
      "压缩前 Token：1,000",
      "压缩后 Token：暂不可用",
      "Token 减少：暂不可用",
    ],
  );
});
