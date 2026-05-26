# Doc. MVP 项目设计书

## 0. 文档说明

本文档面向后续使用 Claude Code、DeepSeek 等文本模型进行工程实现。由于实现模型无法直接理解此前生成的软件界面图片，本文将把产品定位、技术架构、文件模型、同步策略、前端界面、移动端适配、版本历史、冲突处理和关键模块实现细节完整描述为文字。本文档的目标不是泛泛描述一个 Markdown 编辑器，而是明确 Doc. 第一版 MVP 的可执行设计边界。

Doc. 的第一版目标是实现一个以 Typora 式混合编辑体验为核心、支持 Git 同步和多端阅读/轻编辑的 Markdown 编辑器。它不是 Obsidian 替代品，不做双链、图谱、插件市场、白板、数据库视图，也不在第一版实现 MCP 或 AI 知识库能力。AI 相关能力暂不进入 MVP；后续可以通过本地文件或外部脚本与 AstrBot 等系统间接集成。

------

## 1. 产品定位与设计原则

### 1.1 产品定位

Doc. 是一款跨桌面端、Android 手机端、Android 平板端的 Markdown 编辑、预览与同步软件。它首先是一个纯 Markdown 编辑器，用户即使不配置同步，也可以像使用 Typora 一样打开任意 `.md` 文件进行编辑和预览。同步能力只作为对特定文件夹的增强：当用户将某个文件夹加入同步后，Doc. 使用 Git 对该文件夹进行版本控制和跨端同步。

第一版核心价值为：

1. 桌面端具备接近 Typora 的混合编辑体验；
2. 所有编辑直接作用于原文件，不强制迁移到工作区；
3. 支持一个同步文件夹与一个 Git 仓库绑定；
4. 移动端维护 App 内 Git 仓库副本，支持预览、搜索、轻编辑和同步；
5. 使用极简、低干扰、文本优先的界面风格，紫色作为统一强调色。

### 1.2 非目标范围

第一版明确不做以下内容：

- 不做双链笔记；
- 不做关系图谱；
- 不做白板；
- 不做插件市场；
- 不做数据库视图；
- 不做多人实时协同；
- 不做云账号系统；
- 不做 MCP server；
- 不做复杂图片管理、图床、图片拖拽上传；
- 不做复杂表格拖拽、合并单元格或类 Excel 编辑；
- 不做移动端完整 Typora 式混合编辑，手机端以预览和源码轻编辑为主。

### 1.3 设计原则

1. **文本优先**：界面必须围绕 Markdown 内容本身，而不是工具按钮。用户打开文档后，主要视觉焦点应是文章正文。
2. **低干扰**：除文件/大纲、同步状态、基本编辑菜单外，其他功能尽量隐藏在菜单或更多操作中。
3. **原文件编辑**：桌面端打开哪里就编辑哪里，不强迫用户把文件放入特定工作区。只有用户主动加入同步时，文件才被复制到同步文件夹。
4. **同步与保存分离**：保存只是写入本地原文件，同步才是 Git pull/commit/push。用户必须能清楚区分“已保存”和“已同步”。
5. **Git 细节隐藏**：用户界面不直接暴露 commit、push、pull、merge 等 Git 术语，而是使用“同步”“获取更新”“上传修改”“冲突处理”“版本历史”等普通语言。
6. **移动端克制**：手机端主要负责阅读、搜索、轻编辑和同步，不承担完整桌面编辑器职责。
7. **紫色强调色**：紫色不是单独用于某个按钮，而是贯穿 Markdown 标题标记、链接、选中文件、复选框、引用线、焦点边框、状态提示等界面细节。

------

## 2. 总体技术架构

### 2.1 三端架构概览

Doc. MVP 包括两个主要客户端：

1. 桌面端：Electron + React + TypeScript；
2. Android 手机/平板端：React Native + TypeScript。

桌面端和移动端共享一部分 TypeScript 业务模型，包括文件元数据结构、同步状态枚举、版本历史结构、主题 token、Markdown 渲染配置的一部分。

总体架构如下：

```text
Doc.
├── desktop/                 # Electron 桌面端
│   ├── main/                # Electron main process
│   ├── renderer/            # React 前端界面
│   ├── services/            # 文件、Git、导出、本地数据库服务
│   └── editor/              # Markdown 编辑器封装
├── mobile/                  # React Native Android 端
│   ├── screens/             # 页面
│   ├── components/          # 通用组件
│   ├── services/            # 文件、Git、同步、本地数据库服务
│   └── webview/             # Markdown 预览 WebView 资源
├── packages/
│   ├── core/                # 共享类型、状态机、工具函数
│   ├── markdown/            # Markdown 渲染配置
│   ├── sync/                # 同步状态与版本结构
│   └── theme/               # 主题 token
└── docs/                    # 项目文档
```

### 2.2 桌面端技术栈

