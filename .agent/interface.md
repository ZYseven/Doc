# Doc. MVP 模块接口与数据流设计文档

## 0. 文档说明

本文档是《Doc. MVP 项目设计书》和《Doc. MVP 前端界面组件树设计文档》的工程实现补充，重点描述 Doc. MVP 的模块边界、接口定义、数据流、事件流、状态流、IPC 通信、异常处理和关键业务流程。

本文档面向 Claude Code、DeepSeek 等代码生成模型。实现时应优先保证模块清晰、边界稳定、状态可追踪，而不是一开始追求复杂封装。Doc. MVP 的核心链路是：打开 Markdown 文件、编辑、保存、同步、查看版本历史、处理冲突、导出。

------

## 1. 总体模块分层

Doc. 前后端不采用传统 Web 后端架构，而是本地优先架构。桌面端 Electron 分为 main process 和 renderer process；移动端 React Native 直接访问移动端服务层。

### 1.1 桌面端分层

```text
Electron Desktop
├── Renderer Process
│   ├── React UI Components
│   ├── Stores / ViewModel
│   ├── Editor Adapter
│   └── IPC Client
│
├── Main Process
│   ├── IPC Handlers
│   ├── FileService
│   ├── GitService
│   ├── ExportService
│   ├── DatabaseService
│   ├── SettingsService
│   └── SystemIntegrationService
│
└── Local Resources
    ├── Original Markdown Files
    ├── Sync Folder Git Repository
    ├── SQLite Database
    └── Bundled Git Executable
```

### 1.2 移动端分层

```text
React Native Mobile
├── UI Screens
├── Zustand/Jotai Stores
├── MobileFileService
├── MobileGitService
├── MobileDatabaseService
├── MarkdownWebViewBridge
├── MMKV Settings Storage
└── App Sandbox Git Repository
```

### 1.3 共享包分层

```text
packages/core
├── types
├── errors
├── state-machines
├── utils
└── constants

packages/markdown
├── renderer
├── outline extraction
├── sanitize
└── export html template

packages/theme
├── light theme
├── dark theme
└── markdown theme tokens
```

------

## 2. 核心类型定义

### 2.1 通用 Result 类型

所有 service 层可以使用统一结果类型，便于错误处理。

```ts
export type AppResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppError };

export interface AppError {
  code: string;
  message: string;
  detail?: unknown;
  recoverable?: boolean;
}
```

常见错误 code：

```ts
export const ErrorCodes = {
  FILE_NOT_FOUND: 'FILE_NOT_FOUND',
  FILE_READ_FAILED: 'FILE_READ_FAILED',
  FILE_WRITE_FAILED: 'FILE_WRITE_FAILED',
  FILE_PERMISSION_DENIED: 'FILE_PERMISSION_DENIED',
  FILE_ALREADY_EXISTS: 'FILE_ALREADY_EXISTS',
  SYNC_FOLDER_NOT_CONFIGURED: 'SYNC_FOLDER_NOT_CONFIGURED',
  GIT_NOT_AVAILABLE: 'GIT_NOT_AVAILABLE',
  GIT_AUTH_FAILED: 'GIT_AUTH_FAILED',
  GIT_REMOTE_UNREACHABLE: 'GIT_REMOTE_UNREACHABLE',
  GIT_CONFLICT: 'GIT_CONFLICT',
  GIT_PUSH_REJECTED: 'GIT_PUSH_REJECTED',
  EXPORT_FAILED: 'EXPORT_FAILED',
  DB_ERROR: 'DB_ERROR',
  UNKNOWN: 'UNKNOWN'
} as const;
```

### 2.2 文件类型

```ts
export type FileNodeType = 'folder' | 'markdown' | 'image' | 'pdf' | 'text' | 'unknown';

export interface FileTreeNode {
  id: string;
  name: string;
  absolutePath: string;
  relativePath?: string;
  type: FileNodeType;
  children?: FileTreeNode[];
  expanded?: boolean;
  selected?: boolean;
  syncStatus?: SyncStatus;
  modifiedAt?: string;
  size?: number;
}
```

### 2.3 文档状态

```ts
export interface OpenDocumentState {
  id: string;
  filePath: string;
  fileName: string;
  content: string;
  savedContentHash: string;
  currentContentHash: string;
  isDirty: boolean;
  isInSyncFolder: boolean;
  syncStatus: SyncStatus;
  wordCount: number;
  updatedAt?: string;
  encoding?: 'utf-8' | 'unknown';
}
```

### 2.4 同步状态

