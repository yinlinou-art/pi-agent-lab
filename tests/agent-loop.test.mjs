import test from "node:test";
import assert from "node:assert/strict";
import { runAgent } from "../mini-agent/agent-loop.mjs";

test("runAgent executes a tool and continues until the model returns an answer", async () => {
  const events = [];
  const model = {
    complete: async (messages) => {
      const hasToolResult = messages.some((message) => message.role === "tool");
      if (!hasToolResult) {
        return {
          role: "assistant",
          content: "",
          toolCalls: [{ id: "call-1", name: "read_file", arguments: { path: "README.md" } }],
        };
      }
      return { role: "assistant", content: "README 的内容已经读取。", toolCalls: [] };
    },
  };

  const result = await runAgent({
    userMessage: "请读取 README.md",
    model,
    tools: {
      read_file: async ({ path }) => `文件内容：${path}`,
    },
    onEvent: (event) => events.push(event.type),
  });

  assert.equal(result.content, "README 的内容已经读取。");
  assert.deepEqual(result.messages.map((message) => message.role), [
    "user",
    "assistant",
    "tool",
    "assistant",
  ]);
  assert.deepEqual(events, ["model_start", "tool_call", "tool_result", "model_start", "final_answer"]);
});

test("runAgent reports an unknown tool instead of silently continuing", async () => {
  const model = {
    complete: async () => ({
      role: "assistant",
      content: "",
      toolCalls: [{ id: "call-1", name: "missing_tool", arguments: {} }],
    }),
  };

  await assert.rejects(
    () => runAgent({ userMessage: "执行工具", model, tools: {} }),
    /Unknown tool: missing_tool/,
  );
});