桌面端采用：

- Electron：桌面壳、窗口管理、文件系统能力、PDF/长图导出；
- React：界面层；
- TypeScript：类型安全；
- Milkdown 或 ProseMirror 系编辑器：实现 Typora-like 混合编辑体验；
- CodeMirror 6：源码编辑模式；
- Monaco DiffEditor：版本历史与冲突差异对比；
- markdown-it 或 remark/rehype：Markdown 解析与 HTML 渲染；
- KaTeX：LaTeX 公式渲染；
- Mermaid：流程图渲染；
- Shiki 或 highlight.js：代码高亮；
- SQLite：本地索引、同步状态、最近文件、设置；
- bundled Git + system Git fallback：Git 同步底层；
- chokidar 或 Node fs watcher：文件变化监听。

### 2.3 移动端技术栈

移动端采用：

- React Native + TypeScript；
- react-native-webview：Markdown 预览与后续可能的源码编辑增强；
- isomorphic-git：移动端本地 Git；
- react-native-fs 或 expo-file-system：文件系统访问；
- SQLite：文件索引、同步状态、文件历史缓存；
- MMKV：设置、Git token、主题等轻量 KV 数据；
- diff-match-patch 或 jsdiff：移动端冲突/版本差异展示；
- React Navigation：页面导航。

第一版移动端只做 Android。iOS 可以后续考虑，但不进入 MVP。

### 2.4 本地数据分层

Doc. 的本地数据分为三层：

1. **原文件层**：用户实际 Markdown 文件，桌面端直接读写；
2. **同步文件夹层**：用户指定的一个文件夹，对应一个 Git 仓库；
3. **应用数据库层**：SQLite 存储文件索引、最近打开、同步状态、版本索引、UI 设置。

移动端没有原地文件概念，只在 App 沙盒内维护一个 Git 仓库副本。

------

## 3. 文件系统与同步模型

### 3.1 桌面端文件模型

桌面端必须支持两种文件使用模式：

#### 3.1.1 普通编辑模式

用户可以通过“打开文件”打开任意 `.md` 文件。该文件不一定处于同步文件夹中。此时：

- 所有编辑直接写入原文件；
- 文件不会自动加入 Git；
- 左侧文件区顶部以灰色显示该文档；
- 同步按钮为灰色或提示“未加入同步”；
- 用户仍可正常编辑、预览、导出。

#### 3.1.2 同步管理模式

用户可以配置一个“同步文件夹”。该文件夹作为一个 Git 仓库被管理。此时：

- 左侧文件树显示该同步文件夹内的文件结构；
- 文件夹内 Markdown 文件可被正常编辑；
- 同步按钮根据 Git 状态显示不同颜色；
- 版本历史基于 Git commit 生成；
- 删除文件进入 Doc. 回收站目录。

### 3.2 未同步文件加入同步

当用户编辑一个不在同步文件夹中的文档时，左侧文件面板顶部显示“未同步文档”区域。未同步文档显示为灰色卡片，例如：

```text
未同步文档
└── 测试笔记.md    未同步
```

用户可以对该文件执行“加入同步”。默认行为为：

1. 弹出“加入同步文件夹”对话框；
2. 显示当前同步文件夹目录树；
3. 用户选择目标子目录；
4. Doc. 将原文件复制到目标目录；
5. 原文件不被删除；
6. 复制后的文件进入同步文件树；
7. 当前编辑器可以切换到复制后的同步文件，或询问用户是否切换。

默认是复制而不是移动，避免破坏用户原文件位置。高级选项后续可支持“移动到同步文件夹”。

### 3.3 同步文件夹规则

MVP 仅支持一个同步文件夹：

```text
一个同步文件夹 = 一个 Git 仓库 = 一个远端仓库
```

第一版不支持多个同步文件夹，也不支持多个 Git 仓库。后续可以扩展为多仓库管理。

同步文件夹内允许用户创建不同目录进行归纳整理，例如：

```text
DocNotes/
├── 项目/
│   ├── 01-需求分析.md
│   ├── 02-总体设计.md
│   └── 03-详细设计.md
├── 学习笔记/
│   └── 计算机网络.md
├── 工作/
│   └── 周报.md
└── 资料库/
    └── RFC7230.md
```

Git 同步时同步整个文件夹结构。

### 3.4 文件显示规则

左侧文件树默认显示：

- `.md`；
- `.markdown`；
- 文件夹；
- 图片附件目录；
- `.txt` 可选显示。

默认隐藏：

- `.git`；
- `.doc` 或 Doc. 内部目录；
- 系统隐藏文件；
- 临时文件；
- 超过限制的大型二进制文件。

对非 Markdown 文件的处理：

- 图片：可作为附件显示，可预览，但不作为核心功能；
- PDF：可显示在文件树中，但使用系统默认方式打开；
- docx、zip 等：可显示但不编辑；
- 不支持文件应以低强调样式展示。

