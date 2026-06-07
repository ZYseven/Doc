# better-sqlite3 ABI 修复：双运行时重建脚本 + 测试基础设施

## TL;DR

> **Quick Summary**: 修复 better-sqlite3 在 Electron（ABI 130）和系统 Node.js（ABI 127）之间因单一 native binary 导致的 ABI 冲突。添加显式重建脚本 + 安装 tsx 使 `.mjs` 测试能 import `.ts` 文件。零业务逻辑改动。
>
> **Deliverables**:
> - 新增 `rebuild:node`、`rebuild:all` npm scripts
> - 新增 `test:main` npm script
> - 安装 `tsx` devDependency
> - 写入审计报告到 `.agent/report/v1/`
>
> **Estimated Effort**: Short (30-60 min)
> **Parallel Execution**: YES — 2 waves
> **Critical Path**: Task 1 → Task 5 → Task 6 → Task 7 | Task 2 → Task 6 (rebuild:node → test native)

---

## Context

### 原始请求

用户要求专项排查 better-sqlite3 的 NODE_MODULE_VERSION mismatch 问题（130 vs 127），不修改业务逻辑，给出最小可靠修复方案并验证。

### 调查摘要

**关键发现**：
- **点 1**: 当前 better-sqlite3 native binary（`.node`）编译为 ABI 130，匹配 Electron 33.4.11（内嵌 Node 20.18.3），但系统 Node v22.14.0 使用 ABI 127 → 加载失败
- **点 2**: Electron 可以正常加载 better-sqlite3（已验证），GUI 功能应该正常
- **点 3**: 测试文件 `document-binding-service.test.mjs` 因两个原因失败：① 没有 tsx 无法 import `.ts` 文件；② ABI 不匹配
- **点 4**: 项目已有 `electron-rebuild` 3.2.9 和 `rebuild:native` 脚本 — 只需补充 Node 方向的重建脚本
- **点 5**: `npm run typecheck` 和 `npm run desktop:build` 通过是因为它们不加载 native module

**技术决策**：
- ✅ 使用显式重建脚本（非 postinstall）保持 `npm install` 快速
- ✅ 安装 `tsx` 使 `node --test` 能处理 `.ts` import
- ✅ 不修改任何源代码文件
- ✅ 不更换数据库库

### Metis 审查

**识别的缺口**（已处理）：
- **缺口 1**: tsx（全 hooks）+ `--test` + `.mjs` 兼容性 → 已验证 `--import tsx` 工作，`tsx/esm` 因缺少 CJS hook 不够
- **缺口 2**: `rebuild:node` 精确命令未指定 → 使用 `npm rebuild better-sqlite3`
- **缺口 3**: 缺少验收标准 → 已添加可执行验证命令
- **缺口 4**: 缺少 guardrails → 已定义 8 条 guardrails
- **缺口 5**: 首次开发者体验 → 任务中包含验证步骤

---

## Work Objectives

### 核心目标

使 better-sqlite3 能在 **Electron（ABI 130）** 和 **系统 Node.js（ABI 127）** 两个运行时下加载，通过显式双模重建脚本 + tsx 测试基础设施支持，零业务逻辑修改。

### 具体交付物

- `apps/desktop/package.json`：新增 `rebuild:node`、`rebuild:all`、`test:main` 脚本，新增 `tsx` devDependency
- `.agent/report/v1/better-sqlite3-electron-abi-audit.md`：完整审计报告

### 完成定义

- [ ] `npm -w apps/desktop run rebuild:node` 执行成功
- [ ] `node -e "require('better-sqlite3')"` 无错误退出
- [ ] `npm -w apps/desktop run test:main` 所有测试通过，退出码 0
- [ ] `npm -w apps/desktop run rebuild:native` 执行成功
- [ ] `$env:ELECTRON_RUN_AS_NODE='1'; npx electron -e "require('better-sqlite3')"` 无错误退出
- [ ] `npm run typecheck` 通过（无回归）
- [ ] `npm run desktop:build` 通过（无回归）

### Must Have

- `rebuild:node` 脚本 — 为系统 Node ABI 重建 native binary
- `rebuild:all` 脚本 — 便捷脚本，默认重建为 Electron ABI（GUI 开发默认状态）
- `test:main` 脚本 — 使用 tsx 运行所有 main-process 测试
- `tsx` devDependency — 透明处理 `.ts` import
- 审计报告 — 记录版本、根因、修复方案、开发流程

