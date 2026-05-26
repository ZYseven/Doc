# Doc. MVP 当前实现报告

## 1. 本轮开发概览

本轮开发完成了 Doc. MVP 桌面端的主链路骨架：Electron + React + TypeScript 工程初始化、文件打开/编辑/保存闭环、CodeMirror 6 源码编辑器、markdown-it + KaTeX + Mermaid + highlight.js 渲染管线、侧边栏（文件树/大纲）、菜单栏、底部状态栏、Git 同步 IPC 通信层、同步设置对话框、同步状态 pill、版本历史对话框、导出 HTML 功能，以及亮色/暗色主题。

**未完成的核心能力**：混合编辑（当前仅有源码模式）、PDF/长图导出、冲突处理、bundled Git、SQLite 数据库、文件监听、回收站、移动端。

**整体状态**：桌面端可在 Electron 中启动并完成"打开本地 .md 文件 → 编辑 → 保存到原路径"的基本闭环；同步功能的 IPC 层已打通但缺少 bundled Git 和 Electron 端到端验证；渲染管线可独立通过浏览器测试页面验证。

---

## 2. 当前项目结构

### 2.1 总体结构

```
Doc/
├── packages/                     # 共享包
│   ├── core/                     # 共享类型与工具
│   │   └── src/
│   │       ├── types/
│   │       │   ├── file.ts       # FileTreeNode, SyncStatus, OpenedFile
│   │       │   ├── document.ts   # OpenDocumentState, OutlineNode
│   │       │   ├── git.ts        # GitConfig, GitRepoStatus, SyncResult, FileVersion
│   │       │   ├── ui.ts         # EditorMode, SidebarTab, ThemeMode, ModalType
│   │       │   └── index.ts      # re-export
│   │       └── utils/
│   │           ├── hash.ts       # simpleHash 函数
│   │           └── index.ts
│   └── theme/
│       └── src/
│           ├── tokens.ts         # light/dark theme tokens
│           └── index.ts
│
├── apps/
│   └── desktop/                  # Electron 桌面端
│       ├── vite.config.ts        # Vite 配置（React 插件、路径别名、端口 5173）
│       ├── package.json          # @doc/desktop 包
│       ├── tsconfig.json
│       ├── scripts/
│       │   ├── dev.mjs           # 开发启动脚本：构建 main/preload → Vite → Electron
│       │   ├── build-main.mjs    # esbuild 构建 main process
│       │   └── build-preload.mjs # esbuild 构建 preload
│       └── src/
│           ├── main/             # Electron main process
│           │   ├── index.ts      # BrowserWindow 创建、service 初始化、IPC 注册
│           │   ├── file-service.ts   # FileService：打开/保存/创建/列表/复制
│           │   ├── git-service.ts    # GitService：status/sync/clone/pull/history
│           │   └── ipc-handlers.ts   # file:* / dialog:* / git:* IPC handlers
│           ├── preload/
│           │   └── index.ts      # contextBridge：expose docApi.invoke / docApi.on
│           └── renderer/         # React 前端
│               ├── index.html    # HTML 入口
│               ├── main.tsx      # React 入口：挂载 App、导入 katex/highlight.js CSS
│               ├── App.tsx       # 根组件：DesktopAppShell + 布局 + ModalHost
│               ├── env.d.ts
│               ├── preview-test.html  # Markdown 渲染独立测试页面
│               ├── api/
│               │   └── index.ts      # IPC client 封装 (desktopApi.file/git/dialog)
│               ├── stores/
│               │   ├── document-store.ts  # 打开文档、dirty、保存、关闭
│               │   ├── editor-store.ts    # 编辑模式、侧边栏、主题、大纲
│               │   ├── modal-store.ts     # 弹窗管理
│               │   └── sync-store.ts      # 同步状态、Git 操作入口
│               ├── components/
│               │   ├── DesktopAppShell.tsx      # 顶层 flex 布局容器
│               │   ├── WindowTitleBar.tsx        # 顶部栏：品牌 + 菜单 + 脏指示器
│               │   ├── SidebarContainer.tsx      # 可折叠侧边栏容器
│               │   ├── SidebarTabSwitch.tsx      # 文件/大纲分段控件
│               │   ├── FileSidebar.tsx           # 文件面板：未同步区 + 同步树
│               │   ├── OutlineSidebar.tsx        # 大纲面板
│               │   ├── EditorWorkspace.tsx       # 工作区：空状态 or 编辑器
│               │   ├── MarkdownEditorCanvas.tsx  # 840px 居中内容区
│               │   ├── SourceMarkdownEditor.tsx  # CodeMirror 6 源码编辑器
│               │   ├── MarkdownPreview.tsx       # markdown-it 渲染预览
│               │   ├── DocumentBottomStatusBar.tsx # 底部状态栏
│               │   ├── SyncStatusPill.tsx        # 同步状态按钮 + 弹出菜单
│               │   ├── SyncSettingsDialog.tsx    # 同步设置对话框
│               │   ├── UnsavedChangesDialog.tsx  # 未保存提示对话框
│               │   ├── VersionHistoryDialog.tsx  # 版本历史对话框
│               │   └── ModalHost.tsx             # 弹窗挂载层
│               ├── lib/
│               │   └── markdown-renderer.ts  # 核心渲染：markdown-it + KaTeX + Mermaid + highlight.js
│               ├── styles/
│               │   └── global.css           # 全局样式、CSS 变量、Markdown 预览样式
│               └── types/
│                   └── css.d.ts             # React CSSProperties 扩展（WebkitAppRegion）
```

