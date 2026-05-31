import { useDocumentStore } from '../stores/document-store';
import { useSyncStore } from '../stores/sync-store';
import { SyncStatusPill } from './SyncStatusPill';

/** Compute short display path for the status bar. */
function shortPath(doc: { filePath: string | null; fileName: string; isUntitled: boolean }, syncFolderPath: string | null): string {
  if (doc.isUntitled || !doc.filePath) return doc.fileName;
  if (syncFolderPath && doc.filePath.startsWith(syncFolderPath)) {
    return doc.filePath.replace(syncFolderPath, '').replace(/^[/\\]/, '') || doc.filePath.split(/[/\\]/).pop() || doc.filePath;
  }
  return doc.filePath.split(/[/\\]/).pop() || doc.filePath;
}

export function DocumentBottomStatusBar() {
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);

  const displayPath = activeDocument
    ? shortPath(activeDocument, syncFolderPath)
    : '';

  return (
    <div style={{
      height: 'var(--statusbar-height)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 16px',
      background: 'var(--surface)',
      borderTop: '1px solid var(--border)',
      fontSize: 12,
      flexShrink: 0,
      userSelect: 'none',
    }}>
      {/* Left: short path (tooltip = full path) + unsaved indicator */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        {activeDocument && (
          <>
            <span
              title={activeDocument.filePath || '未保存的新文件'}
              style={{
                color: 'var(--text-muted)',
                maxWidth: 360,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {displayPath}
            </span>
          </>
        )}
      </div>

      {/* Right: word count + sync status */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0 }}>
        {activeDocument && (
          <span style={{ color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', fontSize: 12 }}>
            {activeDocument.wordCount.toLocaleString()} 词
          </span>
        )}
        <SyncStatusPill />
      </div>
    </div>
  );
}
