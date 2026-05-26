# Doc. MVP 界面复审报告

## 1. 复审范围

本次复审基于你已启动的 `http://127.0.0.1:5173` 前端页面进行，实际检查了以下页面与状态：

- 主界面空状态
- 文件 tab
- 大纲 tab
- 源码编辑态
- Markdown 预览态
- 同步设置弹窗
- 未保存提示弹窗
- 版本历史弹窗
- 深色模式

说明：

- 当前页面在浏览器环境下依赖 mock `docApi` 才能完整展示桌面端状态，因此本轮 Playwright 复审包含 mock 数据。
- 本轮未处理 Git、SQLite、bundled Git、移动端等非视觉问题，除非它们直接影响当前界面展示。

## 2. 当前界面总体评价

当前实现已经明显朝“极简、低干扰、文本优先、紫色强调”的方向靠拢，尤其是顶部栏、主编辑区居中宽度、左侧栏分段结构、弹窗圆角与留白、深色模式基调，已经不再像传统 IDE。

但仍存在几项会直接影响产品感知的问题：

- 同步文件树已出现时，右下角同步状态仍显示“未配置”，状态语义不一致。
- 版本历史弹窗仍然偏功能占位，未达到设计文档要求的“版本列表 + 更清晰版本对比”的呈现层级。
- 源码模式虽然已弱化 IDE 感，但本质仍是源码编辑，不具备设计目标中的 Typora-like 混合编辑体验。

整体评价：**视觉方向基本正确，但仍未完全达到设计文档要求的 Doc. 风格完成度。**

## 3. 发现的问题

| 编号 | 问题 | 所在页面/组件 | 严重程度 | 修改建议 |
| --- | --- | --- | --- | --- |
| UI-001 | 同步文件树已经显示，但右下角 SyncStatusPill 仍显示“未配置”，状态语义冲突 | `SyncStatusPill` / `sync-store` | P1 | 初始化同步状态时应基于已加载的 `syncFolderPath` 与 Git 配置自动刷新状态，而不是固定停留在 `not_configured` |
| UI-002 | 版本历史弹窗仍只有列表 + 原文预览，没有更清晰的版本对比区，视觉层级偏弱 | `VersionHistoryDialog` | P1 | 至少改为更明确的左右结构，后续接入 diff 组件；本轮先保持轻量视觉，但功能层仍未达设计要求 |
| UI-003 | 源码模式虽然已弱化，但仍然是源码编辑，不是 Typora-like 混合写作体验 | `SourceMarkdownEditor` | P1 | 后续引入混合编辑器；本轮只做“降低 IDE 感”的样式修正，不扩展功能 |
| UI-004 | 文件树节点没有真实同步状态点，右侧小点只是视觉占位，无法表达已同步/本地修改/冲突等差异 | `FileSidebar` | P2 | 后续给 `FileTreeNode` 增加真实 `syncStatus`，映射不同颜色和形态 |
| UI-005 | 顶部菜单与侧栏 tab 都使用“文件”文案，自动化与键盘交互定位存在歧义 | `WindowTitleBar` / `SidebarTabSwitch` | P2 | 视觉上问题不大，但后续可通过 aria 标识或更清晰结构降低交互歧义 |
| UI-006 | 版本历史入口仅在菜单内，符合“收纳到菜单”的原则，但当前 discoverability 偏弱 | `WindowTitleBar` | P2 | 可保留在菜单内，不建议新增工具按钮；后续仅优化菜单分组与禁用态说明 |

## 4. 已修改内容