```ts
export type SyncStatus =
  | 'not_configured'
  | 'unsynced_file'
  | 'synced'
  | 'local_modified'
  | 'remote_available'
  | 'syncing'
  | 'conflict'
  | 'error';

export interface GitRepoStatus {
  repoPath: string;
  branch: string;
  headCommit?: string;
  hasLocalChanges: boolean;
  hasUntrackedFiles: boolean;
  hasRemoteChanges: boolean;
  conflictedFiles: string[];
  changedFiles: GitChangedFile[];
  status: SyncStatus;
}

export interface GitChangedFile {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked' | 'conflicted';
}
```

### 2.5 同步结果

```ts
export interface SyncResult {
  status: 'success' | 'conflict' | 'error' | 'no_changes';
  pulled: boolean;
  committed: boolean;
  pushed: boolean;
  commitHash?: string;
  changedFiles?: GitChangedFile[];
  conflictedFiles?: string[];
  error?: AppError;
}
```

### 2.6 版本历史

```ts
export interface FileVersion {
  commitHash: string;
  shortHash: string;
  filePath: string;
  message: string;
  authorName: string;
  authorEmail: string;
  deviceName?: string;
  createdAt: string;
  changeType: 'created' | 'modified' | 'deleted' | 'renamed';
}
```

### 2.7 冲突数据结构

```ts
export interface ConflictFile {
  filePath: string;
  relativePath: string;
  localContent: string;
  remoteContent: string;
  baseContent?: string;
  hunks: ConflictHunk[];
}

export interface ConflictHunk {
  id: string;
  index: number;
  beforeContext: string;
  localText: string;
  remoteText: string;
  afterContext: string;
  selected: 'local' | 'remote' | 'manual' | null;
  manualText?: string;
}
```

### 2.8 设置类型

```ts
export interface AppSettings {
  themeMode: 'light' | 'dark' | 'system';
  syncFolderPath?: string;
  git?: GitConfig;
  editor: EditorSettings;
  export: ExportSettings;
}

export interface GitConfig {
  remoteUrl: string;
  username: string;
  email: string;
  token?: string;
  deviceName: string;
  defaultBranch: string;
}

export interface EditorSettings {
  fontSize: number;
  lineHeight: number;
  editorMode: 'hybrid' | 'source' | 'preview';
  showLineNumbersInSource: boolean;
}

export interface ExportSettings {
  defaultTheme: 'light' | 'dark' | 'print';
  longImageFormat: 'png' | 'jpeg';
}
```

------

## 3. 桌面端 IPC 设计

桌面端 renderer 不应直接访问 Node 文件系统或 Git 命令。所有高权限能力通过 IPC 调用 main process。

### 3.1 IPC 命名规范

IPC channel 使用 `domain:action` 格式。

```text
file:open
file:save
file:list-tree
file:copy-to-sync-folder
file:move-to-trash

git:status
git:sync
git:pull
git:commit-all
git:push
git:file-history
git:read-file-at-commit

settings:get
settings:set
settings:update

export:html
export:pdf
export:long-image

dialog:open-file
dialog:open-folder
dialog:save-file
```

### 3.2 IPC Client 封装

renderer 中不要直接散落 `window.electron.ipcRenderer.invoke`，而是封装成 API client。

```ts
export const desktopApi = {
  file: {
    open: (path: string) => invoke<OpenedFile>('file:open', { path }),
    save: (path: string, content: string) => invoke<void>('file:save', { path, content }),
    listTree: (rootPath: string) => invoke<FileTreeNode[]>('file:list-tree', { rootPath }),
    copyToSyncFolder: (args: CopyToSyncFolderArgs) =>
      invoke<string>('file:copy-to-sync-folder', args),
    moveToTrash: (path: string) => invoke<void>('file:move-to-trash', { path })
  },
  git: {
    status: (repoPath: string) => invoke<GitRepoStatus>('git:status', { repoPath }),
    sync: (repoPath: string) => invoke<SyncResult>('git:sync', { repoPath }),
    getFileHistory: (args: FileHistoryArgs) =>
      invoke<FileVersion[]>('git:file-history', args),
    readFileAtCommit: (args: ReadFileAtCommitArgs) =>
      invoke<string>('git:read-file-at-commit', args)
  }
};
```

### 3.3 IPC 错误返回规范

main process 所有 handler 必须捕获异常并返回 AppResult。

```ts
ipcMain.handle('file:open', async (_, args) => {
  try {
    const data = await fileService.openFile(args.path);
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: normalizeError(error) };
  }
});
```

renderer 的 `invoke` 统一处理：

```ts
async function invoke<T>(channel: string, payload: unknown): Promise<T> {
  const result = await window.docApi.invoke<AppResult<T>>(channel, payload);
  if (!result.ok) throw new AppClientError(result.error);
  return result.data;
}
```

------

## 4. FileService 接口设计

### 4.1 职责