### 2.2 各模块职责说明

| 模块 | 路径 | 职责 |
|------|------|------|
| **Main Process** | `apps/desktop/src/main/` | Electron 主进程：窗口管理、文件系统 I/O、Git 命令执行、IPC 请求路由 |
| **Preload** | `apps/desktop/src/preload/` | contextBridge 暴露 `docApi.invoke` / `docApi.on` 到渲染进程 |
| **Renderer API** | `apps/desktop/src/renderer/api/` | IPC client 封装，提供 `desktopApi.file.*` / `desktopApi.git.*` / `desktopApi.dialog.*` |
| **Stores** | `apps/desktop/src/renderer/stores/` | Zustand 状态管理：文档、编辑器、弹窗、同步 |
| **Components** | `apps/desktop/src/renderer/components/` | React UI 组件（详见 3.2 节） |
| **Markdown Lib** | `apps/desktop/src/renderer/lib/` | 核心渲染引擎：markdown-it 配置、KaTeX/Mermaid/highlight.js 集成、大纲提取、HTML 导出 |
| **Styles** | `apps/desktop/src/renderer/styles/` | CSS 自定义属性主题（亮/暗）、Markdown 预览样式、全局重置 |
| **Shared Types** | `packages/core/src/types/` | 跨端共享类型定义：FileTreeNode、OpenDocumentState、SyncStatus、EditorMode 等 |
| **Shared Utils** | `packages/core/src/utils/` | 共享工具函数（目前仅 simpleHash） |
| **Theme Tokens** | `packages/theme/src/` | 亮色/暗色主题 token |

### 2.3 配置文件

| 文件 | 作用 |
|------|------|
| `package.json` (root) | npm workspaces monorepo、共享 devDependencies（CodeMirror、markdown-it、KaTeX、Mermaid、highlight.js） |
| `apps/desktop/package.json` | Electron 桌面端依赖（React 19、Zustand、Electron 33、Vite 6、esbuild） |
| `apps/desktop/vite.config.ts` | Vite 构建配置：React 插件、路径别名、端口 5173 |
| `apps/desktop/tsconfig.json` | 桌面端 TypeScript 配置 |
| `tsconfig.json` (root) | 根 TypeScript 配置：ES2022、moduleResolution bundler、jsx react-jsx、路径别名 |
| `apps/desktop/scripts/dev.mjs` | 开发启动：esbuild 构建 main/preload → Vite dev server → Electron |
| `apps/desktop/scripts/build-main.mjs` | esbuild 构建 main process |
| `apps/desktop/scripts/build-preload.mjs` | esbuild 构建 preload |

---

## 3. 已实现功能清单

### 3.1 桌面端基础工程

| 功能 | 状态 | 说明 |
|------|------|------|
| Electron 项目初始化 | ✅ 完成 | BrowserWindow 1400×900、hiddenInset titlebar、contextIsolation |
| React + TypeScript | ✅ 完成 | React 19、TypeScript 5.5 |
| 构建工具链 | ✅ 完成 | esbuild (main/preload) + Vite 6 (renderer) |
| 主窗口创建 | ✅ 完成 | 开发模式加载 Vite dev URL；生产模式加载本地文件 |
| Renderer 加载 | ✅ 完成 | Vite HMR 开发 + 静态构建 |
| Preload / IPC 基础 | ✅ 完成 | contextBridge 暴露统一 invoke/on 接口 |
| npm scripts | ✅ 完成 | `npm run desktop:dev` / `desktop:build` / `typecheck` |

### 3.2 前端主界面

| 组件 | 状态 | 说明 |
|------|------|------|
| DesktopAppShell | ✅ 完成 | 全高 flex column 布局壳 |
| WindowTitleBar | ✅ 完成 | 品牌图标 + 菜单栏（文件/编辑/视图/插入/帮助）+ 脏状态指示 |
| SidebarContainer | ✅ 完成 | 280px 可折叠侧边栏 |
| SidebarTabSwitch | ✅ 完成 | 文件/大纲 pill 分段控件 |
| FileSidebar | ✅ 完成 | 未同步文件区 + 同步文件树 + 空状态 |
| OutlineSidebar | ✅ 完成 | 大纲树 + 空状态 "打开文档后，这里会显示大纲" |
| EditorWorkspace | ✅ 完成 | 空状态欢迎页 / 编辑器渲染 |
| MarkdownEditorCanvas | ✅ 完成 | 840px 居中内容区，支持 source/preview 模式切换 |
| DocumentBottomStatusBar | ✅ 完成 | 路径 + 保存状态 + 字数 + SyncStatusPill |
| SyncStatusPill | ✅ 完成 | 8 种状态显示 + 点击弹出菜单（立即同步/同步设置） |
| ModalHost | ✅ 完成 | 统一弹窗层：unsaved-changes、sync-settings、version-history |

