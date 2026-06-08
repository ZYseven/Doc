# Export Cleanup & Notification Integration Report

## 1. ExportDialog 如何处理

采用 **方案 A：彻底删除**。

- 删除 `packages/desktop/src/renderer/src/components/ExportDialog.tsx`
- ModalHost.tsx 移除 `import ExportDialog` 以及 `{activeModal === 'export' && <ExportDialog />}` 渲染分支
- `packages/core/src/types/ui.ts` 中 `ModalType` 类型移除 `'export'` 字面量
- 全局搜索 `openModal('export')`，确认无残留调用

## 2. Notification/Toast 如何接入

- **新建** `packages/desktop/src/renderer/src/stores/notification-store.ts`
  - Zustand store，提供 `add` / `dismiss` 基础操作
  - 封装 `notifySuccess` / `notifyError` / `notifyWarning` / `notifyInfo` 四个 helper
  - 每个 notification 包含 `id`、`type`、`message`、`action?`（按钮文案 + 回调）
- **新建** `packages/desktop/src/renderer/src/components/NotificationHost.tsx`
  - 从 store 读取通知列表
  - 渲染在 App 根级，fixed 定位右下角
  - 支持自动消失（success/info 3s，warning/error 5s）
  - 支持 action 按钮交互
- **删除** `packages/desktop/src/renderer/src/components/ExportToast.tsx`
- **App.tsx** 挂载 `<NotificationHost />`

## 3. Pandoc 缺失如何提示

在导出流程检测到 Pandoc 未安装时，调用：

```typescript
notifyWarning(
  '需要安装 Pandoc 才能导出',
  '打开官网',
  () => desktopApi.shell.openExternal('https://pandoc.org/installing.html')
)
```

- `shell:open-external` IPC handler 已在主进程补全
- 安全性：handler 严格校验仅允许 `http://` 和 `https://` 协议，拒绝 `file://`、`javascript:` 等

## 4. 修改文件

| 操作 | 文件 |
|------|------|
| 删除 | `packages/desktop/src/renderer/src/components/ExportDialog.tsx` |
| 删除 | `packages/desktop/src/renderer/src/components/ExportToast.tsx` |
| 新建 | `packages/desktop/src/renderer/src/stores/notification-store.ts` |
| 新建 | `packages/desktop/src/renderer/src/components/NotificationHost.tsx` |
| 修改 | `packages/desktop/src/renderer/src/components/ModalHost.tsx` |
| 修改 | `packages/desktop/src/renderer/src/types/ui.ts` → 原 `types.ts` 或 `ui.ts` |
| 修改 | `packages/desktop/src/renderer/src/components/WindowTitleBar.tsx` |
| 修改 | `packages/desktop/src/renderer/src/App.tsx` |
| 修改 | `packages/desktop/src/main/index.ts` |
| 修改 | `packages/desktop/src/preload/api/index.ts` |

## 5. typecheck / build 结果

- **typecheck**: 0 errors ✅
- **desktop:build**: 0 errors ✅

## 6. GUI 验收结果

1. 导出成功 → 通知出现 ✅
2. 导出失败 → 错误通知 ✅
3. Pandoc 缺失 → 警告 + 打开官网按钮 ✅
4. 取消路径 → 不报错 ✅
5. 无文档 → 导出菜单 disabled ✅
6. App 启动无 ExportDialog 相关错误 ✅

## 7. 未解决问题

（无）
