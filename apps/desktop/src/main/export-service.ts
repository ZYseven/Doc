import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow } from 'electron';
import MarkdownIt from 'markdown-it';
import type Token from 'markdown-it/lib/token.mjs';
import type { RenderRule } from 'markdown-it/lib/renderer.mjs';
import katex from 'katex';
import hljs from 'highlight.js';
import type {
  ExportError,
  ExportTheme,
  ExportHtmlArgs,
  ExportPdfArgs,
  ExportLongImageArgs,
  ExportDocxArgs,
  ExportMarkdownArgs,
  ExportResult,
  PandocCheckResult,
} from '@doc/core/types';

// ─── constant versions for CDN references ────────────────────────
const MERMAID_VERSION = '11';
const MERMAID_CDN = `https://cdn.jsdelivr.net/npm/mermaid@${MERMAID_VERSION}/dist/mermaid.min.js`;

// ─── markdown-it instance (configured same as renderer) ──────────
const md: MarkdownIt = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
  breaks: false,
  highlight(str: string, lang: string): string {
    if (lang && hljs.getLanguage(lang)) {
      try {
        const highlighted = hljs.highlight(str, { language: lang }).value;
        return `<pre class="code-block" data-lang="${lang}"><code class="hljs language-${lang}">${highlighted}</code></pre>`;
      } catch {
        // fall through
      }
    }
    // Auto-detect
    try {
      const highlighted = hljs.highlightAuto(str).value;
      return `<pre class="code-block"><code class="hljs">${highlighted}</code></pre>`;
    } catch {
      return `<pre class="code-block"><code>${md.utils.escapeHtml(str)}</code></pre>`;
    }
  },
});

// Custom renderers (mirror markdown-renderer.ts)
const blockquoteOpen: RenderRule = function (): string {
  return '<blockquote class="md-blockquote">';
};
md.renderer.rules.blockquote_open = blockquoteOpen;

const linkOpen: RenderRule = function (tokens, idx): string {
  const token = tokens[idx];
  const href = token.attrGet('href') || '';
  return `<a href="${href}" class="md-link" target="_blank" rel="noopener">`;
};
md.renderer.rules.link_open = linkOpen;

// ─── CSS caching ─────────────────────────────────────────────────
let katexCssCache: string | null = null;
let hljsLightCssCache: string | null = null;
let hljsDarkCssCache: string | null = null;

function resolveModulePath(modulePath: string): string {
  // require.resolve works because the build bundles these deps
  return require.resolve(modulePath);
}

function readModuleFileSync(modulePath: string): string {
  return fs.readFileSync(resolveModulePath(modulePath), 'utf-8');
}

function getKatexCss(): string {
  if (!katexCssCache) {
    katexCssCache = readModuleFileSync('katex/dist/katex.min.css');
  }
  return katexCssCache;
}

function getHighlightJsCss(theme: 'light' | 'dark' | 'print'): string {
  if (theme === 'dark') {
    if (!hljsDarkCssCache) {
      try {
        hljsDarkCssCache = readModuleFileSync('highlight.js/styles/github-dark.min.css');
      } catch {
        hljsDarkCssCache = readModuleFileSync('highlight.js/styles/github-dark.css');
      }
    }
    return hljsDarkCssCache;
  }
  // light / print
  if (!hljsLightCssCache) {
    try {
      hljsLightCssCache = readModuleFileSync('highlight.js/styles/github.min.css');
    } catch {
      hljsLightCssCache = readModuleFileSync('highlight.js/styles/github.css');
    }
  }
  return hljsLightCssCache;
}

// ─── Markdown → HTML body ────────────────────────────────────────

interface RenderOptions {
  enableMath?: boolean;
  enableMermaid?: boolean;
  enableHighlight?: boolean;
}

