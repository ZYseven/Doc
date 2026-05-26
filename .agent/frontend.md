# Doc. MVP 前端界面组件树设计文档

## 0. 文档说明

本文档是《Doc. MVP 项目设计书》的前端细化补充，专门描述桌面端、Android 手机端、Android 平板端的页面结构、组件树、组件职责、组件状态、交互关系和样式约束。本文档面向 Claude Code、DeepSeek 等代码生成模型使用，因此不依赖图片说明，会将界面细节完整转写为文本。

Doc. 的前端设计核心是：**以 Markdown 编辑/阅读区域为绝对中心，界面越简洁越好，绝大多数辅助功能隐藏到菜单、抽屉、更多操作中**。紫色作为主强调色，用于 Markdown 标记、选中状态、复选框、链接、引用块、焦点态和轻量状态提示，不应大面积铺色。

------

## 1. 前端总体设计原则

### 1.1 视觉原则

Doc. 的界面风格应满足以下要求：

1. **极简**：默认界面只展示用户当前写作/阅读必须看到的信息。避免工具栏堆叠，避免右侧复杂功能面板。
2. **文本优先**：主编辑区永远是视觉中心。文件树、大纲、同步按钮都应服务于文档，而不是抢占注意力。
3. **低对比柔和界面**：背景以白色和浅灰为主，边框为极浅灰，阴影非常克制。
4. **紫色强调**：紫色是系统主色，用在局部强调，不做大面积强填充。
5. **圆角与留白**：文件卡片、代码块、引用块、底部工具栏、同步状态按钮都使用柔和圆角；页面保持足够留白。
6. **减少按钮**：桌面端顶部只保留菜单文字，不堆积图标。手机端顶部只保留菜单按钮和一个极简右侧操作胶囊。

### 1.2 交互原则

1. 保存与同步分离：保存写入本地文件，同步执行 Git 流程。
2. 未同步文件可以正常编辑，加入同步时默认复制到同步文件夹。
3. 桌面端默认显示左侧文件/大纲面板，但可以折叠。
4. 手机端默认不显示文件树，通过左上角菜单按钮打开抽屉。
5. 平板端默认显示左侧面板，接近桌面端，但仍比桌面端更触控友好。
6. 所有设置型、管理型功能统一收进“更多”或设置页。

### 1.3 主题变量

前端所有组件必须通过 theme token 取色，避免在组件内硬编码颜色。

```ts
export const lightTheme = {
  bg: '#FAFAFA',
  pageBg: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceMuted: '#F6F6F8',
  surfaceHover: '#F1F1F4',
  border: '#E8E8EE',
  borderStrong: '#D7D7E2',
  textPrimary: '#1F1F23',
  textSecondary: '#6F6F7A',
  textMuted: '#A0A0AA',
  accent: '#8B5CF6',
  accentHover: '#7C3AED',
  accentSoft: '#F2ECFF',
  accentSofter: '#F8F5FF',
  accentBorder: '#D8C7FF',
  success: '#22C55E',
  warning: '#F59E0B',
  danger: '#EF4444',
  info: '#3B82F6',
  shadowSoft: '0 8px 28px rgba(15, 15, 20, 0.06)',
  radiusSm: '8px',
  radiusMd: '12px',
  radiusLg: '18px',
  radiusPill: '999px'
};
```

深色主题必须保持同样的语义变量，不改变组件结构。

------

## 2. 前端工程目录建议

推荐使用 monorepo，桌面端和移动端共享 core、theme、markdown、sync 类型。

```text
packages/
├── core/
│   ├── types/
│   │   ├── file.ts
│   │   ├── git.ts
│   │   ├── document.ts
│   │   ├── sync.ts
│   │   └── ui.ts
│   ├── utils/
│   │   ├── path.ts
│   │   ├── hash.ts
│   │   └── date.ts
│   └── state-machines/
│       └── syncMachine.ts
│
├── theme/
│   ├── tokens.ts
│   ├── light.ts
│   ├── dark.ts
│   └── markdownTheme.ts
│
├── markdown/
│   ├── renderer.ts
│   ├── plugins.ts
│   ├── outline.ts
│   ├── sanitize.ts
│   └── exportHtml.ts
│
apps/
├── desktop/
│   ├── src/
│   │   ├── main/
│   │   └── renderer/
│   │       ├── app/
│   │       ├── components/
│   │       ├── features/
│   │       ├── layouts/
│   │       ├── pages/
│   │       ├── stores/
│   │       └── styles/
│
└── mobile/
    ├── src/
    │   ├── app/
    │   ├── components/
    │   ├── screens/
    │   ├── navigation/
    │   ├── stores/
    │   ├── services/
    │   └── styles/
```

