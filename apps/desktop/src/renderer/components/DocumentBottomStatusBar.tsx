import { useDocumentStore } from '../stores/document-store';
import { useSyncStore } from '../stores/sync-store';
import { SyncStatusPill } from './SyncStatusPill';

/** Compute short display path for the status bar. Sync files get relative path; others get filename only. */
function shortPath(filePath: string, syncFolderPath: string | null): string {
  if (syncFolderPath && filePath.startsWith(syncFolderPath)) {
    return filePath.replace(syncFolderPath, '').replace(/^[/\\]/, '') || filePath.split(/[/\\]/).pop() || filePath;
  }
  return filePath.split(/[/\\]/).pop() || filePath;
}

export function DocumentBottomStatusBar() {
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);

  const displayPath = activeDocument
    ? shortPath(activeDocument.filePath, syncFolderPath)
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
              title={activeDocument.filePath}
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
            {activeDocument.isDirty && (
              <span style={{ color: 'var(--warning)', fontSize: 11, flexShrink: 0 }}>
                未保存
              </span>
            )}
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
