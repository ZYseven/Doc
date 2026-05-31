import { useState, useEffect } from 'react';
import { useSyncStore } from '../stores/sync-store';
import { useDocumentStore } from '../stores/document-store';
import { useModalStore } from '../stores/modal-store';
import { desktopApi } from '../api';

const statusConfig: Record<string, { label: string; color: string; bg: string }> = {
  not_configured: { label: '未配置', color: 'var(--text-muted)', bg: 'var(--surface-muted)' },
  unsynced_file: { label: '未同步', color: 'var(--text-muted)', bg: 'var(--surface-muted)' },
  synced: { label: '已同步', color: 'var(--accent)', bg: 'var(--accent-soft)' },
  local_modified: { label: '有修改', color: 'var(--warning)', bg: 'rgba(245, 158, 11, 0.12)' },
  syncing: { label: '同步中', color: 'var(--info)', bg: 'rgba(59, 130, 246, 0.11)' },
  conflict: { label: '有冲突', color: 'var(--danger)', bg: 'rgba(239, 68, 68, 0.10)' },
  error: { label: '同步失败', color: 'var(--danger)', bg: 'rgba(239, 68, 68, 0.10)' },
};

function addStatus(key: string, obj: { label: string; color: string; bg: string }) {
  (statusConfig as Record<string, { label: string; color: string; bg: string }>)[key] = obj;
}
addStatus('no_file', { label: '未打开文件', color: 'var(--text-muted)', bg: 'var(--surface-muted)' });
addStatus('unsaved', { label: '未保存', color: 'var(--warning)', bg: 'rgba(245, 158, 11, 0.12)' });

