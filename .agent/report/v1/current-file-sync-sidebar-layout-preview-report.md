# Doc. v1 当前文件同步入口、侧边栏布局与默认预览修复报告

## 1. 修复摘要

| 问题 | 修复状态 | 修改文件 | 验证 |
|------|---------|---------|------|
| SyncStatusPill 绑定全局仓库而非当前文件 | ✅ 已修复 | `SyncStatusPill.tsx` | 状态基于 activeDocument + per-file git status |
| "已打开"混入同步文件 | ✅ 已修复 | `FileSidebar.tsx` | 替换为"未同步"列表，只显示非同步区文件 |
| 面板高度不可调 | ✅ 已修复 | `FileSidebar.tsx` | 拖动分割线 + 折叠展开 |
| header chevron 与按钮重合 | ✅ 已修复 | `FileSidebar.tsx` | 统一布局 `[chevron] title ... [actions]` |
| 打开 md 默认源码模式 | ✅ 已修复 | `editor-store.ts` | 默认 `'preview'` |
| per-file 状态 vs 工作区状态 | ✅ 已修复 | `SyncStatusPill.tsx` | 通过 `repoStatus.changedFiles` 逐文件判断 |

---

## 2. 当前文件 SyncStatusPill

### 2.1 状态绑定 activeDocument

```
无打开文件 → "未打开文件"
文件不在同步区 → "未同步"
文件 dirty → "未保存"
文件在同步区 + per-file modified → "有修改"
文件在同步区 + per-file conflicted → "有冲突"
文件在同步区 + clean → "已同步"
```

### 2.2 逐文件 Git 状态

不再使用全局 `syncStatus: 'local_modified'` 判断当前文件状态。改为通过 `repoStatus.changedFiles` 查找当前文件的相对路径是否在工作区变更列表中：

```typescript
const relPath = activeDocument.filePath.replace(syncFolderPath, '').replace(/^[/\\]/, '');
const fileChanged = repoStatus.changedFiles?.some(f => f.path === relPath);
```

只有当前文件真正出现在 `git status --porcelain` 输出中时，才显示"有修改"。其他文件的修改不影响当前文件状态。

### 2.3 弹出菜单

**未同步文件**：文件名、路径、"未同步"状态、加入同步、在系统中显示、同步设置。

**已同步文件**：文件名、相对同步区路径、当前状态、同步（dirty 时提示先保存）、版本历史、在系统中显示、同步设置。

### 2.4 push 成功后不 pull

`syncNow` 成功后只调用 local `git.status` 刷新，不额外 pull。pull 仅通过同步区 header 的 pull 按钮或 sync 流程的前置阶段执行。

---

## 3. 未同步列表

- 替代原"已打开"列表，只显示 `isInSyncFolder === false` 的 openDocuments
- 同步区文件不出现
- 加入同步成功后文件自动从列表消失
- 未同步文件 hover 显示"加入同步"按钮
- 列表置于侧边栏最顶部，不参与折叠

---

## 4. 上下可调双面板

### 4.1 结构

```
[未同步列表]

┌ 本地文件夹 header  [📂] ┐
│ 本地文件树                 │ ← 可拖动
├──────── 分割线 ───────────┤
│ 同步区文件树               │
└ 同步区 header       [⬇] ┘
```

### 4.2 交互

- 拖动中间 4px 分割线调整本地/同步面板高度比
- 点击本地文件夹 header 收起/展开
- 点击同步区 header 收起/展开
- 一个收起时另一个占满全部空间

### 4.3 Header 布局

```
[▼] 本地文件夹                    [📂]
[▼] 同步区                        [⬇]
```

- chevron 固定左侧 16px
- title 紧跟 chevron
- actions 固定右侧，hover 才明显
- 不再使用大图标区分同步区

---

## 5. 默认预览模式

`editor-store.ts` 默认 `mode: 'preview'`。

打开 md 文件默认渲染预览，用户需要编辑时通过 Ctrl+/ 或菜单切换到 source 模式。

---

## 6. 修改文件列表

| 文件 | 改动 |
|------|------|
| `apps/desktop/src/renderer/components/SyncStatusPill.tsx` | 重写：per-file 状态 + 逐文件 git 状态判断 + 当前文件菜单 |
| `apps/desktop/src/renderer/components/FileSidebar.tsx` | 重写：未同步列表 + 可调双面板 + header 布局修复 |
| `apps/desktop/src/renderer/stores/editor-store.ts` | 默认 mode 'source' → 'preview' |

---

## 7. 验证结果

```
npm run typecheck  → exit 0 ✅
npm run build      → exit 0 ✅
```

---

## 8. 未完成事项与风险

| 事项 | 说明 |
|------|------|
| 完整右键菜单功能 | 版本历史菜单项仍 disabled |
| 拖拽文件结构管理 | P3 |
| 完整冲突合并 UI | P3 |
| token 安全存储 | P2 |
| 面板状态持久化 | 折叠/高度比未写入 config.json |
| 真实 GUI 回归 | headless 限制 |

---

*报告生成时间：2026-05-28*
*token 未写入任何文件*
