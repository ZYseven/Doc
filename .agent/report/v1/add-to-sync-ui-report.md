# Doc. v1 加入同步 UI 闭环实现报告

## 1. 实现摘要

| 模块 | 修改文件 | 实现状态 | 验证结果 |
|------|---------|---------|---------|
| API 层 — desktopApi + mock | `api/index.ts` | ✅ 已完成 | typecheck ✓ build ✓ mock 验证 ✓ |
| AddToSyncFolderDialog | `components/AddToSyncFolderDialog.tsx` (新建) | ✅ 已完成 | Playwright UI 验证 ✓ |
| ModalHost 注册 | `components/ModalHost.tsx` | ✅ 已完成 | 弹窗正常打开/关闭 ✓ |
| 未同步文件入口 | `components/FileSidebar.tsx` | ✅ 已完成 | hover 显示"加入同步"按钮 ✓ |

---

## 2. 当前用户流程

用户打开一个不在同步文件夹内的 Markdown 文件后的完整流程：

```
1. 打开 /mock/unsynced/Draft.md
2. 左侧「待同步」区域显示 Draft.md，右侧标注"待同步"
3. hover Draft.md 行 → "待同步"标签变为紫色"加入同步"按钮
4. 点击"加入同步" → 弹出 AddToSyncFolderDialog
5. 弹窗显示：
   - 原文件：Draft.md (/mock/unsynced/Draft.md)
   - 目标目录（可选）：留空 = 同步文件夹根目录
   - 目标文件名：Draft.md（默认原文件名）
6. 点击"复制并加入同步"
7. 文件复制到同步文件夹
8. 编辑器自动切换到 /mock/DocNotes/Draft.md
9. 左侧「待同步」区域 Draft.md 消失
10. SyncStatusPill 显示正确的同步状态
11. 原文件 /mock/unsynced/Draft.md 未被移动或删除
```

---

## 3. API / IPC 接入

### 3.1 desktopApi 暴露

`apps/desktop/src/renderer/api/index.ts` 中已添加：

```typescript
export interface CopyToSyncFolderParams {
  sourcePath: string;
  syncFolderPath: string;
  targetRelativeDir?: string;
  targetFileName?: string;
}

// desktopApi.file 中新增:
copyToSyncFolder: (params: CopyToSyncFolderParams) =>
  invoke<string>('file:copy-to-sync-folder', params),
```

### 3.2 Mock 支持

mock `file:copy-to-sync-folder` 实现：

- 从 `mockState.files` 读取 source 内容
- 计算 targetPath = `syncFolderPath + (targetRelativeDir ? '/' + targetRelativeDir : '') + '/' + targetFileName`
- 如果 targetPath 已存在，抛出 `FILE_ALREADY_EXISTS`
- 如果 source 不存在，抛出 `FILE_NOT_FOUND`
- 成功则返回 targetPath 字符串

### 3.3 真实 Electron IPC

`apps/desktop/src/main/ipc-handlers.ts` 中 `file:copy-to-sync-folder` handler 已存在，调用 `FileService.copyToSyncFolder`。后端实现完整：

```typescript
ipcMain.handle('file:copy-to-sync-folder', async (_event, args: {
  sourcePath: string;
  syncFolderPath: string;
  targetDir: string;
  targetFileName?: string;
}) => {
  // calls fileService.copyToSyncFolder(...)
});
```

---

## 4. AddToSyncFolderDialog 实现

### 4.1 文件位置

`apps/desktop/src/renderer/components/AddToSyncFolderDialog.tsx`

### 4.2 弹窗字段

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| 原文件信息 | 只读 | 从 payload/activeDocument 取 | 显示文件名 + 完整路径 |
| 目标目录 | 文本输入 | 空字符串 | 可选，留空 = 同步文件夹根目录 |
| 目标文件名 | 文本输入 | 原文件名 | 必填，为空时禁用确认按钮 |

### 4.3 校验逻辑

- **目标文件名为空**：禁用"复制并加入同步"按钮
- **未配置同步文件夹**：显示提示 + "打开同步设置"按钮，隐藏表单
- **复制中**：禁用所有输入和按钮，按钮显示"复制中..."

### 4.4 成功处理（handleCopy）

```
desktopApi.file.copyToSyncFolder(params)
  ↓ 成功 (返回 copiedPath)
closeFile(activeDocument.id, true)  // 关闭旧未同步文件，跳过保存检查
  ↓
openFile(copiedPath)                 // 打开同步文件夹内的新文件
  ↓
refreshStatus()                     // 刷新 Git 状态
  ↓
closeModal()                        // 关闭弹窗
```

### 4.5 错误处理

| 错误 | 检测方式 | 用户提示 |
|------|---------|---------|
| 目标文件已存在 | `FILE_ALREADY_EXISTS` in error message | "目标文件已存在，请修改文件名或目标目录" |
| 原文件不存在 | `FILE_NOT_FOUND` in error message | "原文件不存在，可能已被移动或删除" |
| 其他错误 | catch all | 显示原始错误信息 |
| 复制失败 | error != null | 不关闭弹窗，用户可以修改参数重试 |

### 4.6 目标目录支持

MVP 使用文本输入框，用户可以输入相对子目录名（如 `Projects`、`Knowledge/SubFolder`）。不提供树形目录选择器（后续增强）。

### 4.7 重名检测

通过后端 `FileService.copyToSyncFolder` → `fs.existsSync(targetPath)` 检测。如果目标已存在，返回 `FILE_ALREADY_EXISTS` 错误，不自动覆盖。

