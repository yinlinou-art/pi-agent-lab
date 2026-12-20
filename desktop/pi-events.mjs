export function mapPiEvent(event) {
  if (event.type === "message_update" && event.assistantMessageEvent?.type === "text_delta") {
    return { type: "text_delta", delta: event.assistantMessageEvent.delta };
  }

  if (event.type === "tool_execution_start") {
    return {
      type: "tool_start",
      toolCallId: event.toolCallId,
      toolName: event.toolName,
    };
  }

  if (event.type === "tool_execution_end") {
    return {
      type: "tool_end",
      toolCallId: event.toolCallId,
      toolName: event.toolName,
      isError: event.isError,
      durationMs: event.durationMs,
    };
  }

  if (event.type === "agent_end") {
    if (event.willRetry) return { type: "retry" };
    const lastAssistant = [...(event.messages ?? [])].reverse()
      .find((message) => message.role === "assistant");
    if (lastAssistant?.stopReason === "error") {
      return {
        type: "error",
        message: lastAssistant.errorMessage || "模型请求失败",
      };
    }
    return null;
  }

  if (event.type === "agent_settled") {
    return { type: "task_end", aborted: event.aborted };
  }

  return null;
}