### Must NOT Have（Guardrails）

- **G1**: 不修改 `rebuild:native` 脚本（已验证工作正常）
- **G2**: 不添加 `postinstall` 脚本（保持安装速度）
- **G3**: 不修改任何源代码（`.ts` 或 `.mjs`）
- **G4**: 不更换 native module（不换 better-sqlite3）
- **G5**: 不影响 renderer 或 preload 构建
- **G6**: 变更后 Electron 仍能加载 better-sqlite3
- **G7**: tsx 安装在 `apps/desktop/devDependencies`，不安装在根目录
- **G8**: 使用 `--import tsx`（非 `--import tsx/esm`）。better-sqlite3 的 CJS require() 需要通过 tsx 的 CJS hook 拦截，tsx/esm 仅注册 ESM hook 不够

---

## Verification Strategy（MANDATORY）

### Test Decision

- **Infrastructure exists**: 部分（`node:test` 测试文件存在但不可运行）
- **Automated tests**: Tests-after（测试文件已存在，修复使其可运行）
- **Framework**: `node:test`（原生）
- **Loader**: `tsx`（全 hooks，同时注册 ESM 和 CJS 钩子）

### QA Policy

每种任务都包含 agent 执行的 QA 场景。证据保存到 `.omo/evidence/task-{N}-{scenario-slug}.{ext}`。

- **CLI/构建**: 使用 interactive_bash — 运行命令、验证输出、检查退出码
- **API/Backend**: 使用 Bash — require 模块、验证无错误、检查输出
- **Electron**: 使用 Bash — `ELECTRON_RUN_AS_NODE=1` 模式验证模块加载

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1（立即可开始 — 依赖安装 + 基础配置）:
├── Task 1: 安装 tsx devDependency [quick]
├── Task 2: 新增 rebuild:node + rebuild:all 脚本 [quick]
├── Task 3: 新增 test:main 脚本 [quick]
└── Task 4: 配置 tsconfig.compilerOptions.paths 支持测试 [quick]

Wave 2（Wave 1 之后 — 验证）:
├── Task 5: 验证 tsx + ESM + --test 兼容性 [quick]
├── Task 6: 验证 rebuild:node + 原生模块测试 [quick]
└── Task 7: 验证 Electron 回归 + 写入审计报告 [quick]

Wave FINAL（所有任务之后 — 4 个并行审查，然后用户确认）:
├── Task F1: Plan Compliance Audit (oracle)
├── Task F2: Code Quality Review (unspecified-high)
├── Task F3: Real Manual QA (unspecified-high)
└── Task F4: Scope Fidelity Check (deep)
-> 展示结果 -> 获取用户明确确认

