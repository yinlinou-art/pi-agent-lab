const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("piWorkbench", {
  chooseProject: () => ipcRenderer.invoke("choose-project"),
  sendPrompt: (message) => ipcRenderer.invoke("send-prompt", message),
  stopTask: () => ipcRenderer.invoke("stop-task"),
  approveTool: (requestId, approved, reason) => ipcRenderer.invoke("approve-tool", requestId, approved, reason),
  onEvent: (listener) => {
    const handler = (_event, payload) => listener(payload);
    ipcRenderer.on("workbench-event", handler);
    return () => ipcRenderer.removeListener("workbench-event", handler);
  },
});