### 3.3 文件打开、编辑、保存

| 功能 | 状态 | 说明 |
|------|------|------|
| 打开 .md 文件 | ✅ 完成 | `dialog:open-file` → `file:open` IPC → 读取内容/计算 hash |
| 读取文件内容 | ✅ 完成 | FileService.openFile 返回 OpenedFile |
| 编辑内容 | ✅ 完成 | CodeMirror 6 编辑器，实时同步到 store |
| dirty 状态 | ✅ 完成 | hash 对比，currentContentHash vs savedContentHash |
| Ctrl+S 保存 | ✅ 完成 | keymap 绑定，调用 `saveActiveDocument` |
| 保存到原文件 | ✅ 完成 | FileService.saveFile 写入原路径 |
| 保存失败处理 | ⚠️ 部分 | 错误存入 store.error，但无 Toast 提示 |
| 关闭未保存提示 | ✅ 完成 | UnsavedChangesDialog：保存/不保存/取消 |
| 新建文件 | ✅ 完成 | 文件→新建文件，调用 save dialog + file:create IPC |

### 3.4 未同步文件机制

| 功能 | 状态 | 说明 |
|------|------|------|
| 未同步文件显示在左侧顶部 | ✅ 完成 | UnsyncedFilesSection，灰色卡片 |
| 灰色卡片样式 | ✅ 完成 | surface-muted 背景、文件名、云朵图标、"未同步"标签 |
| 未同步状态 | ✅ 完成 | SyncStatusPill 显示"未同步" |
| 加入同步入口 | ⚠️ UI 占位 | 右键菜单未实现；ModalType 定义了 `add-to-sync-folder` 但无对应对话框组件 |
| 加入同步时复制文件 | ⚠️ 未完整 | FileService.copyToSyncFolder 已实现，但 AddToSyncFolderDialog 未创建 |

### 3.5 Markdown 编辑与预览