FileService 是文件系统读写与文件树管理的核心模块。桌面端 FileService 位于 Electron main process；移动端 MobileFileService 位于 React Native service 层。

职责包括：

1. 打开文件；
2. 保存文件；
3. 另存为；
4. 列出同步文件夹文件树；
5. 判断文件是否处于同步文件夹；
6. 将未同步文件复制到同步文件夹；
7. 删除到 Doc. 回收站；
8. 监听同步文件夹变化；
9. 计算文件 hash、mtime、大小。

### 4.2 桌面端接口

```ts
export interface FileService {
  openFile(path: string): Promise<OpenedFile>;
  saveFile(path: string, content: string): Promise<void>;
  saveFileAs(sourceContent: string, targetPath: string): Promise<OpenedFile>;
  readFile(path: string): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  getFileMeta(path: string): Promise<FileMeta>;
  isInSyncFolder(path: string, syncFolderPath?: string): boolean;
  listFileTree(rootPath: string, options?: ListTreeOptions): Promise<FileTreeNode[]>;
  copyToSyncFolder(args: CopyToSyncFolderArgs): Promise<string>;
  moveToTrash(path: string, syncFolderPath: string): Promise<string>;
  restoreFromTrash(trashPath: string, targetPath: string): Promise<void>;
  watchFolder(path: string, callback: FileWatchCallback): FileWatcherDisposer;
}
```

辅助类型：

```ts
export interface OpenedFile {
  filePath: string;
  fileName: string;
  content: string;
  hash: string;
  size: number;
  modifiedAt: string;
  isInSyncFolder: boolean;
}

export interface FileMeta {
  path: string;
  name: string;
  extension: string;
  size: number;
  modifiedAt: string;
  hash?: string;
}

export interface ListTreeOptions {
  includeHidden?: boolean;
  includeUnsupported?: boolean;
  maxDepth?: number;
}

export interface CopyToSyncFolderArgs {
  sourcePath: string;
  syncFolderPath: string;
  targetRelativeDir: string;
  targetFileName?: string;
  overwrite?: boolean;
}

export interface FileWatchEvent {
  type: 'created' | 'changed' | 'deleted' | 'renamed';
  path: string;
}

type FileWatchCallback = (event: FileWatchEvent) => void;
type FileWatcherDisposer = () => void;
```

### 4.3 copyToSyncFolder 行为细节

`copyToSyncFolder` 必须遵守默认复制原则，不移动原文件。

流程：

```text
1. 检查 sourcePath 是否存在
2. 检查 syncFolderPath 是否存在
3. 计算 targetPath = syncFolderPath + targetRelativeDir + targetFileName
4. 若 targetPath 已存在且 overwrite=false，返回 FILE_ALREADY_EXISTS
5. 复制文件
6. 返回复制后的绝对路径
```

### 4.4 moveToTrash 行为细节

不要直接删除文件，移动到 `.doc-trash`。

```text
syncFolder/.doc-trash/YYYY-MM-DD/original-relative-path.md
```

如果路径冲突，追加时间戳。

------

## 5. GitService 接口设计

### 5.1 职责

GitService 负责桌面端 Git 操作。它隐藏 bundled Git 和 system Git 的差异，对 renderer 暴露统一接口。

职责：

1. 检测 Git 可用性；
2. 初始化仓库；
3. clone 仓库；
4. 检测状态；
5. pull/fetch；
6. commit；
7. push；
8. 完整同步；
9. 获取版本历史；
10. 读取历史版本文件；
11. 识别冲突文件。

### 5.2 GitProvider

GitService 底层可以抽象 GitProvider。

```ts
export interface GitProvider {
  type: 'bundled' | 'system';
  gitPath: string;
  isAvailable(): Promise<boolean>;
  run(args: string[], options: GitRunOptions): Promise<GitCommandResult>;
}

export interface GitRunOptions {
  cwd: string;
  env?: Record<string, string>;
  timeoutMs?: number;
}

export interface GitCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}
```

GitService 初始化时：

```text
1. 检查 bundled Git
2. bundled 可用则使用 bundled
3. 否则检查 system Git
4. 都不可用则返回 GIT_NOT_AVAILABLE
```

### 5.3 GitService 接口

