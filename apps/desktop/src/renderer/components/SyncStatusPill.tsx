import { useState, useEffect } from 'react';
import { useSyncStore } from '../stores/sync-store';
import { useDocumentStore, syncWithTrackedMaterialize } from '../stores/document-store';
import { useModalStore } from '../stores/modal-store';
import { desktopApi } from '../api';

const statusConfig: Record<string, { label: string; color: string; bg: string }> = {
  not_configured:  { label: '未配置',       color: 'var(--text-muted)', bg: 'var(--surface-muted)' },
  no_remote:       { label: '仅本地仓库',   color: 'var(--text-muted)', bg: 'var(--surface-muted)' },
  unsynced_file:   { label: '未同步',       color: 'var(--text-muted)', bg: 'var(--surface-muted)' },
  synced:          { label: '已同步',       color: 'var(--accent)',     bg: 'var(--accent-soft)' },
  local_modified:  { label: '有修改',       color: 'var(--warning)',    bg: 'rgba(245, 158, 11, 0.12)' },
  ahead:           { label: '待上传',       color: 'var(--info)',       bg: 'rgba(59, 130, 246, 0.11)' },
  behind:          { label: '有远端更新',   color: 'var(--accent)',     bg: 'var(--accent-soft)' },
  diverged:        { label: '需要同步',     color: 'var(--warning)',    bg: 'rgba(245, 158, 11, 0.12)' },
  syncing:         { label: '同步中',       color: 'var(--info)',       bg: 'rgba(59, 130, 246, 0.11)' },
  refreshing:      { label: '检查中',       color: 'var(--info)',       bg: 'rgba(59, 130, 246, 0.11)' },
  conflict:        { label: '有冲突',       color: 'var(--danger)',     bg: 'rgba(239, 68, 68, 0.10)' },
  error:           { label: '同步失败',     color: 'var(--danger)',     bg: 'rgba(239, 68, 68, 0.10)' },
  missing_source:  { label: '源文件丢失',   color: 'var(--danger)',     bg: 'rgba(239, 68, 68, 0.10)' },
};

function addStatus(key: string, obj: { label: string; color: string; bg: string }) {
  (statusConfig as Record<string, { label: string; color: string; bg: string }>)[key] = obj;
}
addStatus('no_file', { label: '未打开文件', color: 'var(--text-muted)', bg: 'var(--surface-muted)' });
addStatus('unsaved',  { label: '未保存',     color: 'var(--warning)',    bg: 'rgba(245, 158, 11, 0.12)' });
addStatus('saved',    { label: '已保存',     color: 'var(--success)',    bg: 'rgba(34, 197, 94, 0.10)' });
addStatus('sync_preparing', { label: '同步区准备中', color: 'var(--info)', bg: 'rgba(59, 130, 246, 0.11)' });
addStatus('sync_error', { label: '同步区准备失败', color: 'var(--danger)', bg: 'rgba(239, 68, 68, 0.10)' });