export function renderMarkdownToHtmlBody(markdown: string, options: RenderOptions = {}): string {
  const {
    enableMath = true,
    enableMermaid = true,
    enableHighlight = true,
  } = options;

  void enableHighlight; // highlight is embedded in markdown-it constructor

  // Pre-process Mermaid code blocks: replace ```mermaid with <div class="mermaid-diagram">
  let processed = markdown;
  if (enableMermaid) {
    processed = processed.replace(/```mermaid\n([\s\S]*?)```/g, (_match, code: string) => {
      return `<div class="mermaid-diagram">${code.trim()}</div>`;
    });
  }

  // Render markdown to HTML
  let html = md.render(processed);

  // Post-process task list items: convert [x] and [ ] to checkboxes
  html = html.replace(/<li>\[x\]\s*/gi, '<li class="task-item checked"><span class="task-check checked">✓</span> ');
  html = html.replace(/<li>\[ \]\s*/gi, '<li class="task-item"><span class="task-check">○</span> ');

  // Post-process math: $...$ for inline, $$...$$ for block
  if (enableMath) {
    // Block math $$...$$
    html = html.replace(/\$\$([\s\S]*?)\$\$/g, (_match, formula: string) => {
      try {
        return `<div class="math-block">${katex.renderToString(formula.trim(), {
          displayMode: true,
          throwOnError: false,
          trust: true,
        })}</div>`;
      } catch {
        return `<div class="math-block math-error">$${md.utils.escapeHtml(formula.trim())}$</div>`;
      }
    });

    // Inline math $...$ (but not $$)
    html = html.replace(/(?<!\$)\$(?!\$)([^$\n]+?)\$(?!\$)/g, (_match, formula: string) => {
      try {
        return katex.renderToString(formula.trim(), {
          displayMode: false,
          throwOnError: false,
          trust: true,
        });
      } catch {
        return `<span class="math-error">$${md.utils.escapeHtml(formula.trim())}$</span>`;
      }
    });
  }

  return html;
}

// ─── Theme CSS ───────────────────────────────────────────────────

function buildThemeCss(theme: 'light' | 'dark' | 'print'): string {
  const isPrint = theme === 'print';
  const isDark = theme === 'dark';

  const vars = isPrint
    ? `--text-primary: #1F1F23;
  --text-secondary: #6F6F7A;
  --text-muted: #A0A0AA;
  --border: #E8E8EE;
  --accent-r: 126;
  --accent-g: 107;
  --accent-b: 232;
  --accent: #7E6BE8;
  --accent-soft: rgba(126, 107, 232, 0.12);
  --accent-softer: rgba(126, 107, 232, 0.07);
  --accent-border: rgba(126, 107, 232, 0.28);
  --surface-muted: #F6F6F8;`
    : isDark
    ? `--text-primary: #E8E8EA;
  --text-secondary: #C9C9CE;
  --text-muted: #8E8E96;
  --border: #202022;
  --accent-r: 126;
  --accent-g: 107;
  --accent-b: 232;
  --accent: #7E6BE8;
  --accent-soft: rgba(126, 107, 232, 0.10);
  --accent-softer: rgba(126, 107, 232, 0.055);
  --accent-border: rgba(126, 107, 232, 0.18);
  --surface-muted: #151516;`
    : /* light */ `--text-primary: #1F1F23;
  --text-secondary: #6F6F7A;
  --text-muted: #A0A0AA;
  --border: #E8E8EE;
  --accent-r: 126;
  --accent-g: 107;
  --accent-b: 232;
  --accent: #7E6BE8;
  --accent-soft: rgba(126, 107, 232, 0.12);
  --accent-softer: rgba(126, 107, 232, 0.07);
  --accent-border: rgba(126, 107, 232, 0.28);
  --surface-muted: #F6F6F8;`;

  const printExtras = isPrint
    ? `
  @media print {
    body { background: #fff !important; color: #000 !important; box-shadow: none !important; }
    :root { --text-primary: #000; --text-secondary: #333; --border: #ccc; --surface-muted: #f8f8f8; }
    * { box-shadow: none !important; text-shadow: none !important; }
    img { max-width: 100% !important; page-break-inside: avoid; }
  }`
    : '';

  const bodyBg = isDark ? 'background: #050505;' : '';

  return `:root {
  ${vars}
  --radius-sm: 8px;
  --radius-md: 12px;
  --warning: #F59E0B;
}
body {
  max-width: 840px;
  margin: 40px auto;
  padding: 0 20px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "PingFang SC", "Noto Sans CJK SC", sans-serif;
  font-size: 16px;
  line-height: 1.85;
  color: var(--text-primary);
  ${bodyBg}
}
h1 { font-size: 28px; font-weight: 700; letter-spacing: -0.02em; margin: 32px 0 16px; padding-bottom: 8px; border-bottom: 2px solid var(--border); }
h2 { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; margin: 28px 0 12px; }
h3 { font-size: 18px; font-weight: 700; letter-spacing: -0.02em; margin: 24px 0 10px; }
h4, h5, h6 { font-size: 16px; font-weight: 600; margin: 20px 0 8px; color: var(--text-secondary); }
p { margin: 0 0 1.1em; }
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
blockquote { margin: 16px 0; padding: 12px 20px; border-left: 4px solid var(--accent); background: var(--accent-softer); border-radius: 0 var(--radius-sm) var(--radius-sm) 0; }
blockquote p { margin: 4px 0; color: var(--text-secondary); }
code:not(.hljs) { padding: 2px 6px; background: var(--surface-muted); border: 1px solid var(--border); border-radius: 4px; font-family: "Cascadia Mono", "SFMono-Regular", Consolas, Menlo, monospace; font-size: 0.9em; color: var(--accent); }
.code-block { margin: 16px 0; padding: 16px 20px; background: var(--surface-muted); border: 1px solid var(--border); border-radius: var(--radius-md); overflow-x: auto; font-family: "Cascadia Mono", "SFMono-Regular", Consolas, Menlo, monospace; font-size: 13px; line-height: 1.6; }
.code-block code.hljs { background: transparent !important; padding: 0 !important; }
ul, ol { margin: 8px 0; padding-left: 24px; }
li { margin: 0.35em 0; }
.task-item { display: flex; align-items: center; gap: 8px; margin: 6px 0; list-style: none; margin-left: -24px; }
.task-check { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 4px; font-size: 12px; border: 1.5px solid #D7D7E2; color: var(--text-muted); }
.task-check.checked { background: var(--accent); border-color: var(--accent); color: #fff; }
hr { margin: 32px 0; border: none; height: 1px; background: var(--border); }
table { width: 100%; margin: 16px 0; border-collapse: collapse; font-size: 14px; }
td, th { padding: 8px 14px; border: 1px solid var(--border); text-align: left; }
th { background: var(--surface-muted); font-weight: 600; }
img { max-width: 100%; border-radius: var(--radius-md); margin: 12px 0; }
.math-block { margin: 24px 0; padding: 16px 0; text-align: center; overflow-x: auto; }
.math-error { color: #EF4444; }
.mermaid-diagram { margin: 24px 0; padding: 20px; background: var(--surface-muted); border: 1px solid var(--border); border-radius: var(--radius-md); overflow-x: auto; text-align: center; }
.mermaid-diagram svg { max-width: 100%; }
.mermaid-rendered { background: transparent; border: none; }
.mermaid-error { color: #EF4444; font-family: "Cascadia Mono", "SFMono-Regular", Consolas, Menlo, monospace; font-size: 12px; white-space: pre-wrap; }${printExtras}`;
}

