// === Format & Theme ===
export type ExportFormat =
  | 'html'
  | 'html-plain'
  | 'pdf'
  | 'png'
  | 'markdown'
  | 'docx'
  | 'odt'
  | 'rtf'
  | 'epub'
  | 'latex'
  | 'mediawiki'
  | 'rst'
  | 'textile'
  | 'opml';

// === Extensions ===
export const EXTENSION_MAP: Record<ExportFormat, string> = {
  html: '.html',
  'html-plain': '.html',
  pdf: '.pdf',
  png: '.png',
  markdown: '.md',
  docx: '.docx',
  odt: '.odt',
  rtf: '.rtf',
  epub: '.epub',
  latex: '.tex',
  mediawiki: '.wiki',
  rst: '.rst',
  textile: '.textile',
  opml: '.opml',
};

// === Format Grouping ===
export type ExportGroup = 'native' | 'pandoc';
export const FORMAT_GROUP: Record<ExportFormat, ExportGroup> = {
  html: 'native',
  'html-plain': 'native',
  pdf: 'native',
  png: 'native',
  markdown: 'native',
  docx: 'pandoc',
  odt: 'pandoc',
  rtf: 'pandoc',
  epub: 'pandoc',
  latex: 'pandoc',
  mediawiki: 'pandoc',
  rst: 'pandoc',
  textile: 'pandoc',
  opml: 'pandoc',
};

// === Pandoc target format name mapping ===
export const PANDOC_TARGET_MAP: Record<
  Extract<ExportFormat, 'docx' | 'odt' | 'rtf' | 'epub' | 'latex' | 'mediawiki' | 'rst' | 'textile' | 'opml'>,
  string
> = {
  docx: 'docx',
  odt: 'odt',
  rtf: 'rtf',
  epub: 'epub',
  latex: 'latex',
  mediawiki: 'mediawiki',
  rst: 'rst',
  textile: 'textile',
  opml: 'opml',
};

export type ExportTheme = 'light' | 'dark' | 'print';
export type ExportStatus =
  | 'idle'
  | 'checking-pandoc'
  | 'choosing-path'
  | 'rendering'
  | 'exporting'
  | 'success'
  | 'error'
  | 'missing-pandoc';

// === Error Codes ===
export type ExportErrorCode =
  | 'EXPORT_NO_DOCUMENT'
  | 'EXPORT_WRITE_FAILED'
  | 'EXPORT_RENDER_TIMEOUT'
  | 'EXPORT_MERMAID_FAILED'
  | 'EXPORT_PANDOC_NOT_FOUND'
  | 'EXPORT_PANDOC_FAILED'
  | 'EXPORT_CANCELLED'
  | 'EXPORT_IMAGE_TOO_TALL'
  | 'EXPORT_UNKNOWN';

export interface ExportError {
  code: ExportErrorCode;
  message: string;
  details?: string;
}

// === Args ===
export interface ExportBaseArgs {
  markdown: string;
  outputPath: string;
  theme: ExportTheme;
  fileName?: string;
  sourcePath?: string;
}

export interface ExportHtmlArgs extends ExportBaseArgs {
  inlineAssets?: boolean;
}

export interface ExportHtmlPlainArgs extends ExportBaseArgs {}

export interface ExportPdfArgs extends ExportBaseArgs {
  pageSize?: 'A4' | 'Letter';
}

export interface ExportLongImageArgs extends ExportBaseArgs {
  scaleFactor?: number;
}

export interface ExportDocxArgs extends ExportBaseArgs {
  pandocPath?: string;
}

export interface ExportMarkdownArgs extends ExportBaseArgs {}

export interface ExportPandocArgs extends ExportBaseArgs {
  pandocTarget: string;
}

// === Result ===
export interface ExportSuccess {
  outputPath: string;
  outputSize: number;
}

export type ExportResult =
  | { ok: true; data: ExportSuccess }
  | { ok: false; error: ExportError };

// === Pandoc ===
export interface PandocCheckResult {
  available: boolean;
  version?: string;
  path?: string;
}