```ts
export interface GitService {
  detectGit(): Promise<GitProviderInfo>;
  initRepo(repoPath: string): Promise<void>;
  cloneRepo(args: CloneRepoArgs): Promise<void>;
  setRemote(repoPath: string, remoteUrl: string): Promise<void>;
  getStatus(repoPath: string): Promise<GitRepoStatus>;
  fetch(repoPath: string): Promise<void>;
  pull(repoPath: string): Promise<PullResult>;
  addAll(repoPath: string): Promise<void>;
  commitAll(repoPath: string, message: string, config: GitConfig): Promise<string | null>;
  push(repoPath: string, config: GitConfig): Promise<void>;
  sync(repoPath: string, config: GitConfig): Promise<SyncResult>;
  getFileHistory(repoPath: string, relativePath: string): Promise<FileVersion[]>;
  readFileAtCommit(repoPath: string, relativePath: string, commitHash: string): Promise<string>;
  getConflictedFiles(repoPath: string): Promise<string[]>;
  abortMerge(repoPath: string): Promise<void>;
  markResolved(repoPath: string, relativePath: string): Promise<void>;
}
```

辅助类型：

```ts
export interface GitProviderInfo {
  type: 'bundled' | 'system' | 'none';
  version?: string;
  path?: string;
}

export interface CloneRepoArgs {
  remoteUrl: string;
  localPath: string;
  branch?: string;
  config: GitConfig;
}

export interface PullResult {
  status: 'success' | 'conflict' | 'error' | 'already_up_to_date';
  changedFiles?: GitChangedFile[];
  conflictedFiles?: string[];
  error?: AppError;
}
```

### 5.4 sync 流程伪代码

```ts
async function sync(repoPath: string, config: GitConfig): Promise<SyncResult> {
  const beforeStatus = await getStatus(repoPath);

  try {
    await fetch(repoPath);

    const pullResult = await pull(repoPath);
    if (pullResult.status === 'conflict') {
      return {
        status: 'conflict',
        pulled: false,
        committed: false,
        pushed: false,
        conflictedFiles: pullResult.conflictedFiles
      };
    }

    const statusAfterPull = await getStatus(repoPath);
    if (statusAfterPull.hasLocalChanges || statusAfterPull.hasUntrackedFiles) {
      await addAll(repoPath);
      const message = createCommitMessage(config.deviceName);
      const commitHash = await commitAll(repoPath, message, config);

      if (commitHash) {
        await push(repoPath, config);
        return {
          status: 'success',
          pulled: pullResult.status === 'success',
          committed: true,
          pushed: true,
          commitHash
        };
      }
    }

    return {
      status: 'no_changes',
      pulled: pullResult.status === 'success',
      committed: false,
      pushed: false
    };
  } catch (error) {
    return {
      status: 'error',
      pulled: false,
      committed: false,
      pushed: false,
      error: normalizeError(error)
    };
  }
}
```

### 5.5 Git 认证

桌面端 HTTPS token 可通过环境变量或临时 credential helper 传入，避免 token 写入命令行历史。MVP 可以先使用安全存储或本地配置加密后读取。

接口层不应在日志中输出 token。

------

## 6. MobileGitService 接口设计

### 6.1 职责

MobileGitService 使用 isomorphic-git，在 Android App 沙盒目录内执行 Git 操作。

### 6.2 接口

```ts
export interface MobileGitService {
  configure(config: GitConfig): Promise<void>;
  cloneRepo(remoteUrl: string, localDir: string): Promise<void>;
  isRepoReady(localDir: string): Promise<boolean>;
  getStatus(): Promise<GitRepoStatus>;
  pull(): Promise<PullResult>;
  addAll(): Promise<void>;
  commitAll(message: string): Promise<string | null>;
  push(): Promise<void>;
  sync(): Promise<SyncResult>;
  getFileHistory(relativePath: string): Promise<FileVersion[]>;
  readFileAtCommit(relativePath: string, commitHash: string): Promise<string>;
}
```

### 6.3 移动端认证

isomorphic-git 通过 `onAuth` 提供 token：

```ts
const onAuth = () => ({
  username: config.username,
  password: config.token
});
```

Token 存储在 MMKV 或系统安全存储中，不显示在日志中。

### 6.4 移动端同步限制

MobileGitService 同步前要检查仓库规模，超过阈值时提示：

```ts
interface RepoScaleInfo {
  fileCount: number;
  totalSize: number;
  largeFiles: string[];
}
```

超过限制时允许继续，但提示可能变慢。

------

## 7. EditorService 与编辑器适配层

### 7.1 职责

EditorService 不直接读写文件，而是管理编辑器状态、内容变更、模式切换、大纲提取和 dirty 状态。

### 7.2 接口

```ts
export interface EditorService {
  setDocument(doc: OpenDocumentState): void;
  getContent(): string;
  setContent(content: string): void;
  getMode(): EditorMode;
  setMode(mode: EditorMode): void;
  getOutline(): OutlineNode[];
  focus(): void;
  scrollToLine(line: number): void;
  destroy(): void;
}
```

### 7.3 编辑器 Adapter

桌面端混合编辑器、源码编辑器、预览器都实现统一 adapter。

