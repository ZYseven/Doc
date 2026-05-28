# Doc. v1 userData 配置、默认同步区与侧边栏重构报告

## 1. 实现摘要

| 模块 | 修改文件 | 实现状态 | 验证 |
|------|---------|---------|------|
| SettingsService（主进程 config.json） | `settings-service.ts` (新建) | ✅ 完成 | typecheck ✓ build ✓ |
| Settings IPC（4 个 channel） | `ipc-handlers.ts` | ✅ 完成 | 注册正确 |
| 主题系统（system/light/dark） | `editor-store.ts`, `App.tsx` | ✅ 完成 | effectiveTheme + matchMedia 监听 |
| 默认同步区（userData 自动管理） | `index.ts`, `sync-store.ts` | ✅ 完成 | 不再需要用户手动选路径 |
| 侧边栏双面板 | `FileSidebar.tsx` (重写) | ✅ 完成 | 本地文件夹 + 同步区上下两个可折叠面板 |
| 同步区 pull 按钮 | `FileSidebar.tsx` | ✅ 完成 | 标题右侧 pull 按钮 + 冲突状态展示 |
| 冲突检测修复 | `git-service.ts`, `ipc-handlers.ts` | ✅ 完成 | sync/pull 前置检查，merge-abort |
| SyncSettingsDialog 调整 | `SyncSettingsDialog.tsx` | ✅ 完成 | 移除文件夹选择，展示只读路径 |
| API 层 | `api/index.ts` | ✅ 完成 | settings API + pullLatest + mergeAbort + mock |

---

## 2. 配置持久化

### 2.1 config.json 路径

```
<userData>/config.json
```

Windows: `%APPDATA%/Doc/config.json`（由 `app.getPath('userData')` 确定）

### 2.2 保存的配置

```typescript
interface DocAppConfig {
  version: 1,
  appearance: { themeMode },
  window: { width, height, x, y, maximized },
  workspace: { lastLocalFolderPath, recentFiles },
  sidebar: { localPanelCollapsed, syncPanelCollapsed },
  sync: { repoPath, remoteUrl, username, email, token, deviceName, defaultBranch }
}
```

### 2.3 迁移

- 首次启动无 config.json 时，自动创建默认配置
- renderer 启动时调用 `settings:get` 初始化状态
- 旧 localStorage 中的 `doc.sync-settings` 保留作为 syncNow 的 fallback（不影响新配置）

### 2.4 JSON 损坏处理

`SettingsService.loadRaw()` 检测到解析失败时，自动备份为 `config.corrupt.<timestamp>.json`，然后重建默认配置。

### 2.5 token 安全

⚠️ token 仍在 `config.json` 中明文存储（JSON 序列化 `sync.token`）。报告中标记为已知安全风险。

---

## 3. 主题系统

### 3.1 模式定义

```typescript
type ThemeMode = 'system' | 'light' | 'dark';
```

- 默认：`'system'`
- `editor-store.themeMode` 保存用户选择
- `config.json` 保存 `appearance.themeMode`

### 3.2 Effective Theme

```typescript
function resolveEffectiveTheme(themeMode): 'light' | 'dark' {
  if (themeMode === 'dark') return 'dark';
  if (themeMode === 'light') return 'light';
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
```

- `document.documentElement.setAttribute('data-theme', effectiveTheme)`
- `system` 模式下监听 `matchMedia('(prefers-color-scheme: dark)')` change 事件，自动切换
- 用户手动选择 `light`/`dark` 后不再跟随系统

### 3.3 持久化

每次 `themeMode` 变化时通过 `settings:update` 写入 config.json，重启后恢复。

---

## 4. 默认内部同步区

### 4.1 路径

```
<userData>/sync/default/
```

由 `SettingsService.ensureSyncRepoDir()` 在启动时自动创建。

### 4.2 初始化规则

- 启动时 `app.whenReady` 调用 `settingsService.ensureSyncRepoDir()`
- renderer 通过 `settings:get` 读取 `config.sync.repoPath` 初始化 sync-store
- 用户不再手动选择同步文件夹

### 4.3 SyncSettingsDialog 变化

- 移除"选择同步文件夹"按钮 + 输入框
- 改为只读展示"同步区位置"
- 保留 remoteUrl/username/email/token/deviceName/defaultBranch 字段

### 4.4 加入同步

`AddToSyncFolderDialog` 使用 `syncFolderPath`（来自 sync-store），即固定的内部同步区路径。

---

## 5. 左侧双面板

### 5.1 结构

```
┌─────────────────────────┐
│ 文件 / 大纲              │  ← tab switch
├─────────────────────────┤
│ ▼ 本地文件夹    [📂打开] │  ← 可折叠，右侧有打开按钮
│   本地目录文件树          │
│   ...                    │
│   最近打开                │
│   (未同步文件的加入同步)   │
├─────────────────────────┤
│ ▼ 同步区      [⬇拉取]   │  ← 可折叠，右侧有 pull 按钮
│   同步区 Git 文件树       │
│   (冲突提示)              │
└─────────────────────────┘
```

### 5.2 本地文件夹面板

- 用户通过"打开文件夹"选择本地目录
- 路径保存到 `config.workspace.lastLocalFolderPath`
- 未同步文件显示在"最近打开"区域（替代旧的独立"待同步"大列表）
- hover 显示"加入同步"按钮

### 5.3 同步区面板