| 功能 | 状态 | 说明 |
|------|------|------|
| 源码编辑 | ✅ 完成 | CodeMirror 6 + Markdown 语法高亮 + 自定义紫色主题 |
| 预览模式 | ✅ 完成 | markdown-it 渲染 HTML，dangerouslySetInnerHTML |
| hybrid 模式 | ❌ 未实现 | editor-store 支持 'hybrid' 枚举值，但 MarkdownEditorCanvas 仅渲染 source/preview |
| source/preview 状态结构 | ✅ 完成 | editor-store 管理 mode 状态 |
| Markdown 渲染 | ✅ 完成 | markdown-it + GFM（表格、任务列表、strikethrough） |
| 任务列表 | ✅ 完成 | 后处理正则将 `[x]`/`[ ]` 转为 ✓/○ checkbox |
| 表格 | ✅ 完成 | markdown-it GFM tables |
| 代码高亮 | ✅ 完成 | highlight.js 自动检测 + 语言标签 |
| KaTeX | ✅ 完成 | 内联 `$...$` + 块级 `$$...$$` |
| Mermaid | ✅ 完成 | 预处理替换 ` ```mermaid ` 为 `<div>`，`renderMermaidDiagrams` 异步渲染 SVG |
| 大纲提取 | ✅ 完成 | extractOutline 正则匹配标题 + 去除 markdown 标记 |

**注意**：Mermaid 在导出 HTML 时不会自动渲染为 SVG（需要浏览器端 JS 执行 `mermaid.run()`），导出的 HTML 中 Mermaid 代码块保留为 `<div class="mermaid-diagram">` 原文。这是一个已知限制。

### 3.6 同步文件夹与 Git

| 功能 | 状态 | 说明 |
|------|------|------|
| 同步文件夹配置 | ✅ 完成 | SyncSettingsDialog：7 个字段 + 文件夹选择 |
| 只支持一个同步文件夹 | ✅ 完成 | MVP 硬限制 |
| 文件树扫描 | ✅ 完成 | FileService.listFileTree：递归、过滤 .git/node_modules/dot-files |
| GitProvider 抽象 | ⚠️ 部分 | 接口定义了 `bundled | system | none`，但实际只有 system Git 实现 |
| system Git 调用 | ✅ 完成 | execSync git 命令，30s timeout，GIT_TERMINAL_PROMPT=0 |
| bundled Git 预留 | ⚠️ 占位 | detectGit 返回类型含 bundled，但无 bundled Git 可执行文件或实现 |
| status | ✅ 完成 | `git status --porcelain` 解析 |
| pull | ✅ 完成 | GitService.pull，支持 token URL 注入 |
| add | ✅ 完成 | `git add -A` |
| commit | ✅ 完成 | 自动生成 commit message |
| push | ✅ 完成 | 支持 token 认证 |
| sync | ✅ 完成 | add → commit → push 流程（不含 fetch/pull 前检查冲突） |
| token 处理 | ⚠️ 安全隐患 | token 明文存储在 localStorage，IP 日志无过滤 |
| 同步状态显示 | ✅ 完成 | SyncStatusPill 8 种状态 + 菜单 |
| 同步按钮菜单 | ✅ 完成 | 立即同步、同步设置 |
| clone | ✅ 完成 | GitService.clone，支持 token URL 注入 |

**关键注意**：sync 流程目前仅执行 add → commit → push，未先 fetch/pull 检查远端更新，可能在远端有新提交时 push rejected。这是一个功能缺失。

### 3.7 版本历史与 diff

| 功能 | 状态 | 说明 |
|------|------|------|
| Git log | ✅ 完成 | `git log --follow` 按文件路径查询 |
| 文件历史列表 | ✅ 完成 | VersionHistoryDialog 显示版本列表（message、author、date、shortHash） |
| 读取历史版本 | ✅ 完成 | `git show <hash>:<path>` 获取文件内容 |
| diff 展示 | ❌ 未实现 | 当前仅显示历史版本原文，无 Monaco DiffEditor 或任何 diff 对比 |
| 恢复历史版本 | ❌ 未实现 | 无可恢复操作 |
| Monaco DiffEditor | ❌ 未实现 | 未安装 monaco-editor 依赖 |

### 3.8 冲突处理

| 功能 | 状态 | 说明 |
|------|------|------|
| 冲突检测 | ⚠️ 部分 | GitService.getStatus 解析 status --porcelain 中的 UU/AA/DU，但 sync 流程不先 pull |
| 冲突状态 | ✅ 完成 | SyncStatus 'conflict' 枚举 + SyncStatusPill 红色显示 |
| 冲突弹窗 | ❌ 未实现 | ConflictResolutionDialog 未创建（ModalType 已定义） |
| 接受本地/远端/逐段 | ❌ 未实现 | 无对应 UI 和逻辑 |
| mark resolved | ❌ 未实现 | 无 `git add` resolved files 流程 |
| 合并后提交 | ❌ 未实现 | 无合并后自动 commit |

### 3.9 导出能力

| 功能 | 状态 | 说明 |
|------|------|------|
| HTML 导出 | ✅ 完成 | `exportToHtml` 生成包含内联 CSS + CDN 引用的完整 HTML 文档 |
| PDF 导出 | ❌ 未实现 | 菜单项 disabled，无 Electron printToPDF 集成 |
| 长图导出 | ❌ 未实现 | 菜单项 disabled，无 capturePage 集成 |
| 导出主题 | ⚠️ 部分 | HTML 导出内联了亮色/暗色 CSS，但不可选打印主题 |
| 等待 Mermaid/KaTeX 渲染完成 | ❌ 未实现 | HTML 导出不等待 Mermaid 渲染 |

### 3.10 主题与样式

| 功能 | 状态 | 说明 |
|------|------|------|
| 浅色主题 | ✅ 完成 | `data-theme="light"` CSS 变量 |
| 深色主题 | ✅ 完成 | `data-theme="dark"` CSS 变量，菜单可切换 |
| 紫色 accent token | ✅ 完成 | #8B5CF6 (light) / #A78BFA (dark) |
| theme token | ✅ 完成 | packages/theme/src/tokens.ts + global.css CSS 变量 |
| Markdown 样式 | ✅ 完成 | global.css 完整定义：headings、blockquote、code、table、task、math、mermaid |
| 响应式/布局基础 | ✅ 完成 | 840px 居中内容区、280px 侧边栏 |

---

## 4. 与设计文档不一致的地方

| 编号 | 设计文档要求 | 当前实现 | 偏差原因 | 后续建议 |
|------|-------------|---------|---------|---------|
| D-001 | 桌面端编辑器使用 Milkdown/ProseMirror 实现混合编辑 | 未集成 Milkdown，仅 CodeMirror 6 源码编辑 | Milkdown 集成复杂度高，先实现源码编辑跑通主链路 | P2：逐步替换为 Milkdown，参考 interface.md §20 "第一版可先用 CodeMirror 源码编辑跑通主链路" |
| D-002 | 默认编辑模式为 hybrid（混合编辑） | 默认 mode='source'（源码模式） | 混合编辑未实现 | P2：实现混合编辑器后将默认值改为 'hybrid' |
| D-003 | 使用 bundled Git 作为主 Git 方案 | 仅实现 system Git，无 bundled Git 可执行文件 | bundled Git 需处理跨平台打包和分发 | P1：需打包 bundled Git（如 git-for-windows 子集）或确认 system Git fallback 可接受 |
| D-004 | 使用 SQLite 存储设置、最近文件、文件索引、同步状态 | 使用 localStorage 临时存储同步设置 | SQLite 需要 Node native addon（better-sqlite3），Electron 集成需额外配置 | P1：引入 better-sqlite3 并实现 DatabaseService |
| D-005 | 文件树节点包含 syncStatus 字段 | FileTreeNode 无 syncStatus 字段 | 简化实现 | P2：补充文件树节点同步状态小点 |
| D-006 | 桌面端目录结构为 `desktop/main/`、`desktop/renderer/`、`desktop/services/`、`desktop/editor/` | 实际为 `apps/desktop/src/main/`、`apps/desktop/src/renderer/`（无独立 services/editor 目录），services 直接放在 main 目录下 | 初期快速实现未做精细分层 | P2：若 service 数量增多，抽离为独立 services/ 目录 |
| D-007 | packages 应含 core、markdown、sync、theme 四个包 | 实际仅有 core、theme 两个包；markdown/sync 包不存在 | 渲染逻辑和同步逻辑暂时放在 renderer 和 main 内 | P2：若跨端共享增多，抽离 markdown/sync 包 |
| D-008 | markdown 包应含 renderer.ts、plugins.ts、outline.ts、sanitize.ts、exportHtml.ts | 全部合并为 renderer/lib/markdown-renderer.ts 单文件 | 初期简化 | P2：按职责拆分多个文件 |
| D-009 | 应实现 EditorService、ExportService、ThemeService 等独立服务 | 无独立 EditorService/ExportService；编辑器逻辑直接在组件和 store 中；导出逻辑在 markdown-renderer 中 | 初期快速实现 | P1：抽离核心业务逻辑到独立 service 模块 |
| D-010 | OpenDocumentState 应包含 currentContentHash 和 savedContentHash 两个字段 | 仅有 savedContentHash，通过 hashContent(content) 实时计算对比 | 简化 | 当前实现功能等价，但每次 updateContent 都计算 hash。性能可接受（markdown 文件通常不大） |
| D-011 | SyncStatus 枚举包含 'remote_available' | 实际枚举无此状态 | 未实现远端更新检测 | P1：sync 流程需先 fetch 检查远端 |
| D-012 | 同步流程应先 fetch → pull → commit → push | 当前 sync 仅 add → commit → push，无 fetch/pull | 简化实现 | P0：补齐完整 sync 流程，否则 push rejected 场景无法处理 |
| D-013 | git:sync 通道名使用 'git:sync' | 实际使用 'git:sync'，一致 | ✅ |
| D-014 | IPC channel 使用 `domain:action` 格式 | 当前使用 `file:open`、`file:save` 等，一致 | ✅ |
| D-015 | 保存与同步必须分离 | 已分离：Ctrl+S 保存到原文件；同步按钮触发 Git 操作 | ✅ |
| D-016 | 不做自动保存 | 无自动保存，仅手动 Ctrl+S 或菜单保存 | ✅ |
| D-017 | 关闭未保存弹窗标题"是否保存对此文档的修改？" | 已实现，文案一致 | ✅ |
| D-018 | 紫色 #8B5CF6 作为全局强调色 | 一致 | ✅ |
| D-019 | 桌面端组件命名 DesktopAppShell、WindowTitleBar 等 | 基本一致，但 EditorWorkspace 替代了 DocumentEditorHeader + 部分职责 | 简化 |
| D-020 | 同步按钮状态文案"已同步/未同步/有修改/同步中/有冲突/同步失败" | 一致 | ✅ |
| D-021 | 移动端 | 完全未开始 | 当前仅桌面端 |
| D-022 | 桌面端 monorepo 使用 npm workspaces | 一致 | ✅ |
| D-023 | 文件树隐藏 .git、.doc-trash、node_modules、dot-files | 一致 | ✅ |
| D-024 | BottomStatusBar 显示路径 > 保存状态 > 字数 > 同步状态 | 一致 | ✅ |
| D-025 | 版本历史 UI 应含版本列表 + Monaco DiffEditor | 仅有版本列表 + 历史原文展示，无 diff | Monaco 未引入 | P2：引入 Monaco DiffEditor |
| D-026 | 设计文档中 markdown 目录包含 sanitize.ts | 无 sanitize 实现 | 未实现 HTML 消毒 | P1：添加 DOMPurify 或 sanitize-html 处理渲染输出 |

---

## 5. 尚未实现功能清单

### P0：必须补齐，否则桌面端主链路不可用

| 序号 | 任务描述 | 关联设计文档 | 涉及文件/模块 | 预期完成标准 |
|------|---------|-------------|-------------|-------------|
| P0-1 | 补齐完整 sync 流程（fetch → pull → 检查冲突 → commit → push） | outline.md §4.7、interface.md §5.4 | git-service.ts、sync-store.ts | sync 先 fetch 远端，pull 合并，检测冲突后再 push |
| P0-2 | 同步前检查未保存文件并弹出提示 | outline.md §4.7 | sync-store.ts、SyncStatusPill.tsx | 同步前调用 unsaved-changes dialog |
| P0-3 | 启动自动 pull 策略 | outline.md §4.6 | main/index.ts、git-service.ts | 启动时若本地无修改，自动执行 pull |

### P1：MVP 核心功能

| 序号 | 任务描述 | 关联设计文档 | 涉及文件/模块 | 预期完成标准 |
|------|---------|-------------|-------------|-------------|
| P1-1 | Token 安全存储 | outline.md §4.3、interface.md §10.3 | sync-store.ts、主进程 keychain | Token 不存 localStorage 明文，使用系统 keychain 或加密存储 |
| P1-2 | 引入 SQLite 替代 localStorage | outline.md §2.4、interface.md §11 | 新建 database-service.ts | settings、recent_files、file_index、sync_state 表实现 |
| P1-3 | Markdown 预览渲染 HTML sanitize | interface.md §8.2 | markdown-renderer.ts | 引入 DOMPurify 清理 XSS 风险 |
| P1-4 | AddToSyncFolderDialog | frontend.md §11.3 | 新建 AddToSyncFolderDialog.tsx | 未同步文件右键"加入同步"，选择目标目录，复制文件 |
| P1-5 | 文件树节点同步状态小点 | frontend.md §7.5 | FileSidebar.tsx、FileTreeNode type | 每个文件行显示同步状态圆点（绿/黄/红/灰） |
| P1-6 | 回收站（删除到 .doc-trash） | outline.md §3.5、interface.md §4.4 | file-service.ts、FileSidebar.tsx | moveToTrash 实现 + TrashEntry UI |
| P1-7 | 文件外部修改监听与提示 | interface.md §16 | file-service.ts、main/index.ts | chokidar 或 fs.watch 监听 → IPC 通知 renderer |
| P1-8 | bundled Git 集成 | outline.md §4.1 | git-service.ts | 打包内置 Git 可执行文件，detectGit 优先检测 bundled |

### P2：增强功能

| 序号 | 任务描述 | 关联设计文档 | 涉及文件/模块 | 预期完成标准 |
|------|---------|-------------|-------------|-------------|
| P2-1 | Milkdown/ProseMirror 混合编辑器 | outline.md §6.2、frontend.md §9.4 | 新建 HybridMarkdownEditor.tsx | Typora-like 所见即所得编辑体验 |
| P2-2 | Monaco DiffEditor 版本对比 | outline.md §7.2、frontend.md §11.5 | VersionHistoryDialog.tsx | 左右分栏红绿差异对比 |
| P2-3 | 冲突处理对话框 + 完整冲突流程 | outline.md §7.4、frontend.md §11.6 | 新建 ConflictResolutionDialog.tsx | 接受本地/远端/逐段 + markResolved + 合并提交 |
| P2-4 | PDF 导出（Electron printToPDF） | outline.md §8.2、interface.md §9 | export-service.ts | 渲染 HTML → 等待渲染完成 → printToPDF |
| P2-5 | 长图导出（Electron capturePage） | outline.md §8.3、interface.md §9 | export-service.ts | 渲染 HTML → capturePage → PNG |
| P2-6 | 历史版本恢复 | outline.md §7.2 | VersionHistoryDialog.tsx | 选择历史版本 → 恢复到当前文件或另存 |
| P2-7 | 导出主题选择（浅色/深色/打印） | outline.md §8.1 | markdown-renderer.ts、WindowTitleBar.tsx | 导出时可选主题，打印主题为白底黑字 |
| P2-8 | Mermaid 在导出 HTML 中的渲染 | outline.md §8.1 | markdown-renderer.ts | 导出 HTML 中包含 mermaid JS 并自动执行渲染 |
| P2-9 | 编辑器撤销/重做功能 | frontend.md §5.3 | SourceMarkdownEditor.tsx | CodeMirror history 扩展已集成，菜单启用即可 |
| P2-10 | 编辑器查找/替换功能 | frontend.md §5.3 | SourceMarkdownEditor.tsx | CodeMirror search 扩展集成 |

### P3：后续阶段

| 序号 | 任务描述 | 关联设计文档 | 涉及文件/模块 |
|------|---------|-------------|-------------|
| P3-1 | Android 手机端 React Native 项目 | outline.md §10 | apps/mobile/ |
| P3-2 | isomorphic-git 移动端 Git | outline.md §4.2 | mobile services |
| P3-3 | Markdown WebView 预览 | outline.md §10 | mobile webview |
| P3-4 | 移动端悬浮底部工具栏 | frontend.md §13.4 | mobile components |
| P3-5 | Android 平板适配 | frontend.md §17 | mobile components |
| P3-6 | 全文搜索 | outline.md §17 | 桌面端/移动端 |
| P3-7 | iOS 版本 | outline.md §2.3 | apps/ios/ |

---

## 6. 当前主要技术债

| 编号 | 技术债 | 影响 | 建议处理方式 |
|------|--------|------|-------------|
| TD-01 | Git token 明文存储在 localStorage | 安全风险，token 可被任意本地进程读取 | P1：迁移到系统 keychain（桌面端）或加密存储 |
| TD-02 | 无 SQLite，所有设置用 localStorage | 无法做复杂查询，数据分散 | P1：引入 better-sqlite3 实现 DatabaseService |
| TD-03 | 业务逻辑分散在组件中 | EditorService、ExportService 等接口未实现，逻辑嵌在组件和 store 中 | P1：抽离 service 层 |
| TD-04 | markdown-renderer.ts 单文件 220+ 行 | 职责过载：渲染 + 大纲 + 导出 + Mermaid | P2：按设计文档拆分为 renderer.ts / outline.ts / exportHtml.ts / sanitize.ts |
| TD-05 | sync 流程不完整 | 无 fetch/pull 前检查，push rejected 场景无处理 | P0：补齐完整 sync 流程 |
| TD-06 | 无 HTML sanitize | XSS 风险：渲染的 HTML 直接 dangerouslySetInnerHTML | P1：引入 DOMPurify |
| TD-07 | 无单元测试 | 所有模块未测试，回归全靠手动 | P1：至少覆盖 FileService、GitService、markdown-renderer 核心逻辑 |
| TD-08 | 无集成测试 | IPC 通信、Electron 窗口、文件操作链路未自动化验证 | P2：引入 Playwright E2E 测试 |
| TD-09 | IPC 错误处理不完整 | 部分 handler 未捕获特定错误码，renderer 侧错误展示不统一 | P1：标准化 AppError code 并统一错误 Toast |
| TD-10 | 样式硬编码在组件 style prop 中 | 大量 inline style 无法复用、难以统一调整 | P2：抽离为 CSS modules 或 styled-components |
| TD-11 | 未使用 theme token (packages/theme) | 组件直接使用 CSS 变量而非 token 对象 | 低优先级：桌面端 CSS 变量模式可接受，移动端需 token 对象 |
| TD-12 | GitService 使用 execSync (同步阻塞) | 大型仓库 sync 会阻塞主进程 | P2：改为 exec (异步) 或 worker_threads |
| TD-13 | menu 下拉框无 click-outside 关闭 | 鼠标事件在特定环境下可能卡住菜单 | P2：添加 click-outside 和 Escape 键关闭 |
| TD-14 | 预览模式不渲染 Mermaid（仅在 preview-test.html 中测试通过） | MarkdownPreview 组件中对 Mermaid 的异步渲染依赖 setTimeout(100ms) | P2：使用 MutationObserver 或 requestAnimationFrame 确保渲染时机 |
| TD-15 | FileService 操作均为同步 fs API | 大文件读取可能阻塞主进程渲染 | P2：改用 fs.promises |

---

## 7. 已运行的命令与结果

| 命令 | 是否成功 | 说明 |
|------|---------|------|
| `npm install` | ✅ 成功 | 安装所有 workspace 依赖 |
| `npm run typecheck` | ✅ 成功 | `tsc --noEmit` 零错误通过（经多轮修复后） |
| `npm run desktop:dev` | ✅ 成功 | 构建 main/preload → Vite → Electron 窗口启动 |
| `npx vite` (dev server only) | ✅ 成功 | Vite 开发服务器在 localhost:5173 正常运行 |
| `npx tsc --noEmit --project tsconfig.json` | ✅ 成功 | 多轮类型检查，最终零错误 |
| `npm run lint` | ❌ 未运行 | eslint 未安装配置，此命令会失败 |
| `npm run desktop:build` | ❌ 未运行 | 生产构建未测试 |
| `npm test` | ❌ 未运行 | 无测试脚本 |

---

## 8. 当前可启动方式

### 8.1 开发模式启动

```bash
# 在项目根目录
npm install
npm run desktop:dev
```

这会依次执行：
1. esbuild 构建 `apps/desktop/src/main/` → `dist/main/index.js`
2. esbuild 构建 `apps/desktop/src/preload/` → `dist/preload/index.js`
3. 启动 Vite dev server（端口 5173）
4. 启动 Electron，加载 `http://localhost:5173`