```ts
export interface EditorAdapter {
  mount(container: HTMLElement, initialContent: string): void;
  unmount(): void;
  getContent(): string;
  setContent(content: string): void;
  onChange(callback: (content: string) => void): void;
  focus(): void;
  scrollToLine(line: number): void;
}
```

实现：

```text
HybridEditorAdapter  -> Milkdown / ProseMirror
SourceEditorAdapter  -> CodeMirror 6
PreviewAdapter       -> Markdown rendered view
```

### 7.4 内容变更数据流

```text
用户输入
→ EditorAdapter.onChange
→ useDocumentStore.updateContent
→ 重新计算 currentContentHash
→ isDirty = currentContentHash !== savedContentHash
→ SaveStatusText 显示“未保存”
→ 大纲增量/防抖更新
```

防抖建议：

- 大纲提取：500ms；
- 字数统计：300ms；
- hash 计算：可在保存时计算，编辑中使用 dirty 标记即可。

------

## 8. MarkdownRenderer 接口设计

### 8.1 职责

统一桌面预览、移动 WebView 预览、HTML/PDF/长图导出的 Markdown 渲染。

### 8.2 接口

```ts
export interface MarkdownRenderer {
  renderToHtml(markdown: string, options: RenderOptions): Promise<RenderResult>;
  extractOutline(markdown: string): OutlineNode[];
  renderMermaidBlocks(html: string): Promise<string>;
  sanitizeHtml(html: string): string;
}

export interface RenderOptions {
  theme: 'light' | 'dark' | 'print';
  enableMath: boolean;
  enableMermaid: boolean;
  enableCodeHighlight: boolean;
  enableGfm: boolean;
}

export interface RenderResult {
  html: string;
  outline: OutlineNode[];
  assets?: RenderAsset[];
}

export interface RenderAsset {
  type: 'css' | 'js' | 'font' | 'image';
  path?: string;
  content?: string;
}
```

### 8.3 WebView 通信

移动端 WebView 接收：

```ts
interface WebViewRenderMessage {
  type: 'render';
  markdown: string;
  theme: 'light' | 'dark';
  options: RenderOptions;
}
```

WebView 返回：

```ts
interface WebViewEventMessage {
  type: 'ready' | 'outline' | 'link-click' | 'copy-code' | 'error';
  payload?: unknown;
}
```

------

## 9. ExportService 接口设计

### 9.1 职责

导出 HTML、PDF、长图。仅桌面端 MVP 必须实现。

### 9.2 接口

```ts
export interface ExportService {
  exportHtml(args: ExportHtmlArgs): Promise<string>;
  exportPdf(args: ExportPdfArgs): Promise<string>;
  exportLongImage(args: ExportLongImageArgs): Promise<string>;
}

export interface ExportHtmlArgs {
  markdown: string;
  outputPath: string;
  theme: 'light' | 'dark' | 'print';
  inlineAssets: boolean;
}

export interface ExportPdfArgs {
  markdown: string;
  outputPath: string;
  theme: 'light' | 'dark' | 'print';
  pageSize?: 'A4' | 'Letter';
}

export interface ExportLongImageArgs {
  markdown: string;
  outputPath: string;
  theme: 'light' | 'dark' | 'print';
  format: 'png' | 'jpeg';
  scaleFactor?: number;
}
```

### 9.3 导出流程

```text
1. MarkdownRenderer.renderToHtml
2. 注入导出主题 CSS
3. 创建隐藏 BrowserWindow
4. 加载 HTML
5. 等待 window.__DOC_RENDER_READY__ === true
6. PDF: webContents.printToPDF
7. 长图: webContents.capturePage
8. 保存输出文件
9. 销毁隐藏窗口
```

Mermaid 和 KaTeX 渲染完成后，Web 页面设置：

```js
window.__DOC_RENDER_READY__ = true;
```

------

## 10. SettingsService 接口设计

### 10.1 职责

管理 App 设置，桌面端写入 SQLite 或 JSON 配置；移动端使用 MMKV + SQLite。

### 10.2 接口

```ts
export interface SettingsService {
  getSettings(): Promise<AppSettings>;
  updateSettings(partial: Partial<AppSettings>): Promise<AppSettings>;
  get<K extends keyof AppSettings>(key: K): Promise<AppSettings[K]>;
  set<K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<void>;
}
```

### 10.3 敏感信息

Git token 不应明文展示。存储策略：

- 桌面端：优先使用系统 keychain；MVP 可先本地加密存储；
- Android：使用 MMKV 加密或 Android Keystore 方案；
- 日志永远不输出 token。

------

## 11. DatabaseService 接口设计

### 11.1 职责

封装 SQLite 访问，避免 UI 和 service 直接拼 SQL。

### 11.2 接口