export function SyncStatusPill() {
  const syncStatus = useSyncStore((s) => s.status);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);
  const gitConfigured = useSyncStore((s) => s.gitConfigured);
  const lastSyncResult = useSyncStore((s) => s.lastSyncResult);
  const repoStatus = useSyncStore((s) => s.repoStatus);
  const syncNow = useSyncStore((s) => s.syncNow);
  const refreshStatus = useSyncStore((s) => s.refreshStatus);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const openFile = useDocumentStore((s) => s.openFile);
  const openModal = useModalStore((s) => s.openModal);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (syncFolderPath && gitConfigured) {
      refreshStatus();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Per-file effective status (current file focused)
  const effectiveStatus = (() => {
    if (!activeDocument) return 'no_file';
    if ((activeDocument as { isUntitled?: boolean }).isUntitled) return 'unsaved';
    if (!activeDocument.isInSyncFolder) return 'unsynced_file';
    if (activeDocument.isDirty) return 'unsaved';

    // Per-file git status: check if THIS file appears in changedFiles or conflictedFiles
    if (syncFolderPath && repoStatus && activeDocument.filePath) {
      const relPath = activeDocument.filePath.replace(syncFolderPath, '').replace(/^[/\\]/, '');
      const fileChanged = repoStatus.changedFiles?.some((f: { path: string }) => f.path === relPath);
      const fileConflicted = repoStatus.conflictedFiles?.includes(relPath);

      if (fileConflicted || syncStatus === 'conflict') return 'conflict';
      if (fileChanged) return 'local_modified';
    }

    // Fallback: global states
    if (syncStatus === 'syncing') return 'syncing';
    if (syncStatus === 'error') return 'error';
    if (!syncFolderPath || !gitConfigured) return 'not_configured';
    return 'synced';
  })();

  const config = statusConfig[effectiveStatus] ?? statusConfig.not_configured;

  const handleClick = () => {
    setMenuOpen(!menuOpen);
  };

  const handleSync = async () => {
    setMenuOpen(false);
    if (activeDocument && activeDocument.isDirty && activeDocument.isInSyncFolder) {
      openModal('unsaved-changes', { reason: 'sync' });
      return;
    }
    await syncNow();
  };

  return (
    <div style={{ position: 'relative', userSelect: 'none' }}>
      <button onClick={handleClick} style={{
        display: 'flex', alignItems: 'center', gap: 5, padding: '3px 11px',
        borderRadius: 'var(--radius-pill)', fontSize: 11, fontWeight: 500,
        color: config.color, background: config.bg,
        border: `1px solid ${effectiveStatus === 'synced' ? 'var(--accent-border)' : 'var(--border)'}`,
        cursor: 'pointer', whiteSpace: 'nowrap',
      }}>
        {effectiveStatus === 'syncing' && (
          <span style={{ display: 'inline-block', width: 10, height: 10, border: '2px solid var(--info)', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        )}
        {effectiveStatus !== 'syncing' && (
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M23 4v6h-6" /><path d="M1 20v-6h6" />
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
          </svg>
        )}
        {config.label}
      </button>

      {menuOpen && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} onClick={() => setMenuOpen(false)} />
          <div className="acrylic-panel context-menu-enter" style={{
            position: 'absolute', bottom: '100%', right: 0, marginBottom: 6, zIndex: 100,
            borderRadius: '14px', minWidth: 220, padding: 8,
            userSelect: 'none',
          }}>
            {/* Current file info */}
            {activeDocument && (
              <div style={{ padding: '6px 10px', fontSize: 11, borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>{activeDocument.fileName}</div>
                {(activeDocument as { isUntitled?: boolean }).isUntitled ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: 10, marginBottom: 4 }}>
                    此文件尚未保存到磁盘
                  </div>
                ) : activeDocument.isInSyncFolder && syncFolderPath ? (
                  <>
                    <div style={{ color: 'var(--text-muted)', fontSize: 10, marginBottom: 1 }}>
                      同步区：{activeDocument.filePath?.replace(syncFolderPath, '').replace(/^[/\\]/, '')}
                    </div>
                    <div style={{ color: 'var(--text-muted)', wordBreak: 'break-all', fontSize: 10, marginBottom: 4, opacity: 0.65 }}>
                      {activeDocument.filePath}
                    </div>
                  </>
                ) : (
                  <div style={{ color: 'var(--text-muted)', wordBreak: 'break-all', fontSize: 10, marginBottom: 4 }}>
                    路径：{activeDocument.filePath}
                  </div>
                )}
                <span style={{ fontSize: 10, color: config.color }}>● {config.label}</span>
              </div>
            )}

            {/* Actions based on file state */}
            {activeDocument && (activeDocument as { isUntitled?: boolean }).isUntitled && (
              <div style={{ padding: '6px 10px', fontSize: 11, color: 'var(--text-muted)' }}>
                请先保存文件后再加入同步
              </div>
            )}
            {activeDocument && !(activeDocument as { isUntitled?: boolean }).isUntitled && !activeDocument.isInSyncFolder && (
              <>
                <MenuBtn icon={plusIcon} onClick={() => {
                  setMenuOpen(false);
                  openModal('add-to-sync-folder', { documentId: activeDocument.id, filePath: activeDocument.filePath!, fileName: activeDocument.fileName });
                }}>
                  加入同步
                </MenuBtn>
                <MenuBtn icon={folderIcon} onClick={() => {
                  setMenuOpen(false);
                  if (activeDocument.filePath) desktopApi.system?.showInFolder?.(activeDocument.filePath);
                }}>
                  在系统中显示
                </MenuBtn>
              </>
            )}

            {activeDocument && activeDocument.isInSyncFolder && (
              <>
                <MenuBtn icon={syncIcon} onClick={handleSync} disabled={syncStatus === 'syncing' || activeDocument.isDirty}>
                  {activeDocument.isDirty ? '请先保存再同步' : (syncStatus === 'syncing' ? '同步中...' : '同步')}
                </MenuBtn>
                <MenuBtn icon={historyIcon} onClick={() => {
                  setMenuOpen(false);
                  openModal('version-history');
                }}>
                  版本历史
                </MenuBtn>
                <MenuBtn icon={folderIcon} onClick={() => {
                  setMenuOpen(false);
                  if (activeDocument.filePath) desktopApi.system?.showInFolder?.(activeDocument.filePath);
                }}>
                  在系统中显示
                </MenuBtn>
              </>
            )}

            {!activeDocument && (
              <div style={{ padding: '6px 10px', fontSize: 11, color: 'var(--text-muted)' }}>
                未打开文件
              </div>
            )}

            {/* Sync settings (always available at bottom) */}
            {(activeDocument || (!activeDocument && syncFolderPath)) && (
              <div style={{ borderTop: '1px solid var(--border)', marginTop: 4, paddingTop: 4 }}>
                <MenuBtn icon={settingsIcon} onClick={() => { setMenuOpen(false); openModal('sync-settings'); }}>
                  同步设置
                </MenuBtn>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function MenuBtn({ icon, onClick, disabled, children }: { icon: React.ReactNode; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '7px 10px',
      borderRadius: 'var(--radius-sm)', fontSize: 12,
      color: disabled ? 'var(--text-muted)' : 'var(--text-primary)',
      background: 'transparent', textAlign: 'left', cursor: disabled ? 'default' : 'pointer',
      border: 'none',
    }}
      onMouseEnter={(e) => { if (!disabled) (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)'; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
    >
      <span style={{ width: 14, display: 'flex', alignItems: 'center', opacity: disabled ? 0.4 : 0.7 }}>{icon}</span>
      {children}
    </button>
  );
}

const plusIcon = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>;
const syncIcon = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>;
const historyIcon = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>;
const folderIcon = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>;
const settingsIcon = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>;

import React from 'react';