### 3.5 删除策略

删除文件不应立即永久删除。规则如下：

1. 用户点击删除文件；
2. 文件移动到同步文件夹下的 `.doc-trash/` 或系统回收站映射目录；
3. 左侧显示“回收站”；
4. 回收站内文件可恢复；
5. 彻底删除需要二次确认；
6. 删除操作在下一次同步时作为 Git 变更提交。

建议内部路径：

```text
DocNotes/.doc-trash/2026-05-26/原文件名.md
```

文件恢复时尽量恢复到原路径。如果原路径已被占用，则追加后缀。

------

## 4. Git 同步设计

### 4.1 桌面端 Git 方案

桌面端优先使用 bundled Git。所谓 bundled Git，是指 Doc. 安装包内置一份 Git 可执行程序，程序内部调用它执行 Git 命令，用户不需要自己安装 Git。若 bundled Git 不可用，则 fallback 到系统 Git。

Git 执行优先级：

```text
1. Doc. 内置 bundled Git
2. 系统 PATH 中的 git
3. 提示用户 Git 不可用
```

桌面端不建议使用 isomorphic-git 作为主同步方案，因为原生 Git 在桌面端性能和兼容性更好。

### 4.2 移动端 Git 方案

移动端不依赖服务器，不使用后端中转。移动端在 App 私有目录内维护一个 Git 仓库副本，并使用 isomorphic-git 进行 clone、pull、commit、push、log 等操作。

移动端仓库目录示例：

```text
AppData/
└── repositories/
    └── default/
        ├── .git/
        ├── 项目/
        ├── 学习笔记/
        └── 资料库/
```

移动端第一版只支持 HTTPS token，不支持 SSH。

### 4.3 Git 配置项

由于第一版不做账号系统，需要在设置中配置：

```ts
interface GitConfig {
  remoteUrl: string;
  username: string;
  email: string;
  token: string;
  deviceName: string;
  defaultBranch: string; // 默认 main 或 master
}
```

设备名称用于版本历史显示与 commit message，例如：

```text
Windows 电脑
Android 手机
Android 平板
```

### 4.4 同步状态枚举

```ts
type SyncStatus =
  | 'not_configured'   // 未配置同步
  | 'unsynced_file'    // 当前文件未加入同步
  | 'synced'           // 已同步
  | 'local_modified'   // 本地有修改未上传
  | 'remote_available' // 远端有更新
  | 'syncing'          // 正在同步
  | 'conflict'         // 存在冲突
  | 'error';           // 同步失败
```

### 4.5 右下角同步按钮状态

桌面端右下角显示一个小型圆角状态按钮。它是同步状态入口，不应过大，不应抢占编辑视线。

颜色规则：

- 紫色或紫色描边：已同步；
- 黄色：本地有修改未上传；
- 蓝色：正在同步；
- 红色：冲突或同步失败；
- 灰色：未配置同步或当前文件未加入同步。

按钮文案：

```text
已同步
未同步
有修改
同步中
有冲突
同步失败
```

点击行为：

- 已同步：可手动检查更新；
- 有修改：执行完整同步；
- 同步中：显示同步进度，不允许重复点击；
- 有冲突：打开冲突处理界面；
- 未同步：引导加入同步文件夹；
- 未配置：打开同步设置。

### 4.6 启动自动拉取策略

启动应用时：

1. 检查是否已配置同步文件夹和 Git 远端；
2. 检查本地是否存在未提交修改；
3. 若本地无修改，则自动执行 pull；
4. 若本地有修改，则不自动 pull，右下角状态标为黄色；
5. 用户点击同步时再处理 pull、冲突、commit、push。

这样可以避免启动时自动拉取造成覆盖或冲突。

### 4.7 手动同步流程

用户点击右下角“同步”按钮时，执行完整同步流程：

```text
1. 检查当前文件是否有未保存修改
2. 如有未保存修改，弹窗提示保存 / 不保存 / 取消
3. 保存后检查 Git 工作区状态
4. fetch 远端
5. 判断远端是否有新提交
6. pull 或 merge 远端更新
7. 若发生冲突，进入冲突处理
8. 若无冲突，检查本地修改
9. add 变更文件
10. 自动生成 commit message
11. push 到远端
12. 更新同步状态为已同步
```

### 4.8 Commit message 自动生成

内部 Git commit message 建议使用英文，保证跨平台和 Git 工具兼容：

```text
Doc: sync from Windows PC at 2026-05-26 19:55
Doc: sync from Android Phone at 2026-05-26 19:55
Doc: sync from Android Tablet at 2026-05-26 19:55
```

UI 展示时转换为：

```text
Windows 电脑 · 今天 19:55
Android 手机 · 昨天 22:10
```

### 4.9 性能限制与提示

移动端使用 JS Git，需要做规模限制提示：

