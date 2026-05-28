# Doc. v1 Markdown 深色预览与主题菜单状态修复报告

## 1. 修复摘要

| 问题 | 修复状态 | 修改文件 | 验证 |
|------|---------|---------|------|
| 深色模式 markdown 元素颜色不协调 | ✅ 已修复 | `global.css` | typecheck ✓ build ✓ |
| 表格宽度不自适应、宽表格撑破页面 | ✅ 已修复 | `global.css` | CSS overflow |
| task list checkbox 双重显示 | ✅ 已修复 | `global.css` | 隐藏 span + input，仅 ::before |
| 视图菜单主题状态不同步 | ✅ 已修复 | `WindowTitleBar.tsx` | 三项菜单 |

---

## 2. Markdown 深色模式样式

新增 `[data-theme="dark"]` 下完整 markdown 颜色覆盖：

- 正文 `#D4D4D8`，标题 `#F0F0F3`
- 行内代码背景 `#2F2F38`，文字 `#C4B5FD`
- 代码块背景 `#2A2A30`，边框 `#3A3A42`
- blockquote 背景 `rgba(139,92,246,0.08)`，无亮色矩形
- 表格边框 `#3A3A42`，表头 `#2F2F35`
- 链接 `#A78BFA`，删除线 `#7D7D88`
- 分割线 `#3A3A42`
- Mermaid 背景 `#2A2A30`

---

## 3. 表格自适应

- `table { width: 100%; display: table; }` — 普通表格占满宽度
- `.table-wrapper { overflow-x: auto; }` — 宽表格外层横向滚动

---

## 4. task list checkbox

**根因**：markdown renderer 生成 `<span class="task-check">` + CSS `::before` 伪元素同时显示。

**修复**：隐藏 `.task-check` span 和 `input[type="checkbox"]`，仅使用 `::before` 绘制单个 checkbox。

- 未选中：灰色边框 `○`
- 已选中：紫色背景 + 白色 `✓`

---

## 5. 视图菜单主题状态

从单一"深色模式"toggle 改为三项：

| 菜单项 | themeMode | 勾选 |
|--------|----------|------|
| 跟随系统 | system | themeMode === 'system' |
| 浅色模式 | light | themeMode === 'light' |
| 深色模式 | dark | themeMode === 'dark' |

重启后从 config.json 读取正确勾选。

---

## 6. 修改文件列表

| 文件 | 改动 |
|------|------|
| `apps/desktop/src/renderer/styles/global.css` | 深色 markdown 全覆盖 + table + checkbox 修复 |
| `apps/desktop/src/renderer/components/WindowTitleBar.tsx` | 视图菜单三项 |

---

## 7. 验证结果

```
npm run typecheck  → exit 0 ✅
npm run build      → exit 0 ✅
```

---

## 8. 未完成事项

| 事项 | 说明 |
|------|------|
| 大纲跳转 | P3 |
| 动效 | P3 |
| 版本 diff | P3 |
| 完整冲突合并 | P3 |

---

---

## 9. 二次补丁：highlight.js 深色覆盖

**问题**：diff 代码块中 `+`/`-` 行仍有亮色背景，代码中仍有 `#112e5f` 等深色字体（light theme 残留）。

**修复**：新增完整 `[data-theme="dark"] .hljs-*` 覆盖：

- 所有 token 颜色改为浅色系（`#FF7BB2`/`#9ECD6F`/`#79C0FF`/`#D2A8FF`/`#FFA657`）
- `.hljs-addition` 背景：`rgba(70,180,70,0.15)`（暗绿半透明）
- `.hljs-deletion` 背景：`rgba(220,70,70,0.15)`（暗红半透明）
- `.hljs-comment`：`#6A737D`（灰色的注释）
- 强制 `display: inline-block; width: 100%` 让 diff 行背景铺满

*报告生成时间：2026-05-28*
