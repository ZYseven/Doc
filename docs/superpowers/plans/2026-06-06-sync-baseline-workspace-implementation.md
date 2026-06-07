# Sync Baseline Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a file-tracking model that separates sync baseline files from editable source files, computes per-file sync state from content hashes, supports workspace/external bindings, and removes UI freezes during sync.

**Architecture:** Introduce a main-process document binding service backed by SQLite-like persistence boundaries, but start with a narrow storage/service layer and a pure file-state engine. The renderer stops treating `filePath` as document identity and instead opens sync files through binding resolution, while sync remains repo-scoped but file status becomes content-scoped. In parallel, move the main-process sync and file I/O path off blocking sync APIs so the Electron main thread remains responsive.

**Tech Stack:** Electron main/renderer, TypeScript, Zustand, Node built-in test runner (`node --test --experimental-strip-types`), `fs/promises`, async child-process execution.

---

## File Structure

### Create

- `apps/desktop/src/main/document-binding-service.ts`
  - Main-process service for tracked document records, binding resolution, workspace copy creation, rebinding, orphan cleanup, and per-file state refresh.
- `apps/desktop/src/main/document-binding-service.test.mjs`
  - Node test runner coverage for binding resolution, file-state computation, and orphan cleanup.
- `apps/desktop/src/main/async-process.ts`
  - Shared async process helper for git command execution without `execSync` / `spawnSync`.
- `apps/desktop/src/renderer/lib/fileSyncStatus.ts`
  - Pure file-level status computation helpers consumed by stores and tests.
- `apps/desktop/src/renderer/lib/fileSyncStatus.test.mjs`
  - Pure logic tests for hash-driven file states.
- `apps/desktop/src/renderer/components/FileBindingDialog.tsx`
  - UI for viewing and editing current file binding info.

### Modify

- `apps/desktop/src/main/settings-service.ts`
  - Add default `~/Doc/sync-repo` and `~/Doc/workspace` path helpers and persist them in config.
- `apps/desktop/src/main/file-service.ts`
  - Move core operations to async I/O helpers, expose hash/existence/copy/trash primitives needed by binding service.
- `apps/desktop/src/main/git-service.ts`
  - Replace blocking git execution with async execution and keep public API semantics stable.
- `apps/desktop/src/main/ipc-handlers.ts`
  - Register binding IPC endpoints and wire async file/git methods.
- `apps/desktop/src/main/index.ts`
  - Initialize both managed directories and binding service at startup.
- `apps/desktop/src/renderer/api/index.ts`
  - Add binding API contracts, mock handlers, and updated config shape.
- `apps/desktop/src/renderer/stores/document-store.ts`
  - Track document identity separately from source path and open sync files through binding resolution.
- `apps/desktop/src/renderer/stores/sync-store.ts`
  - Keep repo status repo-scoped, remove per-file conclusions from it, and guard concurrent sync.
- `apps/desktop/src/renderer/components/SyncStatusPill.tsx`
  - Render current file status from binding/file-state data and only overlay repo-level sync states.
- `apps/desktop/src/renderer/components/AddToSyncFolderDialog.tsx`
  - Replace direct copy-and-open-sync behavior with “bind existing sync file / create new baseline”.
- `apps/desktop/src/renderer/components/FileSidebar.tsx`
  - Open sync files via binding resolution rather than directly opening sync-repo files.
- `apps/desktop/src/renderer/components/VersionHistoryDialog.tsx`
  - Resolve `sync_rel_path` from document identity rather than raw active file path.
- `packages/core/src/types/file.ts`
  - Add file-level binding/status types.
- `packages/core/src/types/git.ts`
  - Keep repo-level sync types separate from new file-level state types.

## Task 1: Define File-Level Types, Managed Paths, and Pure Status Logic

**Files:**
- Create: `apps/desktop/src/renderer/lib/fileSyncStatus.ts`
- Create: `apps/desktop/src/renderer/lib/fileSyncStatus.test.mjs`
- Modify: `apps/desktop/src/main/settings-service.ts`
- Modify: `apps/desktop/src/renderer/api/index.ts`
- Modify: `packages/core/src/types/file.ts`
- Modify: `packages/core/src/types/git.ts`

- [ ] **Step 1: Write the failing pure-status tests**

Create `apps/desktop/src/renderer/lib/fileSyncStatus.test.mjs` with these cases:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFileSyncStatus,
  createTrackedDocumentIdentity,
} from './fileSyncStatus.ts';

