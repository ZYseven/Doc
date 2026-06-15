import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import path from 'path';
import fs from 'fs';
import { watch, type FSWatcher, existsSync } from 'fs';
import { registerFileIpcHandlers, registerGitIpcHandlers, registerSettingsIpcHandlers, registerBindingIpcHandlers, registerExportIpcHandlers, registerTrashIpcHandlers } from './ipc-handlers';
import { FileService } from './file-service';
import { GitService } from './git-service';
import { SettingsService } from './settings-service';
import { DocumentBindingService } from './document-binding-service';
import { ExportService } from './export-service';
import { TrashService } from './trash-service';
import { closeDb, initDb } from './db/sqlite';
import { TrackedDocumentRepo } from './db/tracked-document-repo';

let mainWindow: BrowserWindow | null = null;
let workspaceWatcher: FSWatcher | null = null;

const isDev = process.env.NODE_ENV === 'development' || !!process.env.DOC_VITE_DEV_SERVER_URL;

// ── Single-instance lock ────────────────────────────────────────
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine, _workingDirectory) => {
    // Focus the existing window
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    // Extract file/folder paths from command-line args on second instance
    const fileArg = commandLine
      .slice(1) // skip the first arg (executable path)
      .find((arg) => !arg.startsWith('-'));
    if (fileArg) {
      handleOpenPath(fileArg);
    }
  });
}

// ── Markdown file extensions ─────────────────────────────────────
const MARKDOWN_EXTENSIONS = new Set(['.md', '.markdown', '.mdx', '.mdown', '.mkd', '.mkdn', '.text', '.txt']);

function isMarkdownFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return MARKDOWN_EXTENSIONS.has(ext);
}

function handleOpenPath(targetPath: string) {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  const resolved = path.resolve(targetPath);
  try {
    const stat = fs.statSync(resolved);
    if (stat.isFile() && isMarkdownFile(resolved)) {
      mainWindow.webContents.send('app:open-file', { filePath: resolved });
    } else if (stat.isDirectory()) {
      mainWindow.webContents.send('app:open-folder', { folderPath: resolved });
    }
  } catch (_) {
    // Path doesn't exist or is inaccessible — ignore
  }
}

// ── Parse command-line args on first launch ──────────────────────
function parseOpenArg(): string | null {
  const args = process.argv.slice(isDev ? 2 : 1); // In dev, first arg is electron; in prod, first is exe path
  return args.find((arg) => !arg.startsWith('-') && !arg.startsWith('--')) ?? null;
}

const settingsService = new SettingsService();
const fileService = new FileService();
const gitService = new GitService();
const initialPaths = settingsService.getConfiguredSyncPaths();

// Init database and binding service
const dbPath = path.join(settingsService.getUserDataPath(), 'doc.sqlite');
const db = initDb(dbPath);
const trackedDocRepo = new TrackedDocumentRepo(db);
const bindingService = new DocumentBindingService({
  syncRoot: initialPaths.syncRepoPath,
  workspaceRoot: initialPaths.workspacePath,
}, trackedDocRepo);

function startWorkspaceWatcher(wsPath: string) {
  if (workspaceWatcher) {
    workspaceWatcher.close();
    workspaceWatcher = null;
  }
  if (!wsPath) return;
  try {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    workspaceWatcher = watch(wsPath, { recursive: true }, (_eventType, _filename) => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('workspace:changed');
        }
      }, 300); // 300ms debounce
    });
    workspaceWatcher.on('error', (err) => {
      console.error('[workspace-watcher] error:', err.message);
    });
    console.log('[workspace-watcher] started on', wsPath);
  } catch (err: any) {
    console.error('[workspace-watcher] failed to start:', err.message);
  }
}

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
    icon: isDev
      ? path.join(__dirname, '../../public/icon.png')
      : path.join(process.resourcesPath, 'icon.png'),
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
registerSettingsIpcHandlers(ipcMain, settingsService, getMainWindow, bindingService);
registerBindingIpcHandlers(ipcMain, bindingService);
const exportService = new ExportService();
registerExportIpcHandlers(ipcMain, exportService);
const trashService = new TrashService(db);
registerTrashIpcHandlers(ipcMain, trashService, getMainWindow);

// Sync repo state tracking — renderer queries this on mount to avoid race
let syncRepoReady = false;

ipcMain.handle('sync:get-repo-state', async () => {
  return { ok: true, data: { ready: syncRepoReady } };
});

// Shell handlers（不需要独立 service）
ipcMain.handle('shell:open-external', async (_event, { url }: { url: string }) => {
  if (!/^https?:\/\//i.test(url)) return { ok: false, error: { code: 'INVALID_URL', message: '只允许 http/https 链接' } };
  try {
    await shell.openExternal(url);
    return { ok: true };
  } catch (e: unknown) {
    return { ok: false, error: { code: 'OPEN_FAILED', message: (e as Error).message } };
  }
});

ipcMain.handle('system:trash-item', async (_event, { filePath }: { filePath: string }) => {
  try {
    await shell.trashItem(filePath);
    return { ok: true };
  } catch (e: unknown) {
    const err = e as Error;
    return { ok: false, error: { code: 'TRASH_FAILED', message: err.message } };
  }
});

async function prepareSyncRepoInBackground() {
  try {
    const config = await settingsService.getConfig();
    const { syncRepoPath } = settingsService.getConfiguredSyncPaths(config);

    // If sync repo doesn't exist AND remote is configured → skip auto-clone (first startup)
    if (!existsSync(syncRepoPath) && config.sync?.remoteUrl) {
      console.log('[main] Sync repo not found, skipping auto-clone. User must initialize manually.');
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('sync-repo:ready-state', {
          state: 'idle',
          needsInitialization: true,
        });
      }
      return;
    }

    // Send preparing state to renderer
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('sync-repo:ready-state', { state: 'preparing' });
    }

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
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('sync-repo:ready-state', { 
            state: 'error', 
            error: result.message || 'Sync repo preparation failed' 
          });
        }
        return;
      }
    } else {
      console.log('[main] No remoteUrl configured — sync repo directory created without git init');
    }

    // Success
    syncRepoReady = true;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('sync-repo:ready-state', { state: 'ready' });
    }
  } catch (err: any) {
    console.error('[main] Background sync repo preparation failed:', err.message);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('sync-repo:ready-state', { state: 'error', error: err.message });
    }
  }
}

app.whenReady().then(async () => {
  const config = await settingsService.getConfig();
  const { syncRepoPath, workspacePath } = settingsService.getConfiguredSyncPaths(config);
  settingsService.ensureDocDirs(syncRepoPath, workspacePath);
  bindingService.setPaths({ syncRoot: syncRepoPath, workspaceRoot: workspacePath });

  await createWindow();
  startWorkspaceWatcher(workspacePath);

  // If launched via command-line arg (right-click menu), open the file/folder
  const openArg = parseOpenArg();
  if (openArg && mainWindow && !mainWindow.isDestroyed()) {
    // Delay slightly so the renderer is ready to receive IPC
    mainWindow.webContents.once('did-finish-load', () => {
      handleOpenPath(openArg);
    });
    // In case the renderer is already loaded (production)
    if (mainWindow?.webContents.isLoading() === false) {
      handleOpenPath(openArg);
    }
  }

  setTimeout(() => prepareSyncRepoInBackground(), 0);

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (workspaceWatcher) {
    workspaceWatcher.close();
    workspaceWatcher = null;
  }
  closeDb();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