------

## 3. 共享数据类型

### 3.1 文件树节点

```ts
export type FileNodeType = 'folder' | 'markdown' | 'image' | 'pdf' | 'text' | 'unknown';

export interface FileTreeNode {
  id: string;
  name: string;
  absolutePath: string;
  relativePath?: string;
  type: FileNodeType;
  children?: FileTreeNode[];
  expanded?: boolean;
  selected?: boolean;
  syncStatus?: SyncStatus;
  modifiedAt?: string;
  size?: number;
}
```

### 3.2 打开文档状态

```ts
export interface OpenDocumentState {
  id: string;
  filePath: string;
  fileName: string;
  content: string;
  savedContentHash: string;
  currentContentHash: string;
  isDirty: boolean;
  isInSyncFolder: boolean;
  syncStatus: SyncStatus;
  wordCount: number;
  updatedAt?: string;
}
```

### 3.3 大纲节点

```ts
export interface OutlineNode {
  id: string;
  level: 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  line: number;
  children?: OutlineNode[];
  active?: boolean;
}
```

### 3.4 同步状态

```ts
export type SyncStatus =
  | 'not_configured'
  | 'unsynced_file'
  | 'synced'
  | 'local_modified'
  | 'remote_available'
  | 'syncing'
  | 'conflict'
  | 'error';
```

### 3.5 UI 模式状态

```ts
export type EditorMode = 'hybrid' | 'source' | 'preview';
export type SidebarTab = 'files' | 'outline';
export type ThemeMode = 'light' | 'dark' | 'system';
```

------

## 4. 桌面端页面总组件树

桌面端主页面是 `DesktopAppShell`，包含顶部菜单栏、左侧面板、主编辑区、底部状态栏、弹窗层。

```tsx
<DesktopAppShell>
  <WindowTitleBar />
  <DesktopMainLayout>
    <SidebarContainer>
      <SidebarHeader />
      <SidebarTabSwitch />
      <SidebarContent />
      <SidebarFooter />
    </SidebarContainer>

    <EditorWorkspace>
      <DocumentEditorHeader />
      <MarkdownEditorCanvas />
      <DocumentBottomStatusBar />
    </EditorWorkspace>
  </DesktopMainLayout>

  <GlobalFloatingLayer>
    <SyncStatusPill />
    <CommandPalette />
    <ModalHost />
    <ToastHost />
  </GlobalFloatingLayer>
</DesktopAppShell>
```

桌面端默认布局：

```text
┌──────────────────────────────────────────────┐
│ WindowTitleBar                               │
├──────────────┬───────────────────────────────┤
│ Sidebar      │ EditorWorkspace               │
│              │                               │
│              │ MarkdownEditorCanvas          │
│              │                               │
├──────────────┴───────────────────────────────┤
│ BottomStatusBar + SyncStatusPill             │
└──────────────────────────────────────────────┘
```

------

## 5. 桌面端顶栏组件

### 5.1 WindowTitleBar

#### 组件职责

顶部栏负责展示产品名、主菜单和窗口控制区域。它不承担大量工具按钮功能。

#### 组件结构

```tsx
<WindowTitleBar>
  <AppBrand />
  <DesktopMenuBar />
  <TitleBarSpacer />
  <WindowControls />
</WindowTitleBar>
```

#### 视觉要求

- 高度建议 40px；
- 背景为 `theme.surface`；
- 底部无明显线条，可使用极浅边框；
- 左侧显示紫色小文档图标和 `Doc.`；
- 菜单项为文字，不要按钮化；
- 右侧只显示窗口最小化、最大化、关闭。

### 5.2 AppBrand

显示：

```text
[紫色文档小图标] Doc.
```

实现要求：

- 图标 16px；
- `Doc.` 字重 600；
- 与菜单保持 24px 左右间距；
- 点击可打开关于或首页，但 MVP 可不实现。

### 5.3 DesktopMenuBar

菜单项：

```text
文件  编辑  视图  插入  帮助
```

菜单层级：

