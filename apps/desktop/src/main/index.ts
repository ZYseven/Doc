import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import { registerFileIpcHandlers, registerGitIpcHandlers } from './ipc-handlers';
import { FileService } from './file-service';
import { GitService } from './git-service';

let mainWindow: BrowserWindow | null = null;

const isDev = process.env.NODE_ENV === 'development' || !!process.env.DOC_VITE_DEV_SERVER_URL;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Doc.',
    backgroundColor: '#FAFAFA',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (isDev) {
    const devUrl = process.env.DOC_VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';
    console.log(`[main] Loading dev URL: ${devUrl}`);
    mainWindow.loadURL(devUrl);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
}

const fileService = new FileService();
const gitService = new GitService();

function getMainWindow() {
  return mainWindow;
}

registerFileIpcHandlers(ipcMain, fileService, getMainWindow);
registerGitIpcHandlers(ipcMain, gitService);

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
