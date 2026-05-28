# Doc. v1 同步区初始化与左侧面板修复报告

## 1. 修复摘要

| 问题 | 修复状态 | 修改文件 | 验证 |
|------|---------|---------|------|
| 同步区未初始化为 Git 仓库，pull 报 "not a git repository" | ✅ 已修复 | `git-service.ts`, `index.ts`, `ipc-handlers.ts`, `api/index.ts` | typecheck ✓ build ✓ |
| 无 remote 时仍显示 pull 按钮 | ✅ 已修复 | `sync-store.ts`, `FileSidebar.tsx` | 条件隐藏 |
| 未同步文件随本地文件夹折叠而消失 | ✅ 已修复 | `FileSidebar.tsx` | 独立"已打开"区域置顶 |
| 左侧面板视觉粗糙，不够接近 VS Code | ✅ 已修复 | `FileSidebar.tsx` | 三段式 + VS Code 风格 |

---

## 2. 同步区 Git 初始化

### 2.1 问题

`SettingsService.ensureSyncRepoDir()` 只创建目录，不初始化 `.git`。同步区首次使用时报：

```
fatal: not a git repository (or any of the parent directories): .git
```

### 2.2 修复

**GitService 新增方法**：

| 方法 | 功能 |
|------|------|
| `isGitRepo(path)` | `git rev-parse --is-inside-work-tree` 判断是否是 Git 仓库 |
| `initRepo(path)` | `git init` 初始化空仓库（非破坏性，已有内容不受影响） |
| `ensureRemote(path, config)` | 检查并设置 `origin` remote（不存在则 add，不一致则 set-url） |

**index.ts 启动流程**：

```
app.whenReady()
  → ensureSyncRepoDir()         // 创建目录
  → if !isGitRepo(path)
      → initRepo(path)          // git init
  → if config.sync.remoteUrl
      → ensureRemote(path, c)   // 配置 origin
  → createWindow()
```

### 2.3 非破坏性保证

- `git init` 不会删除已有文件
- `isGitRepo` 返回 true 时跳过 init
- 不执行 `reset --hard` 或 `clean -fd`
- token 不写入日志

---

## 3. pull 按钮显示条件

### 3.1 sync-store 新增字段

```typescript
hasRemoteConfigured: boolean;  // config.sync.remoteUrl 是否已配置
isGitRepoReady: boolean;       // syncFolderPath 是否为有效 Git 仓库
```

- `initFromSettings()` 时从 config 读取并调用 `checkGitRepoReady()`
- `checkGitRepoReady()` 调用 `git:is-repo` IPC

### 3.2 显示规则

```typescript
const showPull = syncFolderPath && isRepoReady && hasRemote && !hasConflict;
```

| 条件 | pull 按钮 |
|------|----------|
| syncFolderPath 未设置 | 隐藏 |
| 不是 Git 仓库 | 隐藏，显示"同步区初始化中..." |
| remoteUrl 未配置 | 隐藏，显示"配置远端后可同步" |
| 存在 unresolved conflict | 隐藏，显示冲突提示 + 放弃合并按钮 |
| 全部满足 | 显示 |

---

## 4. 左侧面板视觉与结构

### 4.1 三段式布局

```
┌─────────────────────┐
│ 已打开               │  ← 固定置顶，不随任何折叠隐藏
│   Draft.md      待同步 │
│   Product-Notes.md    │
├─────────────────────┤
│ ▼ 本地文件夹    [📂] │  ← 可折叠
│   (本地文件树)        │
├─────────────────────┤
│ ▼ 同步区        [⬇] │  ← 可折叠，pull 按钮条件显示
│   (同步区文件树)      │
└─────────────────────┘
```

### 4.2 VS Code Explorer 风格

| 元素 | 规格 |
|------|------|
| Section header 高度 | 26px |
| Header 字号 | 11px, uppercase, weight 600 |
| Header 颜色 | `var(--text-muted)` |
| 文件行高度 | 26–28px |
| 图标尺寸 | 14px, stroke-width 1.5 |
| 缩进 | 16px/层 |
| Hover 背景 | `var(--surface-hover)` |
| Active 背景 | `var(--accent-soft)` (浅紫) |
| 圆角 | 无（直角） |
| Action 按钮 | 22×22, hover 才明显 |

### 4.3 "已打开"区域

- 位于最顶部，独立于本地文件夹和同步区
- 显示所有 `openDocuments`
- 收起本地文件夹后仍然可见
- 每个文件行显示：文件名、dirty 圆点、同步状态
- 未同步文件 hover 显示"加入同步"按钮
- active 文件浅紫背景

### 4.4 本地文件夹区域

- 只显示 `localFolderPath` 的目录树
- 没有 openDocuments 混入
- 空状态："打开一个本地文件夹"

### 4.5 同步区区域

- 只显示内部 sync repo 的文件树
- pull 按钮条件显示
- 冲突时显示冲突文件列表
- 空状态：分级提示（初始化中 / 配置远端 / 暂无文件）

---

## 5. 修改文件列表

| 文件 | 改动 |
|------|------|
| `apps/desktop/src/main/git-service.ts` | 新增 `isGitRepo()`, `initRepo()`, `ensureRemote()` |
| `apps/desktop/src/main/index.ts` | 启动时自动 git init + 配置 origin |
| `apps/desktop/src/main/ipc-handlers.ts` | 新增 `git:is-repo`, `git:init-repo`, `git:ensure-remote` IPC |
| `apps/desktop/src/renderer/api/index.ts` | 新增对应 API 方法 + mock |
| `apps/desktop/src/renderer/stores/sync-store.ts` | 新增 `hasRemoteConfigured`, `isGitRepoReady`, `checkGitRepoReady()` |
| `apps/desktop/src/renderer/components/FileSidebar.tsx` | 重写为三段式布局 + VS Code 风格 |

---

## 6. 验证结果

```
npm run typecheck  → exit 0 ✅
npm run build      → exit 0 ✅ (7.61s)
```

### 代码层确认

- ✅ 启动时自动 `git init` 非 Git 目录
- ✅ 已有 Git 仓库不重复 init
- ✅ remoteUrl 配置后自动设置 origin
- ✅ pull 按钮条件显示/隐藏逻辑正确
- ✅ 未同步文件始终在"已打开"区域置顶
- ✅ 本地文件夹折叠不影响未同步文件
- ✅ 三段式面板结构清晰

### GUI 验证

⚠️ headless 环境限制：
- 真实 Git 初始化的文件系统表现未验证
- 真实 Electron 窗口内 VS Code 风格渲染未验证
- 面板 hover 效果和交互细节未验证

---

## 7. 未完成事项与风险

| 事项 | 说明 | 优先级 |
|------|------|--------|
| 面板折叠状态持久化 | 折叠状态未写入 config.json | P2 |
| 完整右键菜单 | 文件树右键菜单未实现 | P2 |
| 拖拽文件管理 | FileService 缺少 move/rename/delete | P3 |
| 完整冲突合并 UI | 只显示文件列表，无逐段合并 | P3 |
| token 安全存储 | config.json 明文存储 | P2 |
| 真实 GUI 回归 | headless 环境限制 | P2 |

---

*报告生成时间：2026-05-27*
*token 未写入任何文件*
