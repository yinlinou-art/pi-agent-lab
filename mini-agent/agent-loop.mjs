export async function runAgent({ userMessage, model, tools, onEvent = () => {}, maxTurns = 10 }) {
  const messages = [{ role: "user", content: userMessage }];

  for (let turn = 0; turn < maxTurns; turn += 1) {
    onEvent({ type: "model_start", turn, messages: [...messages] });
    const assistantMessage = await model.complete(messages);
    messages.push(assistantMessage);

    if (!assistantMessage.toolCalls?.length) {
      onEvent({ type: "final_answer", message: assistantMessage });
      return { content: assistantMessage.content, messages };
    }

    for (const toolCall of assistantMessage.toolCalls) {
      const tool = tools[toolCall.name];
      if (!tool) throw new Error(`Unknown tool: ${toolCall.name}`);

      onEvent({ type: "tool_call", toolCall });
      const toolContent = await tool(toolCall.arguments);
      const toolMessage = {
        role: "tool",
        toolCallId: toolCall.id,
        name: toolCall.name,
        content: toolContent,
      };
      messages.push(toolMessage);
      onEvent({ type: "tool_result", message: toolMessage });
    }
  }

  throw new Error(`Agent exceeded maximum turns: ${maxTurns}`);
}
