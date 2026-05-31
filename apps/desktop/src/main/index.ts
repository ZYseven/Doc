import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import { registerFileIpcHandlers, registerGitIpcHandlers, registerSettingsIpcHandlers } from './ipc-handlers';
import { FileService } from './file-service';
import { GitService } from './git-service';
import { SettingsService } from './settings-service';

let mainWindow: BrowserWindow | null = null;

const isDev = process.env.NODE_ENV === 'development' || !!process.env.DOC_VITE_DEV_SERVER_URL;

const settingsService = new SettingsService();
const fileService = new FileService();
const gitService = new GitService();

async function createWindow() {
  const config = await settingsService.getConfig();

  mainWindow = new BrowserWindow({
    width: config.window?.width ?? 1400,
    height: config.window?.height ?? 900,
    x: config.window?.x,
    y: config.window?.y,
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

  if (config.window?.maximized) {
    mainWindow.maximize();
  }

  // Save window state and check unsaved docs on close
  let closeRequested = false;
  mainWindow.on('close', (e) => {
    if (!closeRequested) {
      e.preventDefault();
      mainWindow?.webContents.send('app:before-close');
      return;
    }
    // Allow actual close — save window state
    if (mainWindow && !mainWindow.isMaximized()) {
      const bounds = mainWindow.getBounds();
      settingsService.updateConfig({
        window: { width: bounds.width, height: bounds.height, x: bounds.x, y: bounds.y, maximized: false },
      }).catch(() => {});
    } else if (mainWindow?.isMaximized()) {
      settingsService.updateConfig({ window: { maximized: true } }).catch(() => {});
    }
  });

  // IPC to let renderer confirm or cancel close
  ipcMain.handle('app:confirm-close', () => {
    closeRequested = true;
    if (mainWindow) mainWindow.close();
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

function getMainWindow() {
  return mainWindow;
}

registerFileIpcHandlers(ipcMain, fileService, getMainWindow);
registerGitIpcHandlers(ipcMain, gitService);
registerSettingsIpcHandlers(ipcMain, settingsService);

app.whenReady().then(async () => {
  // Ensure sync repo directory exists
  const syncRepoPath = settingsService.ensureSyncRepoDir();
  const config = await settingsService.getConfig();

  // Clone-first initialization: only git clone when remoteUrl is configured;
  // when no remoteUrl, just ensure the directory exists without git init.
  if (config.sync?.remoteUrl) {
    const result = await gitService.ensureSyncRepoReady(syncRepoPath, {
      remoteUrl: config.sync.remoteUrl,
      username: config.sync.username || 'Doc User',
      email: config.sync.email || 'doc@local',
      token: config.sync.token,
      deviceName: config.sync.deviceName || 'Desktop',
      defaultBranch: config.sync.defaultBranch || 'main',
    });
    console.log(`[main] Sync repo init result: ${result.status} — ${result.message || ''}`);
    if (result.status === 'needs_user_action' || result.status === 'error') {
      console.warn(`[main] Sync init warning: ${result.message}`);
    }
  } else {
    console.log('[main] No remoteUrl configured — sync repo directory created without git init');
  }

  await createWindow();

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