Critical Path: Task 1 → Task 5 → Task 6 → Task 7 → F1-F4 → 用户确认
Parallel Speedup: ~50% 比顺序更快
Max Concurrent: 4（Wave 1 & 2）
```

### Dependency Matrix

| Task | Blocked By | Blocks |
|------|-----------|--------|
| 1 | — | 5, 6, 7 |
| 2 | — | 6, 7 |
| 3 | 1 | 5, 6, 7 |
| 4 | — | 5, 6 |
| 5 | 1, 3 | 6, 7 |
| 6 | 2, 4, 5 | 7 |
| 7 | 6 | F1-F4 |

### Agent Dispatch Summary

- **Wave 1**: **4** — T1 → `quick`，T2 → `quick`，T3 → `quick`，T4 → `quick`
- **Wave 2**: **3** — T5 → `quick`，T6 → `quick`，T7 → `quick`
- **FINAL**: **4** — F1 → `oracle`，F2 → `unspecified-high`，F3 → `unspecified-high`，F4 → `deep`

---

## TODOs

- [x] 1. 安装 tsx 为 devDependency（apps/desktop）

  **What to do**:
  - 在 `apps/desktop` 工作区安装 tsx 最新稳定版：
    ```bash
    npm -w apps/desktop install --save-dev tsx
    ```
  - 验证 tsx 可执行：`npx tsx --version`
  - 验证 tsx/esm loader 可用：`node --import tsx/esm -e "console.log('tsx/esm OK')"`

  **Must NOT do**:
  - 不要安装在根目录（G7）
  - 不要安装 ts-node（使用 tsx，更快更简单）
  - 不要修改 package-lock.json 中已有的其他依赖

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 标准的 npm install 操作，单文件变更（package.json + package-lock.json）

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1（与 Task 2, 3, 4 并行）
  - **Blocks**: Task 5, 6, 7
  - **Blocked By**: None

  **References**:
  - `apps/desktop/package.json` — devDependencies 字段（在此添加 tsx）
  - tsx 官方文档: `https://tsx.is/getting-started` — ESM loader 用法
  - 项目结构: tsx 应安装在 apps/desktop 工作区（G7）

  **Acceptance Criteria**:
  - [ ] `npx tsx --version` 输出版本号，无错误
  - [ ] `node --import tsx/esm -e "console.log('OK')"` 输出 "OK"，无错误
  - [ ] `apps/desktop/package.json` devDependencies 包含 tsx

  **QA Scenarios（MANDATORY）**:

  ```
  Scenario: tsx 安装后 ESM loader 可用
    Tool: Bash
    Preconditions: tsx 已安装到 apps/desktop devDependencies
    Steps:
      1. 运行: node --import tsx/esm -e "console.log('loader-ok')"
      2. 检查 stdout 包含 "loader-ok"
      3. 检查退出码为 0
    Expected Result: stdout 输出 "loader-ok"，退出码 0
    Failure Indicators: ERR_MODULE_NOT_FOUND、Cannot find module 'tsx'
    Evidence: .omo/evidence/task-1-tsx-loader-ok.txt

  Scenario: tsx 不在根目录安装（G7 合规）
    Tool: Bash
    Preconditions: Task 1 完成后
    Steps:
      1. 检查根 package.json devDependencies 不包含 tsx: node -e "const p=require('./package.json');console.log(p.devDependencies?.tsx || 'NOT_FOUND')"
      2. 检查 apps/desktop/package.json devDependencies 包含 tsx: node -e "const p=require('./apps/desktop/package.json');console.log(p.devDependencies?.tsx || 'NOT_FOUND')"
    Expected Result: 根输出 "NOT_FOUND"，apps/desktop 输出版本号
    Failure Indicators: tsx 出现在根 package.json
    Evidence: .omo/evidence/task-1-tsx-location.txt
  ```

  **Evidence to Capture:**
  - [ ] `task-1-tsx-loader-ok.txt` — tsx/esm loader 验证输出
  - [ ] `task-1-tsx-location.txt` — tsx 安装位置验证

  **Commit**: YES
  - Message: `chore(desktop): add tsx for Node test runner TS support`
  - Files: `apps/desktop/package.json`, `package-lock.json`

---

- [x] 2. 新增 rebuild:node 和 rebuild:all 脚本

  **What to do**:
  - 修改 `apps/desktop/package.json` 的 scripts 字段，新增两个脚本：
    ```json
    "rebuild:node": "npm rebuild better-sqlite3",
    "rebuild:all": "npm run rebuild:node"
    ```
  - `rebuild:node`：使用 `npm rebuild` 为当前系统 Node ABI 重建 better-sqlite3 native binary
  - `rebuild:all`：重构所有（当前默认 Node，后续可扩展为 Electron + Node）
  - 验证：`npm -w apps/desktop run rebuild:node` 执行成功

  **Must NOT do**:
  - 不要修改 `rebuild:native`（G1）
  - 不要添加 `postinstall`（G2）
  - 不要在 rebuild:node 中调用 electron-rebuild（它是针对 Node 的重建）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 单文件 JSON 编辑，两个新 script 条目

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1（与 Task 1, 3, 4 并行）
  - **Blocks**: Task 6, 7
  - **Blocked By**: None

  **References**:
  - `apps/desktop/package.json:14` — 现有 `rebuild:native` 脚本（在旁边添加）
  - `apps/desktop/package.json:6-15` — scripts 块完整上下文
  - npm rebuild 文档: `https://docs.npmjs.com/cli/v11/commands/npm-rebuild`

  **Acceptance Criteria**:
  - [ ] `apps/desktop/package.json` scripts 包含 `rebuild:node` 和 `rebuild:all`
  - [ ] `npm -w apps/desktop run rebuild:node` 执行成功，退出码 0
  - [ ] `npm -w apps/desktop run rebuild:all` 执行成功，退出码 0

  **QA Scenarios（MANDATORY）**:

  ```
  Scenario: rebuild:node 为系统 Node ABI 重建二进制
    Tool: Bash
    Preconditions: better-sqlite3 已安装，native binary 存在
    Steps:
      1. 运行: npm -w apps/desktop run rebuild:node
      2. 检查 stdout 无错误信息
      3. 检查退出码为 0
      4. 验证系统 Node 可加载: node -e "require('better-sqlite3'); console.log('LOAD_OK')"
    Expected Result: 重建成功（无错误），node require 输出 "LOAD_OK"，退出码 0
    Failure Indicators: node-gyp 错误、MSBUILD 错误、ERR_DLOPEN_FAILED
    Evidence: .omo/evidence/task-2-rebuild-node-output.txt

  Scenario: rebuild:all 正常工作
    Tool: Bash
    Preconditions: rebuild:node 已验证
    Steps:
      1. 运行: npm -w apps/desktop run rebuild:all
      2. 检查退出码为 0
    Expected Result: 退出码 0，无错误
    Failure Indicators: 非零退出码
    Evidence: .omo/evidence/task-2-rebuild-all-output.txt
  ```

  **Evidence to Capture:**
  - [ ] `task-2-rebuild-node-output.txt` — rebuild:node 完整输出
  - [ ] `task-2-rebuild-all-output.txt` — rebuild:all 完整输出

  **Commit**: YES（与 Task 2+3+4 合并为一个 commit）
  - Message: `chore(desktop): add rebuild:node/rebuild:all/test:main scripts`
  - Files: `apps/desktop/package.json`

