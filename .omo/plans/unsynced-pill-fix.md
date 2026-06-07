# 修复：SyncStatusPill 不处理 unsynced_file 导致误显示"已同步"

## TL;DR

> **Quick Summary**: `effectiveStatus` 中没有 `cs === 'unsynced_file'` 分支，导致无 sync 基线的文件 fall through 到默认 `'synced'`。加一行处理即可。
>
> **Estimated Effort**: 3 分钟

---

## Context

### 背景
上个计划 `unsynced-status-fix` 把 `computeFileSyncStatus` 的 `!hasSyncBaseline` 返回值从 `'unsynced'` 改为 `'unsynced_file'`。这个值是 `FileContentSyncStatus` 类型中的合法值，`extractTrackedContentStatus` 也会返回它。

### 引入的 Bug
`SyncStatusPill.tsx` 的 `effectiveStatus` 函数在 Layer 2.5 检查 `contentSyncStatus`：

```typescript
if (cs === 'missing_source') return 'missing_source';
if (cs === 'unsynced') return 'local_modified';
if (cs === 'synced') { ... return 'synced'; }
// cs is undefined or unsynced_file — fall through to lower layers
```

注释承认了 `unsynced_file` 但让它 fall through！结果走到 Layer 6 → `return 'synced'` → 显示"已同步"。

### 为什么之前没暴露
改之前 `!hasSyncBaseline` 返回 `'unsynced'`，被 `cs === 'unsynced'` 捕获 → `'local_modified'` → "有修改"（也不对，但至少不是"已同步"）。

## Work Objectives

**修复**：在 `effectiveStatus` 的 Layer 2.5 加一行：

```typescript
if (cs === 'unsynced_file') return 'unsynced_file';
```

位置：放在 `cs === 'missing_source'` 之后、`cs === 'unsynced'` 之前。

### 为什么直接返回 `'unsynced_file'` 是正确的
- `statusConfig` 第 10 行已经把 `unsynced_file` 映射为 `{ label: '未同步', ... }`
- Layer 2（`!isInSyncFolder`）也返回 `'unsynced_file'`，走同一个显示路径
- 无 sync 基线 = 从未同步过 = 就是"未同步"状态——语义完全匹配

### Must NOT Have
- 不修改 `fileSyncStatus.ts`（上一轮已改对）
- 不修改 `computeFileSyncStatus` 逻辑
- 不影响已有 `cs === 'synced'` / `cs === 'unsynced'` 的行为

---

## TODOs

- [ ] 1. SyncStatusPill.tsx 加上 unsynced_file 处理

  **What to do**:
  - 编辑 `apps/desktop/src/renderer/components/SyncStatusPill.tsx`
  - 在第 68 行（`if (cs === 'missing_source') ...`）之后加一行：
    ```typescript
    if (cs === 'unsynced_file') return 'unsynced_file';
    ```

  **Must NOT do**:
  - 不修改其他行
  - 不修改 `fileSyncStatus.ts`

  **Acceptance Criteria**:
  - [ ] `contentSyncStatus === 'unsynced_file'` 时 effectiveStatus 返回 `'unsynced_file'`
  - [ ] statusConfig 中 `unsynced_file` 映射为"未同步"——预期 UI 显示"未同步"
  - [ ] 不影响其他已有 status 的处理
  - [ ] `fileSyncStatus.test.mjs` 仍 26/26 通过
  - [ ] typecheck 通过

  **Agent Profile**: `quick`
  **Commit**: `fix(renderer): handle unsynced_file in SyncStatusPill effectiveStatus`