```text
文件
├── 新建文件
├── 打开文件
├── 打开文件夹
├── 保存
├── 另存为
├── 加入同步
├── 导出 HTML
├── 导出 PDF
├── 导出长图
└── 退出

编辑
├── 撤销
├── 重做
├── 查找
├── 替换
├── 加粗
├── 斜体
└── 删除线

视图
├── 文件面板
├── 大纲面板
├── 源码模式
├── 预览模式
├── 深色模式
└── 专注模式

插入
├── 代码块
├── 数学公式
├── Mermaid 图
├── 表格
└── 引用块

帮助
├── 快捷键
├── 文档
└── 关于 Doc.
```

### 5.4 WindowControls

在 Windows/Linux 自绘窗口时显示，在 macOS 可使用原生窗口控件或隐藏。

------

## 6. 桌面端左侧面板组件树

### 6.1 SidebarContainer

#### 组件结构

```tsx
<SidebarContainer collapsed={sidebarCollapsed}>
  <SidebarTabSwitch activeTab={activeSidebarTab} />
  {activeSidebarTab === 'files' ? <FileSidebar /> : <OutlineSidebar />}
  <SidebarFooter />
</SidebarContainer>
```

#### 样式要求

- 默认宽度 280px；
- 最小宽度 240px，最大 360px；
- 背景 `theme.surface`；
- 右边框极浅；
- 与主编辑区之间保持清晰但不突兀的分隔；
- 折叠后只显示一个细条或完全隐藏。

### 6.2 SidebarTabSwitch

#### 结构

```tsx
<SegmentedControl>
  <SegmentedItem active>文件</SegmentedItem>
  <SegmentedItem>大纲</SegmentedItem>
</SegmentedControl>
```

#### 样式

- 圆角 pill；
- 背景浅灰；
- active 项白底或浅紫底；
- active 文字紫色；
- 控件高度 36px；
- 距离侧边栏左右边距 20px。

------

## 7. 桌面端文件面板组件树

### 7.1 FileSidebar 总结构

```tsx
<FileSidebar>
  <UnsyncedFilesSection />
  <SyncedFolderSection />
  <TrashEntry />
</FileSidebar>
```

### 7.2 UnsyncedFilesSection

#### 职责

显示当前打开但未加入同步文件夹的文件。它必须位于文件面板顶部。

#### 结构

```tsx
<UnsyncedFilesSection>
  <SectionTitle label="未同步文档" count={unsyncedFiles.length} />
  <UnsyncedFileCard />
</UnsyncedFilesSection>
```

#### UnsyncedFileCard 样式

示例显示：

```text
测试笔记.md
未同步
```

视觉要求：

- 背景浅灰；
- 圆角 12px；
- 内边距 12px；
- 文件名黑色；
- 状态文字灰色；
- 右侧可显示灰色云朵图标；
- 不使用紫色选中态，除非当前正在编辑该文件。

#### 交互

右键或更多菜单包含：

```text
加入同步
在系统中显示
关闭
```

点击“加入同步”打开 `AddToSyncFolderDialog`。

### 7.3 SyncedFolderSection

#### 职责

展示唯一同步文件夹的文件树。

#### 结构

```tsx
<SyncedFolderSection>
  <SectionTitle label="我的文档" />
  <FileTree nodes={fileTreeNodes} />
</SyncedFolderSection>
```

如果尚未配置同步文件夹：

```tsx
<EmptySyncFolderState>
  <Text>尚未配置同步文件夹</Text>
  <Button>选择文件夹</Button>
  <Button variant="ghost">从 Git 克隆</Button>
</EmptySyncFolderState>
```

### 7.4 FileTree

#### 组件结构

```tsx
<FileTree>
  <FileTreeNode />
</FileTree>
```

### 7.5 FileTreeNode

#### Props

```ts
interface FileTreeNodeProps {
  node: FileTreeNode;
  depth: number;
  selected: boolean;
  onSelect: (node: FileTreeNode) => void;
  onToggleExpand: (node: FileTreeNode) => void;
  onContextMenu: (node: FileTreeNode) => void;
}
```

#### 文件夹显示

```text
⌄ 项目
  ⌄ 网络课程设计
```

文件夹行包含：

- 折叠箭头；
- 文件夹图标；
- 文件夹名；
- hover 时显示更多按钮。

#### Markdown 文件显示

```text
03-详细设计.md    ●
```

文件行包含：

- 文件图标；
- 文件名；
- 同步状态点；
- 当前选中项使用浅紫背景。

