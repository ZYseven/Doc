import { useMemo } from 'react';
import { diffLines, type Change } from 'diff';
import { useEditorStore } from '../stores/editor-store';

interface DiffViewerProps {
  oldContent: string;
  newContent: string;
  oldLabel?: string;
  newLabel?: string;
  /** 通用 diff（单栏），side-by-side 留待以后 */
  variant?: 'unified';
}

export function DiffViewer({
  oldContent,
  newContent,
  oldLabel = '历史版本',
  newLabel = '当前版本',
}: DiffViewerProps) {
  const themeMode = useEditorStore((s) => s.themeMode);
  const isDark = themeMode === 'dark';

  const changes = useMemo(() => {
    return diffLines(oldContent, newContent);
  }, [oldContent, newContent]);

  const hasDiff = changes.some((c) => c.added || c.removed);
  const isLarge = oldContent.length + newContent.length > 150_000;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      overflow: 'hidden',
    }}>
      {/* Header labels */}
      <div style={{
        display: 'flex',
        gap: 0,
        fontSize: 11,
        fontWeight: 500,
        flexShrink: 0,
        borderBottom: '1px solid var(--border)',
      }}>
        <div style={{
          flex: 1,
          padding: '6px 14px',
          color: 'var(--text-muted)',
          background: 'var(--surface-muted)',
          borderBottom: '2px solid var(--danger)',
        }}>
          {oldLabel}
        </div>
        <div style={{
          width: 1,
          background: 'var(--border)',
          flexShrink: 0,
        }} />
        <div style={{
          flex: 1,
          padding: '6px 14px',
          color: 'var(--text-muted)',
          background: 'var(--surface-muted)',
          borderBottom: '2px solid var(--success)',
        }}>
          {newLabel}
        </div>
      </div>

      {/* Diff content */}
      <div style={{
        flex: 1,
        overflow: 'auto',
        fontFamily: 'var(--font-mono)',
        fontSize: 12,
        lineHeight: '1.7',
      }}>
        {isLarge && (
          <div style={{
            padding: '8px 14px',
            fontSize: 11,
            color: 'var(--text-muted)',
            background: 'var(--surface-muted)',
            borderBottom: '1px solid var(--border)',
            textAlign: 'center',
          }}>
            文件较大（{Math.round((oldContent.length + newContent.length) / 1000)}k 字符），diff 已简化显示
          </div>
        )}

        {!hasDiff && (
          <div style={{
            padding: '32px 14px',
            textAlign: 'center',
            fontSize: 12,
            color: 'var(--text-muted)',
          }}>
            两个版本内容相同，无差异
          </div>
        )}

        {hasDiff && (
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'fixed',
          }}>
            <colgroup>
              <col style={{ width: 36 }} />
              <col style={{ width: 'calc(50% - 36px)' }} />
              <col style={{ width: 36 }} />
              <col style={{ width: 'calc(50% - 36px)' }} />
            </colgroup>
            <tbody>
              {changes.map((change, ci) => (
                <DiffRow
                  key={ci}
                  change={change}
                  isDark={isDark}
                  isLarge={isLarge}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function DiffRow({
  change,
  isDark,
  isLarge,
}: {
  change: Change;
  isDark: boolean;
  isLarge: boolean;
}) {
  const lines = change.value.split('\n');
  // Remove trailing empty string from split
  if (lines[lines.length - 1] === '') {
    lines.pop();
  }

  const removed = change.removed ?? false;
  const added = change.added ?? false;

  // Collapse large unchanged blocks
  const collapsed = isLarge && !removed && !added && lines.length > 8;
  const displayLines = collapsed ? lines.slice(0, 3) : lines;
  const skipped = collapsed ? lines.length - 6 : 0;

  const lineNumStyle: React.CSSProperties = {
    width: 36,
    minWidth: 36,
    padding: '0 6px',
    textAlign: 'right',
    verticalAlign: 'top',
    fontSize: 10,
    fontFamily: 'var(--font-mono)',
    userSelect: 'none',
    borderRight: '1px solid var(--border)',
    color: 'var(--text-muted)',
  };

  const cellStyle: React.CSSProperties = {
    padding: '0 10px',
    verticalAlign: 'top',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-all',
  };

  const bgRemoved = isDark
    ? 'rgba(239, 68, 68, 0.10)'
    : 'rgba(239, 68, 68, 0.06)';
  const bgAdded = isDark
    ? 'rgba(34, 197, 94, 0.08)'
    : 'rgba(34, 197, 94, 0.05)';
  const bgRemovedStrong = isDark
    ? 'rgba(239, 68, 68, 0.18)'
    : 'rgba(239, 68, 68, 0.10)';
  const bgAddedStrong = isDark
    ? 'rgba(34, 197, 94, 0.14)'
    : 'rgba(34, 197, 94, 0.09)';

  const rowBg = removed ? bgRemoved : added ? bgAdded : 'transparent';

  return (
    <>
      {displayLines.map((line, li) => (
        <tr key={li} style={{ background: rowBg }}>
          {/* Old side line number */}
          <td style={{
            ...lineNumStyle,
            background: removed ? bgRemovedStrong : 'transparent',
          }}>
            {removed ? '–' : ''}
          </td>
          {/* Old side content */}
          <td style={{
            ...cellStyle,
            color: removed ? 'var(--danger)' : 'var(--text-secondary)',
            background: removed ? bgRemovedStrong : 'transparent',
            opacity: added ? 0.3 : 1,
          }}>
            {removed ? line : (added ? '' : line)}
          </td>

          {/* New side line number */}
          <td style={{
            ...lineNumStyle,
            background: added ? bgAddedStrong : 'transparent',
          }}>
            {added ? '+' : ''}
          </td>
          {/* New side content */}
          <td style={{
            ...cellStyle,
            color: added ? 'var(--success)' : 'var(--text-secondary)',
            background: added ? bgAddedStrong : 'transparent',
            opacity: removed ? 0.3 : 1,
          }}>
            {added ? line : (removed ? '' : line)}
          </td>
        </tr>
      ))}

      {collapsed && (
        <tr style={{ background: 'var(--surface-muted)' }}>
          <td colSpan={4} style={{
            padding: '4px 14px',
            fontSize: 10,
            color: 'var(--text-muted)',
            textAlign: 'center',
            fontFamily: 'var(--font-ui)',
            userSelect: 'none',
          }}>
            ⋮ 省略 {skipped} 行未变更内容 ⋮
          </td>
        </tr>
      )}

      {collapsed && lines.slice(-3).map((line, li) => (
        <tr key={`e-${li}`} style={{ background: rowBg }}>
          <td style={lineNumStyle}>{''}</td>
          <td style={{ ...cellStyle, color: 'var(--text-secondary)' }}>{line}</td>
          <td style={lineNumStyle}>{''}</td>
          <td style={{ ...cellStyle, color: 'var(--text-secondary)' }}>{line}</td>
        </tr>
      ))}
    </>
  );
}
