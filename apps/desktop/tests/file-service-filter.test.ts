import test from 'node:test';
import assert from 'node:assert/strict';
import { FileService } from '../src/main/file-service.ts';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'doc-filter-test-'));
}

// ---------------------------------------------------------------------------
// listFileTree — .doc-trash filtering
// ---------------------------------------------------------------------------

test('listFileTree hides .doc-trash by default', async () => {
  const tempDir = makeTempDir();
  try {
    fs.writeFileSync(path.join(tempDir, 'normal.md'), '# test');
    fs.mkdirSync(path.join(tempDir, '.doc-trash'));
    fs.writeFileSync(path.join(tempDir, '.doc-trash', 'trashed.md'), 'trash');
    fs.writeFileSync(path.join(tempDir, 'other.txt'), 'other');

    const service = new FileService();
    const tree = await service.listFileTree(tempDir);

    const names = tree.map(n => n.name);
    assert.ok(names.includes('normal.md'), 'normal.md should be visible');
    assert.ok(names.includes('other.txt'), 'other.txt should be visible');
    assert.ok(!names.includes('.doc-trash'), '.doc-trash should be hidden by default');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('listFileTree shows .doc-trash with includeTrash:true', async () => {
  const tempDir = makeTempDir();
  try {
    fs.writeFileSync(path.join(tempDir, 'normal.md'), '# test');
    fs.mkdirSync(path.join(tempDir, '.doc-trash'));
    fs.writeFileSync(path.join(tempDir, '.doc-trash', 'trashed.md'), 'trash');

    const service = new FileService();
    const tree = await service.listFileTree(tempDir, { includeTrash: true });

    const names = tree.map(n => n.name);
    assert.ok(names.includes('.doc-trash'), '.doc-trash should be visible with includeTrash:true');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('listFileTree includeHidden works independently', async () => {
  const tempDir = makeTempDir();
  try {
    fs.writeFileSync(path.join(tempDir, '.hidden-file'), 'hidden');
    fs.mkdirSync(path.join(tempDir, '.doc-trash'));
    fs.writeFileSync(path.join(tempDir, '.doc-trash', 'trashed.md'), 'trash');

    const service = new FileService();

    // includeHidden only: .hidden-file visible, .doc-trash still hidden
    const tree1 = await service.listFileTree(tempDir, { includeHidden: true });
    const names1 = tree1.map(n => n.name);
    assert.ok(names1.includes('.hidden-file'), '.hidden-file should be visible with includeHidden:true');
    assert.ok(!names1.includes('.doc-trash'), '.doc-trash should still be hidden without includeTrash');

    // Both options: both visible
    const tree2 = await service.listFileTree(tempDir, { includeHidden: true, includeTrash: true });
    const names2 = tree2.map(n => n.name);
    assert.ok(names2.includes('.hidden-file'), '.hidden-file should be visible with both options');
    assert.ok(names2.includes('.doc-trash'), '.doc-trash should be visible with both options');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
