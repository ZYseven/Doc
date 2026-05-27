# Doc. v1 加入同步 UI 提交前补丁报告

## 1. 修复摘要

| 问题 | 修复状态 | 修改文件 | 验证结果 |
|------|---------|---------|---------|
| copyToSyncFolder 参数名不一致（IPC `targetDir` vs mock/dialog `targetRelativeDir`） | ✅ 已统一 | `ipc-handlers.ts` | typecheck ✓ build ✓ |
| 复制成功后文件树不刷新 | ✅ 已修复 | `sync-store.ts`, `FileSidebar.tsx`, `AddToSyncFolderDialog.tsx` | typecheck ✓ build ✓ |

---

## 2. copyToSyncFolder 参数统一

### 2.1 原问题

全链路参数名不一致：

| 层 | 修复前参数名 |
|----|------------|
| `AddToSyncFolderDialog` 传参 | `targetRelativeDir` |
| `CopyToSyncFolderParams` 接口定义 | `targetRelativeDir` |
| Mock `file:copy-to-sync-folder` | `data?.targetRelativeDir` |
| **IPC handler** `file:copy-to-sync-folder` | **`args.targetDir`** ❌ |

IPC handler 读取 `args.targetDir`，而 dialog 发送 `targetRelativeDir`，导致 Electron 真实环境下目标目录参数丢失（`targetDir` 为 `undefined`），文件会被复制到同步文件夹根目录而非指定子目录。

### 2.2 修复方式

将 IPC handler 的参数名从 `targetDir` 改为 `targetRelativeDir`（与前端接口保持一致），内部传递给 `FileService.copyToSyncFolder` 的第三个参数（`targetDir`）。

```diff
// ipc-handlers.ts
- targetDir: string;
+ targetRelativeDir?: string;

- args.targetDir,
+ args.targetRelativeDir || '',
```

`FileService.copyToSyncFolder(sourcePath, syncFolderPath, targetDir, targetFileName)` 的参数名 `targetDir` 是内部命名，IPC handler 现在正确地将 `targetRelativeDir` 映射到 `targetDir`。

### 2.3 最终全链路参数流

```
AddToSyncFolderDialog
  → desktopApi.file.copyToSyncFolder({ targetRelativeDir: "Projects" })
    → mock: data?.targetRelativeDir → "Projects" ✅
    → Electron IPC: args.targetRelativeDir → "Projects"
      → fileService.copyToSyncFolder(..., "Projects", ...) ✅
```

---

## 3. 文件树刷新闭环

### 3.1 原问题

`FileSidebar` 的文件树加载仅依赖 `syncFolderPath`：

```tsx
useEffect(() => {
  if (syncFolderPath) {
    desktopApi.file.listTree(syncFolderPath).then(setTree);
  }
}, [syncFolderPath]);
```

复制文件到同步文件夹后，`syncFolderPath` 未变化，`useEffect` 不触发，文件树不显示新文件。

### 3.2 修复方式

在 `sync-store` 中新增 `fileTreeVersion` 计数器和 `bumpFileTreeVersion()` 方法：

```typescript
// sync-store.ts
interface SyncStore {
  fileTreeVersion: number;
  bumpFileTreeVersion: () => void;
}

// 初始值
fileTreeVersion: 0,

// setter
bumpFileTreeVersion: () => set((s) => ({ fileTreeVersion: s.fileTreeVersion + 1 })),
```

`FileSidebar` 的 `useEffect` 依赖增加 `fileTreeVersion`：

```diff
- }, [syncFolderPath]);
+ }, [syncFolderPath, fileTreeVersion]);
```

`AddToSyncFolderDialog` 复制成功后调用 `bumpFileTreeVersion()`：

```typescript
await openFile(copiedPath);
bumpFileTreeVersion();   // ← 触发 FileSidebar 重新 listTree
refreshStatus();
closeModal();
```

### 3.3 复制成功后完整流程

```
copyToSyncFolder 成功
  → closeFile(oldId, true)       // 关闭旧未同步文件
  → openFile(copiedPath)          // 打开新文件
  → bumpFileTreeVersion()         // 触发文件树刷新
  → refreshStatus()               // 刷新 Git 状态
  → closeModal()                  // 关闭弹窗
```

---

## 4. 修改文件列表

| 文件 | 改动 |
|------|------|
| `apps/desktop/src/main/ipc-handlers.ts` | IPC handler 参数 `targetDir` → `targetRelativeDir`（1 处） |
| `apps/desktop/src/renderer/stores/sync-store.ts` | 新增 `fileTreeVersion` 字段 + `bumpFileTreeVersion()` 方法（3 处） |
| `apps/desktop/src/renderer/components/FileSidebar.tsx` | `useEffect` 依赖增加 `fileTreeVersion`（2 处） |
| `apps/desktop/src/renderer/components/AddToSyncFolderDialog.tsx` | 复制成功后调用 `bumpFileTreeVersion()`（1 处） |

---

## 5. 验证结果

### 5.1 工程检查

```
npm run typecheck  → exit 0 ✅
npm run build      → exit 0 ✅ (7.73s)
```

### 5.2 Mock 验证

- 参数名统一：mock 和 dialog 均使用 `targetRelativeDir`，IPC handler 同样读取 `targetRelativeDir`
- 文件树刷新：`bumpFileTreeVersion()` 触发 `useEffect` 重新调用 `desktopApi.file.listTree`

### 5.3 真实 Electron 验证

⚠️ headless 环境无法验证真实文件系统文件树刷新。代码路径确认：

- `bumpFileTreeVersion()` 递增计数器 → `FileSidebar.useEffect` 重新执行 → `desktopApi.file.listTree(syncFolderPath)` → `FileService.listFileTree()` 扫描真实文件系统 → 新文件出现在树中

---

*报告生成时间：2026-05-27*
*token 未写入任何文件*
