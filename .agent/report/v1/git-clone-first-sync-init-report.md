# Doc. v1 Git clone-first 同步区初始化修复报告

## 1. 修复摘要

| 问题 | 修复状态 | 修改文件 | 验证 |
|------|---------|---------|------|
| 有 remoteUrl 时仍 git init（应直接 clone） | ✅ 已修复 | `git-service.ts`, `index.ts` | typecheck ✓ build ✓ |
| 无 remoteUrl 时自动 git init 导致坏 .git | ✅ 已修复 | `git-service.ts` | 不再 init |
| 错误无 HEAD 仓库处理 | ✅ 已修复 | `git-service.ts` | 自动清理 + clone 或 needs_user_action |
| SyncStatusPill 默认为"已同步" | ✅ 已修复 | `sync-store.ts` | 初始 not_configured，根据真实状态更新 |
| 无 remote 时仍调用 git status | ✅ 已修复 | `sync-store.ts` | refreshStatus 前置检查 hasRemoteConfigured + isGitRepoReady |
| pull 按钮在无 remote 时显示 | ✅ 已修复 | `sync-store.ts` (状态驱动 FileSidebar) | showPull 条件包含 hasRemote |
| SyncSettingsDialog 保存后不触发 clone | ✅ 已修复 | `SyncSettingsDialog.tsx` | save 后调用 ensureSyncRepo |
| Git 错误被静默吞掉 | ✅ 已修复 | `sync-store.ts` | 所有 catch 增加 console.error |

---

## 2. 初始化策略修正

### 2.1 核心原则

```
有 remoteUrl → git clone（首次）
没有 remoteUrl → 只创建目录，不 git init
```

### 2.2 各种状态处理

| 状态 | 行为 |
|------|------|
| 无 remoteUrl | 只创建 `<userData>/sync/default` 目录，不 git init，不显示 pull |
| 有 remoteUrl，目录不存在 | `git clone` |
| 有 remoteUrl，目录空或只有坏 .git | 删除旧目录 → `git clone` |
| 有 remoteUrl，有效 Git 仓库 | 检查 origin，使用现有仓库 |
| 有 remoteUrl，目录有用户文件但非 Git | `needs_user_action`：提示用户手动处理 |
| 有 remoteUrl，目录有 .git 但无 HEAD + 用户文件 | `needs_user_action` |

### 2.3 不再做的事

- ❌ 不再无条件 `git init`
- ❌ 不再在没有 remoteUrl 时执行 `git status` / `git fetch` / `git pull`
- ❌ 不再默认显示"已同步"

---

## 3. GitService 修改

### 3.1 `ensureSyncRepoReady()`

新增方法，实现 clone-first 初始化逻辑：

```typescript
async ensureSyncRepoReady(repoPath, config): Promise<{
  status: 'no_remote' | 'cloned' | 'ready' | 'needs_user_action' | 'error';
  message?: string;
}>
```

流程：
1. 无 remoteUrl → `no_remote`
2. 目录不存在/空/只有坏 .git → `rm -rf` + `git clone` → `cloned`
3. 有效仓库 → 检查 origin + 冲突 → `ready`
4. 目录有用户文件但非 Git/坏仓库 → `needs_user_action`

### 3.2 新增辅助方法

- `hasHead(repoPath)`: `git rev-parse --verify HEAD`（safe，不打印 fatal）
- `isDirectoryEmpty(repoPath)`: 目录不存在或只有 `.git`

### 3.3 `initRepo()` 标记为 deprecated

不再在启动流程中调用，但保留方法供特殊场景使用。

---

## 4. UI 状态修复

### 4.1 sync-store 初始化

`initFromSettings()` 现在：
- 有 remoteUrl → 调用 `ensureSyncRepo` → clone 或确认 ready → `refreshStatus()`
- 无 remoteUrl → `status: 'not_configured'`，不调用 git.status

### 4.2 refreshStatus 前置检查

```typescript
if (!hasRemoteConfigured || !isGitRepoReady) {
  set({ status: 'not_configured' });
  return;
}
```

### 4.3 SyncStatusPill

- 初始值：`'not_configured'`
- 不再从 `syncFolderPath` 推断 `'synced'`
- 无 remoteUrl → "未配置"
- clone 成功且 clean → "已同步"

### 4.4 pull 按钮

`FileSidebar` 中 `showPull` 条件：
```
syncFolderPath && isRepoReady && hasRemote && !hasConflict
```

无 remoteUrl 时不显示。

### 4.5 SyncSettingsDialog 保存

保存 remoteUrl 后调用 `ensureSyncRepo`：
- `cloned` → 成功，关闭弹窗
- `error` → 显示错误信息，不关闭弹窗

---

## 5. 修改文件列表

| 文件 | 改动 |
|------|------|
| `apps/desktop/src/main/git-service.ts` | 新增 `ensureSyncRepoReady`、`hasHead`、`isDirectoryEmpty`；`initRepo` 标记 deprecated |
| `apps/desktop/src/main/index.ts` | 启动流程改为调用 `ensureSyncRepoReady`；无 remoteUrl 时不 init |
| `apps/desktop/src/main/ipc-handlers.ts` | 新增 `git:ensure-sync-repo` IPC |
| `apps/desktop/src/renderer/api/index.ts` | 新增 `ensureSyncRepo` API + mock |
| `apps/desktop/src/renderer/stores/sync-store.ts` | `initFromSettings` 调用 ensureSyncRepo；`refreshStatus` 增加 hasRemote/isRepoReady 前置检查；所有 catch 增加 console.error |
| `apps/desktop/src/renderer/components/SyncSettingsDialog.tsx` | `handleSave` 后调用 ensureSyncRepo 触发 clone |

---

## 6. 验证结果

```
npm run typecheck  → exit 0 ✅
npm run build      → exit 0 ✅ (7.22s)
```

### 代码层确认

- ✅ 无 remoteUrl 时不执行 git init
- ✅ 有 remoteUrl 且目录不存在：自动 git clone
- ✅ 有 remoteUrl 且目录有坏 .git 无 HEAD：删除后重新 clone
- ✅ 有效仓库：检查 origin 一致性
- ✅ 目录有用户文件：返回 needs_user_action 不自动覆盖
- ✅ refreshStatus 在无 remote 时跳过 git.status
- ✅ SyncStatusPill 初始为 not_configured
- ✅ pull 按钮在无 remote 时隐藏
- ✅ SyncSettingsDialog 保存后触发 clone
- ✅ 所有 Git 错误输出 console.error

### GUI 验证

⚠️ headless 环境限制，以下需要真实 GUI：
- 真实 git clone 过程
- 远端空仓库的处理
- 坏仓库自动修复的备份流程

---

## 7. 未完成事项与风险

| 事项 | 说明 |
|------|------|
| 完整右键菜单 | P2 |
| 拖拽文件管理 | P3 |
| 完整冲突合并 UI | P3 |
| token 安全存储 | P2 |
| 坏仓库自动备份 | 当前直接删除空/坏仓库后 clone，不创建备份 |
| 远端空仓库 UI 状态 | clone 空远端后无 HEAD，status 显示待优化 |
| 真实 GUI 回归 | headless 限制 |

---

*报告生成时间：2026-05-27*
*token 未写入任何文件*
