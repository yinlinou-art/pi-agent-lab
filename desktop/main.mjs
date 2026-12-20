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
let stopRequested = false;

function emit(event) {
  mainWindow?.webContents.send("workbench-event", event);
  if (event.type === "task_end") {
    taskRunning = false;
    stopRequested = false;
  }
}

function assertTrustedSender(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    throw new Error("不受信任的 IPC 调用来源");
  }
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

  mainWindow.webContents.on("will-navigate", (event) => event.preventDefault());
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.loadFile(join(desktopDirectory, "index.html"));
  return mainWindow;
}

ipcMain.handle("choose-project", async (event) => {
  assertTrustedSender(event);
  if (taskRunning) return { cancelled: true, reason: "任务正在执行，不能切换项目" };

  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openDirectory", "createDirectory"],
    title: "选择项目目录",
  });
  if (result.canceled || result.filePaths.length === 0) return { cancelled: true };

  const nextProjectPath = result.filePaths[0];
  activeSession?.dispose();
  activeSession = undefined;
  activeProjectPath = "";
  try {
    const nextSession = await createPiSession({ cwd: nextProjectPath, onEvent: emit });
    activeSession = nextSession;
    activeProjectPath = nextProjectPath;
    return { cancelled: false, path: activeProjectPath };
  } catch (error) {
    emit({ type: "error", message: error instanceof Error ? error.message : String(error) });
    return { cancelled: true, reason: "无法初始化 Pi Session" };
  }
});

ipcMain.handle("send-prompt", (event, message) => {
  assertTrustedSender(event);
  if (!activeSession) return { accepted: false, reason: "请先选择项目目录" };
  if (taskRunning) return { accepted: false, reason: "任务正在执行" };
  if (typeof message !== "string" || message.trim() === "") return { accepted: false, reason: "任务内容不能为空" };

  taskRunning = true;
  void activeSession.prompt(message);
  return { accepted: true, path: activeProjectPath };
});

ipcMain.handle("stop-task", async (event) => {
  assertTrustedSender(event);
  if (!activeSession || !taskRunning) return { accepted: false, reason: "当前没有正在执行的任务" };
  stopRequested = true;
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
