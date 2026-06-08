import { useModalStore } from '../stores/modal-store';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { SyncSettingsDialog } from './SyncSettingsDialog';
import { VersionHistoryDialog } from './VersionHistoryDialog';
import { AddToSyncFolderDialog } from './AddToSyncFolderDialog';
import { FileBindingDialog } from './FileBindingDialog';
import { ExportDialog } from './ExportDialog';

export function ModalHost() {
  const activeModal = useModalStore((s) => s.activeModal);
  const closeModal = useModalStore((s) => s.closeModal);

  if (!activeModal) return null;

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(17, 18, 24, 0.16)',
      backdropFilter: 'blur(8px)',
      zIndex: 2000,
      animation: 'fadeIn 0.15s ease',
    }}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      {activeModal === 'unsaved-changes' && <UnsavedChangesDialog />}
      {activeModal === 'sync-settings' && <SyncSettingsDialog />}
      {activeModal === 'version-history' && <VersionHistoryDialog />}
      {activeModal === 'add-to-sync-folder' && <AddToSyncFolderDialog />}
      {activeModal === 'file-binding' && <FileBindingDialog />}
      {activeModal === 'export' && <ExportDialog />}
    </div>
  );
}