---

- [x] 3. 新增 test:main 脚本

  **What to do**:
  - 修改 `apps/desktop/package.json` 的 scripts 字段，新增：
    ```json
    "test:main": "node --import tsx --test \"src/main/**/*.test.mjs\" \"src/renderer/**/*.test.mjs\""
    ```
  - 使用 `--import tsx/esm` 加载 tsx 的 ESM loader
  - 使用 `--test` 运行 Node 原生测试运行器
  - 覆盖 main 和 renderer 中的所有 `.test.mjs` 文件
  - 验证：脚本可在 rebuild:node 之后执行

  **Must NOT do**:
  - 不要使用 vitest/jest（保持 node:test）
  - 使用 `--import tsx`（全 hooks，同时注册 ESM 和 CJS 钩子，G8）
  - 不要转换为 `.test.ts` 文件（测试文件保持 `.mjs`）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 单文件 JSON 编辑

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1（与 Task 1, 2, 4 并行）
  - **Blocks**: Task 5, 6, 7
  - **Blocked By**: Task 1（需要 tsx 安装完成）

  **References**:
  - `apps/desktop/package.json:6-15` — scripts 块
  - tsx ESM 文档: `https://tsx.is/node/esm` — `--import tsx/esm` 用法
  - Node `--test` 文档: `https://nodejs.org/api/test.html` — glob 模式
  - `apps/desktop/src/main/document-binding-service.test.mjs` — 测试文件 glob 匹配验证

  **Acceptance Criteria**:
  - [ ] `apps/desktop/package.json` scripts 包含 `test:main`
  - [ ] 脚本使用 `--import tsx/esm`（非 `--import tsx`）
  - [ ] glob 覆盖所有 4 个 `.test.mjs` 文件

  **QA Scenarios（MANDATORY）**:

  ```
  Scenario: test:main 脚本语法正确且可调用
    Tool: Bash
    Preconditions: tsx 已安装（Task 1 完成），已运行 rebuild:node（Task 2 完成）
    Steps:
      1. 运行: npm -w apps/desktop run test:main
      2. 检查退出码为 0
      3. 检查 stdout 包含所有子测试的 TAP 输出
    Expected Result: 退出码 0，所有测试通过，TAP 输出显示 pass > 0
    Failure Indicators: ERR_UNKNOWN_FILE_EXTENSION、非零退出码、TAP 显示 fail > 0
    Evidence: .omo/evidence/task-3-test-main-output.txt
  ```

  **Evidence to Capture:**
  - [ ] `task-3-test-main-output.txt` — 完整 TAP 测试输出

  **Commit**: 与 Task 2 合并为一个 commit

---