- Markdown 单文件建议不超过 2MB；
- 附件建议不超过 10MB；
- 仓库超过 200MB 提示移动端可能变慢；
- 文件数超过 3000 提示同步扫描可能变慢；
- 不支持 submodule；
- 不支持 SSH；
- 不支持复杂 Git 操作暴露给用户。

------

## 5. 保存、关闭与编辑状态

### 5.1 保存策略

第一版不做自动保存。保存行为如下：

- `Ctrl + S`：保存当前文档到原文件；
- 菜单“保存”：保存当前文档到原文件；
- 关闭文件或退出软件前，如有未保存修改，弹窗提示；
- 点击同步前，如有未保存修改，弹窗提示。

保存与同步分离：

```text
保存 = 写入本地原文件
同步 = Git pull/commit/push
```

### 5.2 未保存状态检测

每个打开文档维护 dirty 状态：

```ts
interface OpenDocumentState {
  filePath: string;
  content: string;
  savedContentHash: string;
  currentContentHash: string;
  isDirty: boolean;
  isInSyncFolder: boolean;
}
```

当 `currentContentHash !== savedContentHash` 时，视为未保存。

### 5.3 关闭提示弹窗

关闭文档或退出应用时，如果有未保存修改：

弹窗标题：

```text
是否保存对此文档的修改？
```

正文：

```text
如果不保存，最近的修改将会丢失。
```

按钮：

```text
保存
不保存
取消
```

------

## 6. Markdown 编辑与渲染能力

### 6.1 编辑模式

桌面端支持三种模式：

1. 混合编辑模式：默认模式，类似 Typora；
2. 源码模式：完整显示 Markdown 源码；
3. 预览模式：只读阅读模式。

手机端第一版支持：

1. 预览模式；
2. 源码轻编辑模式。

平板端第一版可在手机能力基础上优化布局，后续再引入更完整编辑器。

### 6.2 混合编辑体验定义

混合编辑不是简单的左右分屏，而是在同一个编辑页面中：

- 普通文本显示为排版后的效果；
- 标题显示为大字号标题，但可编辑；
- 加粗、斜体、链接等尽量以内联排版显示；
- 光标进入某些元素时，可局部显示 Markdown 标记；
- 代码块、公式、Mermaid 可使用块级源码编辑；
- 复杂语法不要求完全所见即所得，允许点击进入源码。

第一版不追求 100% 复刻 Typora，只要求常用 Markdown 写作体验接近。

### 6.3 支持语法

第一版必须支持：

- 标题；
- 段落；
- 加粗；
- 斜体；
- 删除线；
- 无序列表；
- 有序列表；
- 任务列表；
- 引用；
- 行内代码；
- 代码块；
- 表格预览；
- 链接；
- 图片显示；
- LaTeX 公式；
- Mermaid 图；
- 分割线；
- 目录提取；
- 代码高亮。

### 6.4 表格和图片边界

第一版不做表格拖拽，不做图片拖拽上传。规则为：

- 表格支持 Markdown 源码编辑和渲染预览；
- 图片支持 Markdown 图片语法显示；
- 图片路径支持相对路径；
- 粘贴图片文件、图床上传、拖拽插入可后续开发。

### 6.5 Markdown 渲染管线

建议统一渲染管线：

```text
Markdown 原文
→ markdown-it / remark parse
→ GFM 插件
→ math 插件
→ Mermaid 预处理
→ code highlight
→ HTML
→ 桌面预览 / 移动 WebView / 导出 HTML / 导出 PDF / 导出长图
```

渲染时必须保证：

- Mermaid 渲染完成后再导出；
- KaTeX 渲染完成后再导出；
- 代码高亮完成后再导出；
- 导出 PDF/长图时使用专门的导出主题，不受编辑器滚动状态影响。

------

## 7. 版本历史与冲突处理

### 7.1 版本历史来源

第一版版本历史只使用 Git 历史，不做本地快照历史。

文件级历史显示逻辑：

```text
读取 git log -- 当前文件路径
→ 生成版本列表
→ 用户点击版本
→ 读取该 commit 下文件内容
→ 与当前版本进行 diff
```

版本历史结构：

```ts
interface FileVersion {
  commitHash: string;
  filePath: string;
  message: string;
  authorName: string;
  authorEmail: string;
  deviceName?: string;
  createdAt: string;
  changeType: 'created' | 'modified' | 'deleted' | 'renamed';
}
```

UI 显示时隐藏复杂 hash，只显示：

```text
Windows 电脑 · 今天 19:55
Android 手机 · 昨天 22:10
```

### 7.2 桌面端 diff

桌面端使用 Monaco DiffEditor 实现 VS Code 风格差异面板。功能包括：

- 左右分栏对比；
- 行级红绿差异；
- 词级差异高亮；
- 显示历史版本和当前版本；
- 支持恢复历史版本；
- 支持复制历史版本内容。

