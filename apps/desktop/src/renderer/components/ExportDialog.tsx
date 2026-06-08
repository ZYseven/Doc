import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDocumentStore } from '../stores/document-store';
import { useModalStore } from '../stores/modal-store';
import { desktopApi } from '../api';
import type { ExportFormat, ExportTheme } from '@doc/core/types';

type LocalExportStatus =
  | 'idle'
  | 'checking-pandoc'
  | 'exporting'
  | 'success'
  | 'error'
  | 'missing-pandoc';

const FORMATS: { value: ExportFormat; label: string; ext: string }[] = [
  { value: 'html', label: 'HTML 网页', ext: '.html' },
  { value: 'pdf', label: 'PDF 文档', ext: '.pdf' },
  { value: 'png', label: '长图 PNG', ext: '.png' },
  { value: 'docx', label: 'DOCX 文档', ext: '.docx' },
  { value: 'markdown', label: 'Markdown 源码', ext: '.md' },
];

const THEMES: { value: ExportTheme; label: string }[] = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'print', label: '打印' },
];

function openExternalUrl(url: string) {
  if (typeof window !== 'undefined' && window.docApi) {
    window.docApi.invoke('shell:open-external', { url });
  } else {
    window.open(url, '_blank');
  }
}

export function ExportDialog() {
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const closeModal = useModalStore((s) => s.closeModal);

  const [format, setFormat] = useState<ExportFormat>('html');
  const [theme, setTheme] = useState<ExportTheme>('light');
  const [outputPath, setOutputPath] = useState('');
  const [status, setStatus] = useState<LocalExportStatus>('idle');
  const [pandocAvailable, setPandocAvailable] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [openAfterExport, setOpenAfterExport] = useState(false);
  const [showInFolderAfter, setShowInFolderAfter] = useState(false);

  // Derive default file name from activeDocument
  const defaultFileName = useMemo(() => {
    const base = activeDocument?.fileName?.replace(/\.[^.]+$/, '') || 'Untitled';
    const ext = FORMATS.find((f) => f.value === format)?.ext || '.html';
    return base + ext;
  }, [format, activeDocument]);

  // Update path when format changes (if path was auto-derived)
  useEffect(() => {
    if (!outputPath) return;
    const currentExt = outputPath.match(/\.[^.]+$/)?.[0] || '';
    const targetExt = FORMATS.find((f) => f.value === format)?.ext || '';
    if (currentExt && targetExt && currentExt !== targetExt) {
      setOutputPath(outputPath.replace(currentExt, targetExt));
    }
  }, [format]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectPath = useCallback(async () => {
    const result = await desktopApi.dialog.saveFile(defaultFileName);
    if (!result) return;
    setOutputPath(result);
  }, [defaultFileName]);

  const handleExport = useCallback(async () => {
    // Ensure a path is selected
    let path = outputPath;
    if (!path) {
      const result = await desktopApi.dialog.saveFile(defaultFileName);
      if (!result) return;
      path = result;
      setOutputPath(result);
    }

    // Check pandoc for DOCX
    if (format === 'docx') {
      setStatus('checking-pandoc');
      try {
        const pandoc = await desktopApi.export.checkPandoc();
        setPandocAvailable(pandoc.available);
        if (!pandoc.available) {
          setStatus('missing-pandoc');
          return;
        }
      } catch {
        setPandocAvailable(false);
        setStatus('missing-pandoc');
        return;
      }
    }

    setStatus('exporting');
    setErrorMessage('');

    try {
      const markdown = activeDocument?.content || '';
      let result;

      switch (format) {
        case 'html':
          result = await desktopApi.export.html({ markdown, outputPath: path, theme });
          break;
        case 'pdf':
          result = await desktopApi.export.pdf({ markdown, outputPath: path, theme });
          break;
        case 'png':
          result = await desktopApi.export.png({ markdown, outputPath: path, theme });
          break;
        case 'docx':
          result = await desktopApi.export.docx({ markdown, outputPath: path, theme });
          break;
        case 'markdown':
          result = await desktopApi.export.markdown({ markdown, outputPath: path, theme });
          break;
      }

      if (result.ok) {
        setStatus('success');
        if (openAfterExport) {
          desktopApi.export.openPath(path).catch(() => {});
        }
        if (showInFolderAfter) {
          desktopApi.export.showInFolder(path).catch(() => {});
        }
      } else {
        setStatus('error');
        setErrorMessage(result.error.message);
      }
    } catch (e: unknown) {
      setStatus('error');
      setErrorMessage(e instanceof Error ? e.message : '导出失败');
    }
  }, [format, theme, outputPath, activeDocument, openAfterExport, showInFolderAfter, defaultFileName]);

  const isExporting = status === 'checking-pandoc' || status === 'exporting';

  // --- Render helpers ---

  const radioGroup = <T extends string>(
    items: readonly { value: T; label: string }[],
    selected: T,
    onChange: (v: T) => void,
  ) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {items.map((item) => {
        const isSelected = item.value === selected;
        return (
          <label
            key={item.value}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '8px 12px',
              borderRadius: 8,
              cursor: 'pointer',
              fontSize: 13,
              color: isSelected ? 'var(--accent)' : 'var(--text-primary)',
              background: isSelected ? 'var(--accent-softer)' : 'transparent',
              border: isSelected ? '1px solid var(--accent-border)' : '1px solid transparent',
              transition: 'background var(--motion-fast) var(--motion-ease), border var(--motion-fast) var(--motion-ease)',
              userSelect: 'none',
            }}
          >
            <span
              style={{
                width: 16,
                height: 16,
                borderRadius: '50%',
                border: isSelected ? '2px solid var(--accent)' : '2px solid var(--border-strong)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                transition: 'border-color var(--motion-fast) var(--motion-ease)',
              }}
            >
              {isSelected && (
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: 'var(--accent)',
                  }}
                />
              )}
            </span>
            <span>{item.label}</span>
          </label>
        );
      })}
    </div>
  );

  const checkbox = (checked: boolean, onChange: (v: boolean) => void, label: string) => (
    <label
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '6px 0',
        cursor: 'pointer',
        fontSize: 13,
        color: 'var(--text-primary)',
        userSelect: 'none',
      }}
    >
      <span
        style={{
          width: 16,
          height: 16,
          borderRadius: 4,
          border: checked ? '2px solid var(--accent)' : '2px solid var(--border-strong)',
          background: checked ? 'var(--accent)' : 'transparent',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          transition: 'background var(--motion-fast) var(--motion-ease), border-color var(--motion-fast) var(--motion-ease)',
          color: '#fff',
          fontSize: 10,
          fontWeight: 700,
        }}
      >
        {checked ? '✓' : ''}
      </span>
      <span>{label}</span>
    </label>
  );

  // --- Main render ---

  return (
    <div
      className="acrylic-panel"
      style={{
        width: 420,
        maxHeight: '90vh',
        borderRadius: 16,
        padding: 0,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        animation: 'overlayIn 0.18s ease',
      }}
    >
      {/* ── Header ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 18px',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
          导出文档
        </span>
        <button
          onClick={closeModal}
          disabled={isExporting}
          style={{
            width: 24,
            height: 24,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 6,
            border: 'none',
            background: 'transparent',
            color: 'var(--text-muted)',
            cursor: isExporting ? 'not-allowed' : 'pointer',
            fontSize: 16,
            opacity: isExporting ? 0.4 : 1,
          }}
        >
          ×
        </button>
      </div>

      {/* ── Content ── */}
      <div
        style={{
          padding: '14px 18px',
          overflow: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          flex: 1,
        }}
      >
        {/* File info */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
            当前文档
          </span>
          <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
            {activeDocument?.fileName || '未命名'}
          </span>
          {activeDocument?.isDirty && (
            <span
              style={{
                fontSize: 11,
                color: 'var(--warning)',
                marginTop: 2,
                lineHeight: 1.4,
              }}
            >
              当前文档包含未保存修改，导出将使用当前编辑器内容。
            </span>
          )}
        </div>

        {/* Success state */}
        {status === 'success' && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: 'var(--accent-softer)',
              border: '1px solid var(--accent-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>
              导出成功
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => {
                  desktopApi.export.openPath(outputPath).catch(() => {});
                }}
                style={{
                  padding: '5px 14px',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: 12,
                  fontWeight: 500,
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  border: '1px solid var(--accent-border)',
                  cursor: 'pointer',
                }}
              >
                打开文件
              </button>
              <button
                onClick={() => {
                  desktopApi.export.showInFolder(outputPath).catch(() => {});
                }}
                style={{
                  padding: '5px 14px',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: 12,
                  fontWeight: 500,
                  background: 'var(--surface-muted)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border)',
                  cursor: 'pointer',
                }}
              >
                在系统中显示
              </button>
            </div>
          </div>
        )}

        {/* Error state */}
        {status === 'error' && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: '#FEF2F2',
              border: '1px solid rgba(239, 68, 68, 0.18)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--danger)' }}>
              导出失败
            </span>
            <span style={{ fontSize: 12, color: 'var(--danger)', lineHeight: 1.4 }}>
              {errorMessage || '未知错误'}
            </span>
            <button
              onClick={handleExport}
              style={{
                padding: '5px 14px',
                borderRadius: 'var(--radius-pill)',
                fontSize: 12,
                fontWeight: 500,
                background: 'rgba(239, 68, 68, 0.10)',
                color: 'var(--danger)',
                border: '1px solid rgba(239, 68, 68, 0.18)',
                cursor: 'pointer',
                alignSelf: 'flex-start',
              }}
            >
              重试
            </button>
          </div>
        )}

        {/* Format */}
        <SectionLabel>导出格式</SectionLabel>
        {radioGroup(FORMATS, format, setFormat)}

        {/* Theme */}
        <SectionLabel>主题配色</SectionLabel>
        {radioGroup(THEMES, theme, setTheme)}

        {/* Options */}
        <SectionLabel>选项</SectionLabel>
        {checkbox(openAfterExport, setOpenAfterExport, '导出后打开文件')}
        {checkbox(showInFolderAfter, setShowInFolderAfter, '导出后在系统中显示')}

        {/* Output path */}
        <SectionLabel>输出位置</SectionLabel>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              flex: 1,
              padding: '6px 10px',
              borderRadius: 8,
              background: 'var(--surface-muted)',
              border: '1px solid var(--border)',
              fontSize: 12,
              color: outputPath ? 'var(--text-primary)' : 'var(--text-muted)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {outputPath || '请选择导出位置'}
          </div>
          <button
            onClick={handleSelectPath}
            style={{
              padding: '6px 12px',
              borderRadius: 'var(--radius-pill)',
              fontSize: 12,
              fontWeight: 500,
              background: 'var(--surface-muted)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border)',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            选择位置
          </button>
        </div>

        {/* Pandoc warning (DOCX only) */}
        {format === 'docx' && status === 'missing-pandoc' && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: '#FFFBEB',
              border: '1px solid rgba(245, 158, 11, 0.18)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 12, color: 'var(--warning)', fontWeight: 500, lineHeight: 1.4 }}>
              导出 DOCX 需要安装 Pandoc
            </span>
            <button
              onClick={() => openExternalUrl('https://pandoc.org')}
              style={{
                padding: '5px 14px',
                borderRadius: 'var(--radius-pill)',
                fontSize: 12,
                fontWeight: 500,
                background: 'rgba(245, 158, 11, 0.10)',
                color: 'var(--warning)',
                border: '1px solid rgba(245, 158, 11, 0.18)',
                cursor: 'pointer',
                alignSelf: 'flex-start',
              }}
            >
              打开 Pandoc 官网
            </button>
          </div>
        )}

        {/* Exporting indicator */}
        {isExporting && status !== 'checking-pandoc' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 12px',
              borderRadius: 8,
              background: 'var(--accent-softer)',
              border: '1px solid var(--accent-border)',
            }}
          >
            <span
              style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                border: '2px solid var(--accent-border)',
                borderTopColor: 'var(--accent)',
                animation: 'spin 0.8s linear infinite',
              }}
            />
            <span style={{ fontSize: 12, color: 'var(--accent)' }}>
              正在导出...
            </span>
          </div>
        )}

        {/* Checking pandoc indicator */}
        {status === 'checking-pandoc' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 12px',
              borderRadius: 8,
              background: 'var(--accent-softer)',
              border: '1px solid var(--accent-border)',
            }}
          >
            <span
              style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                border: '2px solid var(--accent-border)',
                borderTopColor: 'var(--accent)',
                animation: 'spin 0.8s linear infinite',
              }}
            />
            <span style={{ fontSize: 12, color: 'var(--accent)' }}>
              检测 Pandoc 安装...
            </span>
          </div>
        )}
      </div>

      {/* ── Footer ── */}
      <div
        style={{
          padding: '10px 18px',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 8,
        }}
      >
        <button
          onClick={closeModal}
          disabled={isExporting}
          style={{
            padding: '6px 16px',
            borderRadius: 'var(--radius-pill)',
            fontSize: 12,
            fontWeight: 500,
            border: '1px solid var(--border)',
            background: 'var(--surface-muted)',
            color: 'var(--text-primary)',
            cursor: isExporting ? 'not-allowed' : 'pointer',
            opacity: isExporting ? 0.5 : 1,
          }}
        >
          取消
        </button>

        {(status === 'missing-pandoc' && format === 'docx') ? (
          <button
            onClick={() => openExternalUrl('https://pandoc.org')}
            style={{
              padding: '6px 16px',
              borderRadius: 'var(--radius-pill)',
              fontSize: 12,
              fontWeight: 600,
              background: 'rgba(245, 158, 11, 0.12)',
              color: 'var(--warning)',
              border: '1px solid rgba(245, 158, 11, 0.22)',
              cursor: 'pointer',
            }}
          >
            安装 Pandoc
          </button>
        ) : (
          <button
            onClick={handleExport}
            disabled={isExporting}
            style={{
              padding: '6px 20px',
              borderRadius: 'var(--radius-pill)',
              fontSize: 12,
              fontWeight: 600,
              background: isExporting ? 'var(--accent-soft)' : 'var(--accent-soft)',
              color: 'var(--accent)',
              border: '1px solid var(--accent-border)',
              cursor: isExporting ? 'not-allowed' : 'pointer',
              opacity: isExporting ? 0.6 : 1,
            }}
          >
            导出
          </button>
        )}
      </div>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 500,
        color: 'var(--text-muted)',
        textTransform: 'uppercase',
        letterSpacing: '0.3px',
        marginBottom: -10,
        marginTop: 2,
      }}
    >
      {children}
    </span>
  );
}