- [x] 4. 验证 tsconfig 路径别名在测试中可解析

  **What to do**:
  - 检查 `apps/desktop/tsconfig.json` 中的 `compilerOptions.paths` 配置
  - 确认 `@doc/core/*`、`@doc/theme/*` 等路径别名在 tsx 的 ESM loader 下可以正确解析
  - 如果测试文件使用相对路径 import（如 `../../renderer/lib/fileSyncStatus.ts`），则 tsx 通常可以处理
  - 如果测试文件使用路径别名 import，需要验证 tsx 是否读取 tsconfig paths
  - 如需要，在 `test:main` 脚本中通过 `--import tsx/esm` 不需要额外配置（tsx 自动读取最近的 tsconfig.json）

  **Must NOT do**:
  - 不要安装 `tsconfig-paths`（tsx 自带 tsconfig paths 支持）
  - 不要修改 tsconfig.json 的 paths 配置

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 检查配置 + 验证测试导入链

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1（与 Task 1, 2, 3 并行）
  - **Blocks**: Task 5, 6
  - **Blocked By**: None

  **References**:
  - `apps/desktop/tsconfig.json` — compilerOptions.paths
  - `apps/desktop/src/main/document-binding-service.test.mjs:7-10` — 测试文件的 import 语句
  - `apps/desktop/src/main/db/tracked-document-repo.ts:3` — 跨目录 relative import（需验证 tsx 是否处理）

  **Acceptance Criteria**:
  - [ ] 确认所有测试文件的 import 链不依赖路径别名（或 tsx 支持路径别名）
  - [ ] 确认 tsx 可以加载 tsconfig.json 中的 paths 配置

  **QA Scenarios（MANDATORY）**:

  ```
  Scenario: 单个 TS 文件可通过 tsx ESM loader 导入
    Tool: Bash
    Preconditions: tsx 已安装（Task 1 完成）
    Steps:
      1. 运行: node --import tsx/esm -e "import('./apps/desktop/src/main/db/tracked-document-repo.ts').then(() => console.log('IMPORT_OK')).catch(e => console.error('IMPORT_FAIL:', e.message))"
      2. 检查 stdout 包含 "IMPORT_OK"
      3. 检查退出码为 0
    Expected Result: 成功导入 TS 模块，输出 "IMPORT_OK"，退出码 0
    Failure Indicators: "IMPORT_FAIL" 或 Cannot find module 错误
    Evidence: .omo/evidence/task-4-ts-import-ok.txt
  ```

  **Evidence to Capture:**
  - [ ] `task-4-ts-import-ok.txt` — TS import 验证输出

  **Commit**: 无需提交（仅验证任务）

---

- [x] 5. 验证 tsx + ESM + --test 兼容性（不含 native 模块的测试）

  **What to do**:
  - 验证 tsx/esm loader + `--test` 组合可运行不需要 better-sqlite3 的测试文件
  - 运行 file-service 测试（仅依赖 Node 内置模块）：
    ```bash
    node --import tsx/esm --test "apps/desktop/src/main/file-service.test.mjs"
    ```
  - 运行 renderer 测试（纯 TypeScript 逻辑）：
    ```bash
    node --import tsx/esm --test "apps/desktop/src/renderer/lib/fileSyncStatus.test.mjs"
    node --import tsx/esm --test "apps/desktop/src/renderer/lib/editorTabKeyHandling.test.mjs"
    ```

  **Must NOT do**:
  - 不要运行需要 better-sqlite3 的测试（Task 6 单独处理）
  - 不要修改任何测试文件

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 运行命令 + 验证输出

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2（与 Task 6 并行部分，与 Task 7 无关）
  - **Blocks**: Task 6（确认 tsx 工作后再测试 native）
  - **Blocked By**: Task 1, 3, 4

  **References**:
  - `apps/desktop/src/main/file-service.test.mjs` — 不含 better-sqlite3 的测试
  - `apps/desktop/src/renderer/lib/fileSyncStatus.test.mjs` — renderer 测试
  - `apps/desktop/src/renderer/lib/editorTabKeyHandling.test.mjs` — renderer 测试

  **Acceptance Criteria**:
  - [ ] `file-service.test.mjs` 全部测试通过（TAP: pass > 0, fail = 0）
  - [ ] `fileSyncStatus.test.mjs` 全部测试通过
  - [ ] `editorTabKeyHandling.test.mjs` 全部测试通过（如存在）
  - [ ] 无 ERR_UNKNOWN_FILE_EXTENSION 或 ERR_DLOPEN_FAILED 错误

  **QA Scenarios（MANDATORY）**:

  ```
  Scenario: file-service 测试在 tsx 下通过
    Tool: Bash
    Preconditions: tsx 已安装（Task 1），test:main 脚本已配置（Task 3）
    Steps:
      1. 运行: node --import tsx/esm --test "apps/desktop/src/main/file-service.test.mjs"
      2. 检查退出码为 0
      3. 检查 stdout TAP 输出中 fail 数量为 0，pass > 0
    Expected Result: 退出码 0，所有子测试通过
    Failure Indicators: 非零退出码，ERR_UNKNOWN_FILE_EXTENSION，TAP fail > 0
    Evidence: .omo/evidence/task-5-file-service-test.txt

  Scenario: renderer 测试在 tsx 下通过
    Tool: Bash
    Preconditions: tsx 已安装
    Steps:
      1. 运行: node --import tsx/esm --test "apps/desktop/src/renderer/lib/*.test.mjs"
      2. 检查退出码为 0
      3. 检查 stdout TAP 输出中 fail 数量为 0
    Expected Result: 退出码 0，所有 renderer 测试通过
    Failure Indicators: 非零退出码
    Evidence: .omo/evidence/task-5-renderer-tests.txt
  ```

  **Evidence to Capture:**
  - [ ] `task-5-file-service-test.txt` — file-service 测试 TAP 输出
  - [ ] `task-5-renderer-tests.txt` — renderer 测试 TAP 输出

  **Commit**: 无需提交（仅验证任务）