export function SyncStatusPill() {
  const syncStatus = useSyncStore((s) => s.status);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);
  const gitConfigured = useSyncStore((s) => s.gitConfigured);
  const lastSyncResult = useSyncStore((s) => s.lastSyncResult);
  const repoStatus = useSyncStore((s) => s.repoStatus);
  const statusRefreshing = useSyncStore((s) => s.statusRefreshing);
  const syncNow = useSyncStore((s) => s.syncNow);
  const refreshStatus = useSyncStore((s) => s.refreshStatus);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const openFile = useDocumentStore((s) => s.openFile);
  const openModal = useModalStore((s) => s.openModal);
  const syncRepoReadyState = useSyncStore((s) => s.syncRepoReadyState);
  const syncRepoReadyError = useSyncStore((s) => s.syncRepoReadyError);
  const syncRepoNeedsInitialization = useSyncStore((s) => s.syncRepoNeedsInitialization);
  const setSyncRepoNeedsInitialization = useSyncStore((s) => s.setSyncRepoNeedsInitialization);
  const setSyncRepoReadyState = useSyncStore((s) => s.setSyncRepoReadyState);
  const setIsGitRepoReady = useSyncStore((s) => s.setIsGitRepoReady);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (syncFolderPath && gitConfigured) {
      refreshStatus();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Per-file effective status (current file focused)
  const effectiveStatus = (() => {
    // ── Layer 0: No document open ──
    if (!activeDocument) return 'no_file';

    // ── Layer 1: Editor dirty / untitled ──
    if ((activeDocument as { isUntitled?: boolean }).isUntitled) return 'unsaved';
    if (activeDocument.isDirty) return 'unsaved';

    // ── Layer 1.5: Transient "saved" while git status refreshes post-save ──
    // Prevents flash of stale synced/diverged state before new git status arrives
    if (statusRefreshing) return 'saved';

    // ── Layer 2: File not in sync folder ──
    if (!activeDocument.isInSyncFolder) return 'unsynced_file';

    // ── Layer 2.5: File-level content sync status (hash-based) ──
    const cs = (activeDocument as { contentSyncStatus?: string }).contentSyncStatus;
    if (cs === 'missing_source') return 'missing_source';
    if (cs === 'unsynced_file') return 'unsynced_file';
    if (cs === 'unsynced') return 'local_modified';
    if (cs === 'synced') {
      // When hash-based status says synced, still check repo-level overlay
      if (syncStatus === 'syncing') return 'syncing';
      if (syncStatus === 'refreshing') return 'refreshing';
      if (syncStatus === 'conflict') return 'conflict';
      if (syncStatus === 'error') return 'error';
      return 'synced';
    }
    // cs is undefined or unsynced_file — fall through to lower layers

    // ── Layer 3: Config issues (global) ──
    if (!syncFolderPath || !gitConfigured) return 'not_configured';

    // ── Layer 4: Per-file git status check ──
    if (syncFolderPath && repoStatus && activeDocument.filePath) {
      // Normalize path separators for comparison
      const normSync = syncFolderPath.replace(/\\/g, '/');
      const normFile = activeDocument.filePath.replace(/\\/g, '/');
      let relPath = normFile;
      if (normFile.toLowerCase().startsWith(normSync.toLowerCase())) {
        relPath = normFile.slice(normSync.length).replace(/^\//, '');
      }

      const fileConflicted = repoStatus.conflictedFiles?.some(
        (f: string) => f.replace(/\\/g, '/') === relPath,
      );
      const fileChanged = repoStatus.changedFiles?.some(
        (f: { path: string }) => f.path.replace(/\\/g, '/') === relPath,
      );

      if (fileConflicted) return 'conflict';
      if (fileChanged) return 'local_modified';

      // Repo-level status (ahead/behind from git — applies to all synced files)
      if (repoStatus.conflictedFiles?.length > 0) return 'conflict';
      if (repoStatus.ahead > 0 && repoStatus.behind > 0) return 'diverged';
      if (repoStatus.ahead > 0) return 'ahead';
      if (repoStatus.behind > 0) return 'behind';
      if (!repoStatus.hasUpstream) return 'no_remote';
    }

    // ── Layer 5: Global sync status from store (repo-level, non-per-file) ──
    if (syncStatus === 'syncing') return 'syncing';
    if (syncStatus === 'refreshing') return 'refreshing';
    if (syncStatus === 'conflict') return 'conflict';
    if (syncStatus === 'error') return 'error';
    if (syncStatus === 'diverged') return 'diverged';
    if (syncStatus === 'ahead') return 'ahead';
    if (syncStatus === 'behind') return 'behind';
    if (syncStatus === 'no_remote') return 'no_remote';
    // NOTE: 'local_modified' is intentionally NOT in Layer 5.
    // It's a per-file concept — checked above via fileChanged.
    // If the file isn't in changedFiles, it's NOT locally modified
    // even if another file in the repo has changes.

    // ── Layer 6: Fallback — truly synced ──
    return 'synced';
  })();

  const config = statusConfig[effectiveStatus] ?? statusConfig.not_configured;

  const handleClick = () => {
    setMenuOpen(!menuOpen);
  };

  const handleSync = async () => {
    setMenuOpen(false);
    if (syncRepoReadyState !== 'ready') {
      // 同步区正在准备中，禁用同步操作
      return;
    }
    if (activeDocument && activeDocument.isDirty && activeDocument.isInSyncFolder) {
      openModal('unsaved-changes', { reason: 'sync' });
      return;
    }
    const trackedRelPath = (activeDocument as { syncRelPath?: string | null } | null)?.syncRelPath;
    await syncWithTrackedMaterialize(trackedRelPath);
  };

  const handleInitializeSync = async () => {
    setSyncRepoNeedsInitialization(false);
    try {
      const config = await desktopApi.settings.get();
      if (!config?.sync?.remoteUrl || !config?.sync?.repoPath) {
        setSyncRepoReadyState('error', '缺少远程仓库配置');
        return;
      }
      const gitConfig = {
        remoteUrl: config.sync.remoteUrl,
        username: config.sync.username || 'Doc User',
        email: config.sync.email || 'doc@local',
        token: config.sync.token,
        deviceName: config.sync.deviceName || 'Desktop',
        defaultBranch: config.sync.defaultBranch || 'main',
      };
      const result = await desktopApi.git.ensureSyncRepo(config.sync.repoPath, gitConfig);
      if (result.status === 'cloned' || result.status === 'ready') {
        setIsGitRepoReady(true);
        setSyncRepoReadyState('ready');
        refreshStatus();
      } else {
        setSyncRepoReadyState('error', result.message || '初始化失败');
      }
    } catch (e) {
      setSyncRepoReadyState('error', (e as Error).message || '初始化失败');
    }
  };

  return (
    <div style={{ position: 'relative', userSelect: 'none', display: 'flex', alignItems: 'center', gap: 4 }}>
      {syncRepoReadyState === 'preparing' && (
        <button style={{
          display: 'flex', alignItems: 'center', gap: 5, padding: '3px 11px',
          borderRadius: 'var(--radius-pill)', fontSize: 11, fontWeight: 500,
          color: 'var(--info)', background: 'rgba(59, 130, 246, 0.11)',
          border: '1px solid var(--border)', cursor: 'default', whiteSpace: 'nowrap',
        }}>
          <span style={{ display: 'inline-block', width: 10, height: 10, border: '2px solid var(--info)', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
          同步区准备中
        </button>
      )}
      {syncRepoReadyState === 'error' && (
        <button title={syncRepoReadyError} style={{
          display: 'flex', alignItems: 'center', gap: 5, padding: '3px 11px',
          borderRadius: 'var(--radius-pill)', fontSize: 11, fontWeight: 500,
          color: 'var(--danger)', background: 'rgba(239, 68, 68, 0.10)',
          border: '1px solid var(--border)', cursor: 'default', whiteSpace: 'nowrap',
        }}>
          同步区准备失败
        </button>
      )}
      {syncRepoNeedsInitialization && (
        <button onClick={handleInitializeSync} style={{
          display: 'flex', alignItems: 'center', gap: 5, padding: '3px 11px',
          borderRadius: 'var(--radius-pill)', fontSize: 11, fontWeight: 500,
          color: 'var(--accent)', background: 'var(--accent-soft)',
          border: '1px solid var(--accent-border)', cursor: 'pointer', whiteSpace: 'nowrap',
        }}>
          初始化同步区
        </button>
      )}
      <button onClick={handleClick} style={{
        display: 'flex', alignItems: 'center', gap: 5, padding: '3px 11px',
        borderRadius: 'var(--radius-pill)', fontSize: 11, fontWeight: 500,
        color: config.color, background: config.bg,
        border: `1px solid ${(effectiveStatus === 'synced' || effectiveStatus === 'saved' || effectiveStatus === 'behind') ? 'var(--accent-border)' : 'var(--border)'}`,
        cursor: 'pointer', whiteSpace: 'nowrap',
        opacity: syncRepoReadyState === 'preparing' ? 0.5 : undefined,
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
                <MenuBtn icon={syncIcon} onClick={handleSync} disabled={syncStatus === 'syncing' || activeDocument.isDirty || syncRepoReadyState !== 'ready'}>
                  {activeDocument.isDirty ? '请先保存再同步' : (syncStatus === 'syncing' ? '同步中...' : '同步')}
                </MenuBtn>
                <MenuBtn icon={historyIcon} onClick={() => {
                  setMenuOpen(false);
                  openModal('version-history');
                }}>
                  版本历史
                </MenuBtn>
                {(activeDocument as { syncRelPath?: string }).syncRelPath && (
                  <MenuBtn icon={infoIcon} onClick={() => {
                    setMenuOpen(false);
                    openModal('file-binding');
                  }}>
                    绑定信息
                  </MenuBtn>
                )}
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
const infoIcon = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>;
const folderIcon = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>;
const settingsIcon = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>;

import React from 'react';
