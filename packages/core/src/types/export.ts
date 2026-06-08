// === Format & Theme ===
export type ExportFormat = 'html' | 'pdf' | 'png' | 'docx' | 'markdown';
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