---

- [x] 6. 执行 rebuild:node 并验证含 native 模块的测试

  **What to do**:
  - 执行 `npm -w apps/desktop run rebuild:node` 为系统 Node ABI 重建 better-sqlite3
  - 验证重建后系统 Node 可加载模块：`node -e "const b = require('better-sqlite3'); const db = new b(':memory:'); db.close(); console.log('NATIVE_OK')"`
  - 运行 document-binding-service.test.mjs（需要 native 模块）：
    ```bash
    node --import tsx/esm --test "apps/desktop/src/main/document-binding-service.test.mjs"
    ```
  - 验证所有 25+ 子测试通过

  **Must NOT do**:
  - 不要在这个任务中使用 rebuild:native（那是 Electron 方向）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 运行命令 + 验证输出

  **Parallelization**:
  - **Can Run In Parallel**: NO（需要先完成 rebuild 再验证，且依赖 Task 5 确认 tsx 兼容性）
  - **Parallel Group**: Wave 2（在 Task 5 之后）
  - **Blocks**: Task 7
  - **Blocked By**: Task 5

  **References**:
  - `apps/desktop/src/main/document-binding-service.test.mjs` — 唯一依赖 better-sqlite3 的测试文件
  - `apps/desktop/src/main/db/sqlite.ts` — 实际使用 better-sqlite3 的模块
  - Target ABI: 系统 Node ABI 127（Node v22.14.0）

  **Acceptance Criteria**:
  - [ ] `npm -w apps/desktop run rebuild:node` 退出码 0
  - [ ] `node -e "require('better-sqlite3'); console.log('OK')"` 输出 "OK"
  - [ ] `document-binding-service.test.mjs` 全部子测试通过（pass > 0, fail = 0）
  - [ ] 从 `new Database(':memory:')` 到 `new Database(filePath)` 的所有测试均通过

  **QA Scenarios（MANDATORY）**:

  ```
  Scenario: rebuild:node 后系统 Node 可加载 better-sqlite3
    Tool: Bash
    Preconditions: 已运行 rebuild:node
    Steps:
      1. 运行: node -e "const b = require('better-sqlite3'); const db = new b(':memory:'); const v = db.pragma('user_version'); db.close(); console.log('NATIVE_OK version:', JSON.stringify(v))"
      2. 检查 stdout 包含 "NATIVE_OK version: [{user_version:0}]"
      3. 检查退出码为 0
    Expected Result: better-sqlite3 加载并创建内存数据库，exit 0
    Failure Indicators: ERR_DLOPEN_FAILED、NODE_MODULE_VERSION mismatch
    Evidence: .omo/evidence/task-6-native-load-ok.txt

  Scenario: document-binding-service 测试全部通过
    Tool: Bash
    Preconditions: 已运行 rebuild:node，tsx 已安装
    Steps:
      1. 运行: node --import tsx/esm --test "apps/desktop/src/main/document-binding-service.test.mjs"
      2. 检查退出码为 0
      3. 检查 TAP 输出 fail 数量为 0
    Expected Result: 退出码 0，所有 25+ 子测试通过
    Failure Indicators: 非零退出码，ERR_DLOPEN_FAILED，TAP fail > 0
    Evidence: .omo/evidence/task-6-binding-test-output.txt
  ```

  **Evidence to Capture:**
  - [ ] `task-6-native-load-ok.txt` — native 模块加载验证
  - [ ] `task-6-binding-test-output.txt` — 完整 TAP 测试输出

  **Commit**: 无需提交（仅验证任务）