同步状态点规则：

- 已同步：紫色小点或绿色小勾；
- 本地修改：黄色小点；
- 冲突：红色小点；
- 未同步：灰色小点。

### 7.6 TrashEntry

放在侧边栏底部：

```text
[垃圾桶图标] 回收站
```

点击打开回收站弹窗或回收站页面。

------

## 8. 桌面端大纲面板组件树

### 8.1 OutlineSidebar

```tsx
<OutlineSidebar>
  <OutlineHeader />
  <OutlineTree nodes={outlineNodes} />
</OutlineSidebar>
```

### 8.2 OutlineTree

显示当前文档标题层级。

示例：

```text
03-详细设计
├── 1. 系统目标
├── 2. 主要功能
├── 3. 设计原则
├── 4. 架构概览
└── 5. 关键公式
```

### 8.3 OutlineNodeItem

#### Props

```ts
interface OutlineNodeItemProps {
  node: OutlineNode;
  active: boolean;
  onClick: (line: number) => void;
}
```

#### 样式

- level 越深缩进越多；
- 当前标题使用紫色文字和浅紫背景；
- 非当前标题灰黑色；
- hover 背景浅灰。

------

## 9. 桌面端主编辑区组件树

### 9.1 EditorWorkspace

```tsx
<EditorWorkspace>
  <DocumentEditorHeader />
  <MarkdownEditorCanvas />
  <DocumentBottomStatusBar />
</EditorWorkspace>
```

### 9.2 DocumentEditorHeader

MVP 中该组件应非常克制，甚至可以只在必要时显示。

可显示内容：

- 当前文件名；
- dirty 状态小点；
- 源码/预览模式切换入口，但建议隐藏到菜单；
- 专注模式下隐藏。

建议默认不显示明显标题栏，让文档本身的 Markdown 标题成为主标题。

### 9.3 MarkdownEditorCanvas

#### 结构

```tsx
<MarkdownEditorCanvas mode={editorMode}>
  {editorMode === 'hybrid' && <HybridMarkdownEditor />}
  {editorMode === 'source' && <SourceMarkdownEditor />}
  {editorMode === 'preview' && <MarkdownPreview />}
</MarkdownEditorCanvas>
```

#### 样式

- 宽度撑满剩余区域；
- 内容区最大阅读宽度 840px 左右；
- 左右居中；
- 上方留白 48px；
- 底部留白 120px；
- 背景干净，避免卡片化过重。

### 9.4 HybridMarkdownEditor

#### 职责

实现 Typora-like 混合编辑。

#### 样式要求

文档示例应呈现为：

```text
# 03-详细设计

## 1. 系统目标
本系统基于多智能体协同验证与持续个体画像技术...

## 2. 主要功能
- 多 Agent 协同辨证
- 持续用户画像维护

## 3. 设计原则
☑ 以用户为中心，简化操作流程
☑ 保证数据安全与隐私
☐ 模块化设计，便于扩展与维护

> 系统采用微服务架构，前端为 Flutter App，后端基于 FastAPI。
```

但视觉上不是纯源码，而是：

- 标题按标题样式渲染；
- `#` 或 `##` 可用紫色弱显示；
- 列表正常排版；
- checked checkbox 为紫色；
- blockquote 左侧紫色线；
- inline code 使用浅灰背景；
- 代码块使用圆角浅灰背景。

### 9.5 SourceMarkdownEditor

基于 CodeMirror 6。

要求：

- 使用 Markdown 语法高亮；
- 行号可选，默认不显示或弱显示；
- 当前行轻微高亮；
- 主题与 Doc. 保持一致；
- `#`、链接、代码语法可使用紫色或紫色派生色。

### 9.6 MarkdownPreview

只读渲染模式。

要求：

- 禁止编辑；
- 可复制文本；
- 代码块可复制；
- 目录点击跳转；
- LaTeX、Mermaid 正常渲染。

------

## 10. 桌面端底部状态栏与同步组件

### 10.1 DocumentBottomStatusBar

```tsx
<DocumentBottomStatusBar>
  <BreadcrumbPath />
  <SaveStatusText />
  <WordCount />
  <SyncStatusPill />
</DocumentBottomStatusBar>
```

### 10.2 BreadcrumbPath

显示当前文件在同步文件夹中的路径：

```text
我的文档 > 项目 > 网络课程设计 > 03-详细设计.md
```

