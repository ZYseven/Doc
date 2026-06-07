import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFileSyncStatus,
  createTrackedDocumentIdentity,
  extractTrackedContentStatus,
  buildTrackedStatusUpdate,
  computeSyncRelPath,
  normalizeSyncRelPath,
  isMarkdownLikeName,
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

test('computeFileSyncStatus returns unsynced_file when no sync baseline exists', () => {
  const result = computeFileSyncStatus({
    hasSyncBaseline: false,
    sourceKind: 'workspace',
    sourceExists: true,
    baselineHash: null,
    sourceHash: 'aaa',
  });
  assert.equal(result, 'unsynced_file');
});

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

test('computeFileSyncStatus for external with matching hash returns synced', () => {
  const result = computeFileSyncStatus({
    hasSyncBaseline: true,
    sourceKind: 'external',
    sourceExists: true,
    baselineHash: 'abc123',
    sourceHash: 'abc123',
  });
  assert.equal(result, 'synced');
});

test('computeFileSyncStatus for external with different hash returns unsynced', () => {
  const result = computeFileSyncStatus({
    hasSyncBaseline: true,
    sourceKind: 'external',
    sourceExists: true,
    baselineHash: 'abc123',
    sourceHash: 'def456',
  });
  assert.equal(result, 'unsynced');
});

test('extractTrackedContentStatus returns synced from refresh result', () => {
  assert.equal(extractTrackedContentStatus({ contentStatus: 'synced' }), 'synced');
});

test('extractTrackedContentStatus returns unsynced from refresh result', () => {
  assert.equal(extractTrackedContentStatus({ contentStatus: 'unsynced' }), 'unsynced');
});

test('extractTrackedContentStatus returns missing_source from refresh result', () => {
  assert.equal(extractTrackedContentStatus({ contentStatus: 'missing_source' }), 'missing_source');
});

test('extractTrackedContentStatus returns undefined for null input', () => {
  assert.equal(extractTrackedContentStatus(null), undefined);
});

test('extractTrackedContentStatus returns undefined for unknown status', () => {
  assert.equal(extractTrackedContentStatus({ contentStatus: 'garbage' }), undefined);
});

test('buildTrackedStatusUpdate returns update when active doc has not changed', () => {
  const result = buildTrackedStatusUpdate('doc-a', 'doc-a', 'doc-a', 'synced');
  assert.deepEqual(result, { docId: 'doc-a', contentStatus: 'synced' });
});

test('buildTrackedStatusUpdate returns null when active doc changed (race guard)', () => {
  const result = buildTrackedStatusUpdate('doc-a', 'doc-a', 'doc-b', 'synced');
  assert.equal(result, null);
});

test('buildTrackedStatusUpdate returns null when active doc changed to null', () => {
  const result = buildTrackedStatusUpdate('doc-a', 'doc-a', null, 'unsynced');
  assert.equal(result, null);
});

test('buildTrackedStatusUpdate returns update when expected and current are both null', () => {
  const result = buildTrackedStatusUpdate('doc-a', null, null, 'missing_source');
  assert.deepEqual(result, { docId: 'doc-a', contentStatus: 'missing_source' });
});

test('computeSyncRelPath returns relative path for file inside sync folder', () => {
  const result = computeSyncRelPath(
    'C:/Users/me/Doc/sync-repo/Projects/Plan.md',
    'C:/Users/me/Doc/sync-repo',
  );
  assert.equal(result, 'Projects/Plan.md');
});

test('computeSyncRelPath returns empty string for file outside sync folder', () => {
  const result = computeSyncRelPath(
    'C:/Users/me/Documents/notes.md',
    'C:/Users/me/Doc/sync-repo',
  );
  assert.equal(result, '');
});

test('computeSyncRelPath handles backslash paths', () => {
  const result = computeSyncRelPath(
    'C:\\Users\\me\\Doc\\sync-repo\\Projects\\Plan.md',
    'C:\\Users\\me\\Doc\\sync-repo',
  );
  assert.equal(result, 'Projects/Plan.md');
});

test('normalizeSyncRelPath converts backslashes to forward slashes', () => {
  assert.equal(normalizeSyncRelPath('Projects\\Plan.md'), 'Projects/Plan.md');
});

test('normalizeSyncRelPath preserves forward slashes', () => {
  assert.equal(normalizeSyncRelPath('Projects/Plan.md'), 'Projects/Plan.md');
});

test('normalizeSyncRelPath handles mixed separators', () => {
  assert.equal(normalizeSyncRelPath('Projects\\SubFolder/Plan.md'), 'Projects/SubFolder/Plan.md');
});

test('normalizeSyncRelPath returns empty for empty input', () => {
  assert.equal(normalizeSyncRelPath(''), '');
});

test('normalizeSyncRelPath handles null/undefined gracefully', () => {
  assert.equal(normalizeSyncRelPath(null), '');
  assert.equal(normalizeSyncRelPath(undefined), '');
});

test('isMarkdownLikeName detects markdown extension regardless of upstream type', () => {
  assert.equal(isMarkdownLikeName('Plan.md'), true);
  assert.equal(isMarkdownLikeName('Plan.MARKDOWN'), true);
  assert.equal(isMarkdownLikeName('Plan.txt'), false);
  assert.equal(isMarkdownLikeName(''), false);
});
