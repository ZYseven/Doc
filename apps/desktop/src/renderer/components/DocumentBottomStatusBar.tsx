import { useDocumentStore } from '../stores/document-store';
import { SyncStatusPill } from './SyncStatusPill';

export function DocumentBottomStatusBar() {
  const activeDocument = useDocumentStore((s) => s.activeDocument);

  return (
    <div style={{
      height: 'var(--statusbar-height)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 16px',
      background: 'var(--surface)',
      borderTop: '1px solid var(--border)',
      fontSize: 11,
      flexShrink: 0,
    }}>
      {/* Left: breadcrumb path */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        {activeDocument ? (
          <>
            <span style={{ color: 'var(--text-muted)', maxWidth: 520, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activeDocument.filePath}
            </span>
            <span style={{
              color: activeDocument.isDirty ? 'var(--warning)' : 'var(--success)',
            }}>
              {activeDocument.isDirty ? '未保存' : '已保存'}
            </span>
          </>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>Doc.</span>
        )}
      </div>

      {/* Right: word count + sync status */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        {activeDocument && (
          <span style={{ color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
            {activeDocument.wordCount.toLocaleString()} 词
          </span>
        )}
        <SyncStatusPill />
      </div>
    </div>
  );
}
