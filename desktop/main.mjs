import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPiSession } from "./pi-session.mjs";

const desktopDirectory = dirname(fileURLToPath(import.meta.url));
const isHeadless = process.argv.includes("--headless");

let mainWindow;
let activeSession;
let activeProjectPath = "";
let taskRunning = false;

function emit(event) {
  mainWindow?.webContents.send("workbench-event", event);
  if (event.type === "task_end" || event.type === "error") taskRunning = false;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    show: !isHeadless,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: join(desktopDirectory, "preload.mjs"),
    },
  });

  mainWindow.loadFile(join(desktopDirectory, "index.html"));
  return mainWindow;
}

ipcMain.handle("choose-project", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openDirectory", "createDirectory"],
    title: "选择项目目录",
  });
  if (result.canceled || result.filePaths.length === 0) return { cancelled: true };

  activeSession?.dispose();
  activeProjectPath = result.filePaths[0];
  activeSession = await createPiSession({ cwd: activeProjectPath, onEvent: emit });
  return { cancelled: false, path: activeProjectPath };
});

ipcMain.handle("send-prompt", (_event, message) => {
  if (!activeSession) return { accepted: false, reason: "请先选择项目目录" };
  if (taskRunning) return { accepted: false, reason: "任务正在执行" };
  if (typeof message !== "string" || message.trim() === "") return { accepted: false, reason: "任务内容不能为空" };

  taskRunning = true;
  void activeSession.prompt(message);
  return { accepted: true, path: activeProjectPath };
});

ipcMain.handle("stop-task", async () => {
  if (!activeSession || !taskRunning) return { accepted: false, reason: "当前没有正在执行的任务" };
  await activeSession.stop();
  return { accepted: true };
});

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("before-quit", () => {
  activeSession?.dispose();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
