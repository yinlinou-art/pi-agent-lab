import { app, BrowserWindow, ipcMain } from "electron";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const desktopDirectory = dirname(fileURLToPath(import.meta.url));
const isHeadless = process.argv.includes("--headless");

function createWindow() {
  const window = new BrowserWindow({
    width: 1100,
    height: 760,
    show: !isHeadless,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: join(desktopDirectory, "preload.mjs"),
    },
  });

  window.loadFile(join(desktopDirectory, "index.html"));
  return window;
}

ipcMain.handle("choose-project", () => ({ cancelled: true }));
ipcMain.handle("send-prompt", () => ({ accepted: false, reason: "Session not ready" }));
ipcMain.handle("stop-task", () => ({ accepted: false, reason: "Session not ready" }));

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