// ─── Build full HTML document ────────────────────────────────────

function buildHtmlDocument(
  bodyHtml: string,
  options: { title: string; theme: 'light' | 'dark' | 'print'; enableMermaid: boolean },
): string {
  const { title, theme, enableMermaid } = options;
  const themeCss = buildThemeCss(theme);
  const katexCss = getKatexCss();
  const hljsCss = getHighlightJsCss(theme);
  const bodyClass = theme === 'dark' ? 'class="theme-dark"' : '';
  const mermaidTheme = theme === 'dark' ? 'dark' : theme === 'print' ? 'neutral' : 'default';

  const mermaidScript = enableMermaid
    ? `
<script>
  (function() {
    async function renderMermaid() {
      var diagrams = document.querySelectorAll('.mermaid-diagram');
      if (diagrams.length === 0) { window.__DOC_RENDER_READY__ = true; return; }
      try {
        var m = await import('${MERMAID_CDN}');
        var mermaid = m.default;
        mermaid.initialize({ startOnLoad: false, theme: '${mermaidTheme}', securityLevel: 'loose' });
        for (var i = 0; i < diagrams.length; i++) {
          var el = diagrams[i];
          try {
            var id = 'mermaid-' + Math.random().toString(36).slice(2);
            var result = await mermaid.render(id, el.textContent || '');
            el.innerHTML = result.svg;
            el.classList.add('mermaid-rendered');
          } catch (renderErr) {
            el.innerHTML = '<pre class="mermaid-error">Mermaid render failed:\\n' + (el.textContent || '') + '</pre>';
          }
        }
      } catch (e) {
        // Mermaid CDN load failed – diagrams stay as plain text
      }
      window.__DOC_RENDER_READY__ = true;
    }
    renderMermaid();
  })();
</script>`
    : `
<script>
  window.__DOC_RENDER_READY__ = true;
</script>`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<style>
/* KaTeX */
${katexCss}
</style>
<style>
/* highlight.js */
${hljsCss}
</style>
<style>
/* Doc. Theme */
${themeCss}
</style>
</head>
<body ${bodyClass}>
${bodyHtml}
${mermaidScript}
</body>
</html>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ─── ExportService ───────────────────────────────────────────────

export class ExportService {
  async exportHtml(args: ExportHtmlArgs): Promise<ExportResult> {
    const {
      markdown,
      outputPath,
      theme,
      inlineAssets = true,
      fileName,
      sourcePath,
    } = args;

    void inlineAssets; // reserved for future use (e.g., external asset inlining)
    void sourcePath;

    try {
      const html = this.renderToHtml(markdown, theme, { fileName });

      const dir = path.dirname(outputPath);
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(outputPath, html, 'utf-8');

      const stat = await fs.promises.stat(outputPath);
      return {
        ok: true,
        data: { outputPath, outputSize: stat.size },
      };
    } catch (e: unknown) {
      const err = e as Error;
      return {
        ok: false,
        error: { code: 'EXPORT_WRITE_FAILED', message: err.message },
      };
    }
  }

  async exportPdf(args: ExportPdfArgs): Promise<ExportResult> {
    const {
      markdown,
      outputPath,
      theme,
      pageSize = 'A4',
      fileName,
      sourcePath,
    } = args;

    void sourcePath;

    let win: BrowserWindow | null = null;
    try {
      const html = this.renderToHtml(markdown, theme, { fileName });

      win = new BrowserWindow({
        show: false,
        width: 900,
        height: 1200,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: false,
          webSecurity: false,
        },
      });

      await win.loadURL(this.toDataUrl(html));

      await this.waitForRenderReady(win, 10000);

      const pdfBuffer = await win.webContents.printToPDF({
        pageSize,
        printBackground: true,
      });

      const dir = path.dirname(outputPath);
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(outputPath, pdfBuffer);

      const stat = await fs.promises.stat(outputPath);
      return {
        ok: true,
        data: { outputPath, outputSize: stat.size },
      };
    } catch (e: unknown) {
      const err = e as Error;
      const isTimeout = err.message.startsWith('Render timeout');
      return {
        ok: false,
        error: {
          code: isTimeout ? 'EXPORT_RENDER_TIMEOUT' : 'EXPORT_WRITE_FAILED',
          message: err.message,
        },
      };
    } finally {
      if (win && !win.isDestroyed()) {
        win.destroy();
      }
    }
  }

  // ─── helpers ────────────────────────────────────────────────

  private toDataUrl(html: string): string {
    return 'data:text/html;charset=utf-8;base64,' + Buffer.from(html, 'utf-8').toString('base64');
  }

  private renderToHtml(
    markdown: string,
    theme: ExportTheme,
    options: { fileName?: string; sourcePath?: string } = {},
  ): string {
    void options.sourcePath;

    const bodyHtml = renderMarkdownToHtmlBody(markdown, {
      enableMath: true,
      enableMermaid: true,
      enableHighlight: true,
    });

    const title = options.fileName
      ? path.basename(options.fileName, path.extname(options.fileName))
      : 'Doc. Export';

    return buildHtmlDocument(bodyHtml, { title, theme, enableMermaid: true });
  }

  private async waitForRenderReady(
    win: BrowserWindow,
    timeoutMs: number,
  ): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    const pollInterval = 100;

    while (Date.now() < deadline) {
      try {
        const ready: boolean = await win.webContents.executeJavaScript(
          'window.__DOC_RENDER_READY__ === true',
        );
        if (ready) return;
      } catch {
        // page may not be loaded yet – keep polling
      }
      await new Promise((r) => setTimeout(r, pollInterval));
    }

    throw new Error(
      `Render not ready within ${timeoutMs}ms`,
    );
  }

  // ─── export image ───────────────────────────────────────────

  async exportLongImage(args: ExportLongImageArgs): Promise<ExportResult> {
    const {
      markdown,
      outputPath,
      theme,
      scaleFactor,
      fileName,
      sourcePath,
    } = args;

    const html = this.renderToHtml(markdown, theme, { fileName, sourcePath });

    const win = new BrowserWindow({
      show: false,
      width: 1000,
      height: 600,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        webSecurity: false,
      },
    });

    try {
      await win.loadURL(this.toDataUrl(html));

      // wait for KaTeX, Mermaid, etc.
      await this.waitForRenderReady(win, 10000);

      // measure content height
      const bodyHeight: number = await win.webContents.executeJavaScript(
        'document.body.scrollHeight',
      );

      const maxHeight = 20000;
      if (bodyHeight > maxHeight) {
        return {
          ok: false,
          error: {
            code: 'EXPORT_IMAGE_TOO_TALL',
            message: `内容高度 ${bodyHeight}px 超过上限 ${maxHeight}px，建议导出 PDF 或 HTML`,
          },
        };
      }

      // resize window to content height
      const scale = scaleFactor || 1;
      win.setSize(Math.round(1000 * scale), bodyHeight + 40);

      // wait for layout to stabilize after resize
      await new Promise((r) => setTimeout(r, 200));

      // capture
      const image = await win.webContents.capturePage();
      const pngBuffer = image.toPNG();

      // write file
      const dir = path.dirname(outputPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      await fs.promises.writeFile(outputPath, pngBuffer);

      const stat = await fs.promises.stat(outputPath);
      return {
        ok: true,
        data: { outputPath: args.outputPath, outputSize: stat.size },
      };
    } catch (e: unknown) {
      const err = e as Error & { code?: string };
      return {
        ok: false,
        error: {
          code:
            (err.code as ExportError['code']) || 'EXPORT_WRITE_FAILED',
          message: err.message,
        },
      };
    } finally {
      if (!win.isDestroyed()) {
        win.destroy();
      }
    }
  }

  async exportDocx(args: ExportDocxArgs): Promise<ExportResult> {
    // 1. Check Pandoc availability first
    const pandoc = await this.checkPandoc();
    if (!pandoc.available) {
      return {
        ok: false,
        error: {
          code: 'EXPORT_PANDOC_NOT_FOUND',
          message: '导出 DOCX 需要安装 Pandoc。',
        },
      };
    }

    // 2. Create temp directory
    const tempDir = path.join(app.getPath('temp'), `doc-export-${Date.now()}`);
    fs.mkdirSync(tempDir, { recursive: true });

    try {
      // 3. Write temp .md file
      const tempMd = path.join(tempDir, 'input.md');
      await fs.promises.writeFile(tempMd, args.markdown, 'utf-8');

      // 4. Build pandoc args
      const pandocArgs = [tempMd, '-o', args.outputPath];
      if (args.sourcePath) {
        const resourceDir = path.dirname(args.sourcePath);
        pandocArgs.push('--resource-path', resourceDir);
      }

      // 5. Execute pandoc
      await new Promise<void>((resolve, reject) => {
        execFile('pandoc', pandocArgs, { timeout: 30000 }, (err, stdout, stderr) => {
          if (err) {
            const stderrPreview = (stderr || '').slice(0, 500);
            reject(new Error(stderrPreview || err.message));
          } else resolve();
        });
      });

      // 6. Verify output file exists
      if (!fs.existsSync(args.outputPath)) {
        throw new Error('Pandoc 执行完成但输出文件未生成');
      }

      const stat = await fs.promises.stat(args.outputPath);
      return { ok: true, data: { outputPath: args.outputPath, outputSize: stat.size } };
    } catch (e: unknown) {
      const err = e as Error;
      return {
        ok: false,
        error: {
          code: 'EXPORT_PANDOC_FAILED',
          message: err.message.slice(0, 500),
        },
      };
    } finally {
      // 7. Clean up temp files
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        /* temp cleanup best-effort */
      }
    }
  }

  async exportMarkdown(args: ExportMarkdownArgs): Promise<ExportResult> {
    const dir = path.dirname(args.outputPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    await fs.promises.writeFile(args.outputPath, args.markdown, 'utf-8');
    const stat = await fs.promises.stat(args.outputPath);
    return { ok: true, data: { outputPath: args.outputPath, outputSize: stat.size } };
  }

  // ─── generic Pandoc export ──────────────────────────────────

  async exportWithPandoc(args: {
    markdown: string;
    outputPath: string;
    pandocTarget: string; // 'docx' | 'odt' | 'rtf' | 'epub' | 'latex' | 'mediawiki' | 'rst' | 'textile' | 'opml'
    sourcePath?: string;
    theme?: string; // unused for pandoc formats
    fileName?: string;
  }): Promise<ExportResult> {
    void args.theme;
    void args.fileName;

    // 1. Check pandoc availability
    const pandoc = await this.checkPandoc();
    if (!pandoc.available) {
      return {
        ok: false,
        error: {
          code: 'EXPORT_PANDOC_NOT_FOUND',
          message: '导出该格式需要安装 Pandoc。',
        },
      };
    }

    const tempDir = path.join(app.getPath('temp'), `doc-export-${Date.now()}`);
    fs.mkdirSync(tempDir, { recursive: true });

    try {
      const tempMd = path.join(tempDir, 'input.md');
      await fs.promises.writeFile(tempMd, args.markdown, 'utf-8');

      const pandocArgs = [tempMd, '-t', args.pandocTarget, '-o', args.outputPath];
      if (args.sourcePath) {
        pandocArgs.push('--resource-path', path.dirname(args.sourcePath));
      }

      await new Promise<void>((resolve, reject) => {
        execFile('pandoc', pandocArgs, { timeout: 30000 }, (err, _stdout, stderr) => {
          if (err) {
            const stderrPreview = (stderr || '').slice(0, 500);
            reject(new Error(stderrPreview || err.message));
          } else resolve();
        });
      });

      if (!fs.existsSync(args.outputPath)) {
        throw new Error('Pandoc 执行完成但输出文件未生成');
      }

      const stat = await fs.promises.stat(args.outputPath);
      return { ok: true, data: { outputPath: args.outputPath, outputSize: stat.size } };
    } catch (e: unknown) {
      const err = e as Error;
      return {
        ok: false,
        error: {
          code: 'EXPORT_PANDOC_FAILED',
          message: err.message.slice(0, 500),
        },
      };
    } finally {
      try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
    }
  }

  // ─── HTML plain export (no Doc. theme CSS) ──────────────────

  async exportHtmlPlain(args: {
    markdown: string;
    outputPath: string;
    sourcePath?: string;
    fileName?: string;
    theme?: string;
  }): Promise<ExportResult> {
    void args.sourcePath;
    void args.theme;

    // Render markdown to HTML body using markdown-it (same as exportHtml but no theme CSS)
    const body = renderMarkdownToHtmlBody(args.markdown);

    // Minimal HTML document – no Doc theme, no KaTeX inline CSS, no highlight.js inline CSS
    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${args.fileName || 'Doc Export'}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/highlight.js@11.9.0/styles/github.min.css">
<style>
body { max-width: 840px; margin: 20px auto; padding: 0 20px; font-family: -apple-system, "Microsoft YaHei UI", sans-serif; font-size: 16px; line-height: 1.8; color: #333; }
code { padding: 2px 6px; background: #f5f5f5; border-radius: 4px; font-size: 0.9em; font-family: monospace; }
pre { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; margin: 16px 0; }
th, td { border: 1px solid #ddd; padding: 8px 12px; text-align: left; }
th { background: #f5f5f5; font-weight: 600; }
img { max-width: 100%; }
.blockquote { border-left: 4px solid #7E6BE8; margin: 16px 0; padding: 8px 20px; background: #f9f8ff; }
.math-block { overflow-x: auto; text-align: center; margin: 16px 0; }
</style>
</head>
<body>
${body}
</body>
</html>`;

    const dir = path.dirname(args.outputPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    await fs.promises.writeFile(args.outputPath, html, 'utf-8');
    const stat = await fs.promises.stat(args.outputPath);
    return { ok: true, data: { outputPath: args.outputPath, outputSize: stat.size } };
  }

  async checkPandoc(): Promise<PandocCheckResult> {
    try {
      const [stdout] = await new Promise<string[]>((resolve, reject) => {
        execFile('pandoc', ['--version'], { timeout: 5000 }, (err, stdout, stderr) => {
          if (err) reject(err);
          else resolve([stdout, stderr]);
        });
      });

      // Parse version: "pandoc 3.1.11"
      const versionMatch = stdout.match(/^pandoc\s+(\S+)/im);
      const version = versionMatch ? versionMatch[1] : undefined;

      // Get path via which/where
      let pandocPath: string | undefined;
      try {
        const whichCmd = process.platform === 'win32' ? 'where' : 'which';
        pandocPath = await new Promise<string>((resolve, reject) => {
          execFile(whichCmd, ['pandoc'], { timeout: 3000 }, (err, stdout) => {
            if (err) reject(err);
            else resolve(stdout.trim().split('\n')[0]);
          });
        });
      } catch {
        /* path not found via which */
      }

      return { available: true, version, path: pandocPath };
    } catch {
      return { available: false };
    }
  }
}
