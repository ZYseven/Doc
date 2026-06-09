import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { GitService } from '../src/main/git-service.ts';

// --------------- helpers ---------------

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mainDir = path.resolve(__dirname, '..', 'src', 'main');

function readMainSource(filename: string): string {
  return fs.readFileSync(path.join(mainDir, filename), 'utf-8');
}

// ============================================================================
// Test 1 — createWindow called BEFORE ensureSyncRepoReady (NOT awaited)
// ============================================================================

test('createWindow before ensureSyncRepoReady', async (t) => {
  const source = readMainSource('index.ts');

  // Locate the createWindow call inside app.whenReady().then(...)
  const createWindowIdx = source.indexOf('await createWindow()');
  // Locate the prepareSyncRepoInBackground CALL site (not the function definition).
  // Use the setTimeout wrapper to uniquely identify the deferred call.
  const prepareBgCallIdx = source.indexOf('setTimeout(() => prepareSyncRepoInBackground()');

  assert.ok(createWindowIdx !== -1, 'createWindow() must be called in app.whenReady handler');
  assert.ok(prepareBgCallIdx !== -1, 'prepareSyncRepoInBackground() must be called via setTimeout in app.whenReady handler');

  // Structural assertion: createWindow appears BEFORE prepareSyncRepoInBackground call
  assert.ok(
    createWindowIdx < prepareBgCallIdx,
    'createWindow() must be called BEFORE prepareSyncRepoInBackground() — ' +
    'the window is created first, sync repo init is deferred via setTimeout(0)',
  );

  // Verify that ensureSyncRepoReady is called inside prepareSyncRepoInBackground,
  // NOT directly in app.whenReady — meaning it runs after createWindow completes.
  // Use 'app.on('window-all-closed'' as the boundary for the whenReady handler block.
  const whenReadyStart = source.indexOf("app.whenReady().then(");
  const whenReadyEnd = source.indexOf("app.on('window-all-closed'", whenReadyStart);
  const whenReadyBody = source.substring(whenReadyStart, whenReadyEnd > 0 ? whenReadyEnd : undefined);

  // ensureSyncRepoReady should NOT appear inside the app.whenReady body directly
  // (it's only called inside prepareSyncRepoInBackground, which is fire-and-forget)
  const ensureSyncInWhenReady = whenReadyBody.includes('ensureSyncRepoReady');
  assert.ok(
    !ensureSyncInWhenReady,
    'ensureSyncRepoReady must NOT be called directly inside app.whenReady — ' +
    'it is deferred into prepareSyncRepoInBackground via setTimeout(0)',
  );

  // Confirm that createWindow is awaited, but prepareSyncRepoInBackground is NOT awaited
  assert.ok(
    whenReadyBody.includes('await createWindow()'),
    'createWindow() is awaited — the window is fully created before repo init begins',
  );

  // Verify the fire-and-forget pattern: setTimeout(() => prepareSyncRepoInBackground(), 0)
  const setTimeoutLine = source.substring(
    source.lastIndexOf('\n', prepareBgCallIdx),
    source.indexOf('\n', prepareBgCallIdx + 1),
  );
  assert.ok(
    setTimeoutLine.includes('setTimeout'),
    'prepareSyncRepoInBackground must be scheduled via setTimeout(0) — fire-and-forget, not awaited',
  );
});

// ============================================================================
// Test 2 — sync-repo:ready-state event sequence
// ============================================================================

test('sync-repo:ready-state event sequence', async (t) => {
  const source = readMainSource('index.ts');

  // Extract prepareSyncRepoInBackground function body
  const funcStart = source.indexOf('async function prepareSyncRepoInBackground()');
  assert.ok(funcStart !== -1, 'prepareSyncRepoInBackground function must exist');

  // Find the next top-level function or app.whenReady call to bound the function body
  const nextTopLevel = source.indexOf('\napp.whenReady', funcStart + 10);
  const funcBody = source.substring(funcStart, nextTopLevel > 0 ? nextTopLevel : undefined);

  // 1) 'preparing' is sent synchronously, BEFORE the first await
  const preparingIdx = funcBody.indexOf("state: 'preparing'");
  const firstAwaitIdx = funcBody.indexOf('await ');

  assert.ok(preparingIdx !== -1, "Must send sync-repo:ready-state with state: 'preparing'");
  assert.ok(
    preparingIdx < firstAwaitIdx,
    "'preparing' state must be sent BEFORE any await — it fires synchronously at function entry",
  );

  // 2) 'ready' is sent on the success path
  const readyIdx = funcBody.indexOf("state: 'ready'");
  assert.ok(readyIdx !== -1, "Must send sync-repo:ready-state with state: 'ready' on success");

  // 3) 'error' is sent on the error path (both in try-catch and in needs_user_action branch)
  const errorIdx = funcBody.indexOf("state: 'error'");
  assert.ok(errorIdx !== -1, "Must send sync-repo:ready-state with state: 'error' on failure");

  // 4) Event order: preparing → (async work) → ready or error
  // 'ready' comes after 'preparing' (after async resolution)
  assert.ok(
    readyIdx > preparingIdx,
    "'ready' must be sent after 'preparing' — the flow is: preparing → (work) → ready",
  );

  // 5) There is a catch block that also sends 'error'
  const catchIdx = funcBody.indexOf('catch (err');
  assert.ok(catchIdx !== -1, 'Must have a catch block for error handling');
  const catchBody = funcBody.substring(catchIdx);
  assert.ok(
    catchBody.includes("state: 'error'"),
    'Catch block must send error state to renderer',
  );

  // 6) Verify the function signature includes the expected pattern
  assert.ok(
    funcBody.includes('getConfig()'),
    'prepareSyncRepoInBackground reads config via settingsService.getConfig()',
  );
  assert.ok(
    funcBody.includes('ensureSyncRepoReady'),
    'prepareSyncRepoInBackground calls gitService.ensureSyncRepoReady',
  );
});