如果是未同步文件：

```text
未同步文档 > 测试笔记.md
```

### 10.3 SaveStatusText

状态：

```text
已保存
未保存
保存失败
```

未保存时可显示一个小圆点，不要强烈警告。

### 10.4 WordCount

显示：

```text
1,253 词
```

### 10.5 SyncStatusPill

#### 结构

```tsx
<SyncStatusPill status={syncStatus} onClick={handleSyncClick} />
```

#### 状态显示

```text
not_configured   未配置
unsynced_file    未同步
synced           已同步
local_modified   有修改
syncing          同步中
conflict         有冲突
error            同步失败
```

#### 视觉

- 位置：桌面端右下角；
- 形态：圆角 pill；
- 高度：32px；
- 不要大面积实心紫色，建议浅紫背景 + 紫色文字；
- 同步中显示旋转图标；
- 冲突/失败使用红色边框或浅红背景。

------

## 11. 桌面端弹窗与浮层组件

### 11.1 ModalHost

统一挂载所有弹窗。

```tsx
<ModalHost>
  <UnsavedChangesDialog />
  <AddToSyncFolderDialog />
  <SyncSettingsDialog />
  <ConflictResolutionDialog />
  <VersionHistoryDialog />
  <ExportDialog />
  <TrashDialog />
</ModalHost>
```

### 11.2 UnsavedChangesDialog

标题：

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

### 11.3 AddToSyncFolderDialog

用于将未同步文件复制到同步文件夹。

结构：

```tsx
<AddToSyncFolderDialog>
  <DialogTitle>加入同步</DialogTitle>
  <CurrentFileInfo />
  <TargetFolderTree />
  <FileNameInput />
  <DialogActions>
    <Button>取消</Button>
    <Button primary>复制并加入同步</Button>
  </DialogActions>
</AddToSyncFolderDialog>
```

说明文字：

```text
Doc. 会将当前文件复制到同步文件夹，原文件不会被移动或删除。
```

### 11.4 SyncSettingsDialog

字段：

```text
同步文件夹路径
远端仓库地址
用户名
邮箱
Token
设备名称
默认分支
```

按钮：

```text
测试连接
保存
取消
```

### 11.5 VersionHistoryDialog

桌面端版本历史建议占据较大弹窗或独立页面。

```tsx
<VersionHistoryDialog>
  <VersionList />
  <DiffViewer />
  <VersionActions />
</VersionHistoryDialog>
```

布局：

- 左侧 260px 版本列表；
- 右侧 Monaco DiffEditor；
- 底部操作：恢复此版本、复制内容、关闭。

### 11.6 ConflictResolutionDialog

```tsx
<ConflictResolutionDialog>
  <ConflictHeader />
  <ConflictToolbar />
  <ConflictDiffView />
  <ConflictActions />
</ConflictResolutionDialog>
```

操作：

```text
全部接受本地
全部接受远端
逐段处理
保存合并结果
取消
```

------

## 12. 移动端总导航结构

移动端使用 React Navigation。

```tsx
<MobileAppRoot>
  <ThemeProvider>
    <NavigationContainer>
      <RootStackNavigator>
        <MainDocumentScreen />
        <DrawerScreen />
        <SourceEditScreen />
        <OutlineScreen />
        <SearchScreen />
        <SyncScreen />
        <VersionHistoryScreen />
        <SettingsScreen />
      </RootStackNavigator>
    </NavigationContainer>
  </ThemeProvider>
</MobileAppRoot>
```

实际实现可以使用 Drawer Navigator，也可以自定义侧边抽屉。为保证极简风格，建议自定义抽屉。

------

## 13. 手机端主界面组件树

### 13.1 MainDocumentScreen

```tsx
<MainDocumentScreen>
  <MobileTopOverlayBar />
  <MarkdownReadingCanvas />
  <FloatingBottomToolbar />
  <MobileDrawerOverlay />
</MainDocumentScreen>
```

### 13.2 MobileTopOverlayBar

#### 结构

```tsx
<MobileTopOverlayBar>
  <CircleMenuButton />
  <TopRightCapsule>
    <PreviewModeButton />
    <MoreButton />
  </TopRightCapsule>
</MobileTopOverlayBar>
```

#### 视觉

- 顶部左侧为圆形菜单按钮；
- 顶部右侧为圆角胶囊按钮；
- 背景白色或半透明白；
- 阴影极淡；
- 不显示一排复杂图标。