---

- [x] 7. Electron 回归验证 + 写入审计报告

  **What to do**:
  - 执行 `npm -w apps/desktop run rebuild:native` 为 Electron ABI 重建
  - 验证 Electron 可加载：`$env:ELECTRON_RUN_AS_NODE='1'; npx electron -e "require('better-sqlite3'); console.log('ELECTRON_OK')"`
  - 验证 `npm run typecheck`（无回归）
  - 验证 `npm run desktop:build`（无回归）
  - 写入完整审计报告到 `.agent/report/v1/better-sqlite3-electron-abi-audit.md`

  **Must NOT do**:
  - 不要修改 rebuild:native 脚本（G1）
  - 不要修改源代码文件（G3）
  - 不要运行 npm run desktop:dev（需要完整 Electron GUI，可能超出 scope）

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: 运行验证命令 + 写入 Markdown 报告

  **Parallelization**:
  - **Can Run In Parallel**: NO（需要 Task 6 完成后确认 Node 方向可用，再做 Electron 重建验证）
  - **Parallel Group**: Wave 2（最后执行）
  - **Blocks**: F1-F4
  - **Blocked By**: Task 6

  **References**:
  - `apps/desktop/package.json:14` — `rebuild:native` 脚本
  - `.omo/drafts/better-sqlite3-abi-audit.md` — 草案内容（将转为最终报告）
  - 审计报告要求：版本信息、ABI 对比、根因、修复方案、修改文件、新脚本、验证结果、开发流程、后续建议

  **Acceptance Criteria**:
  - [ ] `npm -w apps/desktop run rebuild:native` 退出码 0
  - [ ] Electron 可加载 better-sqlite3（无 ERR_DLOPEN_FAILED）
  - [ ] `npm run typecheck` 通过
  - [ ] `npm run desktop:build` 通过
  - [ ] 审计报告写入 `.agent/report/v1/better-sqlite3-electron-abi-audit.md`

  **QA Scenarios（MANDATORY）**:

  ```
  Scenario: rebuild:native 后 Electron 可加载模块
    Tool: Bash
    Preconditions: 已运行 rebuild:native
    Steps:
      1. 设置 ELECTRON_RUN_AS_NODE=1
      2. 运行: npx electron -e "const b=require('better-sqlite3'); const db=new b(':memory:'); db.close(); console.log('ELECTRON_OK')"
      3. 检查 stdout 包含 "ELECTRON_OK"
      4. 检查退出码为 0
    Expected Result: Electron 成功加载 better-sqlite3，输出 "ELECTRON_OK"
    Failure Indicators: ERR_DLOPEN_FAILED、非零退出码
    Evidence: .omo/evidence/task-7-electron-load-ok.txt

  Scenario: typecheck + build 无回归
    Tool: Bash
    Preconditions: 所有变更已完成
    Steps:
      1. 运行: npm run typecheck
      2. 检查退出码为 0
      3. 运行: npm run desktop:build
      4. 检查退出码为 0
    Expected Result: 两个命令均退出码 0，无错误
    Failure Indicators: tsc 类型错误、esbuild 构建失败
    Evidence: .omo/evidence/task-7-typecheck-build.txt
  ```

  **Evidence to Capture:**
  - [ ] `task-7-electron-load-ok.txt` — Electron 加载验证
  - [ ] `task-7-typecheck-build.txt` — typecheck + build 输出

  **Commit**: YES（审计报告）
  - Message: `docs: better-sqlite3 Electron ABI audit report`
  - Files: `.agent/report/v1/better-sqlite3-electron-abi-audit.md`

---

## Final Verification Wave（MANDATORY — 所有实现任务之后）

> 4 个审查 agent 并行运行。全部必须 APPROVE。展示合并结果并获取用户明确 "okay" 后才能完成。
>
> **在获取用户明确批准前，不要自动标记 F1-F4 为已完成。**

- [x] F1. **Plan Compliance Audit** — `oracle`
  端到端阅读计划。对每个 "Must Have"：验证实现存在（读取文件、curl 端点、运行命令）。对每个 "Must NOT Have"：在代码库中搜索禁止模式 — 如果找到则标记 file:line 拒绝。检查 .omo/evidence/ 中的证据文件存在。将交付物与计划对比。
  输出：`Must Have [N/N] | Must NOT Have [N/N] | Tasks [N/N] | VERDICT: APPROVE/REJECT`

