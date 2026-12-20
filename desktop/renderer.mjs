const status = document.querySelector("[data-status]");
const projectPath = document.querySelector("[data-project-path]");
const eventLog = document.querySelector("[data-event-log]");

status.textContent = "空闲";
projectPath.textContent = "尚未选择项目";
eventLog.textContent = "选择一个项目后开始。";

window.piWorkbench.onEvent((event) => {
  eventLog.textContent = `${event.type}\n${JSON.stringify(event, null, 2)}`;
});