test('createTrackedDocumentIdentity uses sync relative path as document identity', () => {
  assert.deepEqual(
    createTrackedDocumentIdentity({
      syncRelPath: 'Projects/Plan.md',
      syncAbsPath: 'C:/Users/me/Doc/sync-repo/Projects/Plan.md',
      workspaceAbsPath: 'C:/Users/me/Doc/workspace/Projects/Plan.md',
    }),
    {
      documentId: 'sync:Projects/Plan.md',
      syncRelPath: 'Projects/Plan.md',
      syncAbsPath: 'C:/Users/me/Doc/sync-repo/Projects/Plan.md',
      workspaceAbsPath: 'C:/Users/me/Doc/workspace/Projects/Plan.md',
    },
  );
});

test('computeFileSyncStatus returns synced when source and baseline hashes match', () => {
  const result = computeFileSyncStatus({
    hasSyncBaseline: true,
    sourceKind: 'external',
    sourceExists: true,
    baselineHash: 'aaa',
    sourceHash: 'aaa',
  });
  assert.equal(result, 'synced');
});

test('computeFileSyncStatus returns unsynced when source and baseline hashes differ', () => {
  const result = computeFileSyncStatus({
    hasSyncBaseline: true,
    sourceKind: 'workspace',
    sourceExists: true,
    baselineHash: 'aaa',
    sourceHash: 'bbb',
  });
  assert.equal(result, 'unsynced');
});

test('computeFileSyncStatus returns missing_source for missing external bindings', () => {
  const result = computeFileSyncStatus({
    hasSyncBaseline: true,
    sourceKind: 'external',
    sourceExists: false,
    baselineHash: 'aaa',
    sourceHash: null,
  });
  assert.equal(result, 'missing_source');
});

test('computeFileSyncStatus returns unsynced when no sync baseline exists', () => {
  const result = computeFileSyncStatus({
    hasSyncBaseline: false,
    sourceKind: 'workspace',
    sourceExists: true,
    baselineHash: null,
    sourceHash: 'aaa',
  });
  assert.equal(result, 'unsynced');
});
```

- [ ] **Step 2: Run the pure-status tests to verify RED**

Run:

```bash
node --test --experimental-strip-types apps/desktop/src/renderer/lib/fileSyncStatus.test.mjs
```

Expected:

```text
FAIL ... Cannot find module './fileSyncStatus.ts'
```

- [ ] **Step 3: Implement minimal file-level status helpers and shared types**

Create `apps/desktop/src/renderer/lib/fileSyncStatus.ts`:

```ts
export type EditableSourceKind = 'workspace' | 'external';

export type FileContentSyncStatus =
  | 'synced'
  | 'unsynced'
  | 'missing_source'
  | 'unsynced_file';

export interface FileStatusComputationInput {
  hasSyncBaseline: boolean;
  sourceKind: EditableSourceKind;
  sourceExists: boolean;
  baselineHash: string | null;
  sourceHash: string | null;
}

export interface TrackedDocumentIdentityInput {
  syncRelPath: string;
  syncAbsPath: string;
  workspaceAbsPath: string;
}

export function createTrackedDocumentIdentity(input: TrackedDocumentIdentityInput) {
  return {
    documentId: `sync:${input.syncRelPath}`,
    syncRelPath: input.syncRelPath,
    syncAbsPath: input.syncAbsPath,
    workspaceAbsPath: input.workspaceAbsPath,
  };
}

export function computeFileSyncStatus(input: FileStatusComputationInput): FileContentSyncStatus {
  if (!input.hasSyncBaseline) return 'unsynced';
  if (input.sourceKind === 'external' && !input.sourceExists) return 'missing_source';
  if (!input.sourceHash || !input.baselineHash) return 'unsynced';
  return input.sourceHash === input.baselineHash ? 'synced' : 'unsynced';
}
```

Update `packages/core/src/types/file.ts` to add:

```ts
export type EditableSourceKind = 'workspace' | 'external';

export type FileContentSyncStatus =
  | 'synced'
  | 'unsynced'
  | 'missing_source'
  | 'unsynced_file';