- [x] F2. **Code Quality Review** — `unspecified-high`
  运行 `npm run typecheck` + `npm run desktop:build`。审查所有变更文件：`as any`/`@ts-ignore`、空 catch、console.log、注释掉的代码、未使用的 import。检查 AI slop：过度注释、过度抽象。
  输出：`Typecheck [PASS/FAIL] | Build [PASS/FAIL] | Files [N clean/N issues] | VERDICT`

- [x] F3. **Real Manual QA** — `unspecified-high`
  从干净状态开始。执行每个任务的每个 QA 场景 — 按精确步骤操作，捕获证据。测试跨任务集成。测试边缘情况：rebuild:node 后 Electron 失败（预期）、rebuild:native 后 Node 失败（预期）、npm install 后二进制状态。保存到 `.omo/evidence/final-qa/`。
  输出：`Scenarios [N/N pass] | Integration [N/N] | Edge Cases [N tested] | VERDICT`

- [x] F4. **Scope Fidelity Check** — `deep`
  对每个任务：读取 "What to do"，读取实际 diff（git log/diff）。验证 1:1 — spec 中构建的所有内容（无缺失），spec 外未构建任何内容（无 creep）。检查 "Must NOT do" 合规性。检测跨任务污染：Task N 触碰 Task M 的文件。标记未记录的变更。
  输出：`Tasks [N/N compliant] | Contamination [CLEAN/N issues] | Unaccounted [CLEAN/N files] | VERDICT`

---

## Commit Strategy

- **Commit 1**: `chore(desktop): add tsx devDependency for Node test runner TS support`
  - Files: `apps/desktop/package.json`, `package-lock.json`
- **Commit 2**: `chore(desktop): add rebuild:node/rebuild:all/test:main scripts`
  - Files: `apps/desktop/package.json`
- **Commit 3**: `docs: better-sqlite3 Electron ABI audit report`
  - Files: `.agent/report/v1/better-sqlite3-electron-abi-audit.md`

---

## Success Criteria

### Verification Commands

```bash
# 1. Node 方向验证
npm -w apps/desktop run rebuild:node
node -e "require('better-sqlite3'); console.log('OK')"
# Expected: "OK"，exit 0

# 2. 测试套件
npm -w apps/desktop run test:main
# Expected: 所有测试通过，exit 0

# 3. Electron 方向验证
npm -w apps/desktop run rebuild:native
$env:ELECTRON_RUN_AS_NODE='1'; npx electron -e "require('better-sqlite3'); console.log('OK')"
# Expected: "OK"，exit 0

# 4. 无回归
npm run typecheck
npm run desktop:build
# Expected: 两个都 exit 0
```

### Final Checklist

- [ ] 所有 "Must Have" 存在（rebuild:node、rebuild:all、test:main、tsx、审计报告）
- [ ] 所有 "Must NOT Have" 不存在（无 postinstall、无源码修改、无 library swap）
- [ ] `npm -w apps/desktop run test:main` 通过
- [ ] `npm run typecheck` 通过
- [ ] `npm run desktop:build` 通过
- [ ] Electron 可加载 better-sqlite3
- [ ] 审计报告已写入

---

## 开发流程文档（Developer Workflow）

### 日常开发
```bash
# 启动时：重建为 Electron ABI（默认状态 — GUI 开发）
npm -w apps/desktop run rebuild:native

# 启动 Electron 开发服务器
npm run desktop:dev
```

### 运行测试
```bash
# 重建为 Node ABI 并运行所有测试
npm -w apps/desktop run rebuild:node
npm -w apps/desktop run test:main

# 测试完切换回 Electron ABI
npm -w apps/desktop run rebuild:native
```

### 注意事项
- ⚠️ `npm install` 后默认二进制为系统 Node ABI — 首次运行 `npm run desktop:dev` 前需 `npm -w apps/desktop run rebuild:native`
- ⚠️ 切换 Node 版本（nvm/fnm）后需重新 `npm -w apps/desktop run rebuild:node`
- ⚠️ 运行测试后需 `npm -w apps/desktop run rebuild:native` 才能启动 Electron
- ✅ `rebuild:native` = Electron ABI 130（Electron 33.4.11 内嵌 Node 20.18.3）
- ✅ `rebuild:node` = 系统 Node ABI（当前 v22.14.0 → ABI 127）