### 7.3 移动端 diff

手机端不做左右分栏，使用单栏 diff 或冲突卡片：

```text
变更段落 1
[历史版本]
...
[当前版本]
...
```

平板端可支持左右分栏。

### 7.4 冲突处理

冲突处理支持：

1. 接受本地版本；
2. 接受远端版本；
3. 逐段接受。

桌面端逐段接受可以基于 diff hunks 实现：

```ts
interface ConflictHunk {
  id: string;
  baseText?: string;
  localText: string;
  remoteText: string;
  selected: 'local' | 'remote' | 'manual' | null;
}
```

冲突界面：

- 左侧：本地版本；
- 右侧：远端版本；
- 中间/顶部：冲突状态；
- 每个冲突块提供“接受本地”“接受远端”；
- 全局提供“全部接受本地”“全部接受远端”“保存合并结果”。

手机端使用卡片式：

```text
冲突段落
本地版本
[接受本地]
远端版本
[接受远端]
```

第一版允许用户逐段选择，不要求复杂手工编辑每一段；手工编辑可以通过进入源码编辑完成。

------

## 8. 导出功能

### 8.1 导出 HTML

导出 HTML 支持：

- 生成完整 HTML 文件；
- 可内联 CSS；
- 可选择浅色/深色/打印主题；
- 公式、Mermaid、代码高亮必须正常显示。

### 8.2 导出 PDF

桌面端使用 Electron Chromium 打印能力：

```text
Markdown → 渲染 HTML → 等待公式/图表完成 → printToPDF → 保存 PDF
```

### 8.3 导出长图

长图导出流程：

```text
Markdown → 渲染到隐藏窗口 → 获取完整内容高度 → capturePage → 输出 PNG
```

长图默认 PNG，可后续支持 JPEG。

导出主题建议默认为浅色打印主题，即使用户当前使用深色模式，也可以选择“按当前主题导出”。

------

## 9. 桌面端界面设计

### 9.1 总体风格

桌面端应参考 Typora 的专注写作体验，同时吸收现代 ChatGPT/Codex 风格的极简、柔和、低干扰视觉语言。界面应尽量简单，避免过多按钮、工具栏和右侧功能面板。

核心视觉关键词：

```text
白色 / 浅灰背景
大面积留白
细边框
轻阴影
圆角卡片
黑色正文
浅灰辅助文字
柔和紫色强调色
少量图标
按钮隐藏在菜单中
```

### 9.2 桌面端主界面布局

桌面端主界面结构：

```text
┌───────────────────────────────────────────────┐
│ 顶部菜单栏：Doc.  文件 编辑 视图 插入 帮助      │
├───────────────┬───────────────────────────────┤
│ 左侧文件/大纲  │          Markdown 编辑区        │
│ 面板           │                               │
│               │                               │
├───────────────┴───────────────────────────────┤
│ 底部状态栏：路径 / 保存状态 / 字数 / 同步状态   │
└───────────────────────────────────────────────┘
```

### 9.3 顶部栏

顶部栏保持极简。显示：

- 左上角：紫色小文档图标 + “Doc.”；
- 菜单项：文件、编辑、视图、插入、帮助；
- 右上角：窗口控制按钮；
- 不在顶部放大量工具按钮。

菜单项内包含：

- 文件：新建、打开、保存、另存为、导出、关闭；
- 编辑：撤销、重做、查找、替换；
- 视图：文件面板、大纲面板、源码模式、预览模式、深色模式；
- 插入：代码块、公式、表格、Mermaid；
- 帮助：关于、快捷键。

### 9.4 左侧面板

左侧面板宽度建议 280px 左右，可折叠。面板顶部使用分段控件：

```text
[ 文件 ] [ 大纲 ]
```

活动 tab 使用紫色文字或紫色下划线，非活动为灰色。

#### 9.4.1 文件 tab

文件 tab 结构：

```text
未同步文档
└── 测试笔记.md    未同步

我的文档
└── 项目
    └── 网络课程设计
        ├── 01-需求分析.md
        ├── 02-总体设计.md
        ├── 03-详细设计.md
        ├── 04-测试计划.md
        └── 05-部署方案.md

学习笔记
工作
资料库

回收站
```

未同步文档卡片：

- 背景浅灰；
- 文件名黑色；
- “未同步”小字灰色；
- 可显示云朵图标；
- 点击后打开原文件。

选中文件：

- 背景浅紫；
- 文件名紫色或黑色；
- 右侧可显示小圆点或同步状态；
- 不使用浓重颜色。

同步状态小图标：

- 已同步：小紫色或绿色勾；
- 有修改：小黄点；
- 冲突：红点；
- 未同步：灰点。

#### 9.4.2 大纲 tab

大纲 tab 从当前文档标题提取。显示：

