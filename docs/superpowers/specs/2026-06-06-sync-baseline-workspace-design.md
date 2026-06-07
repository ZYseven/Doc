# Sync Baseline Workspace Design

**Date:** 2026-06-06

## Goal

将当前“同步区文件直接编辑 + 仓库状态替代文件状态”的模型，改造成“远端只读基线 + 本地工作副本/外部源文件 + 内容哈希驱动的单文件状态”模型，同时修复同步期间 UI 阻塞的问题。

## Background

当前实现存在四个核心问题：

1. 同步区文件可以被直接打开和保存，`git` 工作区同时承担“远端基线”和“本地编辑源”两种职责。
2. 当前文件状态主要依赖“文件是否在同步目录”和整个 `git` 工作区状态，而不是每个文件自己的内容基线。
3. 当用户打开任意本地文件并选择同步后，系统无法稳定维护“同步基线文件”和“真实编辑源文件”的绑定关系。
4. 同步、拉取、文件复制和部分文件 I/O 在 Electron 主进程中使用同步阻塞调用，导致同步时 UI 卡住。

本次改造的目标不是在现有判断上继续打补丁，而是明确拆分三个概念：同步基线、编辑源文件、文档绑定关系。

## Non-Goals

- 不重构 Markdown 编辑器行为。
- 不改变现有版本历史展示的基本交互。
- 不引入基于修改时间的状态判断。
- 不在本次第一阶段做复杂的多端冲突合并策略；冲突处理先保持显式提示。

## Directory Model

应用维护两套受管目录：

- `~/Doc/sync-repo/`
  - 保存远端仓库拉取下来的最新只读基线文件。
  - 仅用于拉取、版本查看、内容比对、生成工作副本。
  - 不作为用户日常编辑和保存目标。

- `~/Doc/workspace/`
  - 保存应用托管的本地工作副本。
  - 当同步区文件没有外部源文件绑定时，默认从这里打开和编辑。

目录内部保持与同步区一致的相对路径镜像。例如：

- 基线：`~/Doc/sync-repo/Projects/Plan.md`
- 工作副本：`~/Doc/workspace/Projects/Plan.md`

## Concept Model

系统需要显式区分三个对象。

### 1. Sync Baseline File

- 位置：`~/Doc/sync-repo/...`
- 身份：由 `sync_rel_path` 唯一确定
- 作用：代表远端最新只读内容，是所有同步状态判断的基线

### 2. Editable Source File

真正被用户打开、编辑、保存的文件。它可能来自两种来源：

- `workspace`
  - 位于 `~/Doc/workspace/...`
  - 由应用自动创建和维护

- `external`
  - 位于用户机器任意位置
  - 用户通过软件直接打开并在源文件上编辑保存

### 3. Tracked Document Binding

一条持久化绑定记录，表示“某个同步基线文件当前绑定到哪一个编辑源文件”。

文档身份不是 `source_path`，而是 `sync_rel_path`。

## Persistence Model

使用 SQLite 保存文档绑定和状态缓存。推荐新增一层绑定服务，专门管理这部分数据。

### Database Location

- 优先放在应用内部数据目录，例如 Electron `userData`
- 数据库存储绑定与状态缓存，不存正文内容

### Table: `tracked_documents`

建议最小字段如下：

- `sync_rel_path` TEXT PRIMARY KEY
- `sync_abs_path` TEXT NOT NULL
- `workspace_abs_path` TEXT NOT NULL
- `source_kind` TEXT NOT NULL
  - 取值：`workspace` | `external`
- `source_abs_path` TEXT NOT NULL
- `last_sync_hash` TEXT
- `last_source_hash` TEXT
- `source_exists` INTEGER NOT NULL DEFAULT 1
- `last_compared_at` TEXT
- `created_at` TEXT NOT NULL
- `updated_at` TEXT NOT NULL

### Optional Table: `orphaned_workspace_files`

用于记录解绑后进入回收区的工作副本，避免直接硬删造成误操作不可恢复。

建议字段：

- `workspace_abs_path`
- `previous_sync_rel_path`
- `trashed_at`
- `cleanup_state`

## File Identity and Binding Rules

### Opening a Sync File

当用户在“同步区”点击文件时，不直接编辑 `sync-repo` 文件：

1. 先按 `sync_rel_path` 查询绑定记录
2. 若存在 `external` 绑定且源文件存在：
   - 直接打开外部源文件
