import { readFile } from "node:fs/promises";
import { runAgent } from "./agent-loop.mjs";

const model = {
  async complete(messages) {
    const toolResult = messages.find((message) => message.role === "tool");
    if (!toolResult) {
      return {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "call-1", name: "read_file", arguments: { path: "README.md" } }],
      };
    }

    return {
      role: "assistant",
      content: `我读取了 README.md。文件开头是：${toolResult.content.slice(0, 80)}...`,
      toolCalls: [],
    };
  },
};

const tools = {
  read_file: async ({ path }) => readFile(path, "utf8"),
};

console.log("用户：请读取 README.md，并告诉我它的开头内容。\n");

const result = await runAgent({
  userMessage: "请读取 README.md，并告诉我它的开头内容。",
  model,
  tools,
  onEvent: (event) => {
    if (event.type === "model_start") console.log(`→ 第 ${event.turn + 1} 次调用模型`);
    if (event.type === "tool_call") console.log(`→ 模型请求工具 ${event.toolCall.name}`);
    if (event.type === "tool_result") console.log("→ 工具返回结果");
    if (event.type === "final_answer") console.log(`\n助手：${event.message.content}`);
  },
});

console.log(`\n消息总数：${result.messages.length}`);
