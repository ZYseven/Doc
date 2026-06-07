import { useDocumentStore } from '../stores/document-store';
import { useModalStore } from '../stores/modal-store';

export function FileBindingDialog() {
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const closeModal = useModalStore((s) => s.closeModal);

  if (!activeDocument) return null;

  const srcKind = (activeDocument as { sourceKind?: string }).sourceKind;
  const syncRelPath = (activeDocument as { syncRelPath?: string }).syncRelPath;
  const syncAbsPath = (activeDocument as { syncAbsPath?: string }).syncAbsPath;
  const workspacePath = (activeDocument as { workspacePath?: string }).workspacePath;
  const sourcePath = (activeDocument as { sourcePath?: string }).sourcePath;
  const contentSyncStatus = (activeDocument as { contentSyncStatus?: string }).contentSyncStatus;

  const statusLabel: Record<string, string> = {
    synced: '已同步',
    unsynced: '未同步',
    missing_source: '源文件丢失',
    unsynced_file: '未加入同步',
  };

  return (
    <div className="acrylic-panel" style={{
      width: 420, maxHeight: '80vh', borderRadius: '16px', padding: 0,
      overflow: 'hidden', display: 'flex', flexDirection: 'column',
      animation: 'scaleIn 0.18s ease',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 18px', borderBottom: '1px solid var(--border)',
      }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>文档绑定信息</span>
        <button onClick={closeModal} style={{
          width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center',
          borderRadius: 6, border: 'none', background: 'transparent', color: 'var(--text-muted)',
          cursor: 'pointer', fontSize: 16,
        }}>×</button>
      </div>

      {/* Content */}
      <div style={{ padding: '14px 18px', overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Field label="文档身份" value={syncRelPath || '—'} />
        {contentSyncStatus !== 'unsynced_file' && (
          <Field label="同步基线路径" value={syncAbsPath || '—'} mono />
        )}
        <Field label="编辑源类型" value={srcKind === 'workspace' ? '工作副本 (workspace)' : srcKind === 'external' ? '外部文件 (external)' : '—'} />
        <Field label="编辑源路径" value={sourcePath || '—'} mono />
        <Field label="工作副本路径" value={workspacePath || '—'} mono />

        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '10px 12px', borderRadius: 8, marginTop: 4,
          background: 'var(--surface-muted)',
        }}>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>内容同步状态</span>
          <span style={{
            fontSize: 12, fontWeight: 600,
            color: contentSyncStatus === 'synced' ? 'var(--accent)'
                 : contentSyncStatus === 'unsynced' ? 'var(--warning)'
                 : contentSyncStatus === 'missing_source' ? 'var(--danger)'
                 : 'var(--text-muted)',
          }}>
            {statusLabel[contentSyncStatus || ''] || (contentSyncStatus || '—')}
          </span>
        </div>
      </div>

      {/* Footer */}
      <div style={{
        padding: '10px 18px', borderTop: '1px solid var(--border)',
        display: 'flex', justifyContent: 'flex-end',
      }}>
        <button onClick={closeModal} style={{
          padding: '6px 16px', borderRadius: 'var(--radius-pill)',
          fontSize: 12, fontWeight: 500, border: '1px solid var(--border)',
          background: 'var(--surface-muted)', color: 'var(--text-primary)',
          cursor: 'pointer',
        }}>关闭</button>
      </div>
    </div>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
        {label}
      </span>
      <span style={{
        fontSize: 12, color: 'var(--text-primary)',
        fontFamily: mono ? 'var(--font-mono)' : undefined,
        wordBreak: 'break-all', lineHeight: 1.4,
      }}>
        {value}
      </span>
    </div>
  );
}