```ts
export interface DatabaseService {
  init(): Promise<void>;
  close(): Promise<void>;
  settings: SettingsRepository;
  recentFiles: RecentFilesRepository;
  fileIndex: FileIndexRepository;
  syncState: SyncStateRepository;
  fileVersions: FileVersionsRepository;
}
```

### 11.3 Repository 示例

```ts
export interface RecentFilesRepository {
  list(limit?: number): Promise<RecentFile[]>;
  upsert(file: RecentFile): Promise<void>;
  remove(filePath: string): Promise<void>;
  clear(): Promise<void>;
}

export interface FileIndexRepository {
  listBySyncFolder(syncFolderPath: string): Promise<FileIndexRecord[]>;
  upsert(record: FileIndexRecord): Promise<void>;
  remove(filePath: string): Promise<void>;
  updateSyncStatus(filePath: string, status: SyncStatus): Promise<void>;
}
```

------

## 12. 前端 Store 设计

### 12.1 useDocumentStore

负责打开文档、当前文档、dirty 状态、保存。

```ts
interface DocumentStoreState {
  openDocuments: OpenDocumentState[];
  activeDocumentId?: string;
  activeDocument?: OpenDocumentState;
  loading: boolean;
  error?: AppError;

  openFile(path: string): Promise<void>;
  setActiveDocument(id: string): void;
  updateActiveContent(content: string): void;
  saveActiveDocument(): Promise<void>;
  closeDocument(id: string, options?: CloseOptions): Promise<void>;
}
```

### 12.2 useFileTreeStore

负责同步文件夹树、未同步文件、选择状态。

```ts
interface FileTreeStoreState {
  syncFolderPath?: string;
  tree: FileTreeNode[];
  unsyncedFiles: OpenDocumentState[];
  selectedNodeId?: string;
  loading: boolean;

  refreshTree(): Promise<void>;
  selectNode(nodeId: string): Promise<void>;
  toggleFolder(nodeId: string): void;
  addUnsyncedDocument(doc: OpenDocumentState): void;
  removeUnsyncedDocument(filePath: string): void;
}
```

### 12.3 useSyncStore

负责同步状态、同步入口、错误状态。

```ts
interface SyncStoreState {
  status: SyncStatus;
  lastSyncAt?: string;
  progress?: SyncProgress;
  error?: AppError;
  conflictedFiles: string[];

  checkStatus(): Promise<void>;
  sync(): Promise<SyncResult>;
  markConflict(files: string[]): void;
  clearError(): void;
}

interface SyncProgress {
  phase: 'fetch' | 'pull' | 'commit' | 'push' | 'done';
  message: string;
  percent?: number;
}
```

### 12.4 useEditorStore

```ts
interface EditorStoreState {
  mode: EditorMode;
  outline: OutlineNode[];
  sidebarTab: SidebarTab;

  setMode(mode: EditorMode): void;
  setOutline(outline: OutlineNode[]): void;
  setSidebarTab(tab: SidebarTab): void;
}
```

### 12.5 useModalStore

```ts
interface ModalStoreState {
  activeModal?: ModalType;
  modalPayload?: unknown;
  openModal(type: ModalType, payload?: unknown): void;
  closeModal(): void;
}

type ModalType =
  | 'unsaved-changes'
  | 'add-to-sync-folder'
  | 'sync-settings'
  | 'version-history'
  | 'conflict-resolution'
  | 'export'
  | 'trash';
```

------

## 13. 关键业务数据流

### 13.1 打开普通未同步文件

```text
用户点击 文件 > 打开文件
→ Renderer 调用 dialog:open-file
→ Main 返回文件路径
→ DocumentStore.openFile(path)
→ desktopApi.file.open(path)
→ FileService.openFile(path)
→ 读取内容、计算 hash、判断是否在同步文件夹
→ 返回 OpenedFile
→ DocumentStore 创建 OpenDocumentState
→ 如果不在同步文件夹，FileTreeStore.addUnsyncedDocument
→ EditorWorkspace 渲染文档
→ SyncStatusPill 显示“未同步”
```

### 13.2 打开同步文件夹中的文件

```text
用户点击 FileTreeNode
→ FileTreeStore.selectNode
→ DocumentStore.openFile(node.absolutePath)
→ FileService.openFile
→ 判断 isInSyncFolder=true
→ 更新 activeDocument
→ Editor 渲染内容
→ SyncStore.checkStatus
→ SyncStatusPill 显示对应状态
```

### 13.3 编辑内容

```text
用户输入
→ EditorAdapter.onChange(content)
→ DocumentStore.updateActiveContent(content)
→ activeDocument.content = content
→ activeDocument.currentContentHash 更新或标记 dirty
→ isDirty = true
→ SaveStatusText 显示“未保存”
→ EditorStore 防抖更新 outline 和 word count
```

