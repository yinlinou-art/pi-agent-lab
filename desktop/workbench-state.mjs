export function createInitialState() {
  return {
    status: "idle",
    projectPath: "",
    assistantText: "",
    tools: [],
    error: "",
  };
}

export function reduceWorkbenchState(state, event) {
  switch (event.type) {
    case "session_ready":
      return { ...state, status: "idle", error: "" };
    case "text_delta":
      return { ...state, status: "running", assistantText: state.assistantText + event.delta };
    case "tool_start":
      return {
        ...state,
        status: "running",
        tools: [...state.tools, { toolCallId: event.toolCallId, toolName: event.toolName, status: "running" }],
      };
    case "tool_end":
      return {
        ...state,
        tools: state.tools.map((tool) => tool.toolCallId === event.toolCallId
          ? { ...tool, status: "completed", isError: event.isError, durationMs: event.durationMs }
          : tool),
      };
    case "approval_request":
      return { ...state, status: "waiting_for_approval", pendingApproval: { toolName: event.toolName, summary: event.summary, input: event.input } };
    case "approval_result":
      return { ...state, status: event.approved ? "running" : state.status === "waiting_for_approval" ? "running" : state.status, pendingApproval: undefined };
    case "retry":
      return { ...state, status: "running", assistantText: "" };
    case "project_ready":
      return { ...state, status: "idle", projectPath: event.path, assistantText: "", tools: [], error: "" };
    case "task_end":
      return {
        ...state,
        status: event.failed ? "failed" : event.stopped ? "stopped" : "completed",
      };
    case "error":
      return { ...state, status: "failed", error: event.message };
    default:
      return state;
  }
}
