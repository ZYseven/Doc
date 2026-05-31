import MarkdownIt from 'markdown-it';
import type Token from 'markdown-it/lib/token.mjs';
import type { RenderRule } from 'markdown-it/lib/renderer.mjs';
import katex from 'katex';
import hljs from 'highlight.js';
import mermaid from 'mermaid';

// Initialize mermaid
mermaid.initialize({
  startOnLoad: false,
  theme: 'default',
  securityLevel: 'loose',
  fontFamily: 'inherit',
});

export interface RenderOptions {
  enableMath?: boolean;
  enableMermaid?: boolean;
  enableHighlight?: boolean;
}

export interface OutlineNode {
  id: string;
  level: number;
  title: string;
  line: number;
}

// Configure markdown-it with plugins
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

// Give blockquotes a custom class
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

// Heading open renderer — injects stable id matching extractOutline indices
let headingCounter = 0;
const headingOpen: RenderRule = function (tokens, idx): string {
  const token = tokens[idx];
  const tag = token.tag;
  const id = `outline-heading-${headingCounter}`;
  headingCounter++;
  // Extract line from source map if available
  const line = token.map ? token.map[0] + 1 : headingCounter;
  return `<${tag} id="${id}" data-line="${line}">`;
};
md.renderer.rules.heading_open = headingOpen;

export function renderMarkdown(markdown: string, options: RenderOptions = {}): string {
  const { enableMath = true, enableMermaid = true, enableHighlight = true } = options;

  // Reset heading counter before each render so IDs match extractOutline
  headingCounter = 0;

  // Pre-process Mermaid code blocks: replace ```mermaid with <div class="mermaid">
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
    html = html.replace(/\$\$([\s\S]*?)\$\$/g, (_match: string, formula: string) => {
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
    html = html.replace(/(?<!\$)\$(?!\$)([^$\n]+?)\$(?!\$)/g, (_match: string, formula: string) => {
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

export function extractOutline(markdown: string): OutlineNode[] {
  const lines = markdown.split('\n');
  const outline: OutlineNode[] = [];
  let headingIndex = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^(#{1,6})\s+(.+)/);
    if (match) {
      const level = match[1].length;
      const title = match[2].trim();
      // Remove any markdown syntax from the title
      const cleanTitle = title
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[*_~`#]/g, '')
        .trim();
      outline.push({
        id: `outline-heading-${headingIndex}`,
        level: level as 1 | 2 | 3 | 4 | 5 | 6,
        title: cleanTitle || title,
        line: i + 1,
      });
      headingIndex++;
    }
  }

  return outline;
}

export function exportToHtml(markdown: string, title?: string): string {
  const body = renderMarkdown(markdown, { enableMath: true, enableMermaid: true, enableHighlight: true });
  const docTitle = title || 'Doc. Export';

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${docTitle}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/highlight.js@11.9.0/styles/github.min.css">
<style>
:root {
  --text-primary: #1F1F23;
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
  --surface-muted: #F6F6F8;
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
.mermaid-error { color: #EF4444; font-family: "Cascadia Mono", "SFMono-Regular", Consolas, Menlo, monospace; font-size: 12px; white-space: pre-wrap; }
@media (prefers-color-scheme: dark) {
  :root { --text-primary: #E8E8EA; --text-secondary: #C9C9CE; --text-muted: #8E8E96; --border: #202022; --surface-muted: #151516; --accent: var(--accent); --accent-soft: rgba(126, 107, 232, 0.10); --accent-softer: rgba(126, 107, 232, 0.055); --accent-border: rgba(126, 107, 232, 0.18); }
  body { background: #050505; color: var(--text-primary); }
}
</style>
</head>
<body>
${body}
</body>
</html>`;
}

export async function renderMermaidDiagrams(container: HTMLElement): Promise<void> {
  const diagrams = container.querySelectorAll('.mermaid-diagram');
  if (diagrams.length === 0) return;

  for (const diagram of diagrams) {
    const code = diagram.textContent || '';
    try {
      const { svg } = await mermaid.render(`mermaid-${Math.random().toString(36).slice(2)}`, code);
      diagram.innerHTML = svg;
      diagram.classList.add('mermaid-rendered');
    } catch {
      diagram.innerHTML = `<pre class="mermaid-error">Mermaid render failed:\n${code}</pre>`;
    }
  }
}