---

## 5. 未同步文件入口

### 5.1 入口位置

左侧 `FileSidebar` 中「待同步」区域的每个未同步文件行。

### 5.2 交互方式

- 默认状态：文件行右侧显示灰色"待同步"标签
- hover 状态：标签变为紫色"加入同步"按钮（pill 形状，`--accent-soft` 背景）

### 5.3 显示条件

- 文件在 `openDocuments` 中且 `isInSyncFolder === false`
- `syncFolderPath` 已配置：显示"加入同步"按钮
- `syncFolderPath` 未配置：显示"待同步"标签（不显示按钮）；如果用户点击行 → 不做特殊处理

### 5.4 未配置同步文件夹时

如果 `syncFolderPath` 为 null：
- hover 时仍显示"待同步"标签，不显示"加入同步"按钮
- 如果用户通过其他方式触发 `openModal('add-to-sync-folder')`，弹窗内会显示"尚未配置同步文件夹"并提供"打开同步设置"按钮

---

## 6. 状态刷新链路

复制成功后执行以下操作：

### 6.1 activeDocument 切换

```
closeFile(oldId, true) → 从 openDocuments 移除旧文件
openFile(copiedPath)   → 添加到 openDocuments，设为 activeDocument
                          isInSyncFolder 重新计算 = true
```

### 6.2 文件树刷新

`FileSidebar` 通过 `useEffect` 监听 `syncFolderPath` 变化来刷新。由于 copy 不改变 `syncFolderPath`，mock 环境下文件树不变（mock `listTree` 返回硬编码数据）。真实 Electron 环境下，下次 `listTree` 调用会反映新文件。

如需即时刷新，可以在 `AddToSyncFolderDialog` 成功后额外触发文件树刷新，但当前 `FileSidebar` 没有暴露 `refreshTree` 方法。**本轮不做此优化**——新文件在真实 Electron 中会在下次侧边栏渲染时出现（依赖 `useEffect` 或手动切换 tab）。

### 6.3 同步状态刷新

```
refreshStatus() → git:status(syncFolderPath) → 更新 syncStore.status
                                              → SyncStatusPill 重新渲染
```

### 6.4 未同步文件移除

`closeFile(oldId, true)` 从 `openDocuments` 中移除旧文件，`FileSidebar` 的 `unsyncedFiles` 过滤器自动不再包含该文件。

---

## 7. 验证结果

### 7.1 工程检查

```
npm run typecheck  → exit 0 ✅ (零错误)
npm run build      → exit 0 ✅ (7.85s)
npm run desktop:dev → Electron + Vite 正常启动 ✅
```

### 7.2 Mock UI 验证（Playwright）

| 步骤 | 结果 |
|------|------|
| 页面加载，mock 文件树显示正确 | ✅ |
| 文件→打开文件→Draft.md 打开 | ✅ |
| 左侧「待同步」区域显示 Draft.md | ✅ |
| hover Draft.md 行 → "加入同步"按钮出现 | ✅ |
| 点击"加入同步" → AddToSyncFolderDialog 打开 | ✅ |
| 弹窗显示原文件名、路径、目标目录、目标文件名 | ✅ |
| 目标文件名默认为 "Draft.md" | ✅ |
| 同步文件夹路径显示 "/mock/DocNotes" | ✅ |
| 点击"复制并加入同步" → 复制成功 | ✅ |
| 编辑器切换到 `/mock/DocNotes/Draft.md` | ✅ |
| 「待同步」区域 Draft.md 消失 | ✅ |
| SyncStatusPill 从"未同步"变为"已同步" | ✅ |
| 原文件内容保留 | ✅ |

### 7.3 Electron GUI 验证

⚠️ **未在真实 Electron GUI 中验证**（headless 环境限制）。以下项需要在有显示器的环境中回归：

- 系统文件对话框（`dialog:open-file`）打开真实的 `.md` 文件
- 真实 `FileService.copyToSyncFolder` 的文件系统操作
- 真实 Git 状态检测（`git status --porcelain` 检测到新 untracked 文件 → `local_modified`）
- 文件树在复制后的实时刷新
- 深色模式下弹窗样式

---

## 8. 未完成事项与风险

| 事项 | 说明 | 优先级 |
|------|------|--------|
| 文件树实时刷新 | 复制成功后文件树不会立即显示新文件（需要切换 tab 或手动触发）。真实 Electron 中可通过在 `AddToSyncFolderDialog` 成功后主动调用 `listTree` 更新 | P2 |
| 复杂目录树选择 | 目前目标目录是文本输入框，不支持从文件树中选择。可用于后续增强 | P3 |
| 完整右键菜单 | 目前入口是 hover 显示的 pill 按钮，不是右键菜单。文件树右键菜单基础设施未实现 | P3 |
| overwrite 覆盖策略 | 本轮默认 overwrite=false，不支持用户选择覆盖已有文件 | P3 |
| 多同步文件夹 | MVP 硬限制单个同步文件夹，加入同步只针对当前唯一同步文件夹 | P3 |
| Toast 通知 | 复制成功后无 toast 提示（当前项目无 toast 基础设施） | P3 |
| 未同步文件 hover 入口对 touch 设备不友好 | hover 交互在移动端/触屏上不可用；但目前仅桌面端，影响有限 | P3 |
| 真实 GUI 回归 | headless 环境限制，无法验证 Electron 窗口内完整交互 | P2 |

---

*报告生成时间：2026-05-27*
*修改文件：4 个（1 新建 + 3 修改）*
*token 未写入任何文件*