```text
03-详细设计
├── 1. 系统目标
├── 2. 主要功能
├── 3. 设计原则
├── 4. 架构概览
└── 5. 关键公式
```

当前滚动位置对应标题使用紫色强调。

### 9.5 主编辑区

主编辑区是最重要的区域。要求：

- 居中显示文档内容；
- 阅读宽度建议 760px—900px；
- 背景白色或非常浅灰；
- 无明显边框；
- 不显示复杂工具栏；
- 标题、列表、引用、代码块、公式排版清晰。

Markdown 视觉规则：

- 一级标题：大字号、粗体；
- Markdown `#` 标记可用紫色显示；
- 二级/三级标题前的 `##`、`###` 使用紫色；
- 链接为紫色；
- 选中复选框为紫色；
- 引用块左侧竖线为紫色，背景为极浅紫；
- 代码块使用浅灰或浅紫灰背景；
- 代码块右上角放一个极小复制按钮；
- 表格使用细灰线，不要重边框。

### 9.6 底部状态栏

底部状态栏应非常低调。左侧显示当前路径：

```text
我的文档 > 项目 > 网络课程设计 > 03-详细设计.md
```

右侧显示：

```text
已保存    1,253 词    [同步状态按钮]
```

同步状态按钮为圆角 pill，紫色描边或浅紫背景。例如：

```text
☁ 已同步 ˅
```

按钮不应使用过强颜色填充。只在冲突/失败时使用明显警告色。

### 9.7 深色模式

深色模式要求：

- 背景接近 `#1E1E1E` 或更柔和的深灰；
- 正文为浅灰白；
- 面板为略浅深灰；
- 紫色强调色降低饱和度；
- 代码块背景比页面略浅；
- 避免纯黑纯白强对比。

------

## 10. 移动端界面设计

### 10.1 移动端总体风格

移动端应比桌面端更简洁。默认不显示文件树，不显示复杂侧边栏。主界面就是文档阅读/轻编辑页面，类似现代极简阅读 App 或 ChatGPT 移动端的简洁页面。

关键原则：

- 顶部只保留菜单按钮和少量操作；
- 底部使用悬浮工具栏；
- 滚动一段距离后进入沉浸全屏；
- 大部分设置和管理操作隐藏到“更多”；
- 紫色用于当前状态、Markdown 强调和操作焦点。

### 10.2 手机主界面布局

手机主界面结构：

```text
顶部状态栏
左上：圆形菜单按钮
右上：圆角操作胶囊（预览/阅读图标 + 更多）

主内容：Markdown 文档

底部：悬浮工具栏
[编辑] [大纲] [同步] [更多]
```

### 10.3 手机文档内容样式

手机文档内容应使用大字号和较宽行距：

- 标题字号大；
- 段落行距舒适；
- 列表间距足够；
- 引用块使用紫色竖线和浅紫背景；
- 代码块允许横向滚动；
- 表格在手机上允许横向滚动；
- 公式可横向滚动或缩放。

### 10.4 手机顶部控件

顶部左侧：圆形菜单按钮，图标为三横线，用于打开侧边抽屉。

顶部右侧：圆角胶囊按钮，包含：

- 阅读/预览图标；
- 更多菜单。

不要在顶部堆放搜索、同步、设置等多个按钮。

### 10.5 手机底部悬浮工具栏

底部工具栏为圆角悬浮 pill，带轻阴影。包含四个入口：

```text
编辑
大纲
同步
更多
```

活动项使用紫色，非活动项使用灰色。

滚动行为：

- 向下滚动超过一定距离，底部工具栏自动隐藏；
- 向上滚动或轻触屏幕，工具栏重新出现；
- 进入编辑模式时工具栏可以简化为保存、预览、更多。

### 10.6 手机侧边抽屉

点击菜单按钮后打开侧边抽屉。抽屉内容：

```text
Doc.

文件
大纲
搜索
同步

最近打开
...

同步文件夹
项目
学习笔记
资料库

设置
```

侧边抽屉不默认显示，避免主界面复杂。

### 10.7 移动端更多菜单

“更多”包含：

- 保存；
- 版本历史；
- 导出；
- 同步设置；
- 外观设置；
- 关于。

### 10.8 平板界面

平板界面介于桌面与手机之间：

- 左侧可常驻窄文件面板；
- 中间为主文档；
- 顶部保留极少按钮；
- 不显示右侧复杂工具栏；
- 底部右侧显示同步状态 pill。

平板左侧面板宽度约 280px，主文档区域占据大部分屏幕。平板可支持左右分栏 diff。

------

## 11. 本地数据库设计

### 11.1 settings 表

