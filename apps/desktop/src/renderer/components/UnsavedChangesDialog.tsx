import { useModalStore } from '../stores/modal-store';
import { useDocumentStore } from '../stores/document-store';
import { useSyncStore } from '../stores/sync-store';

interface UnsavedPayload {
  reason: 'close' | 'sync';
}

export function UnsavedChangesDialog() {
  const closeModal = useModalStore((s) => s.closeModal);
  const modalPayload = useModalStore((s) => s.modalPayload);
  const saveActiveDocument = useDocumentStore((s) => s.saveActiveDocument);
  const closeFile = useDocumentStore((s) => s.closeFile);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const syncNow = useSyncStore((s) => s.syncNow);

  const payload = (modalPayload || { reason: 'close' }) as UnsavedPayload;
  const reason = payload.reason || 'close';

  const handleSave = async () => {
    const saved = await saveActiveDocument();
    if (!saved) return; // save failed — don't proceed

    if (reason === 'sync') {
      closeModal();
      await syncNow();
    } else {
      if (activeDocument) {
        await closeFile(activeDocument.id, true);
      }
      closeModal();
    }
  };

  const handleDontSave = async () => {
    if (reason === 'sync') {
      closeModal();
      await syncNow();
    } else {
      if (activeDocument) {
        await closeFile(activeDocument.id, true);
      }
      closeModal();
    }
  };

  const handleCancel = () => {
    closeModal();
  };

  const isSyncReason = reason === 'sync';

  return (
    <div style={{
      background: 'var(--surface)',
      borderRadius: '20px',
      boxShadow: 'var(--shadow-soft)',
      border: '1px solid var(--border)',
      padding: 28,
      minWidth: 380,
      maxWidth: 440,
    }}>
      <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8, color: 'var(--text-primary)' }}>
        {isSyncReason ? '同步前保存修改？' : '是否保存对此文档的修改？'}
      </h2>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 24 }}>
        {isSyncReason
          ? '当前文档有未保存的修改。同步仅处理磁盘上已保存的内容，未保存的修改不会被同步。'
          : '如果不保存，最近的修改将会丢失。'}
      </p>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button
          onClick={handleCancel}
          style={{
            padding: '8px 16px',
            borderRadius: 'var(--radius-pill)',
            fontSize: 13,
            background: 'var(--surface-muted)',
            color: 'var(--text-secondary)',
            border: '1px solid var(--border)',
          }}
        >
          取消
        </button>
        <button
          onClick={handleDontSave}
          style={{
            padding: '8px 16px',
            borderRadius: 'var(--radius-pill)',
            fontSize: 13,
            background: 'var(--surface-muted)',
            color: 'var(--danger)',
            border: '1px solid rgba(239, 68, 68, 0.12)',
          }}
        >
          {isSyncReason ? '不保存继续同步' : '不保存'}
        </button>
        <button
          onClick={handleSave}
          style={{
            padding: '8px 20px',
            borderRadius: 'var(--radius-pill)',
            fontSize: 13,
            fontWeight: 600,
            background: 'var(--accent-soft)',
            color: 'var(--accent)',
            border: '1px solid var(--accent-border)',
          }}
        >
          {isSyncReason ? '保存并同步' : '保存'}
        </button>
      </div>
    </div>
  );
}