3. 若存在 `external` 绑定但源文件丢失：
   - 提示用户：
     - 重新绑定源文件
     - 改用 `workspace` 副本
4. 若不存在绑定记录：
   - 从 `sync-repo` 复制文件到 `workspace`
   - 创建 `source_kind=workspace` 的绑定
   - 打开 `workspace` 文件

### Opening a Normal Local File and Choosing “Sync”

当用户打开任意本地文件后选择“加入同步”，必须显式决定该文件如何进入同步体系：

- `绑定到同步区已有文件`
- `在同步区新建基线文件`

完成后：

- 若绑定到已有同步文件，则为该 `sync_rel_path` 创建或更新绑定
- 若在同步区新建基线文件，则先写入基线文件，再建立绑定
- 默认继续把当前本地文件作为 `external` 编辑源
- 不强制复制到 `workspace`

## File Status Model

文件状态基于内容哈希比较，不依赖修改时间。

### Hash Rule

对以下内容分别计算稳定哈希：

- `sync-repo` 基线文件内容
- 当前编辑源文件内容（`workspace` 或 `external`）

哈希一致表示内容一致；即使用户中间有过编辑，只要最终内容回到一致状态，文件状态就应恢复为“已同步”。

### Status Rules

1. `sync-repo` 中不存在该文件
   - 状态：`未同步`

2. `sync-repo` 中存在该文件，但没有绑定记录
   - 自动创建 `workspace` 副本并建立绑定
   - 再进入正常状态计算

3. 绑定为 `external`，且源文件存在
   - `hash(source) === hash(sync)` => `已同步`
   - `hash(source) !== hash(sync)` => `未同步`

4. 绑定为 `external`，但源文件不存在
   - 状态：`源文件丢失`

5. 绑定为 `workspace`
   - `hash(workspace) === hash(sync)` => `已同步`
   - `hash(workspace) !== hash(sync)` => `未同步`

### Repo-Level Status vs File-Level Status

仓库级状态与文件级状态必须分离。

- 仓库级状态：
  - `syncing`
  - `refreshing`
  - `conflict`
  - `error`
  - `behind`
  - 远端初始化失败等

- 文件级状态：
  - `已同步`
  - `未同步`
  - `源文件丢失`
  - `未加入同步`

右下角同步按钮和当前文件状态显示，必须优先跟当前打开文档的文件级状态保持一致；仓库级状态只作为额外覆盖层提示，不得再拿整个仓库状态替代当前文件状态。

## File Info and Rebinding UX

系统需要提供文件信息查看与修改能力。

### File Info Surface

建议提供一个文件信息面板或模态框，展示：

- 文档身份：`sync_rel_path`
- 同步基线路径：`sync_abs_path`
- 当前编辑源类型：`workspace` 或 `external`
- 当前编辑源路径：`source_abs_path`
- 当前 `workspace` 路径
- 当前状态：`已同步 / 未同步 / 源文件丢失 / 未加入同步`

### Allowed Actions

用户可以执行：

- 从 `workspace` 切换到某个外部本地文件
- 从 `external` 切换回 `workspace`
- 重新绑定到另一个外部本地文件

切换完成后必须立即：

1. 更新 SQLite 绑定记录
2. 重新计算源文件和基线文件内容哈希
3. 立即刷新当前文件状态和右下角按钮

整个过程应保持无感，不要求用户手动触发额外刷新。

## Workspace Cleanup Strategy

`workspace` 文件不能只增不减。需要做引用感知清理。

### Cleanup Rule

当以下情况发生时：

- 某个文档从 `workspace` 切换到 `external`
- 或者该文档被重新绑定到另一个编辑源

系统需要检查旧 `workspace` 文件是否仍被任何 `tracked_documents` 记录引用：

- 若仍被引用：保留
- 若不再被引用：移入应用内部回收区，再由后台延迟清理

### Trash Path

建议使用：

- `~/Doc/.trash-workspace/`

先回收，再异步清理，比直接删除更稳妥。

## Status Refresh Timing

文件状态刷新必须及时且细粒度，不再依赖文件修改时间。

推荐刷新时机：

1. 应用启动并完成同步区初始化后
2. 打开文件时
3. 保存当前文件后
4. 执行“加入同步”后
5. 修改文件绑定后
6. 拉取远端后
7. 当前文件切换时