| 文件 | 修改内容 | 修改原因 |
| --- | --- | --- |
| `apps/desktop/src/renderer/stores/document-store.ts` | 将 `activeDocument` 从 getter 改为显式状态字段，并在打开/切换/关闭/编辑/保存时同步更新 | 修复文档已打开但主编辑区、状态栏不刷新的前端交互问题 |
| `apps/desktop/src/renderer/api/index.ts` | 增加浏览器态 mock `docApi` 实现，提供 mock 文件、文件树、版本历史与 Git 状态 | 让非 Electron 的 `5173` 页面也能被 Playwright 实际复审 |
| `apps/desktop/src/renderer/components/WindowTitleBar.tsx` | 弱化菜单 hover 视觉重量，补充“版本历史”菜单项，降低顶部栏按钮感 | 更贴近“只保留少量文字菜单”的极简要求 |
| `apps/desktop/src/renderer/components/FileSidebar.tsx` | 调整未同步卡片、文件树节点、选中态和按钮样式；修复文件树选中项判断 | 弱化 IDE 感，改成更柔和的写作工具侧栏 |
| `apps/desktop/src/renderer/components/DocumentBottomStatusBar.tsx` | 状态栏显示完整路径，优化字数显示 | 更符合设计文档中“路径 / 保存状态 / 字数 / 同步状态”的结构 |
| `apps/desktop/src/renderer/components/MarkdownEditorCanvas.tsx` | 调整主内容宽度与上下留白 | 强化主文档区作为视觉中心 |
| `apps/desktop/src/renderer/components/SourceMarkdownEditor.tsx` | 去掉行号，改用更接近正文的排版与行高，弱化 active line | 降低源码模式的传统 IDE 观感 |
| `apps/desktop/src/renderer/components/SyncStatusPill.tsx` | 弱化实心色块，改为更柔和的描边/浅底状态 pill | 符合“右下角小而清晰、不要过强实心块”的要求 |
| `apps/desktop/src/renderer/components/SyncSettingsDialog.tsx` | 提高留白、圆角和表单呼吸感，主按钮改为浅紫强调 | 让弹窗更简洁克制，避免厚重设置面板感 |
| `apps/desktop/src/renderer/components/UnsavedChangesDialog.tsx` | 调整弹窗边框、按钮层级与主按钮强调方式 | 统一弹窗视觉语言 |
| `apps/desktop/src/renderer/components/VersionHistoryDialog.tsx` | 调整圆角、边框、预览区样式与留白 | 先修正视觉质感，降低当前占位感 |
| `apps/desktop/src/renderer/components/ModalHost.tsx` | 将蒙层改为更柔和的浅暗遮罩 + blur | 避免粗重黑幕式弹窗观感 |
| `apps/desktop/src/renderer/styles/global.css` | 调整 Markdown 标题、引用块、代码块、表格线条、段落间距 | 使预览态更符合“文本优先、紫色克制、低对比柔和”的要求 |

## 5. 仍未修改的界面问题

- `SyncStatusPill` 状态初始化逻辑仍未修正。本轮重点是界面复审与视觉修正，没有继续深入同步状态机。
- `VersionHistoryDialog` 仍未实现 diff 视图。本轮只处理了弹窗风格，没有扩展功能结构。
- `HybridMarkdownEditor` 仍未实现。这是设计文档与当前实现的核心差异之一，但不属于本轮“小步视觉修正”的范围。
- 文件树真实同步状态点仍未接入，因为当前 `FileTreeNode` 还没有真实同步状态来源。

## 6. Playwright 验证结果

- 主界面：通过
- 文件 tab：通过
- 大纲 tab：通过
- 编辑模式：通过
- 预览模式：通过
- 同步设置弹窗：通过
- 未保存提示弹窗：通过
- 版本历史弹窗：未通过
- 深色模式：通过

补充说明：

- “版本历史弹窗未通过”并不是因为弹窗打不开，而是因为当前仍缺少设计文档要求的更完整版本对比体验，现状偏占位实现。

## 7. 后续界面优化建议

1. 优先修复同步状态显示逻辑，让 SyncStatusPill 与左侧同步文件树保持一致。
2. 为版本历史弹窗补齐更清晰的对比布局，后续再接 diff 组件，不要长期停留在纯原文预览。
3. 推进混合编辑器，源码模式只应作为辅模式，不应继续承担 Doc. 的默认写作体验。
4. 给文件树节点接入真实同步状态点，避免侧栏只能表达“选中”，不能表达“同步状态”。
5. 在不增加工具栏密度的前提下，继续微调源码态排版，让 Markdown 标记更弱、正文更强。
6. 为顶部菜单和侧栏 tab 增加更明确的可访问性标识，降低“同名按钮”带来的交互歧义。

## 构建与验证说明

- `npm run typecheck`：通过
- `npm run desktop:build`：未通过，原因是当前环境下 `apps/desktop/dist/main/index.js` 与 `dist/renderer` 旧产物被系统占用，构建输出无法覆盖
- 作为替代校验，本轮已额外执行 renderer 单独构建到临时目录并成功通过