### 8.2 仅启动前端（不启动 Electron）

```bash
cd apps/desktop
npx vite --host
```

浏览器访问 `http://localhost:5173` 查看主界面，或 `http://localhost:5173/preview-test.html` 查看 Markdown 渲染测试。

**注意**：浏览器模式下所有 IPC 调用（打开文件、保存文件、Git 操作、系统对话框）均不可用，因为 `window.docApi` 仅存在于 Electron 环境。

### 8.3 环境要求

- Node.js 18+
- npm 9+
- Git（命令行可用，`git --version` 可执行）
- Windows 10+ / macOS / Linux
- 无需额外环境变量
- 无需预先配置同步文件夹（可在应用内配置）

### 8.4 测试数据

- 独立的 Markdown 渲染测试页面：`apps/desktop/src/renderer/preview-test.html`
- 该页面包含：标题、粗体/斜体、KaTeX 公式、Mermaid 图、代码块、任务列表、引用块、表格、链接
- 不依赖 Electron，可直接在浏览器中访问

---

## 9. 后续推荐开发顺序

按当前代码状态排序：

### 第 1 步：修复阻塞问题（P0）

1. **补齐完整 sync 流程**：`GitService.sync()` 必须先 fetch → pull → 检测冲突 → 再 add → commit → push
2. **同步前 dirty 检查**：`syncNow()` 中检查 activeDocument.isDirty，弹出 UnsavedChangesDialog
3. **启动时自动 pull**：在 main process 初始化后，若配置了同步且本地无修改，执行 pull