### 13.3 MarkdownReadingCanvas

手机端文档区域。

```tsx
<MarkdownReadingCanvas>
  <MarkdownPreviewWebView />
</MarkdownReadingCanvas>
```

也可以使用原生 markdown renderer，但为了统一 LaTeX、Mermaid 和代码高亮，建议 WebView。

#### 手机 Markdown 样式

- 页面左右 padding：24px；
- 一级标题字号：30px—34px；
- 正文字号：17px—18px；
- 行距：1.7；
- 段落间距明显；
- 紫色用于 `#`、链接、列表点、复选框、引用线。

### 13.4 FloatingBottomToolbar

```tsx
<FloatingBottomToolbar visible={toolbarVisible}>
  <ToolbarItem icon="edit" label="编辑" active />
  <ToolbarItem icon="outline" label="大纲" />
  <ToolbarItem icon="sync" label="同步" />
  <ToolbarItem icon="more" label="更多" />
</FloatingBottomToolbar>
```

#### 视觉

- 位置：底部安全区上方；
- 背景白色；
- 圆角 pill；
- 阴影柔和；
- active 项紫色；
- inactive 项灰色。

#### 滚动行为

```text
向下滚动超过 80px：隐藏工具栏
向上滚动：显示工具栏
点击屏幕空白区域：显示工具栏
进入编辑页：工具栏变为编辑相关操作或隐藏
```

------

## 14. 手机侧边抽屉组件树

### 14.1 MobileDrawerOverlay

```tsx
<MobileDrawerOverlay open={drawerOpen}>
  <DrawerBackdrop />
  <DrawerPanel>
    <DrawerHeader />
    <DrawerPrimaryActions />
    <DrawerRecentFiles />
    <DrawerFileTree />
    <DrawerFooter />
  </DrawerPanel>
</MobileDrawerOverlay>
```

### 14.2 DrawerHeader

显示：

```text
Doc.
```

可显示当前仓库名称，但不要复杂。

### 14.3 DrawerPrimaryActions

```text
文件
大纲
搜索
同步
```

每行一个大触控项，图标 + 文字。

### 14.4 DrawerRecentFiles

显示最近打开文件。最多 5 个。

### 14.5 DrawerFileTree

显示 App 内仓库副本文件树。手机端默认只展开到一级或当前文件所在路径，避免过长。

### 14.6 DrawerFooter

显示：

```text
设置
已同步 / 有修改
```

------

## 15. 手机源码轻编辑页面

### 15.1 SourceEditScreen

```tsx
<SourceEditScreen>
  <EditTopBar />
  <MobileSourceEditor />
  <EditBottomActions />
</SourceEditScreen>
```

### 15.2 EditTopBar

显示：

- 返回按钮；
- 文件名；
- 保存按钮；
- 更多按钮。

### 15.3 MobileSourceEditor

第一版可使用 TextInput，多行输入。若 TextInput 对 Markdown 编辑体验不足，后续改为 CodeMirror WebView。

要求：

- 等宽字体可选；
- 支持复制粘贴；
- 支持基础 Markdown 快捷输入；
- 未保存状态明确提示。

### 15.4 EditBottomActions

可包含常用 Markdown 快捷键：

```text
#
-
[]
**
`
链接
```

但默认应可隐藏，避免界面复杂。

------

## 16. 手机更多菜单

### 16.1 MoreActionSheet

点击底部“更多”或顶部三点，弹出底部 action sheet。

```tsx
<MoreActionSheet>
  <ActionItem>保存</ActionItem>
  <ActionItem>版本历史</ActionItem>
  <ActionItem>导出</ActionItem>
  <ActionItem>同步设置</ActionItem>
  <ActionItem>外观设置</ActionItem>
  <ActionItem>关于 Doc.</ActionItem>
</MoreActionSheet>
```

视觉要求：

- 底部浮层；
- 圆角上边；
- 大行高；
- 图标线条风；
- 紫色只用于重要或当前状态。

------

## 17. 平板端组件树

平板端与桌面端相似，但更触控友好。

### 17.1 TabletMainScreen

```tsx
<TabletMainScreen>
  <TabletTopBar />
  <TabletLayout>
    <TabletSidebar />
    <TabletDocumentCanvas />
  </TabletLayout>
  <TabletSyncPill />