- 固定显示内部 sync repo 文件树
- 标题右侧 pull 按钮
- 冲突时显示红色提示 + 冲突文件列表 + ✕ 放弃合并按钮
- 面板可展开/收起

### 5.4 折叠状态

两个面板独立折叠，通过 `PanelHeader` 点击切换。

---

## 6. pull 按钮

### 6.1 位置

同步区面板标题右侧，下载箭头图标。

### 6.2 调用链

```
点击 pull → pullLatest()
  → settings:get (获取 git config)
  → git:pull-latest (fetch + pull + conflict pre-check)
  → bumpFileTreeVersion() → FileSidebar 刷新
  → refreshStatus() → SyncStatusPill 更新
```

### 6.3 状态处理

| 结果 | UI 表现 |
|------|--------|
| success | 文件树刷新，status 更新 |
| already_up_to_date | 文件树刷新，status 不变 |
| conflict | 显示冲突提示 + 文件列表，SyncStatusPill 显示"有冲突" |
| error | SyncStatusPill 显示"同步失败" |

---

## 7. 冲突检测与展示

### 7.1 GitService 修复

- `sync()`：Step 0 增加 `getStatus()` → `conflictedFiles.length > 0` → 直接返回 `{ status: 'conflict' }`
- `pullLatest()`：前置检查同 sync
- `mergeAbort()`：新增方法，执行 `git merge --abort`

### 7.2 UI 展示

同步区面板冲突时：

```
┌──────────────────────────────┐
│ ⚠ 存在未解决冲突              │
│ projects/test.md             │  ← 可点击打开
│ README.md                    │
│ 请打开冲突文件手动解决，       │
│ 或点击 ✕ 放弃本次合并         │
└──────────────────────────────┘
```

- SyncStatusPill 显示"有冲突"（红色）
- 冲突文件名可点击直接打开编辑
- ✕ 按钮 = `merge-abort`（放弃合并）

### 7.3 识别码

```typescript
// parseStatusPorcelain 识别:
UU | AA | DU | UA | AU | DD | UD
```

---

## 8. 修改文件列表

| 文件 | 操作 | 要点 |
|------|------|------|
| `apps/desktop/src/main/settings-service.ts` | **新建** | config.json 读写、deepMerge、corrupt 备份 |
| `apps/desktop/src/main/index.ts` | 修改 | 初始化 SettingsService、窗口状态保存/恢复、sync dir 创建 |
| `apps/desktop/src/main/ipc-handlers.ts` | 修改 | 注册 4 个 settings IPC + git:pull-latest + git:merge-abort |
| `apps/desktop/src/main/git-service.ts` | 修改 | sync/pull 前置冲突检查、pullLatest()、mergeAbort() |
| `apps/desktop/src/renderer/stores/editor-store.ts` | 修改 | themeMode: 'system' \| 'light' \| 'dark' |
| `apps/desktop/src/renderer/App.tsx` | 重写 | effectiveTheme、settings 初始化、system 跟随监听 |
| `apps/desktop/src/renderer/stores/sync-store.ts` | 重写 | 从 settings API 读取配置、pullLatest、localFolderPath |
| `apps/desktop/src/renderer/components/FileSidebar.tsx` | 重写 | 双面板：本地文件夹 + 同步区、pull 按钮、冲突展示 |
| `apps/desktop/src/renderer/components/SyncSettingsDialog.tsx` | 重写 | 移除文件夹选择、只读展示同步区路径 |
| `apps/desktop/src/renderer/api/index.ts` | 修改 | settings API + pullLatest + mergeAbort + mock |

---

## 9. 验证结果

```
npm run typecheck  → exit 0 ✅
npm run build      → exit 0 ✅ (10.04s)
npm run desktop:dev → (待真实 GUI 验证)
```

### 代码层验证

- ✅ SettingsService 正确读写 config.json
- ✅ themeMode 默认 'system'，effectiveTheme 计算正确
- ✅ syncRepoPath 从 settings 自动读取，无需用户选择
- ✅ FileSidebar 双面板结构正确，collapsible
- ✅ pull 按钮调用链完整
- ✅ 冲突检测前置在 sync/pull 开头
- ✅ merge-abort 可用

### GUI 验证

⚠️ **headless 环境无法验证**：
- 真实 Electron 窗口内主题切换
- 系统文件对话框
- 文件树在真实文件系统下的渲染
- Git 真实冲突的 UI 表现
- config.json 的持久化与恢复

---

## 10. 未完成事项与风险

| 事项 | 说明 | 优先级 |
|------|------|--------|
| 完整右键菜单 | 文件树右键菜单基础设施未实现，目前只有 hover 按钮 | P2 |
| 拖拽式文件结构管理 | FileService 缺少 move/rename/createFolder/delete | P3 |
| 完整冲突可视化合并 | 目前只显示冲突文件列表，无逐段合并 UI | P3 |
| token 安全存储 | config.json 中 token 明文，需后续改为 keychain/加密 | P2 |
| 多同步区 | MVP 硬限制单个内部同步区 | P3 |
| 真实 GUI 回归 | headless 环境，所有 GUI 交互未验证 | P2 |
| 面板折叠状态持久化 | 当前未将折叠状态写入 config.json（UI 已就绪但未接入 settings IPC） | P2 |
| 最近文件完整管理 | config.json schema 已预留，但 UI 未完整接入 recentFiles | P2 |

---

*报告生成时间：2026-05-27*
*token 未写入任何文件*
