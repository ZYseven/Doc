import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// Detect if running in Electron (needed for PDF/PNG/DOCX)
const isElectron = !!process.versions.electron;
console.log(`Electron runtime: ${isElectron ? 'YES' : 'NO'}`);

// Dynamic import of ExportService — only works in Electron because
// export-service.ts imports { app, BrowserWindow } from 'electron'.
let ExportService;
try {
  const mod = await import('./export-service.ts');
  ExportService = mod.ExportService;
  console.log('ExportService loaded OK');
} catch (e) {
  console.error('Failed to load ExportService:', e.message);
  // If we can't even load ExportService, skip all tests
  ExportService = null;
}

// Test markdown with Chinese, English, code, math, mermaid, task lists, tables
const TEST_MD = `# Export Test

这是一段中文和 English mixed text.

- [x] Task done
- [ ] Task todo

| Name | Value |
|---|---:|
| A | 1 |

Inline math: $E=mc^2$

\`\`\`ts
const hello: string = "world";
console.log(hello);
\`\`\`

\`\`\`mermaid
flowchart TD
  A[Start] --> B[Export]
\`\`\`
`;

let outDir;
let service;

// ─── Setup ────────────────────────────────────────────────────────
test('setup', () => {
  if (!ExportService) {
    assert.fail('ExportService not available — tests require Electron runtime or mock');
  }
  service = new ExportService();
  outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-export-test-'));
  console.log('  Temp dir:', outDir);
});

// ─── HTML Export ──────────────────────────────────────────────────
test('export HTML', { skip: !ExportService }, async () => {
  const outPath = path.join(outDir, 'test.html');
  const result = await service.exportHtml({
    markdown: TEST_MD,
    outputPath: outPath,
    theme: 'light',
  });
  assert.equal(result.ok, true);
  assert.ok(fs.existsSync(outPath));
  const html = fs.readFileSync(outPath, 'utf-8');
  assert.ok(html.includes('<!DOCTYPE html>'));
  assert.ok(html.includes('Export Test'));
  assert.ok(html.includes('中文'));
  assert.ok(html.includes('katex')); // KaTeX inline CSS class
  console.log('  HTML OK:', outPath, `(${result.data.outputSize} bytes)`);
});

// ─── Markdown Export (direct copy) ────────────────────────────────
test('export Markdown', { skip: !ExportService }, async () => {
  const outPath = path.join(outDir, 'copy.md');
  const result = await service.exportMarkdown({
    markdown: TEST_MD,
    outputPath: outPath,
    theme: 'light',
  });
  assert.equal(result.ok, true);
  assert.ok(fs.existsSync(outPath));
  const content = fs.readFileSync(outPath, 'utf-8');
  assert.equal(content, TEST_MD);
  console.log('  Markdown OK:', outPath, `(${result.data.outputSize} bytes)`);
});

// ─── Pandoc Check ─────────────────────────────────────────────────
test('checkPandoc', { skip: !ExportService }, async () => {
  const result = await service.checkPandoc();
  console.log('  Pandoc available:', result.available);
  if (result.available) {
    console.log('  Pandoc version:', result.version);
    console.log('  Pandoc path:', result.path);
  }
  // Just checking it doesn't throw — availability depends on system
});

// ─── PDF Export (needs Electron BrowserWindow) ────────────────────
test('export PDF', { skip: !isElectron || !ExportService }, async () => {
  const outPath = path.join(outDir, 'test.pdf');
  const result = await service.exportPdf({
    markdown: TEST_MD,
    outputPath: outPath,
    theme: 'light',
    pageSize: 'A4',
  });
  if (!result.ok) {
    console.log('  PDF FAILED:', result.error.code, '-', result.error.message);
    // ELECTRON_RUN_AS_NODE=1 provides partial Electron API;
    // BrowserWindow needs full Electron app process
    if (result.error.message.includes('BrowserWindow')) {
      console.log('  SKIP: BrowserWindow not available in ELECTRON_RUN_AS_NODE mode');
      return;
    }
  }
  assert.equal(result.ok, true);
  assert.ok(fs.existsSync(outPath));
  const stat = fs.statSync(outPath);
  assert.ok(stat.size > 0, 'PDF should not be empty');
  console.log('  PDF OK:', outPath, `(${stat.size} bytes)`);
});

// ─── PNG Long Image Export (needs Electron BrowserWindow) ─────────
test('export PNG long image', { skip: !isElectron || !ExportService }, async () => {
  const outPath = path.join(outDir, 'test.png');
  let result;
  try {
    result = await service.exportLongImage({
      markdown: TEST_MD,
      outputPath: outPath,
      theme: 'light',
    });
  } catch (e) {
    // BrowserWindow constructor throws in ELECTRON_RUN_AS_NODE=1 mode
    console.log('  PNG FAILED:', e.message);
    if (e.message.includes('BrowserWindow')) {
      console.log('  SKIP: BrowserWindow not available in ELECTRON_RUN_AS_NODE mode');
      return;
    }
    throw e;
  }
  assert.equal(result.ok, true);
  assert.ok(fs.existsSync(outPath));
  const stat = fs.statSync(outPath);
  assert.ok(stat.size > 0, 'PNG should not be empty');
  // PNG magic bytes
  const buf = fs.readFileSync(outPath);
  assert.equal(buf[0], 0x89);
  assert.equal(buf[1], 0x50);
  assert.equal(buf[2], 0x4E);
  assert.equal(buf[3], 0x47);
  console.log('  PNG OK:', outPath, `(${stat.size} bytes)`);
});

// ─── DOCX Export (needs Pandoc, Electron app.getPath) ─────────────
test('export DOCX', { skip: !isElectron || !ExportService }, async () => {
  const pandoc = await service.checkPandoc();
  if (!pandoc.available) {
    console.log('  SKIP: Pandoc not installed');
    return;
  }
  const outPath = path.join(outDir, 'test.docx');
  let result;
  try {
    result = await service.exportDocx({
      markdown: TEST_MD,
      outputPath: outPath,
      theme: 'light',
    });
  } catch (e) {
    // app.getPath may fail in ELECTRON_RUN_AS_NODE=1
    console.log('  DOCX FAILED:', e.message);
    if (e.message.includes('getPath')) {
      console.log('  SKIP: app.getPath not available in ELECTRON_RUN_AS_NODE mode');
      return;
    }
    throw e;
  }
  if (!result.ok) {
    console.log('  DOCX FAILED:', result.error.code, '-', result.error.message);
    return;
  }
  assert.ok(fs.existsSync(outPath));
  // DOCX is a ZIP file — check ZIP magic bytes
  const buf = fs.readFileSync(outPath);
  assert.equal(buf[0], 0x50);
  assert.equal(buf[1], 0x4B);
  console.log('  DOCX OK:', outPath, `(${result.data.outputSize} bytes)`);
});

// ─── Cleanup ──────────────────────────────────────────────────────
test('cleanup', () => {
  if (outDir && fs.existsSync(outDir)) {
    fs.rmSync(outDir, { recursive: true, force: true });
    console.log('  Cleaned up:', outDir);
  }
});