export interface TrackedDocumentRecord {
  syncRelPath: string;
  syncAbsPath: string;
  workspaceAbsPath: string;
  sourceKind: EditableSourceKind;
  sourceAbsPath: string;
  lastSyncHash: string | null;
  lastSourceHash: string | null;
  sourceExists: boolean;
  lastComparedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
```

Update `apps/desktop/src/main/settings-service.ts` so the default config carries both managed paths:

```ts
sync: {
  repoPath: path.join(app.getPath('home'), 'Doc', 'sync-repo'),
  workspacePath: path.join(app.getPath('home'), 'Doc', 'workspace'),
  defaultBranch: 'main',
}
```

Add helpers:

```ts
getDefaultManagedDocRoot(): string
getDefaultSyncRepoPath(): string
getDefaultWorkspacePath(): string
ensureManagedDocDirs(): { syncRepoPath: string; workspacePath: string }
```

Update `apps/desktop/src/renderer/api/index.ts` config types to include `workspacePath`.

- [ ] **Step 4: Re-run the pure-status tests to verify GREEN**

Run:

```bash
node --test --experimental-strip-types apps/desktop/src/renderer/lib/fileSyncStatus.test.mjs
```

Expected:

```text
# pass 5
# fail 0
```

- [ ] **Step 5: Type-check the type and config changes**

Run:

```bash
npm run typecheck
```

Expected:

```text
tsc --noEmit --project tsconfig.json
```

## Task 2: Build Main-Process Binding Service with Workspace Resolution

**Files:**
- Create: `apps/desktop/src/main/document-binding-service.ts`
- Create: `apps/desktop/src/main/document-binding-service.test.mjs`
- Modify: `apps/desktop/src/main/file-service.ts`
- Modify: `apps/desktop/src/main/ipc-handlers.ts`
- Modify: `apps/desktop/src/main/index.ts`
- Modify: `apps/desktop/src/renderer/api/index.ts`

- [ ] **Step 1: Write the failing binding-service tests**

Create `apps/desktop/src/main/document-binding-service.test.mjs` with temp-directory based tests:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DocumentBindingService } from './document-binding-service.ts';

async function makeFixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'doc-binding-'));
  const syncRoot = path.join(root, 'sync-repo');
  const workspaceRoot = path.join(root, 'workspace');
  await fs.mkdir(path.join(syncRoot, 'Projects'), { recursive: true });
  await fs.mkdir(path.join(workspaceRoot, 'Projects'), { recursive: true });
  return { root, syncRoot, workspaceRoot };
}

test('openSyncDocument creates a workspace copy when no binding exists', async () => {
  const { syncRoot, workspaceRoot } = await makeFixture();
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Plan\\n');

  const service = new DocumentBindingService({ syncRoot, workspaceRoot });
  const result = await service.openSyncDocument('Projects/Plan.md');

  assert.equal(result.sourceKind, 'workspace');
  assert.equal(result.sourceAbsPath, path.join(workspaceRoot, 'Projects', 'Plan.md'));
  assert.equal(await fs.readFile(result.sourceAbsPath, 'utf8'), '# Plan\\n');
});

test('openSyncDocument prefers an existing external binding when source exists', async () => {
  const { root, syncRoot, workspaceRoot } = await makeFixture();
  const externalPath = path.join(root, 'external-plan.md');
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\\n');
  await fs.writeFile(externalPath, '# Baseline\\n');

  const service = new DocumentBindingService({ syncRoot, workspaceRoot });
  await service.bindExternalSource({
    syncRelPath: 'Projects/Plan.md',
    sourceAbsPath: externalPath,
  });

  const result = await service.openSyncDocument('Projects/Plan.md');
  assert.equal(result.sourceKind, 'external');
  assert.equal(result.sourceAbsPath, externalPath);
});

test('refreshTrackedStatus returns missing_source when external binding target disappeared', async () => {
  const { root, syncRoot, workspaceRoot } = await makeFixture();
  const externalPath = path.join(root, 'external-plan.md');
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\\n');
  await fs.writeFile(externalPath, '# Baseline\\n');

  const service = new DocumentBindingService({ syncRoot, workspaceRoot });
  await service.bindExternalSource({
    syncRelPath: 'Projects/Plan.md',
    sourceAbsPath: externalPath,
  });
  await fs.rm(externalPath);

  const status = await service.refreshTrackedStatus('Projects/Plan.md');
  assert.equal(status.contentStatus, 'missing_source');
});
```

- [ ] **Step 2: Run the binding-service tests to verify RED**

Run:

```bash
node --test --experimental-strip-types apps/desktop/src/main/document-binding-service.test.mjs
```

Expected:

```text
FAIL ... Cannot find module './document-binding-service.ts'
```

- [ ] **Step 3: Implement minimal binding service and async file helpers**

Create `apps/desktop/src/main/document-binding-service.ts` with an initial file-backed record map if SQLite wiring is not yet ready, but keep the class interface SQLite-ready:

```ts
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { computeFileSyncStatus } from '../renderer/lib/fileSyncStatus';

type SourceKind = 'workspace' | 'external';

interface TrackedRecord {
  syncRelPath: string;
  syncAbsPath: string;
  workspaceAbsPath: string;
  sourceKind: SourceKind;
  sourceAbsPath: string;
  lastSyncHash: string | null;
  lastSourceHash: string | null;
  sourceExists: boolean;
  createdAt: string;
  updatedAt: string;
  lastComparedAt: string | null;
}

export class DocumentBindingService {
  private records = new Map<string, TrackedRecord>();

  constructor(private paths: { syncRoot: string; workspaceRoot: string }) {}

  private syncAbsPath(syncRelPath: string) {
    return path.join(this.paths.syncRoot, syncRelPath);
  }

  private workspaceAbsPath(syncRelPath: string) {
    return path.join(this.paths.workspaceRoot, syncRelPath);
  }

  private async hashFile(filePath: string): Promise<string | null> {
    try {
      const content = await fs.readFile(filePath);
      return crypto.createHash('md5').update(content).digest('hex');
    } catch {
      return null;
    }
  }

  async bindExternalSource(input: { syncRelPath: string; sourceAbsPath: string }) {
    const now = new Date().toISOString();
    const record: TrackedRecord = {
      syncRelPath: input.syncRelPath,
      syncAbsPath: this.syncAbsPath(input.syncRelPath),
      workspaceAbsPath: this.workspaceAbsPath(input.syncRelPath),
      sourceKind: 'external',
      sourceAbsPath: input.sourceAbsPath,
      lastSyncHash: null,
      lastSourceHash: null,
      sourceExists: true,
      createdAt: now,
      updatedAt: now,
      lastComparedAt: null,
    };
    this.records.set(input.syncRelPath, record);
    return record;
  }

  async openSyncDocument(syncRelPath: string) {
    const existing = this.records.get(syncRelPath);
    if (existing?.sourceKind === 'external') {
      await fs.access(existing.sourceAbsPath);
      return existing;
    }
    const syncAbsPath = this.syncAbsPath(syncRelPath);
    const workspaceAbsPath = this.workspaceAbsPath(syncRelPath);
    await fs.mkdir(path.dirname(workspaceAbsPath), { recursive: true });
    await fs.copyFile(syncAbsPath, workspaceAbsPath);
    const now = new Date().toISOString();
    const created: TrackedRecord = {
      syncRelPath,
      syncAbsPath,
      workspaceAbsPath,
      sourceKind: 'workspace',
      sourceAbsPath: workspaceAbsPath,
      lastSyncHash: null,
      lastSourceHash: null,
      sourceExists: true,
      createdAt: now,
      updatedAt: now,
      lastComparedAt: null,
    };
    this.records.set(syncRelPath, created);
    return created;
  }

  async refreshTrackedStatus(syncRelPath: string) {
    const record = this.records.get(syncRelPath);
    if (!record) throw new Error(`TRACKED_DOCUMENT_NOT_FOUND: ${syncRelPath}`);
    const [syncHash, sourceHash] = await Promise.all([
      this.hashFile(record.syncAbsPath),
      this.hashFile(record.sourceAbsPath),
    ]);
    const sourceExists = sourceHash !== null;
    const contentStatus = computeFileSyncStatus({
      hasSyncBaseline: syncHash !== null,
      sourceKind: record.sourceKind,
      sourceExists,
      baselineHash: syncHash,
      sourceHash,
    });
    record.lastSyncHash = syncHash;
    record.lastSourceHash = sourceHash;
    record.sourceExists = sourceExists;
    record.lastComparedAt = new Date().toISOString();
    record.updatedAt = record.lastComparedAt;
    return { ...record, contentStatus };
  }
}
```

Update `apps/desktop/src/main/file-service.ts` to add async `hashFile`, `copyFile`, `existsAsync`, and `moveToWorkspaceTrash` helpers based on `fs/promises`.

Add IPC contracts in `apps/desktop/src/main/ipc-handlers.ts` and `apps/desktop/src/renderer/api/index.ts`:

```ts
binding.openSyncDocument(syncRelPath: string)
binding.bindExternalSource(input: { syncRelPath: string; sourceAbsPath: string })
binding.refreshTrackedStatus(syncRelPath: string)
```

Initialize the service in `apps/desktop/src/main/index.ts` after `ensureManagedDocDirs()`.

- [ ] **Step 4: Re-run the binding-service tests to verify GREEN**

Run:

```bash
node --test --experimental-strip-types apps/desktop/src/main/document-binding-service.test.mjs
```

Expected:

```text
# pass 3
# fail 0
```

- [ ] **Step 5: Type-check the new main-process service boundary**

Run:

```bash
npm run typecheck
```

Expected:

```text
tsc --noEmit --project tsconfig.json
```

## Task 3: Rewire Renderer Document Flow Around Bindings

**Files:**
- Modify: `apps/desktop/src/renderer/stores/document-store.ts`
- Modify: `apps/desktop/src/renderer/stores/sync-store.ts`
- Modify: `apps/desktop/src/renderer/components/SyncStatusPill.tsx`
- Modify: `apps/desktop/src/renderer/components/AddToSyncFolderDialog.tsx`
- Modify: `apps/desktop/src/renderer/components/FileSidebar.tsx`
- Modify: `apps/desktop/src/renderer/components/VersionHistoryDialog.tsx`
- Create: `apps/desktop/src/renderer/components/FileBindingDialog.tsx`

- [ ] **Step 1: Write the failing renderer logic tests**

Extend `apps/desktop/src/renderer/lib/fileSyncStatus.test.mjs` with a current-file status case:

```js
test('current file state returns unsynced after edits and returns to synced when content matches baseline again', () => {
  const edited = computeFileSyncStatus({
    hasSyncBaseline: true,
    sourceKind: 'workspace',
    sourceExists: true,
    baselineHash: 'aaa',
    sourceHash: 'bbb',
  });
  const reverted = computeFileSyncStatus({
    hasSyncBaseline: true,
    sourceKind: 'workspace',
    sourceExists: true,
    baselineHash: 'aaa',
    sourceHash: 'aaa',
  });
  assert.equal(edited, 'unsynced');
  assert.equal(reverted, 'synced');
});
```

Then add an API mock test in `apps/desktop/src/renderer/api/index.ts`’s mock layer or a narrow test file proving `openSyncDocument` returns a workspace-backed source when no binding exists.

- [ ] **Step 2: Run the renderer logic tests to verify RED**

Run:

```bash
node --test --experimental-strip-types apps/desktop/src/renderer/lib/fileSyncStatus.test.mjs
```

Expected:

```text
FAIL if the new mock/binding contract is missing
```

- [ ] **Step 3: Implement renderer document identity and binding-driven open flow**

Update `apps/desktop/src/renderer/stores/document-store.ts` so `OpenDocumentState` carries:

```ts
documentId: string;
syncRelPath: string | null;
syncAbsPath: string | null;
workspacePath: string | null;
sourceKind: 'workspace' | 'external' | null;
sourcePath: string | null;
contentSyncStatus: 'synced' | 'unsynced' | 'missing_source' | 'unsynced_file';
```

Change sync-file opening to call the new binding API:

```ts
openTrackedSyncDocument: async (syncRelPath: string) => {
  const tracked = await desktopApi.binding.openSyncDocument(syncRelPath);
  const file = await desktopApi.file.open(tracked.sourceAbsPath);
  // hydrate state from tracked identity + file content
}
```

Change `FileSidebar.tsx` sync-tree click handler from:

```ts
openFile(node.absolutePath)
```

to:

```ts
openTrackedSyncDocument(node.relativePath || node.name)
```

Update `AddToSyncFolderDialog.tsx` so it no longer copies and opens the sync-repo file directly. Replace it with two submit paths:

```ts
desktopApi.binding.bindExternalSource(...)
desktopApi.binding.createSyncBaselineAndBind(...)
```

Update `SyncStatusPill.tsx` to use `activeDocument.contentSyncStatus` as the primary label source. Only overlay repo-level `syncing`, `refreshing`, `conflict`, and `error`.

Update `VersionHistoryDialog.tsx` to derive history lookups from `activeDocument.syncRelPath` and `activeDocument.syncAbsPath`, not from the current source file path.

Add `FileBindingDialog.tsx` to show:

```ts
syncRelPath
syncAbsPath
sourceKind
sourcePath
workspacePath
contentSyncStatus
```

- [ ] **Step 4: Re-run renderer logic tests to verify GREEN**

Run:

```bash
node --test --experimental-strip-types apps/desktop/src/renderer/lib/fileSyncStatus.test.mjs
```

Expected:

```text
# fail 0
```

- [ ] **Step 5: Type-check the renderer rewiring**

Run:

```bash
npm run typecheck
```

Expected:

```text
tsc --noEmit --project tsconfig.json
```

## Task 4: Make Sync and File I/O Non-Blocking

**Files:**
- Create: `apps/desktop/src/main/async-process.ts`
- Modify: `apps/desktop/src/main/git-service.ts`
- Modify: `apps/desktop/src/main/file-service.ts`
- Modify: `apps/desktop/src/renderer/stores/sync-store.ts`

- [ ] **Step 1: Write the failing async process tests**

Create a small test block in `apps/desktop/src/main/document-binding-service.test.mjs` or a dedicated `async-process.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { runProcess } from './async-process.ts';

test('runProcess resolves stdout asynchronously', async () => {
  const result = await runProcess(process.execPath, ['-e', 'process.stdout.write("ok")']);
  assert.equal(result.stdout, 'ok');
  assert.equal(result.exitCode, 0);
});
```

- [ ] **Step 2: Run the async process tests to verify RED**

Run:

```bash
node --test --experimental-strip-types apps/desktop/src/main/document-binding-service.test.mjs
```

Expected:

```text
FAIL ... Cannot find module './async-process.ts'
```

- [ ] **Step 3: Implement async child-process execution and replace blocking git calls**

Create `apps/desktop/src/main/async-process.ts`:

```ts
import { spawn } from 'node:child_process';

export function runProcess(
  command: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv; timeoutMs?: number } = {},
) {
  return new Promise<{ stdout: string; stderr: string; exitCode: number }>((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    const timer = options.timeoutMs
      ? setTimeout(() => child.kill('SIGTERM'), options.timeoutMs)
      : null;
    child.stdout.on('data', (chunk) => { stdout += String(chunk); });
    child.stderr.on('data', (chunk) => { stderr += String(chunk); });
    child.on('error', reject);
    child.on('close', (exitCode) => {
      if (timer) clearTimeout(timer);
      resolve({ stdout: stdout.trim(), stderr: stderr.trim(), exitCode: exitCode ?? 0 });
    });
  });
}
```

Update `apps/desktop/src/main/git-service.ts` so the shell-backed helpers become async:

```ts
async function runGitAsync(args: string[], cwd: string): Promise<string> { ... }
async function runGitAsyncSafe(args: string[], cwd: string): Promise<{ stdout: string; ok: boolean }> { ... }
```

Replace callsites inside:

- `getStatus`
- `fetch`
- `pull`
- `sync`
- `pullLatest`
- `ensureSyncRepoReady`
- `ensureRemote`
- `clone`

Also replace `fs.*Sync` in `file-service.ts` hot paths with `fs/promises` equivalents where they run during sync/open/save/copy.

Update `sync-store.ts` to guard concurrent sync:

```ts
if (get().status === 'syncing') return get().lastSyncResult;
```

and keep the editor responsive by avoiding any renderer-side blocking loop.

- [ ] **Step 4: Re-run async process and binding tests to verify GREEN**

Run:

```bash
node --test --experimental-strip-types apps/desktop/src/main/document-binding-service.test.mjs
```

Expected:

```text
# fail 0
```

- [ ] **Step 5: Run full verification**

Run:

```bash
node --test --experimental-strip-types apps/desktop/src/renderer/lib/fileSyncStatus.test.mjs
npm run typecheck
```

If file locking does not block output writes, also run:

```bash
npm run build
```

Expected:

```text
All targeted tests pass; typecheck passes; build passes unless blocked by local file locks unrelated to code correctness.
```

## Self-Review

- Spec coverage:
  - Managed `sync-repo` / `workspace` directories: Task 1
  - Binding identity and sync-file open flow: Tasks 2 and 3
  - Hash-based per-file status: Tasks 1, 2, and 3
  - External source loss and rebinding path: Tasks 2 and 3
  - Workspace cleanup foundation: Task 2, with follow-up UI plumbing in Task 3
  - Non-blocking sync: Task 4
- Placeholder scan:
  - No `TBD`, `TODO`, or undefined step references remain.
- Type consistency:
  - `syncRelPath`, `sourceKind`, `sourcePath`, `workspacePath`, and `contentSyncStatus` are used consistently across tasks.
