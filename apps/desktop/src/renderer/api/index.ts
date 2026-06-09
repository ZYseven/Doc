import type {
  ExportHtmlArgs,
  ExportPdfArgs,
  ExportLongImageArgs,
  ExportDocxArgs,
  ExportMarkdownArgs,
  ExportPandocArgs,
  ExportHtmlPlainArgs,
  ExportResult,
  PandocCheckResult,
} from '@doc/core/types';

type AppResult<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

const isBrowserMock = typeof window !== 'undefined' && !window.docApi;

const mockState = (() => {
  const syncFolderPath = '/mock/DocNotes';
  const files = new Map<string, string>([
    ['/mock/unsynced/Draft.md', [
      '# Draft',
      '',
      '> 这是一个用于界面复审的 mock 文档。',
      '',
      '- [x] 保持文本优先',
      '- [ ] 控制紫色面积',
      '',
      '```ts',
      'console.log("doc mock");',
      '```',
    ].join('\n')],
    [`${syncFolderPath}/Projects/Product-Notes.md`, [
      '# Product Notes',
      '',
      '## 信息层级',
      '',
      'Doc. 应该像一张干净的纸，而不是 IDE。',
      '',
      '### 视觉规则',
      '',
      '- 链接使用 [紫色强调](https://example.com)',
      '- 引用块使用浅紫底',
      '',
      '> 保持留白与安静感。',
      '',
      '| 项目 | 状态 |',
      '| --- | --- |',
      '| Sidebar | 调整中 |',
      '| Preview | 已完成 |',
    ].join('\n')],
    [`${syncFolderPath}/Projects/Writing-Flow.md`, [
      '# Writing Flow',
      '',
      '## Source',
      '',
      '源码模式也不应该像传统代码编辑器。',
    ].join('\n')],
    [`${syncFolderPath}/Knowledge/Design-System.md`, [
      '# Design System',
      '',
      '## Theme',
      '',
      'Accent color should stay soft.',
    ].join('\n')],
  ]);

  const versions = new Map<string, FileVersion[]>([
    [`${syncFolderPath}/Projects/Product-Notes.md`, [
      {
        commitHash: '9b7fd9a30ab12c11',
        shortHash: '9b7fd9a',
        filePath: 'Projects/Product-Notes.md',
        message: 'Refine preview spacing',
        authorName: 'Doc Review Bot',
        authorEmail: 'doc@example.com',
        createdAt: '2026-05-26T11:20:00.000Z',
        changeType: 'modified',
      },
      {
        commitHash: '7d10a4e110ba8f22',
        shortHash: '7d10a4e',
        filePath: 'Projects/Product-Notes.md',
        message: 'Initial synced draft',
        authorName: 'Doc Review Bot',
        authorEmail: 'doc@example.com',
        createdAt: '2026-05-25T08:15:00.000Z',
        changeType: 'created',
      },
    ]],
  ]);

  const readVersionContent = (commitHash: string) => {
    if (commitHash.startsWith('9b7fd9a')) {
      return [
        '# Product Notes',
        '',
        '## 信息层级',
        '',
        'Doc. 应该像一张干净的纸，而不是 IDE。',
        '',
        '### 视觉规则',
        '',
        '- 链接使用 [紫色强调](https://example.com)',
        '- 引用块使用浅紫底',
        '- 顶部菜单只保留少量文字项',
      ].join('\n');
    }

    return [
      '# Product Notes',
      '',
      '## 信息层级',
      '',
      '初始同步版本。',
    ].join('\n');
  };

  return {
    syncFolderPath,
    files,
    versions,
    readVersionContent,
  };
})();

function hashContent(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return hash.toString(36);
}

function getFileName(filePath: string): string {
  return filePath.split(/[\\/]/).pop() || filePath;
}

function createTree(rootPath: string): FileTreeNode[] {
  if (rootPath !== mockState.syncFolderPath) {
    return [];
  }

  return [
    {
      id: 'projects',
      name: 'Projects',
      absolutePath: `${rootPath}/Projects`,
      type: 'folder',
      expanded: true,
      children: [
        {
          id: 'projects-product-notes',
          name: 'Product-Notes.md',
          absolutePath: `${rootPath}/Projects/Product-Notes.md`,
          relativePath: 'Projects/Product-Notes.md',
          type: 'markdown',
        },
        {
          id: 'projects-writing-flow',
          name: 'Writing-Flow.md',
          absolutePath: `${rootPath}/Projects/Writing-Flow.md`,
          relativePath: 'Projects/Writing-Flow.md',
          type: 'markdown',
        },
      ],
    },
    {
      id: 'knowledge',
      name: 'Knowledge',
      absolutePath: `${rootPath}/Knowledge`,
      type: 'folder',
      expanded: true,
      children: [
        {
          id: 'knowledge-design-system',
          name: 'Design-System.md',
          absolutePath: `${rootPath}/Knowledge/Design-System.md`,
          relativePath: 'Knowledge/Design-System.md',
          type: 'markdown',
        },
      ],
    },
  ];
}