### 13.4 保存文件

```text
用户 Ctrl+S
→ DocumentStore.saveActiveDocument
→ FileService.saveFile(filePath, content)
→ 写入原文件
→ 重新计算 savedContentHash
→ isDirty=false
→ SaveStatusText 显示“已保存”
→ 如果文件在同步文件夹中，SyncStore.checkStatus
→ 若 Git 工作区有变化，SyncStatusPill 显示“有修改”
```

### 13.5 关闭未保存文档

```text
用户关闭文档或退出 App
→ DocumentStore 检查 isDirty
→ 若 false，直接关闭
→ 若 true，打开 UnsavedChangesDialog
→ 用户选择 保存：saveActiveDocument 后关闭
→ 用户选择 不保存：丢弃内存内容，关闭
→ 用户选择 取消：保持打开
```

### 13.6 加入同步

```text
用户点击未同步文件菜单 > 加入同步
→ 打开 AddToSyncFolderDialog
→ 用户选择目标目录
→ FileService.copyToSyncFolder
→ 返回 copiedPath
→ DocumentStore.openFile(copiedPath)
→ FileTreeStore.refreshTree
→ FileTreeStore.removeUnsyncedDocument(originalPath)
→ SyncStore.checkStatus
→ 当前文件进入同步管理
```

### 13.7 点击同步

```text
用户点击 SyncStatusPill
→ SyncStore.sync
→ 检查 activeDocument.isDirty
→ 若 dirty，打开 UnsavedChangesDialog
→ 保存或取消后继续
→ status='syncing'
→ phase='fetch'
→ GitService.sync
→ 若冲突：status='conflict'，打开 ConflictResolutionDialog
→ 若成功：status='synced'，刷新 file tree 和 version cache
→ 若失败：status='error'，Toast 显示错误
```

### 13.8 查看版本历史

```text
用户点击 更多/菜单 > 版本历史
→ activeDocument 必须在同步文件夹内
→ GitService.getFileHistory(repoPath, relativePath)
→ 打开 VersionHistoryDialog
→ 用户点击某个版本
→ GitService.readFileAtCommit
→ DiffViewer 显示历史版本 vs 当前版本
```

### 13.9 处理冲突

```text
GitService.sync 返回 conflict
→ SyncStore.status='conflict'
→ ModalStore.openModal('conflict-resolution')
→ GitService.getConflictedFiles
→ 对每个文件读取 local/remote/base 内容
→ 生成 ConflictHunk[]
→ 用户选择接受本地/远端/逐段
→ 生成 mergedContent
→ FileService.saveFile(conflictFilePath, mergedContent)
→ GitService.markResolved
→ GitService.commitAll
→ GitService.push
→ SyncStore.status='synced'
```

------

## 14. 移动端数据流

### 14.1 首次配置 Git

```text
用户打开设置 > 同步设置
→ 输入 remoteUrl / username / token / email / deviceName
→ MobileGitService.configure
→ 测试远端连接
→ cloneRepo 到 App 沙盒目录
→ MobileFileService.scanRepo
→ 生成文件树
→ MainDocumentScreen 显示最近文件或空状态
```

### 14.2 移动端打开文件

```text
用户从抽屉文件树选择文件
→ MobileFileService.readFile(relativePath)
→ DocumentStore 设置 activeDocument
→ MarkdownPreviewWebView render
→ FloatingBottomToolbar 显示
```

### 14.3 移动端编辑与保存

```text
用户点击底部“编辑”
→ 进入 SourceEditScreen
→ TextInput 加载 markdown 内容
→ 用户修改
→ isDirty=true
→ 用户点击保存
→ MobileFileService.writeFile
→ isDirty=false
→ MobileGitService.getStatus
→ SyncStatusChip 显示“有修改”
```

### 14.4 移动端同步

```text
用户点击底部“同步”
→ 如果当前编辑页 dirty，提示保存
→ MobileGitService.sync
→ pull
→ 如果冲突，进入移动端 ConflictScreen
→ add/commit/push
→ 刷新文件树和状态
```

------

## 15. 事件总线与通知

### 15.1 事件类型

可以使用轻量事件总线或 Zustand action 触发。

```ts
type AppEvent =
  | { type: 'file:opened'; filePath: string }
  | { type: 'file:saved'; filePath: string }
  | { type: 'file:changed-on-disk'; filePath: string }
  | { type: 'sync:started' }
  | { type: 'sync:progress'; progress: SyncProgress }
  | { type: 'sync:completed'; result: SyncResult }
  | { type: 'sync:conflict'; files: string[] }
  | { type: 'sync:error'; error: AppError }
  | { type: 'theme:changed'; mode: ThemeMode };
```

