import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPiSession } from "./pi-session.mjs";

const desktopDirectory = dirname(fileURLToPath(import.meta.url));
const isHeadless = process.argv.includes("--headless");
// Electron 会把包内脚本的参数追加在 defaultApp 之后：argv = [electron, defaultApp, ...args]
const projectFlagIndex = process.argv.indexOf("--project");
const startupProjectPath = projectFlagIndex !== -1 ? process.argv[projectFlagIndex + 1] : undefined;
console.log("[pi-workbench] argv:", JSON.stringify(process.argv), "project:", startupProjectPath);

let mainWindow;
let activeSession;
let activeProjectPath = "";
let activeSessionToken;
let taskRunning = false;
let stopRequested = false;
let selectionInProgress = false;
const pendingApprovals = new Map();
let approvalSequence = 0;
const APPROVAL_TIMEOUT_MS = 5 * 60 * 1000;

function emitFor(token, event) {
  if (token !== activeSessionToken) return;
  mainWindow?.webContents.send("workbench-event", event);
  if (event.type === "task_end") {
    taskRunning = false;
    stopRequested = false;
  }
}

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

function requestApprovalFromRenderer({ toolName, input, summary }) {
  return new Promise((resolve) => {
    const requestId = `approval-${++approvalSequence}`;
    const token = activeSessionToken;
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      pendingApprovals.delete(requestId);
      if (token === activeSessionToken) {
        mainWindow?.webContents.send("approval-settled", { requestId });
      }
      resolve(result);
    };
    const timeoutId = setTimeout(() => finish({ approved: false, reason: "审批超时，操作未执行" }), APPROVAL_TIMEOUT_MS);
    pendingApprovals.set(requestId, finish);
    mainWindow?.webContents.send("approval-request", { requestId, toolName, summary, input });
  });
}

ipcMain.handle("approve-tool", (event, requestId, approved, reason) => {
  assertTrustedSender(event);
  const finish = pendingApprovals.get(requestId);
  if (!finish) return { accepted: false, reason: "审批请求不存在或已结束" };
  finish({ approved: approved === true, reason: typeof reason === "string" && reason.trim() !== "" ? reason.trim() : undefined });
  return { accepted: true };
});

function rejectAllPendingApprovals(reason) {
  for (const finish of pendingApprovals.values()) {
    finish({ approved: false, reason });
  }
  pendingApprovals.clear();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    show: !isHeadless,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: join(desktopDirectory, "preload.cjs"),
    },
  });

  mainWindow.webContents.on("will-navigate", (event) => event.preventDefault());
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.loadFile(join(desktopDirectory, "index.html"));
  return new Promise((resolve) => {
    mainWindow.webContents.once("did-finish-load", () => resolve(mainWindow));
    mainWindow.webContents.once("did-fail-load", () => resolve(mainWindow));
  });
}

async function initializeProject(nextProjectPath) {
  const token = Symbol("session");
  activeSessionToken = token;
  activeSession?.dispose();
  activeSession = undefined;
  activeProjectPath = "";
  try {
    const nextSession = await createPiSession({
      cwd: nextProjectPath,
      announceReady: false,
      requestApproval: requestApprovalFromRenderer,
      tools: ["read", "edit", "write", "bash"],
      onEvent: (event) => emitFor(token, event),
    });
    if (token !== activeSessionToken) {
      nextSession.dispose();
      return { cancelled: true, reason: "项目选择已失效", clearProject: true };
    }
    activeSession = nextSession;
    activeProjectPath = nextProjectPath;
    emitFor(token, { type: "session_ready" });
    emitFor(token, { type: "project_ready", path: nextProjectPath });
    return { cancelled: false, path: activeProjectPath };
  } catch (error) {
    activeSessionToken = undefined;
    emit({ type: "error", message: error instanceof Error ? error.message : String(error) });
    return { cancelled: true, reason: "无法初始化 Pi Session", clearProject: true };
  }
}

ipcMain.handle("choose-project", async (event) => {
  assertTrustedSender(event);
  if (taskRunning || selectionInProgress) return { cancelled: true, reason: "当前任务或项目选择正在进行" };

  selectionInProgress = true;
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ["openDirectory", "createDirectory"],
      title: "选择项目文件夹",
    });
    if (result.canceled || result.filePaths.length === 0) return { cancelled: true };
    return await initializeProject(result.filePaths[0]);
  } finally {
    selectionInProgress = false;
  }
});

ipcMain.handle("send-prompt", (event, message) => {
  assertTrustedSender(event);
  if (!activeSession) return { accepted: false, reason: "请先选择项目目录" };
  if (selectionInProgress) return { accepted: false, reason: "项目选择正在进行" };
  if (taskRunning) return { accepted: false, reason: "任务正在执行" };
  if (typeof message !== "string" || message.trim() === "") return { accepted: false, reason: "任务内容不能为空" };

  taskRunning = true;
  void activeSession.prompt(message).catch((error) => {
    taskRunning = false;
    emit({ type: "error", message: error instanceof Error ? error.message : String(error) });
    emit({ type: "task_end", stopped: false, failed: true });
  });
  return { accepted: true, path: activeProjectPath };
});

ipcMain.handle("stop-task", async (event) => {
  assertTrustedSender(event);
  if (!activeSession || !taskRunning) return { accepted: false, reason: "当前没有正在执行的任务" };
  stopRequested = true;
  rejectAllPendingApprovals("任务已停止，操作未执行");
  try {
    await activeSession.stop();
    return { accepted: true };
  } catch (error) {
    taskRunning = false;
    activeSession.dispose();
    activeSession = undefined;
    activeProjectPath = "";
    emit({ type: "error", message: error instanceof Error ? error.message : String(error) });
    return { accepted: false, reason: "停止任务失败" };
  }
});

app.whenReady().then(async () => {
  console.log("[pi-workbench] whenReady, project arg:", startupProjectPath);
  await createWindow();
  if (typeof startupProjectPath === "string" && startupProjectPath.trim() !== "") {
    void initializeProject(startupProjectPath).then((result) => {
      console.log("[pi-workbench] startup project result:", JSON.stringify(result));
    });
  }
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("before-quit", () => {
  rejectAllPendingApprovals("应用退出，操作未执行");
  activeSession?.dispose();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
