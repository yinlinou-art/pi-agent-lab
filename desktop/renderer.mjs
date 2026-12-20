import { createInitialState, reduceWorkbenchState } from "./workbench-state.mjs";

const status = document.querySelector("[data-status]");
const projectPath = document.querySelector("[data-project-path]");
const eventLog = document.querySelector("[data-event-log]");
const assistantText = document.querySelector("[data-assistant-text]");
const taskInput = document.querySelector("[data-task-input]");
const chooseButton = document.querySelector("[data-choose-project]");
const sendButton = document.querySelector("[data-send-task]");
const stopButton = document.querySelector("[data-stop-task]");
const toolList = document.querySelector("[data-tool-list]");
const errorMessage = document.querySelector("[data-error]");

let state = createInitialState();
let events = [];

const statusLabels = {
  idle: "空闲",
  selecting: "选择项目中",
  running: "执行中",
  stopping: "停止中",
  completed: "已完成",
  failed: "失败",
  stopped: "已停止",
};

function render() {
  status.textContent = statusLabels[state.status] ?? state.status;
  projectPath.textContent = state.projectPath || "尚未选择项目";
  assistantText.textContent = state.assistantText || "等待任务开始。";
  eventLog.textContent = events.length === 0
    ? "选择一个项目后开始。"
    : events.map((event) => `${event.type}${event.toolName ? `：${event.toolName}` : ""}`).join("\n");
  toolList.innerHTML = state.tools.length === 0
    ? ""
    : state.tools.map((tool) => `<li>${tool.toolName} · ${tool.status}${tool.isError ? " · 失败" : ""}</li>`).join("");
  errorMessage.textContent = state.error || "";
  errorMessage.hidden = !state.error;
  chooseButton.disabled = state.status === "running" || state.status === "stopping" || state.status === "selecting";
  sendButton.disabled = !state.projectPath || state.status === "running" || state.status === "stopping" || state.status === "selecting";
  stopButton.disabled = state.status !== "running";
}

window.piWorkbench.onEvent((event) => {
  events = [...events, event];
  state = reduceWorkbenchState(state, event);
  render();
});

chooseButton.addEventListener("click", async () => {
  state = { ...state, status: "selecting" };
  render();
  try {
    const result = await window.piWorkbench.chooseProject();
    if (result.cancelled) {
      state = {
        ...state,
        status: result.clearProject ? "failed" : "idle",
        projectPath: result.clearProject ? "" : state.projectPath,
        error: state.error || result.reason,
      };
    } else state = { ...state, status: "idle", projectPath: result.path, assistantText: "", tools: [], error: "" };
  } catch (error) {
    state = { ...state, status: "failed", error: error.message };
  }
  render();
});

sendButton.addEventListener("click", async () => {
  const message = taskInput.value.trim();
  if (!message) return;
  state = { ...state, status: "running", assistantText: "", tools: [], error: "" };
  events = [];
  render();
  const result = await window.piWorkbench.sendPrompt(message);
  if (!result.accepted) {
    const event = { type: "error", message: result.reason };
    events = [...events, event];
    state = reduceWorkbenchState(state, event);
    render();
  }
});

stopButton.addEventListener("click", async () => {
  state = { ...state, status: "stopping" };
  render();
  const result = await window.piWorkbench.stopTask();
  if (!result.accepted) {
    const event = { type: "error", message: result.reason };
    events = [...events, event];
    state = reduceWorkbenchState({ ...state, projectPath: "" }, event);
    render();
  }
});

render();
