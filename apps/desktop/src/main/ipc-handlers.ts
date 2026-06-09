import { IpcMain, BrowserWindow, dialog, shell } from 'electron';
import type { FileService } from './file-service';
import type { GitService, GitConfig, PullResult } from './git-service';
import type { SettingsService } from './settings-service';
import type { DocumentBindingService } from './document-binding-service';
import type { ExportService } from './export-service';
import type { TrashService } from './trash-service';

export function registerFileIpcHandlers(
  ipcMain: IpcMain,
  fileService: FileService,
  getMainWindow: () => BrowserWindow | null,
) {
  ipcMain.handle('file:open', async (_event, { filePath }: { filePath: string }) => {
    try {
      const data = await fileService.openFile(filePath);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'FILE_NOT_FOUND', message: err.message } };
    }
  });

  ipcMain.handle('file:save', async (_event, { filePath, content }: { filePath: string; content: string }) => {
    try {
      await fileService.saveFile(filePath, content);
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'FILE_WRITE_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('file:create', async (_event, { filePath, content }: { filePath: string; content?: string }) => {
    try {
      const data = await fileService.createFile(filePath, content);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'FILE_CREATE_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('file:read', async (_event, { filePath }: { filePath: string }) => {
    try {
      const data = await fileService.readFile(filePath);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'FILE_READ_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('file:exists', async (_event, { filePath }: { filePath: string }) => {
    try {
      const data = await fileService.exists(filePath);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('file:list-tree', async (_event, { rootPath }: { rootPath: string }) => {
    try {
      const data = await fileService.listFileTree(rootPath);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('file:copy-to-sync-folder', async (_event, args: {
    sourcePath: string;
    syncFolderPath: string;
    targetRelativeDir?: string;
    targetFileName?: string;
  }) => {
    try {
      const data = await fileService.copyToSyncFolder(
        args.sourcePath,
        args.syncFolderPath,
        args.targetRelativeDir || '',
        args.targetFileName,
      );
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('file:is-in-sync-folder', async (_event, { filePath, syncFolderPath }: { filePath: string; syncFolderPath?: string }) => {
    const data = fileService.isInSyncFolder(filePath, syncFolderPath);
    return { ok: true, data };
  });

  ipcMain.handle('file:create-folder', async (_event, { parentDir, folderName }: { parentDir: string; folderName: string }) => {
    try {
      const data = await fileService.createFolder(parentDir, folderName);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'FOLDER_CREATE_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('file:rename', async (_event, { oldPath, newName }: { oldPath: string; newName: string }) => {
    try {
      const data = await fileService.rename(oldPath, newName);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'FILE_RENAME_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('file:move-to-trash', async (_event, { targetPath, repoPath }: { targetPath: string; repoPath?: string }) => {
    try {
      await fileService.moveToTrash(targetPath, repoPath);
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'FILE_TRASH_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('system:show-in-folder', async (_event, { filePath }: { filePath: string }) => {
    shell.showItemInFolder(filePath);
    return { ok: true };
  });

  ipcMain.handle('dialog:open-file', async () => {
    const win = getMainWindow();
    if (!win) return { ok: false, error: { code: 'UNKNOWN', message: 'No window' } };

    const result = await dialog.showOpenDialog(win, {
      title: '打开 Markdown 文件',
      filters: [
        { name: 'Markdown 文件', extensions: ['md', 'markdown', 'txt'] },
        { name: '所有文件', extensions: ['*'] },
      ],
      properties: ['openFile'],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, error: { code: 'CANCELLED', message: 'User cancelled' } };
    }

    return { ok: true, data: result.filePaths[0] };
  });

  ipcMain.handle('dialog:open-folder', async () => {
    const win = getMainWindow();
    if (!win) return { ok: false, error: { code: 'UNKNOWN', message: 'No window' } };

    const result = await dialog.showOpenDialog(win, {
      title: '选择同步文件夹',
      properties: ['openDirectory', 'createDirectory'],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, error: { code: 'CANCELLED', message: 'User cancelled' } };
    }

    return { ok: true, data: result.filePaths[0] };
  });

  ipcMain.handle('dialog:save-file', async (_event, { defaultPath }: { defaultPath?: string }) => {
    const win = getMainWindow();
    if (!win) return { ok: false, error: { code: 'UNKNOWN', message: 'No window' } };

    const result = await dialog.showSaveDialog(win, {
      title: '另存为',
      defaultPath,
      filters: [
        { name: 'Markdown 文件', extensions: ['md'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });

    if (result.canceled || !result.filePath) {
      return { ok: false, error: { code: 'CANCELLED', message: 'User cancelled' } };
    }

    return { ok: true, data: result.filePath };
  });
}

export function registerGitIpcHandlers(ipcMain: IpcMain, gitService: GitService) {
  ipcMain.handle('git:detect', async () => {
    try {
      const data = await gitService.detectGit();
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_DETECT_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:status', async (_event, { repoPath }: { repoPath: string }) => {
    try {
      const data = await gitService.getStatus(repoPath);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_STATUS_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:sync', async (_event, { repoPath, config }: { repoPath: string; config: GitConfig }) => {
    try {
      const data = await gitService.sync(repoPath, config);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_SYNC_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:file-history', async (_event, { repoPath, relativePath }: { repoPath: string; relativePath: string }) => {
    try {
      const data = await gitService.getFileHistory(repoPath, relativePath);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_HISTORY_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:read-at-commit', async (_event, { repoPath, relativePath, commitHash }: { repoPath: string; relativePath: string; commitHash: string }) => {
    try {
      const data = await gitService.readFileAtCommit(repoPath, relativePath, commitHash);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_READ_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:fetch', async (_event, { repoPath, config }: { repoPath: string; config: GitConfig }) => {
    try {
      await gitService.fetch(repoPath, config);
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_FETCH_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:clone', async (_event, { remoteUrl, localPath, config }: { remoteUrl: string; localPath: string; config: GitConfig }) => {
    try {
      await gitService.clone(remoteUrl, localPath, config);
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_CLONE_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:pull', async (_event, { repoPath, config }: { repoPath: string; config: GitConfig }) => {
    try {
      const data: PullResult = await gitService.pull(repoPath, config);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_PULL_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:pull-latest', async (_event, { repoPath, config }: { repoPath: string; config: GitConfig }) => {
    try {
      const data: PullResult = await gitService.pullLatest(repoPath, config);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_PULL_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:merge-abort', async (_event, { repoPath }: { repoPath: string }) => {
    try {
      await gitService.mergeAbort(repoPath);
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_MERGE_ABORT_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:is-repo', async (_event, { repoPath }: { repoPath: string }) => {
    const data = gitService.isGitRepo(repoPath);
    return { ok: true, data };
  });

  ipcMain.handle('git:init-repo', async (_event, { repoPath }: { repoPath: string }) => {
    try {
      await gitService.initRepo(repoPath);
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_INIT_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:ensure-sync-repo', async (_event, { repoPath, config }: { repoPath: string; config: GitConfig }) => {
    try {
      const data = await gitService.ensureSyncRepoReady(repoPath, config);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_INIT_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('git:ensure-remote', async (_event, { repoPath, config }: { repoPath: string; config: GitConfig }) => {
    try {
      await gitService.ensureRemote(repoPath, config);
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'GIT_REMOTE_FAILED', message: err.message } };
    }
  });
}

export function registerSettingsIpcHandlers(
  ipcMain: IpcMain,
  settingsService: SettingsService,
  getMainWindow: () => BrowserWindow | null,
  bindingService?: DocumentBindingService,
) {
  ipcMain.handle('settings:get', async () => {
    try {
      const data = await settingsService.getConfig();
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'SETTINGS_READ_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('settings:update', async (_event, { partial }: { partial: unknown }) => {
    try {
      const data = await settingsService.updateConfig(partial as Parameters<SettingsService['updateConfig']>[0]);
      if (bindingService) {
        const { syncRepoPath, workspacePath } = settingsService.getConfiguredSyncPaths(data);
        settingsService.ensureDocDirs(syncRepoPath, workspacePath);
        bindingService.setPaths({ syncRoot: syncRepoPath, workspaceRoot: workspacePath });
        // Notify renderer to update workspace path and restart watcher
        const mw = getMainWindow();
        if (mw && !mw.isDestroyed()) {
          mw.webContents.send('workspace:path-changed', workspacePath);
        }
      }
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'SETTINGS_WRITE_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('settings:get-user-data-path', async () => {
    return { ok: true, data: settingsService.getUserDataPath() };
  });

  ipcMain.handle('settings:get-sync-repo-path', async () => {
    return { ok: true, data: settingsService.getDefaultSyncRepoPath() };
  });
}

export function registerBindingIpcHandlers(ipcMain: IpcMain, bindingService: DocumentBindingService) {
  ipcMain.handle('binding:open-sync-document', async (_event, { syncRelPath }: { syncRelPath: string }) => {
    try {
      const data = await bindingService.openSyncDocument(syncRelPath);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'BINDING_OPEN_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('binding:bind-external-source', async (_event, { syncRelPath, sourceAbsPath }: { syncRelPath: string; sourceAbsPath: string }) => {
    try {
      const data = await bindingService.bindExternalSource({ syncRelPath, sourceAbsPath });
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'BINDING_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('binding:refresh-tracked-status', async (_event, { syncRelPath }: { syncRelPath: string }) => {
    try {
      const data = await bindingService.refreshTrackedStatus(syncRelPath);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'BINDING_REFRESH_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('binding:rebind-external', async (_event, { syncRelPath, sourceAbsPath }: { syncRelPath: string; sourceAbsPath: string }) => {
    try {
      const data = await bindingService.rebindExternal({ syncRelPath, sourceAbsPath });
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'BINDING_REBIND_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('binding:switch-to-workspace', async (_event, { syncRelPath }: { syncRelPath: string }) => {
    try {
      const data = await bindingService.switchToWorkspace(syncRelPath);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'BINDING_SWITCH_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('binding:write-to-baseline', async (_event, { syncRelPath }: { syncRelPath: string }) => {
    try {
      await bindingService.writeTrackedSourceToBaseline(syncRelPath);
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'BINDING_WRITE_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('binding:create-workspace-document', async (_event, args: {
    parentSyncRelDir: string;
    fileName: string;
    content?: string;
  }) => {
    try {
      const data = await bindingService.createWorkspaceDocument(args);
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'BINDING_CREATE_FAILED', message: err.message } };
    }
  });

  ipcMain.handle('binding:mark-source-lost', async (_event, { syncRelPath }: { syncRelPath: string }) => {
    try {
      await bindingService.markSourceLost(syncRelPath);
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'BINDING_MARK_FAILED', message: err.message } };
    }
  });
}

export function registerExportIpcHandlers(
  ipcMain: IpcMain,
  exportService: ExportService,
) {
  ipcMain.handle('export:html', async (_event, args) => {
    try {
      return await exportService.exportHtml(args);
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'EXPORT_UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('export:pdf', async (_event, args) => {
    try {
      return await exportService.exportPdf(args);
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'EXPORT_UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('export:png', async (_event, args) => {
    try {
      return await exportService.exportLongImage(args);
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'EXPORT_UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('export:docx', async (_event, args) => {
    try {
      return await exportService.exportDocx(args);
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'EXPORT_UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('export:markdown', async (_event, args) => {
    try {
      return await exportService.exportMarkdown(args);
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'EXPORT_UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('export:check-pandoc', async () => {
    try {
      return { ok: true, data: await exportService.checkPandoc() };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'EXPORT_UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('export:open-path', async (_event, { path: filePath }: { path: string }) => {
    try {
      const error = await shell.openPath(filePath);
      if (error) return { ok: false, error: { code: 'EXPORT_UNKNOWN', message: error } };
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'EXPORT_UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('export:show-in-folder', async (_event, { path: filePath }: { path: string }) => {
    try {
      shell.showItemInFolder(filePath);
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'EXPORT_UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('export:pandoc', async (_event, args) => {
    try {
      return await exportService.exportWithPandoc(args);
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'EXPORT_UNKNOWN', message: err.message } };
    }
  });

  ipcMain.handle('export:html-plain', async (_event, args) => {
    try {
      return await exportService.exportHtmlPlain(args);
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'EXPORT_UNKNOWN', message: err.message } };
    }
  });
}

export function registerTrashIpcHandlers(ipcMain: IpcMain, trashService: TrashService, getMainWindow: () => BrowserWindow | null) {
  ipcMain.handle('trash:move', async (_event, args) => {
    try {
      const data = await trashService.moveToTrash(args);
      const mw = getMainWindow();
      if (mw && !mw.isDestroyed()) mw.webContents.send('trash:changed');
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'TRASH_ERROR', message: err.message } };
    }
  });

  ipcMain.handle('trash:list', async (_event, args) => {
    try {
      const data = await trashService.listTrash(args);
      const mw = getMainWindow();
      if (mw && !mw.isDestroyed()) mw.webContents.send('trash:changed');
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'TRASH_ERROR', message: err.message } };
    }
  });

  ipcMain.handle('trash:restore', async (_event, args) => {
    try {
      const data = await trashService.restoreTrashEntry(args);
      const mw = getMainWindow();
      if (mw && !mw.isDestroyed()) mw.webContents.send('trash:changed');
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'TRASH_ERROR', message: err.message } };
    }
  });

  ipcMain.handle('trash:delete-permanent', async (_event, args) => {
    try {
      await trashService.deleteTrashEntryPermanently(args);
      const mw = getMainWindow();
      if (mw && !mw.isDestroyed()) mw.webContents.send('trash:changed');
      return { ok: true };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'TRASH_ERROR', message: err.message } };
    }
  });

  ipcMain.handle('trash:empty', async (_event, args) => {
    try {
      const data = await trashService.emptyTrash(args);
      const mw = getMainWindow();
      if (mw && !mw.isDestroyed()) mw.webContents.send('trash:changed');
      return { ok: true, data };
    } catch (e: unknown) {
      const err = e as Error;
      return { ok: false, error: { code: 'TRASH_ERROR', message: err.message } };
    }
  });
}