### 第 2 步：补齐 MVP 核心（P1）

4. **Token 安全存储**：引入 electron-safe-storage 或使用系统 keychain
5. **SQLite 集成**：引入 better-sqlite3，实现 DatabaseService + SettingsService
6. **HTML sanitize**：引入 DOMPurify 用于预览和导出
7. **AddToSyncFolderDialog**：未同步文件右键菜单和复制到同步文件夹的完整流程
8. **文件树同步状态点**：每个 FileTreeNode 显示 syncStatus 对应颜色圆点
9. **回收站**：moveToTrash 实现 + `.doc-trash/` 目录 + TrashEntry UI

### 第 3 步：增强功能（P2）

10. **Monaco DiffEditor**：版本历史 diff 对比
11. **冲突处理对话框**：完整的冲突解决流程
12. **PDF/长图导出**：Electron printToPDF / capturePage 集成
13. **Milkdown 混合编辑器**：替代 CodeMirror 实现 Typora-like 体验
14. **编辑器查找/替换**：启用 CodeMirror search 扩展

### 第 4 步：工程完善

15. **单元测试**：至少覆盖 FileService、GitService、markdown-renderer
16. **E2E 测试**：Playwright 覆盖核心用户流程
17. **代码拆分**：markdown-renderer.ts 拆分为多文件；抽离 service 层

