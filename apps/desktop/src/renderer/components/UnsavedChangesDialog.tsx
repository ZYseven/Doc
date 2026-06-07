import { useModalStore } from '../stores/modal-store';
import { useDocumentStore, syncWithTrackedMaterialize } from '../stores/document-store';
import { desktopApi } from '../api';

interface UnsavedPayload {
  reason: 'close' | 'sync' | 'app-close';
}

export function UnsavedChangesDialog() {
  const closeModal = useModalStore((s) => s.closeModal);
  const modalPayload = useModalStore((s) => s.modalPayload);
  const saveActiveDocument = useDocumentStore((s) => s.saveActiveDocument);
  const closeFile = useDocumentStore((s) => s.closeFile);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const setActiveDocument = useDocumentStore((s) => s.setActiveDocument);
  const openDocuments = useDocumentStore((s) => s.openDocuments);

  const payload = (modalPayload || { reason: 'close' }) as UnsavedPayload;
  const reason = payload.reason || 'close';

  /** After resolving the current doc, check if there are more dirty docs for app-close.
   *  Uses getState() to avoid stale closure values after closeFile updates the store. */
  const resolveNextOrClose = async () => {
    if (reason !== 'app-close') {
      closeModal();
      return;
    }
    const state = useDocumentStore.getState();
    const dirtyDocs = state.openDocuments.filter((d) => d.isDirty);
    if (dirtyDocs.length === 0) {
      closeModal();
      await desktopApi.app.confirmClose();
      return;
    }
    // Switch to the next dirty doc — dialog stays open
    const curActive = state.activeDocument;
    const next = dirtyDocs.find((d) => d.id !== curActive?.id) || dirtyDocs[0];
    if (next.id !== curActive?.id) {
      setActiveDocument(next.id);
    }
  };

  const handleSave = async () => {
    const saved = await saveActiveDocument();
    if (!saved) return; // save failed — don't proceed

    if (reason === 'sync') {
      closeModal();
      const doc = useDocumentStore.getState().activeDocument;
      await syncWithTrackedMaterialize(doc?.syncRelPath);
    } else {
      if (activeDocument) {
        await closeFile(activeDocument.id, true);
      }
      await resolveNextOrClose();
    }
  };

  const handleDontSave = async () => {
    if (reason === 'sync') {
      closeModal();
      const doc = useDocumentStore.getState().activeDocument;
      await syncWithTrackedMaterialize(doc?.syncRelPath);
    } else {
      if (activeDocument) {
        await closeFile(activeDocument.id, true);
      }
      await resolveNextOrClose();
    }
  };

  const handleCancel = () => {
    closeModal();
  };

  const isSyncReason = reason === 'sync';
  const isAppClose = reason === 'app-close';

  const title = isSyncReason
    ? '同步前保存修改？'
    : isAppClose
      ? '关闭前保存修改？'
      : '是否保存对此文档的修改？';

  const message = isSyncReason
    ? '当前文档有未保存的修改。同步仅处理磁盘上已保存的内容，未保存的修改不会被同步。'
    : isAppClose
      ? `"${activeDocument?.fileName || ''}" 有未保存的修改。如果不保存，修改将会丢失。`
      : '如果不保存，最近的修改将会丢失。';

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
        {title}
      </h2>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 24 }}>
        {message}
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