async function mockInvoke<T>(channel: string, payload?: unknown): Promise<T> {
  const data = payload as Record<string, string | undefined> | undefined;

  switch (channel) {
    case 'file:open': {
      const filePath = data?.filePath || '/mock/unsynced/Draft.md';
      const content = mockState.files.get(filePath) || '';
      return {
        filePath,
        fileName: getFileName(filePath),
        content,
        hash: hashContent(content),
        size: content.length,
        modifiedAt: new Date('2026-05-26T10:00:00.000Z').toISOString(),
        isInSyncFolder: filePath.startsWith(mockState.syncFolderPath),
      } as T;
    }
    case 'file:save': {
      if (data?.filePath) {
        mockState.files.set(data.filePath, String((payload as { content?: string }).content || ''));
      }
      return undefined as T;
    }
    case 'file:create': {
      const filePath = data?.filePath || '/mock/unsynced/Untitled.md';
      const content = String((payload as { content?: string }).content || '');
      mockState.files.set(filePath, content);
      return {
        filePath,
        fileName: getFileName(filePath),
        content,
        hash: hashContent(content),
        size: content.length,
        modifiedAt: new Date().toISOString(),
        isInSyncFolder: filePath.startsWith(mockState.syncFolderPath),
      } as T;
    }
    case 'file:read':
      return (mockState.files.get(data?.filePath || '') || '') as T;
    case 'file:exists':
      return mockState.files.has(data?.filePath || '') as T;
    case 'file:list-tree':
      return createTree(data?.rootPath || '') as T;
    case 'file:is-in-sync-folder':
      return String(data?.filePath || '').startsWith(mockState.syncFolderPath) as T;
    case 'file:copy-to-sync-folder': {
      const sourcePath = data?.sourcePath || '';
      const targetRelativeDir = data?.targetRelativeDir || '';
      const targetFileName = data?.targetFileName || getFileName(sourcePath);
      const sourceContent = mockState.files.get(sourcePath);
      if (!sourceContent && !mockState.files.has(sourcePath)) {
        throw new Error('FILE_NOT_FOUND: source file not found');
      }
      const targetDir = targetRelativeDir
        ? `${mockState.syncFolderPath}/${targetRelativeDir}`
        : mockState.syncFolderPath;
      const targetPath = `${targetDir}/${targetFileName}`;
      if (mockState.files.has(targetPath)) {
        throw new Error('FILE_ALREADY_EXISTS: target file already exists');
      }
      mockState.files.set(targetPath, sourceContent ?? '');
      return targetPath as T;
    }
    case 'dialog:open-file':
      return '/mock/unsynced/Draft.md' as T;
    case 'dialog:open-folder':
      return mockState.syncFolderPath as T;
    case 'dialog:save-file':
      return (data?.defaultPath || '/mock/unsynced/Untitled.md') as T;
    case 'git:detect':
      return { type: 'system', version: '2.45.0', path: 'mock-git' } as T;
    case 'git:status': {
      const repoPath = (data?.repoPath as string) || mockState.syncFolderPath;
      const isConfigured = repoPath === mockState.syncFolderPath;
      return {
        repoPath,
        branch: 'main',
        headCommit: '9b7fd9a',
        hasLocalChanges: isConfigured ? false : false,
        hasUntrackedFiles: false,
        hasRemoteChanges: false,
        ahead: 0,
        behind: 0,
        hasUpstream: true,
        conflictedFiles: [],
        changedFiles: [],
        status: isConfigured ? 'synced' : 'not_configured',
      } as T;
    }
    case 'git:sync':
      return {
        status: 'success',
        pulled: true,
        committed: true,
        pushed: true,
        commitHash: '9b7fd9a',
        changedFiles: [],
        conflictedFiles: [],
      } as T;
    case 'git:fetch':
      return undefined as T;
    case 'git:pull':
      return { status: 'success' } as T;
    case 'git:clone':
    case 'git:file-history': {
      const relativePath = data?.relativePath || '';
      return (mockState.versions.get(`${mockState.syncFolderPath}/${relativePath}`) || []) as T;
    }
    case 'git:read-at-commit':
      return mockState.readVersionContent(String((payload as { commitHash?: string }).commitHash || '')) as T;
    case 'git:pull-latest':
      return { status: 'success' } as T;
    case 'git:is-repo':
      return true as T;
    case 'git:init-repo':
      return undefined as T;
    case 'git:ensure-sync-repo':
      return { status: 'ready' } as T;
    case 'git:ensure-remote':
      return undefined as T;
    case 'git:merge-abort':
      return undefined as T;
    case 'binding:open-sync-document': {
      const syncRelPath = data?.syncRelPath as string || 'Projects/Product-Notes.md';
      const workspacePath = '/mock/workspace/' + syncRelPath;
      if (!mockState.files.has(workspacePath)) {
        const syncContent = mockState.files.get(mockState.syncFolderPath + '/' + syncRelPath) || '';
        mockState.files.set(workspacePath, syncContent);
      }
      return {
        syncRelPath,
        syncAbsPath: mockState.syncFolderPath + '/' + syncRelPath,
        workspaceAbsPath: workspacePath,
        sourceKind: 'workspace',
        sourceAbsPath: workspacePath,
        lastSyncHash: null,
        lastSourceHash: null,
        sourceExists: true,
        lastComparedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as T;
    }
    case 'binding:bind-external-source': {
      const syncRelPath = data?.syncRelPath as string || 'Projects/Product-Notes.md';
      const sourceAbsPath = data?.sourceAbsPath as string || '/mock/external/test.md';
      return {
        syncRelPath,
        syncAbsPath: mockState.syncFolderPath + '/' + syncRelPath,
        workspaceAbsPath: '/mock/workspace/' + syncRelPath,
        sourceKind: 'external',
        sourceAbsPath,
        lastSyncHash: null,
        lastSourceHash: null,
        sourceExists: true,
        lastComparedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as T;
    }
    case 'binding:refresh-tracked-status': {
      const syncRelPath = data?.syncRelPath as string || 'Projects/Product-Notes.md';
      return {
        syncRelPath,
        syncAbsPath: mockState.syncFolderPath + '/' + syncRelPath,
        workspaceAbsPath: '/mock/workspace/' + syncRelPath,
        sourceKind: 'workspace',
        sourceAbsPath: '/mock/workspace/' + syncRelPath,
        lastSyncHash: 'aaa',
        lastSourceHash: 'aaa',
        sourceExists: true,
        lastComparedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        contentStatus: 'synced',
      } as T;
    }
    case 'binding:rebind-external':
    case 'binding:switch-to-workspace':
      return {
        syncRelPath: data?.syncRelPath as string || 'Projects/Product-Notes.md',
        syncAbsPath: mockState.syncFolderPath + '/' + (data?.syncRelPath as string || 'Projects/Product-Notes.md'),
        workspaceAbsPath: '/mock/workspace/' + (data?.syncRelPath as string || 'Projects/Product-Notes.md'),
        sourceKind: 'workspace',
        sourceAbsPath: '/mock/workspace/' + (data?.syncRelPath as string || 'Projects/Product-Notes.md'),
        lastSyncHash: null,
        lastSourceHash: null,
        sourceExists: true,
        lastComparedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as T;
    case 'binding:create-workspace-document': {
      const syncRelPath = (data as any)?.parentSyncRelDir
        ? `${(data as any).parentSyncRelDir}/${(data as any).fileName}`
        : (data as any)?.fileName || 'untitled.md';
      const workspacePath = '/mock/workspace/' + syncRelPath;
      mockState.files.set(workspacePath, (data as any)?.content || '');
      return {
        syncRelPath,
        syncAbsPath: '/mock/sync/' + syncRelPath,
        workspaceAbsPath: workspacePath,
        sourceKind: 'workspace',
        sourceAbsPath: workspacePath,
        lastSyncHash: null,
        lastSourceHash: null,
        sourceExists: true,
        lastComparedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as T;
    }
    case 'settings:get':
      return {
        version: 1,
        appearance: { themeMode: 'system', accentColor: '#7E6BE8' },
        sync: { repoPath: mockState.syncFolderPath, workspacePath: '/mock/workspace', defaultBranch: 'main' },
        sidebar: { localPanelCollapsed: false, syncPanelCollapsed: false },
      } as T;
    case 'settings:update':
      return (payload as T) ?? ({} as T);
    case 'settings:get-user-data-path':
      return '/mock/userData' as T;
    case 'settings:get-sync-repo-path':
      return '/mock/DocNotes' as T;
    case 'file:create-folder': {
      const parent = data?.parentDir || '/mock/DocNotes';
      const fname = data?.folderName || 'NewFolder';
      const newPath = `${parent}/${fname}`;
      mockState.files.set(newPath + '/.gitkeep', '');
      return newPath as T;
    }
    case 'file:rename': {
      const oldPath = data?.oldPath || '';
      const content = mockState.files.get(oldPath);
      if (content !== undefined) {
        mockState.files.delete(oldPath);
        const dir = oldPath.split('/').slice(0, -1).join('/');
        const newPath = `${dir}/${data?.newName}`;
        mockState.files.set(newPath, content);
        return newPath as T;
      }
      throw new Error('FILE_NOT_FOUND');
    }
    case 'file:move-to-trash': {
      const target = data?.targetPath || '';
      mockState.files.delete(target);
      return undefined as T;
    }
    case 'system:show-in-folder':
      console.log('[mock] showInFolder:', data?.filePath);
      return undefined as T;
    case 'app:confirm-close':
      console.log('[mock] app close confirmed');
      return undefined as T;
    case 'shell:open-external':
      console.log('[mock] shell:open-external:', (payload as any)?.url);
      return undefined as T;
    case 'trash:list':
      return [] as T;
    case 'trash:move':
      throw new Error('NOT_IMPLEMENTED');
    case 'trash:restore':
      throw new Error('NOT_IMPLEMENTED');
    case 'trash:delete-permanent':
      return undefined as T;
    case 'trash:empty':
      return undefined as T;
    default:
      throw new Error(`Mock channel not implemented: ${channel}`);
  }
}

async function invoke<T>(channel: string, payload?: unknown): Promise<T> {
  if (isBrowserMock) {
    return mockInvoke<T>(channel, payload);
  }
  const result = await window.docApi.invoke(channel, payload) as AppResult<T>;
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.data;
}

export interface OpenedFile {
  filePath: string;
  fileName: string;
  content: string;
  hash: string;
  size: number;
  modifiedAt: string;
  isInSyncFolder: boolean;
}

export interface FileTreeNode {
  id: string;
  name: string;
  absolutePath: string;
  relativePath?: string;
  type: 'folder' | 'markdown' | 'image' | 'pdf' | 'text' | 'unknown';
  children?: FileTreeNode[];
  expanded?: boolean;
  selected?: boolean;
  size?: number;
  modifiedAt?: string;
}

export interface GitProviderInfo {
  type: 'bundled' | 'system' | 'none';
  version?: string;
  path?: string;
}

export interface GitRepoStatus {
  repoPath: string;
  branch: string;
  headCommit?: string;
  hasLocalChanges: boolean;
  hasUntrackedFiles: boolean;
  hasRemoteChanges: boolean;
  ahead: number;
  behind: number;
  hasUpstream: boolean;
  conflictedFiles: string[];
  changedFiles: { path: string; status: string }[];
  status: string;
}

export interface GitChangedFile {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked' | 'conflicted';
}

export interface SyncResult {
  status: 'success' | 'conflict' | 'error' | 'no_changes';
  pulled: boolean;
  committed: boolean;
  pushed: boolean;
  commitHash?: string;
  changedFiles?: GitChangedFile[];
  conflictedFiles?: string[];
  error?: string;
}

export interface PullResult {
  status: 'success' | 'conflict' | 'error' | 'already_up_to_date';
  changedFiles?: GitChangedFile[];
  conflictedFiles?: string[];
  error?: string;
}

export interface GitConfig {
  remoteUrl: string;
  username: string;
  email: string;
  token?: string;
  deviceName: string;
  defaultBranch: string;
  syncFolderPath?: string;
}

export interface CopyToSyncFolderParams {
  sourcePath: string;
  syncFolderPath: string;
  targetRelativeDir?: string;
  targetFileName?: string;
}

export interface FileVersion {
  commitHash: string;
  shortHash: string;
  filePath: string;
  message: string;
  authorName: string;
  authorEmail: string;
  createdAt: string;
  changeType: string;
}

export interface DocAppConfig {
  version: number;
  appearance: { themeMode: 'system' | 'light' | 'dark'; accentColor: string };
  window?: { width?: number; height?: number; x?: number; y?: number; maximized?: boolean };
  workspace?: {
    lastLocalFolderPath?: string;
    recentLocalFolderPaths?: string[];
    recentFiles?: Array<{ filePath: string; fileName: string; lastOpenedAt: string; isInSyncRepo: boolean }>;
    lastActiveFilePath?: string;
  };
  sidebar?: { localPanelCollapsed?: boolean; syncPanelCollapsed?: boolean; width?: number };
  sync?: { repoPath: string; workspacePath?: string; remoteUrl?: string; username?: string; email?: string; token?: string; deviceName?: string; defaultBranch?: string; lastSyncAt?: string };
}

export interface TrackedDocumentState {
  syncRelPath: string;
  syncAbsPath: string;
  workspaceAbsPath: string;
  sourceKind: 'workspace' | 'external';
  sourceAbsPath: string;
  lastSyncHash: string | null;
  lastSourceHash: string | null;
  sourceExists: boolean;
  lastComparedAt: string | null;
  createdAt: string;
  updatedAt: string;
  contentStatus?: string;
}

export interface CreateWorkspaceDocumentParams {
  parentSyncRelDir: string;
  fileName: string;
  content?: string;
}

export interface CreateWorkspaceDocumentResult {
  syncRelPath: string;
  syncAbsPath: string;
  workspaceAbsPath: string;
  sourceKind: 'workspace' | 'external';
  sourceAbsPath: string;
  lastSyncHash: string | null;
  lastSourceHash: string | null;
  sourceExists: boolean;
  lastComparedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TrashEntry {
  id: string;
  originalAbsPath: string;
  trashAbsPath: string;
  rootAbsPath: string;
  fileName: string;
  deletedAt: string;
  sourceArea: 'local' | 'workspace' | 'external';
  size: number;
  isDirectory: boolean;
}

function onChannel(channel: string, callback: (...args: unknown[]) => void): () => void {
  if (isBrowserMock) {
    return () => {}; // no-op in mock
  }
  return window.docApi.on(channel, callback);
}

export const desktopApi = {
  on: onChannel,
  settings: {
    get: () => invoke<DocAppConfig>('settings:get'),
    update: (partial: Partial<DocAppConfig>) => invoke<DocAppConfig>('settings:update', { partial }),
    getUserDataPath: () => invoke<string>('settings:get-user-data-path'),
    getSyncRepoPath: () => invoke<string>('settings:get-sync-repo-path'),
  },
  file: {
    open: (filePath: string) => invoke<OpenedFile>('file:open', { filePath }),
    save: (filePath: string, content: string) => invoke<void>('file:save', { filePath, content }),
    create: (filePath: string, content?: string) => invoke<OpenedFile>('file:create', { filePath, content }),
    read: (filePath: string) => invoke<string>('file:read', { filePath }),
    exists: (filePath: string) => invoke<boolean>('file:exists', { filePath }),
    listTree: (rootPath: string) => invoke<FileTreeNode[]>('file:list-tree', { rootPath }),
    isInSyncFolder: (filePath: string, syncFolderPath?: string) =>
      invoke<boolean>('file:is-in-sync-folder', { filePath, syncFolderPath }),
    copyToSyncFolder: (params: CopyToSyncFolderParams) =>
      invoke<string>('file:copy-to-sync-folder', params),
    createFolder: (parentDir: string, folderName: string) =>
      invoke<string>('file:create-folder', { parentDir, folderName }),
    rename: (oldPath: string, newName: string) =>
      invoke<string>('file:rename', { oldPath, newName }),
    moveToTrash: (targetPath: string, repoPath?: string) =>
      invoke<void>('file:move-to-trash', { targetPath, repoPath }),
  },
  app: {
    confirmClose: () => invoke<void>('app:confirm-close'),
  },
  system: {
    showInFolder: (filePath: string) => invoke<void>('system:show-in-folder', { filePath }),
    trashItem: (filePath: string) => invoke<void>('system:trash-item', { filePath }),
  },
  shell: {
    openExternal: (url: string) => invoke<void>('shell:open-external', { url }),
  },
  dialog: {
    openFile: () => invoke<string | undefined>('dialog:open-file'),
    openFolder: () => invoke<string | undefined>('dialog:open-folder'),
    saveFile: (defaultPath?: string) => invoke<string | undefined>('dialog:save-file', { defaultPath }),
  },
  git: {
    detect: () => invoke<GitProviderInfo>('git:detect'),
    status: (repoPath: string) => invoke<GitRepoStatus>('git:status', { repoPath }),
    sync: (repoPath: string, config: GitConfig) => invoke<SyncResult>('git:sync', { repoPath, config }),
    fetch: (repoPath: string, config: GitConfig) => invoke<void>('git:fetch', { repoPath, config }),
    clone: (remoteUrl: string, localPath: string, config: GitConfig) =>
      invoke<void>('git:clone', { remoteUrl, localPath, config }),
    pull: (repoPath: string, config: GitConfig) => invoke<PullResult>('git:pull', { repoPath, config }),
    pullLatest: (repoPath: string, config: GitConfig) => invoke<PullResult>('git:pull-latest', { repoPath, config }),
    mergeAbort: (repoPath: string) => invoke<void>('git:merge-abort', { repoPath }),
    isRepo: (repoPath: string) => invoke<boolean>('git:is-repo', { repoPath }),
    initRepo: (repoPath: string) => invoke<void>('git:init-repo', { repoPath }),
    ensureRemote: (repoPath: string, config: GitConfig) => invoke<void>('git:ensure-remote', { repoPath, config }),
    ensureSyncRepo: (repoPath: string, config: GitConfig) =>
      invoke<{ status: string; message?: string }>('git:ensure-sync-repo', { repoPath, config }),
    fileHistory: (repoPath: string, relativePath: string) =>
      invoke<FileVersion[]>('git:file-history', { repoPath, relativePath }),
    readAtCommit: (repoPath: string, relativePath: string, commitHash: string) =>
      invoke<string>('git:read-at-commit', { repoPath, relativePath, commitHash }),
  },
  binding: {
    openSyncDocument: (syncRelPath: string) =>
      invoke<TrackedDocumentState>('binding:open-sync-document', { syncRelPath }),
    bindExternalSource: (syncRelPath: string, sourceAbsPath: string) =>
      invoke<TrackedDocumentState>('binding:bind-external-source', { syncRelPath, sourceAbsPath }),
    refreshTrackedStatus: (syncRelPath: string) =>
      invoke<TrackedDocumentState>('binding:refresh-tracked-status', { syncRelPath }),
    rebindExternal: (syncRelPath: string, sourceAbsPath: string) =>
      invoke<TrackedDocumentState>('binding:rebind-external', { syncRelPath, sourceAbsPath }),
    switchToWorkspace: (syncRelPath: string) =>
      invoke<TrackedDocumentState>('binding:switch-to-workspace', { syncRelPath }),
    writeToBaseline: (syncRelPath: string) =>
      invoke<void>('binding:write-to-baseline', { syncRelPath }),
    createWorkspaceDocument: (params: CreateWorkspaceDocumentParams) =>
      invoke<CreateWorkspaceDocumentResult>('binding:create-workspace-document', params),
    markSourceLost: (syncRelPath: string) =>
      invoke<void>('binding:mark-source-lost', { syncRelPath }),
  },
  export: {
    html: (args: ExportHtmlArgs) => invoke<ExportResult>('export:html', args),
    pdf: (args: ExportPdfArgs) => invoke<ExportResult>('export:pdf', args),
    png: (args: ExportLongImageArgs) => invoke<ExportResult>('export:png', args),
    docx: (args: ExportDocxArgs) => invoke<ExportResult>('export:docx', args),
    markdown: (args: ExportMarkdownArgs) => invoke<ExportResult>('export:markdown', args),
    pandoc: (args: ExportPandocArgs) => invoke<ExportResult>('export:pandoc', args),
    htmlPlain: (args: ExportHtmlPlainArgs) => invoke<ExportResult>('export:html-plain', args),
    checkPandoc: () => invoke<PandocCheckResult>('export:check-pandoc'),
    openPath: (filePath: string) => invoke<void>('export:open-path', { path: filePath }),
    showInFolder: (filePath: string) => invoke<void>('export:show-in-folder', { path: filePath }),
  },
  trash: {
    move: (args: { targetPath: string; rootPath: string; sourceArea: string }) =>
      invoke<TrashEntry>('trash:move', args),
    list: (args?: { rootPath?: string; sourceArea?: string }) =>
      invoke<TrashEntry[]>('trash:list', args),
    restore: (id: string) =>
      invoke<{ restoredPath: string }>('trash:restore', { id }),
    deletePermanent: (id: string) =>
      invoke<void>('trash:delete-permanent', { id }),
    emptyTrash: (args?: { rootPath?: string }) =>
      invoke<void>('trash:empty', args),
  },
  sync: {
    getRepoReadyState: () => invoke<{ ready: boolean }>('sync:get-repo-state'),
  },
};