### 第 5 步：移动端（P3）

18. **Android 项目初始化**：React Native + TypeScript
19. **isomorphic-git 集成**：MobileGitService
20. **Markdown WebView 预览**：MobileFileService + MarkdownPreviewWebView

---

## 10. 给后续 Agent 的注意事项

### 10.1 设计边界（必须遵守）

- **不要实现 Obsidian 式功能**：无双链、无图谱、无插件市场、无白板、无数据库视图
- **不要实现 MCP/AI**：MVP 不含 MCP server、AI 摘要、AI 改写
- **不要加入账号系统**：无云账号、无登录注册
- **保存和同步必须分离**：保存 = 写入本地原文件；同步 = Git pull/commit/push
- **不自动保存**：仅 Ctrl+S 或菜单手动保存
- **普通文件必须原路径编辑**：打开的文件直接编辑原路径，不迁移
- **加入同步默认复制**：不移动原文件
- **第一版只支持一个同步文件夹**：一个同步文件夹 = 一个 Git 仓库 = 一个远端
- **界面保持极简**：不做右侧复杂面板、不堆叠工具栏、紫色仅用于局部强调
- **移动端第一版只做 Android**：iOS 不在 MVP 范围

### 10.2 架构约束

- Main process 禁止直接访问 renderer；renderer 禁止直接访问 Node API
- 所有高权限操作通过 IPC 调用，channel 使用 `domain:action` 格式
- IPC handler 必须返回 `{ ok: true, data }` 或 `{ ok: false, error }` 统一格式
- Renderer 通过 `desktopApi.*` 调用 IPC，不直接使用 `window.docApi.invoke`
- 状态管理使用 Zustand，store 之间通过 getState() 互相访问
- 日志不记录 token、用户文档内容、远端认证 header