对单个文件的状态刷新应尽量按需执行，不要求每次都全量扫描所有文件。

## Sync and Pull UX

### Current Requirement

同步期间 UI 不能卡住。

### Interaction Rule

同步进行时：

- 允许继续编辑当前文件
- 禁用“再次发起同步”
- 保持界面响应
- 右下角显示同步进行中
- 文件状态允许渐进刷新，不要求所有结果一次性算完再更新界面

## Async Execution Requirement

本次改造必须同时消除同步期间 UI 阻塞问题。

### Root Cause

当前主进程广泛使用同步阻塞操作，例如：

- `execSync`
- `spawnSync`
- `fs.readFileSync`
- `fs.writeFileSync`
- `fs.copyFileSync`

Electron 主进程事件循环被阻塞时，渲染进程窗口表现为 UI 卡住。

### Required Direction

同步、拉取、文件复制、哈希比对需要改成异步链路：

- Git 命令改成异步子进程或 Promise 封装
- 文件 I/O 改成异步 `fs/promises`
- 必要时把批量状态计算拆成可中断、可渐进回传的任务

第一阶段不要求做复杂任务调度系统，但必须避免主进程长时间同步阻塞。

## Implementation Boundaries

### Main Process

建议修改或新增：

- `apps/desktop/src/main/settings-service.ts`
  - 增加默认目录能力
  - 明确 `~/Doc/sync-repo` 和 `~/Doc/workspace`

- `apps/desktop/src/main/file-service.ts`
  - 提供异步文件哈希、复制、存在性检查、workspace 回收

- `apps/desktop/src/main/git-service.ts`
  - 将同步和拉取改为异步执行，避免阻塞 UI

- `apps/desktop/src/main/document-binding-service.ts`
  - 新增
  - 负责 SQLite 绑定、状态计算、工作副本创建和清理

- `apps/desktop/src/main/ipc-handlers.ts`
  - 新增绑定与状态相关 IPC

### Renderer Process

建议修改：

- `apps/desktop/src/renderer/stores/document-store.ts`
  - 文档状态不再只围绕 `filePath`
  - 增加文档身份、绑定信息和文件级同步状态字段

- `apps/desktop/src/renderer/stores/sync-store.ts`
  - 保留仓库级状态
  - 不再直接承担当前文件是否已同步的判断

- `apps/desktop/src/renderer/components/SyncStatusPill.tsx`
  - 以当前文件级状态为主
  - 仓库级状态为附加提示

- `apps/desktop/src/renderer/components/AddToSyncFolderDialog.tsx`
  - 改成“绑定已有同步文件 / 在同步区新建基线文件”

- 新增文件信息/绑定信息界面

## Testing Strategy

优先做逻辑层测试，再接 UI。

### Logic Tests

至少覆盖：

1. 哈希相同 => `已同步`
2. 哈希不同 => `未同步`
3. `external` 源文件丢失 => `源文件丢失`
4. 同步区有基线、无绑定 => 自动创建 `workspace` 绑定
5. 从 `workspace` 切换到 `external` 后，孤儿副本进入回收/清理流程
6. 最终内容恢复一致后，状态回到 `已同步`

### Store / Integration-Oriented Tests

尽量把状态计算抽成纯函数，用纯函数测试代替直接测复杂组件。

### Verification Commands

- `node --test ...`
- `npm run typecheck`
- 若构建环境无文件占用，再跑 `npm run build`

## Risks

1. 现有代码把“打开文件路径”当作文档主标识，改造时需要把“文档身份”和“编辑源路径”解耦。
2. 外部源文件被移动、删除、替换后，状态刷新必须能稳定回到“源文件丢失”或重新绑定，而不是静默漂移。
3. `workspace` 清理如果做错，可能误删仍被引用的副本，因此必须先做引用检查，再进入回收区。
4. 将同步链路改成异步后，需要防止重复点击同步按钮导致并发同步。

## Recommended Delivery Order

1. 建立默认目录与 SQLite 绑定服务
2. 抽出文件级状态计算逻辑并补测试
3. 打通“点击同步文件 -> 打开外部源 / workspace 副本”链路
4. 改造“加入同步”和“修改绑定”交互
5. 接入 `SyncStatusPill` 和当前文件状态显示
6. 把 `git-service` 和关键文件 I/O 改为异步，解决 UI 阻塞
7. 增加 orphan workspace 清理