</TabletMainScreen>
```

### 17.2 TabletTopBar

显示：

```text
Doc.                    搜索  编辑  更多
```

按钮极少。

### 17.3 TabletSidebar

```tsx
<TabletSidebar>
  <SidebarTabSwitch />
  <UnsyncedFilesSection />
  <TabletFileTree />
</TabletSidebar>
```

宽度约 280px。

### 17.4 TabletDocumentCanvas

与桌面端文档区类似，但字号略大，触控间距更大。

### 17.5 TabletSyncPill

位于右下角，显示：

```text
☁ 已同步  刚刚  ✓
```

使用浅紫背景或白底紫色描边。

------

## 18. 前端状态管理建议

建议使用 Zustand 或 Jotai。状态拆分为：

```text
useAppStore
useDocumentStore
useFileTreeStore
useEditorStore
useSyncStore
useThemeStore
useModalStore
```

### 18.1 useDocumentStore

```ts
interface DocumentStore {
  openDocuments: OpenDocumentState[];
  activeDocumentId?: string;
  openFile: (path: string) => Promise<void>;
  closeFile: (id: string) => Promise<void>;
  saveActiveDocument: () => Promise<void>;
  updateContent: (id: string, content: string) => void;
}
```

### 18.2 useFileTreeStore

```ts
interface FileTreeStore {
  syncFolderPath?: string;
  tree: FileTreeNode[];
  unsyncedFiles: OpenDocumentState[];
  refreshTree: () => Promise<void>;
  selectNode: (id: string) => void;
  toggleFolder: (id: string) => void;
}
```

### 18.3 useSyncStore

```ts
interface SyncStore {
  status: SyncStatus;
  lastSyncAt?: string;
  error?: string;
  checkStatus: () => Promise<void>;
  sync: () => Promise<void>;
  openConflictDialog: () => void;
}
```

### 18.4 useThemeStore

```ts
interface ThemeStore {
  mode: ThemeMode;
  effectiveMode: 'light' | 'dark';
  setMode: (mode: ThemeMode) => void;
}
```

------

## 19. 组件命名规范

### 19.1 桌面端组件命名

```text
DesktopAppShell
WindowTitleBar
DesktopMenuBar
SidebarContainer
SidebarTabSwitch
FileSidebar
OutlineSidebar
FileTree
FileTreeNode
UnsyncedFilesSection
UnsyncedFileCard
SyncedFolderSection
TrashEntry
EditorWorkspace
MarkdownEditorCanvas
HybridMarkdownEditor
SourceMarkdownEditor
MarkdownPreview
DocumentBottomStatusBar
SyncStatusPill
VersionHistoryDialog
ConflictResolutionDialog
```

### 19.2 移动端组件命名

```text
MobileAppRoot
MainDocumentScreen
MobileTopOverlayBar
CircleMenuButton
TopRightCapsule
MarkdownReadingCanvas
FloatingBottomToolbar
MobileDrawerOverlay
DrawerPanel
DrawerPrimaryActions
DrawerFileTree
SourceEditScreen
MobileSourceEditor
MoreActionSheet
SyncStatusChip
```

### 19.3 平板端组件命名

```text
TabletMainScreen
TabletTopBar
TabletLayout
TabletSidebar
TabletDocumentCanvas
TabletSyncPill
```

------

## 20. 页面交互流程

### 20.1 打开未同步文件

```text
用户点击 文件 > 打开文件
→ 选择一个 .md 文件
→ FileService 读取文件
→ DocumentStore 加入 openDocuments
→ 判断不在同步文件夹
→ 左侧 UnsyncedFilesSection 显示该文件
→ 主编辑区打开文档
→ SyncStatusPill 显示“未同步”
```

### 20.2 未同步文件加入同步

```text
用户点击未同步文件菜单 > 加入同步
→ 打开 AddToSyncFolderDialog
→ 用户选择同步文件夹中的目标目录
→ FileService 复制文件
→ 刷新文件树
→ 打开复制后的文件
→ 原未同步文件从顶部列表移除或保留为最近文件
→ SyncStatusPill 根据 Git 状态显示“有修改”
```

### 20.3 保存文档

```text
用户 Ctrl+S
→ DocumentStore.saveActiveDocument
→ FileService.saveFile 写入原文件
→ 更新 savedContentHash
→ isDirty=false
→ 状态栏显示“已保存”
→ 如果文件在同步文件夹内，SyncStatusPill 可能显示“有修改”
```

### 20.4 点击同步

```text
用户点击 SyncStatusPill
→ 检查 active document 是否 dirty
→ 如 dirty，弹出 UnsavedChangesDialog
→ 保存后执行 SyncStore.sync
→ 设置状态 syncing
→ GitService pull
→ 若冲突，显示 ConflictResolutionDialog
→ 若无冲突，commitAll
→ push
→ 更新状态 synced
→ Toast 显示“同步完成”
```

### 20.5 查看版本历史

```text
用户菜单 > 版本历史
→ GitService.getFileHistory
→ 打开 VersionHistoryDialog
→ 左侧显示版本列表
→ 用户点击版本
→ GitService.readFileAtCommit
→ Monaco DiffEditor 显示历史版本 vs 当前版本
```

------

## 21. UI 细节规范

### 21.1 间距

```text
桌面侧边栏 padding: 18px—20px
桌面文档顶部 padding: 48px
桌面文档最大宽度: 840px
手机正文左右 padding: 24px
手机底部工具栏 bottom: safeArea + 16px
平板侧边栏宽度: 280px
```

### 21.2 字体

建议：

```text
中文 UI：系统默认 sans-serif
正文：系统默认或可配置为霞鹜文楷/思源宋体等
代码：JetBrains Mono / SF Mono / Consolas
```

默认不内置复杂字体，避免版权和包体问题。

### 21.3 紫色使用范围

紫色用于：

- active tab；
- selected file；
- Markdown heading marker；
- checked checkbox；
- blockquote left border；
- link；
- focus ring；
- sync pill 的已同步状态；
- mobile toolbar active item。

紫色不用于：

- 大面积背景；
- 所有按钮实心填充；
- 警告状态；
- 普通正文。

### 21.4 空状态

#### 无同步文件夹

```text
还没有同步文件夹
选择一个本地文件夹，或从 Git 仓库克隆。
[选择文件夹] [从 Git 克隆]
```

#### 无打开文档

```text
打开一个 Markdown 文档开始写作
[打开文件] [新建文件]
```

#### 无版本历史

```text
暂无版本历史
上传同步后，Doc. 会在这里显示该文件的历史版本。
```

------

## 22. MVP 前端验收标准

### 22.1 桌面端

1. 顶部栏极简，只显示 Doc. 和少量菜单；
2. 左侧文件/大纲面板可切换；
3. 未同步文件显示在左侧顶部灰色区域；
4. 同步文件树支持展开/折叠/选中；
5. 主编辑区以文档为中心，无右侧杂乱面板；
6. 混合编辑、源码模式、预览模式可以切换；
7. 底部状态栏显示路径、保存状态、字数；
8. 右下角同步状态 pill 正确显示并可点击；
9. 弹窗风格统一，紫色作为主强调；
10. 浅色/深色模式可用。

### 22.2 手机端

1. 默认只显示顶部极简控件、文档内容、悬浮底部工具栏；
2. 文件树不默认常驻；
3. 左上角菜单可以打开抽屉；
4. 底部工具栏包含编辑、大纲、同步、更多；
5. 滚动时工具栏可隐藏；
6. Markdown 预览排版清晰；
7. 源码轻编辑可保存；
8. 同步状态可查看；
9. 更多菜单收纳设置和版本历史；
10. 紫色强调一致。

### 22.3 平板端

1. 左侧面板常驻但简洁；
2. 主文档区占据大部分空间；
3. 顶部按钮极少；
4. 右下角同步状态清晰；
5. 文档排版比手机更接近桌面；
6. 支持横屏舒适阅读和轻编辑。

------

## 23. 最终实现建议

前端开发应先实现桌面端主链路：`WindowTitleBar → SidebarContainer → MarkdownEditorCanvas → DocumentBottomStatusBar → SyncStatusPill`。不要一开始实现所有弹窗和高级交互。第一阶段只需要形成一个可打开、可编辑、可保存、可显示文件树的极简桌面壳。

移动端应先实现 `MainDocumentScreen` 和 `MarkdownReadingCanvas`，保证阅读体验，再实现抽屉、轻编辑和同步。平板端可以在手机端基础上通过 responsive layout 增强，而不是完全重写。

Doc. 的前端目标不是功能密度，而是让用户感觉“界面几乎不存在，只剩下文档本身”。所有组件都应服务于这个目标。