```sql
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

存储主题、同步文件夹路径、远端 URL、设备名等。

### 11.2 recent_files 表

```sql
CREATE TABLE recent_files (
  id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  last_opened_at TEXT NOT NULL,
  is_in_sync_folder INTEGER NOT NULL
);
```

### 11.3 file_index 表

```sql
CREATE TABLE file_index (
  id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL,
  relative_path TEXT,
  file_name TEXT NOT NULL,
  extension TEXT NOT NULL,
  size INTEGER NOT NULL,
  mtime TEXT NOT NULL,
  content_hash TEXT,
  is_in_sync_folder INTEGER NOT NULL,
  sync_status TEXT NOT NULL
);
```

### 11.4 sync_state 表

```sql
CREATE TABLE sync_state (
  id TEXT PRIMARY KEY,
  repo_path TEXT NOT NULL,
  remote_url TEXT,
  branch TEXT,
  last_sync_at TEXT,
  last_commit_hash TEXT,
  status TEXT NOT NULL,
  error_message TEXT
);
```

### 11.5 file_versions_cache 表

```sql
CREATE TABLE file_versions_cache (
  id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL,
  commit_hash TEXT NOT NULL,
  message TEXT,
  author_name TEXT,
  author_email TEXT,
  created_at TEXT NOT NULL,
  change_type TEXT
);
```

------

## 12. 模块划分与实现细节

### 12.1 桌面端模块

#### 12.1.1 FileService

职责：

- 打开文件；
- 保存文件；
- 另存为；
- 检测文件是否在同步文件夹内；
- 复制未同步文件到同步文件夹；
- 删除到回收站；
- 监听文件变化。

关键接口：

```ts
interface FileService {
  openFile(path: string): Promise<OpenedFile>;
  saveFile(path: string, content: string): Promise<void>;
  copyToSyncFolder(sourcePath: string, targetDir: string): Promise<string>;
  moveToTrash(path: string): Promise<void>;
  listSyncFolder(): Promise<FileTreeNode[]>;
  watchSyncFolder(callback: FileChangeCallback): void;
}
```

#### 12.1.2 GitService

职责：

- 初始化仓库；
- clone；
- pull；
- commit；
- push；
- 获取状态；
- 获取文件历史；
- 读取历史版本内容；
- 处理冲突。

接口：

```ts
interface GitService {
  initRepo(path: string): Promise<void>;
  clone(remoteUrl: string, localPath: string): Promise<void>;
  getStatus(repoPath: string): Promise<GitRepoStatus>;
  pull(repoPath: string): Promise<PullResult>;
  commitAll(repoPath: string, message: string): Promise<string>;
  push(repoPath: string): Promise<void>;
  sync(repoPath: string): Promise<SyncResult>;
  getFileHistory(repoPath: string, filePath: string): Promise<FileVersion[]>;
  readFileAtCommit(repoPath: string, filePath: string, commit: string): Promise<string>;
}
```

#### 12.1.3 EditorService

职责：

- 管理当前文档状态；
- 在混合编辑模式与源码模式之间切换；
- dirty 状态检测；
- 保存触发；
- 提取大纲；
- 与 Markdown 渲染器通信。

#### 12.1.4 ExportService

职责：

- 导出 HTML；
- 导出 PDF；
- 导出长图；
- 等待 Mermaid/KaTeX 渲染完成。

#### 12.1.5 ThemeService

职责：

- 浅色/深色模式；
- 紫色主题 token；
- 用户字体、字号、行高设置；
- 导出主题。

### 12.2 移动端模块

#### 12.2.1 MobileGitService

基于 isomorphic-git，实现：

```ts
interface MobileGitService {
  cloneRepo(config: GitConfig): Promise<void>;
  getStatus(): Promise<GitRepoStatus>;
  pull(): Promise<PullResult>;
  commitAll(message: string): Promise<string>;
  push(): Promise<void>;
  sync(): Promise<SyncResult>;
  getFileHistory(filePath: string): Promise<FileVersion[]>;
  readFileAtCommit(filePath: string, commit: string): Promise<string>;
}
```

#### 12.2.2 MobileFileService

职责：

- 读取 App 内仓库文件；
- 保存轻编辑内容；
- 列出目录树；
- 搜索文件名；
- 全文搜索后续可做。

#### 12.2.3 MarkdownPreviewWebView

职责：

- 接收 Markdown 文本；
- 使用统一渲染样式展示；
- 支持标题跳转；
- 支持代码块复制；
- 支持 Mermaid/KaTeX；
- 支持深色/浅色主题。

------

## 13. 开发优先级

### 13.1 第一阶段：桌面端本地编辑器

目标：把 Doc. 做成可用的本地 Markdown 编辑器。

任务：

1. Electron 项目初始化；
2. React 主界面；
3. 文件打开/保存；
4. 左侧文件/大纲面板；
5. Markdown 混合编辑基础；
6. 源码模式；
7. Markdown 渲染；
8. 深色/浅色主题；
9. 关闭未保存提示。

### 13.2 第二阶段：桌面端同步与版本

任务：

1. 同步文件夹配置；
2. bundled Git 调用；
3. Git 状态检测；
4. 右下角同步按钮；
5. 手动同步；
6. 版本历史；
7. Monaco DiffEditor；
8. 冲突处理；
9. 回收站。

### 13.3 第三阶段：导出能力

任务：

1. HTML 导出；
2. PDF 导出；
3. 长图导出；
4. 导出主题；
5. Mermaid/KaTeX 导出稳定性。

### 13.4 第四阶段：Android 手机端

任务：

1. React Native 项目初始化；
2. App 内仓库目录；
3. isomorphic-git clone/pull/push；
4. 文件列表；
5. Markdown WebView 预览；
6. 源码轻编辑；
7. 悬浮底部工具栏；
8. 侧边抽屉；
9. 同步状态；
10. 版本历史基础。

### 13.5 第五阶段：Android 平板适配

任务：

1. 横屏布局；
2. 常驻左侧面板；
3. 更宽文档阅读区；
4. 平板 diff 分栏；
5. 外接键盘快捷键。

------

## 14. 关键快捷键

桌面端快捷键：

```text
Ctrl + O       打开文件
Ctrl + S       保存
Ctrl + Shift + S  另存为
Ctrl + P       快速打开文件
Ctrl + F       当前文档搜索
Ctrl + Shift + F  全局搜索
Ctrl + /       切换源码模式
Ctrl + B       加粗
Ctrl + I       斜体
Ctrl + Shift + V  切换预览模式
Ctrl + Shift + U  同步
```

------

## 15. 风格 Token 建议

### 15.1 浅色主题

```ts
const lightTheme = {
  bg: '#FAFAFA',
  surface: '#FFFFFF',
  surfaceMuted: '#F5F5F7',
  border: '#E5E5EA',
  textPrimary: '#1F1F23',
  textSecondary: '#6B6B76',
  textMuted: '#9A9AA3',
  accent: '#8B5CF6',
  accentSoft: '#F1EAFF',
  accentBorder: '#D8C7FF',
  danger: '#EF4444',
  warning: '#F59E0B',
  success: '#22C55E'
};
```

### 15.2 深色主题

```ts
const darkTheme = {
  bg: '#1E1E21',
  surface: '#26262A',
  surfaceMuted: '#2F2F35',
  border: '#3A3A42',
  textPrimary: '#F2F2F3',
  textSecondary: '#B8B8C0',
  textMuted: '#7D7D88',
  accent: '#A78BFA',
  accentSoft: '#332A4A',
  accentBorder: '#5B4A82',
  danger: '#F87171',
  warning: '#FBBF24',
  success: '#4ADE80'
};
```

------

## 16. MVP 验收标准

### 16.1 桌面端验收

必须满足：

1. 能打开任意 `.md` 文件；
2. 能保存到原文件；
3. 关闭未保存文件时有保存提示；
4. 能配置一个同步文件夹；
5. 左侧显示同步文件夹文件树；
6. 未同步文件灰色显示在顶部；
7. 加入同步时默认复制；
8. 能使用 bundled Git 或系统 Git 同步；
9. 右下角同步状态正确；
10. 能查看 Git 版本历史；
11. 能显示 diff；
12. 能处理冲突，至少支持接受本地/远端；
13. 能导出 HTML/PDF/长图；
14. 支持浅色/深色模式；
15. 支持 LaTeX、Mermaid、代码高亮、表格预览。

### 16.2 移动端验收

必须满足：

1. 能配置远端 Git 地址和 token；
2. 能 clone 到 App 内仓库；
3. 能显示文件列表；
4. 能预览 Markdown；
5. 能源码轻编辑并保存；
6. 能手动同步；
7. 能显示同步状态；
8. 能显示大纲；
9. 能搜索文件；
10. 能适配手机与平板基础布局；
11. 支持浅色/深色模式。

------

## 17. 后续扩展方向

MVP 完成后可扩展：

1. 多同步文件夹 / 多仓库；
2. 移动端更完整混合编辑；
3. 全文搜索；
4. 本地快照历史；
5. 图片粘贴与附件管理；
6. Git LFS 或对象存储；
7. MCP server；
8. AstrBot 自动上传接口；
9. AI 摘要与改写，但需保持本地优先设计；
10. iOS 版本。

------

## 18. 最终总结

Doc. 第一版应严格控制边界。它的核心不是做一个庞大的知识管理系统，而是做一个舒服、克制、可靠的 Markdown 写作与同步工具。桌面端应优先追求 Typora-like 混合编辑体验和极简界面；移动端应优先追求舒适预览、轻编辑和稳定 Git 同步。同步系统必须隐藏 Git 复杂性，但底层保留 Git 的版本历史和跨端能力。界面风格应以白/黑/灰为主，紫色作为全局强调色，尽可能减少无关按钮，让用户始终感觉自己是在一张干净的纸上写作。