### 15.2 Toast 规范

Toast 用于轻量提示，不用于关键决策。

示例：

```text
已保存
同步完成
导出成功
Git 认证失败
远端仓库无法连接
```

关键操作必须使用 Dialog，例如关闭未保存文档、删除文件、冲突处理。

------

## 16. 文件监听与外部修改

### 16.1 场景

用户可能在 Doc. 外部用其他编辑器修改同一文件。

### 16.2 行为规则

如果当前文件未 dirty，外部修改后可提示重新加载：

```text
文件已在外部被修改，是否重新加载？
[重新加载] [忽略]
```

如果当前文件 dirty，同时外部也修改：

```text
文件已在外部被修改，且当前编辑器中有未保存修改。
[另存为] [覆盖外部文件] [取消]
```

MVP 可以先只提示，不做复杂自动合并。

------

## 17. 异常处理策略

### 17.1 文件错误

```text
FILE_NOT_FOUND：提示文件不存在，并从最近文件移除
FILE_PERMISSION_DENIED：提示无权限访问文件
FILE_WRITE_FAILED：提示保存失败，不清除 dirty 状态
```

### 17.2 Git 错误

```text
GIT_NOT_AVAILABLE：提示 Git 不可用，建议检查安装或重装 Doc.
GIT_AUTH_FAILED：提示 Token 无效或权限不足
GIT_REMOTE_UNREACHABLE：提示无法连接远端仓库
GIT_PUSH_REJECTED：提示远端有更新，需要先同步
GIT_CONFLICT：进入冲突处理界面
```

### 17.3 导出错误

```text
EXPORT_FAILED：提示导出失败，并显示简短原因
MERMAID_RENDER_FAILED：导出继续，但提示部分图表渲染失败
MATH_RENDER_FAILED：提示公式渲染失败位置
```

------

## 18. 日志规范

日志用于排查问题，但不能记录敏感信息。

### 18.1 可记录

- Git 命令类型；
- Git exit code；
- 文件路径；
- 同步阶段；
- 错误 code；
- 渲染耗时；
- 导出耗时。

### 18.2 不可记录

- Git token；
- 用户文档完整内容；
- 用户隐私文本；
- 远端认证 header。

------

## 19. 测试建议

### 19.1 FileService 测试

- 打开 UTF-8 Markdown；
- 保存文件；
- 文件不存在；
- 权限不足；
- 复制到同步文件夹；
- 重名冲突；
- 删除到回收站；
- 文件树过滤 `.git`。

### 19.2 GitService 测试

- detect bundled Git；
- init repo；
- clone；
- local modified 状态；
- commitAll；
- push；
- pull；
- push rejected；
- conflict；
- file history；
- read file at commit。

### 19.3 Editor 测试

- 内容变更 dirty；
- 保存后 dirty=false；
- 大纲提取；
- 源码模式切换；
- Markdown 渲染；
- LaTeX/Mermaid 渲染。

### 19.4 移动端测试

- clone 小仓库；
- 打开文件；
- WebView 预览；
- TextInput 编辑保存；
- isomorphic-git status；
- sync；
- 网络失败；
- token 错误；
- 平板横屏布局。

------

## 20. MVP 实现顺序建议

推荐按以下顺序实现，避免一开始陷入 Git 和编辑器深水区：

```text
1. 桌面端 Electron + React 壳
2. 打开/保存普通 Markdown 文件
3. 左侧未同步文件显示
4. 基础 Markdown 预览
5. 源码编辑器 CodeMirror
6. 文件树与同步文件夹配置
7. Git status 检测
8. 同步状态按钮
9. Git sync
10. 版本历史与 diff
11. 冲突处理
12. 导出 HTML/PDF/长图
13. 混合编辑器增强
14. Android 端文件预览
15. Android 端 isomorphic-git 同步
16. Android 端轻编辑
17. 平板适配
```

如果工程周期有限，第一版可以先用 CodeMirror 源码编辑 + Markdown 预览跑通文件和同步主链路，再逐步替换/增强为 Milkdown 混合编辑体验。

------

## 21. 最终说明

Doc. 的模块设计必须坚持“文件系统真实、同步状态可解释、编辑体验轻量、界面低干扰”的原则。FileService、GitService、EditorService、ExportService、DatabaseService 应保持边界清晰，UI 层只通过 store 和 service client 调用能力，不直接处理文件系统和 Git 细节。

工程实现时优先保证核心数据流稳定：打开文件 → 编辑 → 保存 → 检测同步状态 → 同步 → 版本历史 → 冲突处理。只要这条链路稳定，Doc. 就已经具备区别于普通 Markdown 编辑器和 Obsidian 插件式体验的产品基础。