### 10.3 已知陷阱

- `window.docApi` 仅在 Electron 环境存在，浏览器调试时所有 IPC 调用会失败
- Mermaid 渲染依赖浏览器 DOM，导出 HTML 需要额外处理（在 HTML 中嵌入 mermaid JS 并自动执行）
- `RenderRule` 类型从 `markdown-it/lib/renderer.mjs` 导入，注意 `.mjs` 后缀
- Markdown 渲染使用 `dangerouslySetInnerHTML`，上线前必须加 sanitize
- Git token 当前明文存 localStorage，正式发布前必须迁移到安全存储
- `packages/theme/src/tokens.ts` 定义了 lightTheme/darkTheme 但组件未引用，组件直接使用 CSS 变量

### 10.4 后续 Agent 启动检查清单

1. `npm install` — 确认所有依赖已安装
2. `npm run typecheck` — 确认零 TypeScript 错误（**修改代码后必须运行**）
3. `npm run desktop:dev` — 启动完整 Electron 开发环境
4. 打开一个本地 `.md` 文件 — 验证文件打开/编辑/保存链路
5. 配置同步文件夹 — 验证 Git status 检测
6. `http://localhost:5173/preview-test.html` — 验证渲染管线
7. 视觉复审交给 Codex，不要在此 Agent 中执行截图分析

---

*报告生成时间：2026-05-26*
*当前分支：无 git 仓库（项目根目录未初始化 git）*
