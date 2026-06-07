import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileService, generateUniquePath } from './file-service.ts';

async function makeFixture() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'file-service-'));
  const service = new FileService();
  return { dir, service };
}

// ---------------------------------------------------------------------------
// generateUniquePath — file collisions
// ---------------------------------------------------------------------------

test('generateUniquePath returns original path when no collision', async () => {
  const { dir } = await makeFixture();
  const target = path.join(dir, 'test.md');

  const result = await generateUniquePath(target);

  assert.equal(result, target);
});

test('generateUniquePath appends (1) when file already exists', async () => {
  const { dir } = await makeFixture();
  const target = path.join(dir, 'test.md');
  await fs.writeFile(target, 'original');

  const result = await generateUniquePath(target);

  assert.equal(result, path.join(dir, 'test (1).md'));
});

test('generateUniquePath appends (2) when both original and (1) exist', async () => {
  const { dir } = await makeFixture();
  const target = path.join(dir, 'test.md');
  await fs.writeFile(target, 'original');
  await fs.writeFile(path.join(dir, 'test (1).md'), 'first copy');

  const result = await generateUniquePath(target);

  assert.equal(result, path.join(dir, 'test (2).md'));
});

test('generateUniquePath splits extension on the last dot', async () => {
  const { dir } = await makeFixture();
  const target = path.join(dir, 'archive.tar.gz');
  await fs.writeFile(target, 'compressed');

  const result = await generateUniquePath(target);

  // "archive.tar" is the stem, ".gz" is the extension
  assert.equal(result, path.join(dir, 'archive.tar (1).gz'));
});

test('generateUniquePath handles files with no extension', async () => {
  const { dir } = await makeFixture();
  const target = path.join(dir, 'Makefile');
  await fs.writeFile(target, 'all:');

  const result = await generateUniquePath(target);

  assert.equal(result, path.join(dir, 'Makefile (1)'));
});

// ---------------------------------------------------------------------------
// generateUniquePath — directory collisions
// ---------------------------------------------------------------------------

test('generateUniquePath appends (1) when directory already exists', async () => {
  const { dir } = await makeFixture();
  const target = path.join(dir, 'Notes');
  await fs.mkdir(target);

  const result = await generateUniquePath(target, { isDirectory: true });

  assert.equal(result, path.join(dir, 'Notes (1)'));
});

test('generateUniquePath appends (2) when directory and (1) already exist', async () => {
  const { dir } = await makeFixture();
  const target = path.join(dir, 'Notes');
  await fs.mkdir(target);
  await fs.mkdir(path.join(dir, 'Notes (1)'));

  const result = await generateUniquePath(target, { isDirectory: true });

  assert.equal(result, path.join(dir, 'Notes (2)'));
});

// ---------------------------------------------------------------------------
// generateUniquePath — additionalCheckDirs
// ---------------------------------------------------------------------------

test('generateUniquePath respects additionalCheckDirs parameter', async () => {
  const { dir } = await makeFixture();
  const otherDir = path.join(dir, 'other-location');
  await fs.mkdir(otherDir);
  const target = path.join(dir, 'doc.md');
  // File does NOT exist at target, but a matching name exists in check dir
  await fs.writeFile(path.join(otherDir, 'doc.md'), 'existing');

  const result = await generateUniquePath(target, {
    additionalCheckDirs: [otherDir],
  });

  // Should still number because the name conflicts in the check dir
  assert.equal(result, path.join(dir, 'doc (1).md'));
});

// ---------------------------------------------------------------------------
// createFile — auto-numbering
// ---------------------------------------------------------------------------

test('createFile writes content and returns OpenedFile with correct path', async () => {
  const { dir, service } = await makeFixture();
  const target = path.join(dir, 'README.md');

  const result = await service.createFile(target, '# Hello');

  assert.equal(result.filePath, target);
  assert.equal(result.content, '# Hello');
  const onDisk = await fs.readFile(target, 'utf8');
  assert.equal(onDisk, '# Hello');
});

test('createFile auto-numbers to (1) on second call', async () => {
  const { dir, service } = await makeFixture();
  const target = path.join(dir, 'README.md');

  const first = await service.createFile(target, '# First');
  assert.equal(first.filePath, target);

  const second = await service.createFile(target, '# Second');

  assert.equal(second.filePath, path.join(dir, 'README (1).md'));
  // Original file must remain unchanged
  const original = await fs.readFile(target, 'utf8');
  assert.equal(original, '# First');
});

test('createFile auto-numbers to (2) on third call, originals untouched', async () => {
  const { dir, service } = await makeFixture();
  const target = path.join(dir, 'README.md');

  await service.createFile(target, '# First');
  await service.createFile(target, '# Second');

  const third = await service.createFile(target, '# Third');

  assert.equal(third.filePath, path.join(dir, 'README (2).md'));
  const original = await fs.readFile(target, 'utf8');
  assert.equal(original, '# First');
  const firstCopy = await fs.readFile(path.join(dir, 'README (1).md'), 'utf8');
  assert.equal(firstCopy, '# Second');
});

test('createFile handles Chinese filename collision', async () => {
  const { dir, service } = await makeFixture();
  const target = path.join(dir, '\u7B14\u8BB0.md');

  const first = await service.createFile(target, '\u7B2C\u4E00');
  assert.equal(first.filePath, target);

  const second = await service.createFile(target, '\u7B2C\u4E8C');
  assert.equal(second.filePath, path.join(dir, '\u7B14\u8BB0 (1).md'));
});

test('createFile handles spaces in filename collision', async () => {
  const { dir, service } = await makeFixture();
  const target = path.join(dir, 'my notes.md');

  const first = await service.createFile(target, 'first');
  assert.equal(first.filePath, target);

  const second = await service.createFile(target, 'second');
  assert.equal(second.filePath, path.join(dir, 'my notes (1).md'));
});

// ---------------------------------------------------------------------------
// createFolder — auto-numbering
// ---------------------------------------------------------------------------

test('createFolder creates folder and auto-numbers on collision', async () => {
  const { dir, service } = await makeFixture();

  const first = await service.createFolder(dir, 'Notes');
  assert.equal(first, path.join(dir, 'Notes'));

  // Second call with the same name must NOT throw — should auto-number
  const second = await service.createFolder(dir, 'Notes');
  assert.equal(second, path.join(dir, 'Notes (1)'));
});