// ============================================================================
// Test 3 — ensureSyncRepoReady does NOT call git pull
// ============================================================================

test('no auto git pull on startup', async (t) => {
  const source = readMainSource('git-service.ts');

  // Find ensureSyncRepoReady method body
  const methodStart = source.indexOf('async ensureSyncRepoReady(');
  assert.ok(methodStart !== -1, 'ensureSyncRepoReady method must exist in GitService');

  // Find the next method as boundary: '  async initRepo' (with deprecation comment above)
  const nextMethod = source.indexOf('  async initRepo', methodStart);
  assert.ok(nextMethod > methodStart, 'initRepo method must follow ensureSyncRepoReady');

  const methodBody = source.substring(methodStart, nextMethod);

  // Assert: ensureSyncRepoReady must NOT call this.pull (or any variant)
  const hasPullCall =
    /\bpull\s*\(/.test(methodBody) ||
    methodBody.includes('.pull(') ||
    methodBody.includes('this.pull');

  assert.ok(
    !hasPullCall,
    'ensureSyncRepoReady must NOT call git pull — ' +
    'it only validates the repo, sets up the remote, and clones if needed',
  );

  // Verify positive: the method does call expected setup functions (NOT pull)
  assert.ok(
    methodBody.includes('ensureRemote'),
    'ensureSyncRepoReady should call ensureRemote to configure git remote origin',
  );
  assert.ok(
    methodBody.includes('getStatus'),
    'ensureSyncRepoReady should call getStatus to check repo health',
  );

  // Confirm that the only git operations are: clone, remote config, status check
  // (clone is for initial setup; ensureRemote is for origin URL; getStatus checks health)
  // None of these trigger a pull/merge
  const gitOpsInMethod = [
    'ensureRemote',
    'getStatus',
    'isGitRepo',
    'hasHead',
    'isDirectoryEmpty',
  ];
  for (const op of gitOpsInMethod) {
    assert.ok(
      methodBody.includes(op),
      `ensureSyncRepoReady should use ${op} for repo validation/setup`,
    );
  }

  // Explicitly verify 'pull' does NOT appear anywhere in this method
  const pullWordCount = (methodBody.match(/\bpull\b/gi) || []).length;
  assert.equal(
    pullWordCount,
    0,
    `The word "pull" must not appear in ensureSyncRepoReady body (found ${pullWordCount} times)`,
  );
});

// ============================================================================
// Test 4 — no crash when remoteUrl is not configured
// ============================================================================

test('no crash without remoteUrl configured', async (t) => {
  const gitService = new GitService();

  // Use a temp directory that doesn't exist yet
  const tmpDir = path.join(os.tmpdir(), `startup-flow-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);

  try {
    // remoteUrl is an empty string (falsy) — ensureSyncRepoReady must handle gracefully
    const result = await gitService.ensureSyncRepoReady(tmpDir, {
      remoteUrl: '', // ← no remote configured
      username: 'Doc User',
      email: 'doc@local',
      deviceName: 'Desktop',
      defaultBranch: 'main',
    });

    assert.equal(
      result.status,
      'no_remote',
      'Must return status "no_remote" when remoteUrl is falsy',
    );
    assert.ok(
      result.message && result.message.length > 0,
      'Must include a descriptive message for the no-remote state',
    );

    // Verify the directory was created (the service ensures the dir exists)
    assert.ok(
      fs.existsSync(tmpDir),
      'Sync repo directory must be created even without a remote URL configured',
    );

    // Verify no .git directory was created (no git init without remote)
    const gitDir = path.join(tmpDir, '.git');
    assert.ok(
      !fs.existsSync(gitDir),
      'No .git directory must be created when remoteUrl is not configured — no git init',
    );
  } finally {
    // Cleanup temp directory
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // best effort cleanup
    }
  }
});

// ============================================================================
// Additional edge-case: undefined remoteUrl should also be handled
// ============================================================================

test('no crash with explicitly undefined remoteUrl', async (t) => {
  const gitService = new GitService();
  const tmpDir = path.join(os.tmpdir(), `startup-flow-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);

  try {
    // Cast to bypass TS type check — tests real-world falsy handling
    const config = {
      remoteUrl: undefined as unknown as string,
      username: 'Doc User',
      email: 'doc@local',
      deviceName: 'Desktop',
      defaultBranch: 'main',
    };

    const result = await gitService.ensureSyncRepoReady(tmpDir, config);

    assert.equal(
      result.status,
      'no_remote',
      'Must return status "no_remote" when remoteUrl is undefined',
    );
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // best effort cleanup
    }
  }
});
