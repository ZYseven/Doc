import { useState, useEffect } from 'react';
import { useSyncStore } from '../stores/sync-store';
import { useDocumentStore } from '../stores/document-store';
import { useModalStore } from '../stores/modal-store';

const statusConfig: Record<string, { label: string; color: string; bg: string }> = {
  not_configured: { label: '未配置', color: 'var(--text-muted)', bg: 'var(--surface-muted)' },
  unsynced_file: { label: '未同步', color: 'var(--text-muted)', bg: 'var(--surface-muted)' },
  synced: { label: '已同步', color: 'var(--accent)', bg: 'var(--accent-soft)' },
  local_modified: { label: '有修改', color: 'var(--warning)', bg: 'rgba(245, 158, 11, 0.12)' },
  syncing: { label: '同步中', color: 'var(--info)', bg: 'rgba(59, 130, 246, 0.11)' },
  conflict: { label: '有冲突', color: 'var(--danger)', bg: 'rgba(239, 68, 68, 0.10)' },
  error: { label: '同步失败', color: 'var(--danger)', bg: 'rgba(239, 68, 68, 0.10)' },
};

export function SyncStatusPill() {
  const syncStatus = useSyncStore((s) => s.status);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);
  const gitConfigured = useSyncStore((s) => s.gitConfigured);
  const lastSyncResult = useSyncStore((s) => s.lastSyncResult);
  const syncNow = useSyncStore((s) => s.syncNow);
  const refreshStatus = useSyncStore((s) => s.refreshStatus);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const openModal = useModalStore((s) => s.openModal);
  const [menuOpen, setMenuOpen] = useState(false);

  // Refresh sync status on mount if sync is configured
  useEffect(() => {
    if (syncFolderPath && gitConfigured) {
      refreshStatus();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const effectiveStatus = (() => {
    if (!syncFolderPath) return 'not_configured';
    if (!activeDocument) return syncStatus;
    if (!activeDocument.isInSyncFolder) return 'unsynced_file';
    return syncStatus;
  })();

  const config = statusConfig[effectiveStatus] ?? statusConfig.not_configured;

  const handleClick = () => {
    if (effectiveStatus === 'not_configured') {
      openModal('sync-settings');
    } else {
      setMenuOpen(!menuOpen);
    }
  };

  const handleSync = async () => {
    setMenuOpen(false);

    // Dirty check: if active document in sync folder has unsaved changes, show dialog first
    if (activeDocument && activeDocument.isDirty && activeDocument.isInSyncFolder) {
      openModal('unsaved-changes', { reason: 'sync' });
      return;
    }

    // If no active document but sync folder is configured, sync the whole repo
    await syncNow();
  };

  const handleConfigure = () => {
    setMenuOpen(false);
    openModal('sync-settings');
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={handleClick}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          padding: '3px 11px',
          borderRadius: 'var(--radius-pill)',
          fontSize: 11,
          fontWeight: 500,
          color: config.color,
          background: config.bg,
          border: `1px solid ${effectiveStatus === 'synced' ? 'var(--accent-border)' : 'var(--border)'}`,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
        title="点击查看同步状态"
      >
        {effectiveStatus === 'syncing' && (
          <span style={{
            display: 'inline-block',
            width: 10,
            height: 10,
            border: '2px solid var(--info)',
            borderTopColor: 'transparent',
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite',
          }} />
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
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 99,
            }}
            onClick={() => setMenuOpen(false)}
          />
          <div style={{
            position: 'absolute',
            bottom: '100%',
            right: 0,
            marginBottom: 6,
            zIndex: 100,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: '14px',
            boxShadow: 'var(--shadow-soft)',
            minWidth: 200,
            padding: 8,
          }}>
            {syncFolderPath && (
              <div style={{
                padding: '6px 10px',
                fontSize: 11,
                color: 'var(--text-muted)',
                borderBottom: '1px solid var(--border)',
                marginBottom: 4,
                wordBreak: 'break-all',
              }}>
                {syncFolderPath}
              </div>
            )}
            {lastSyncResult?.commitHash && (
              <div style={{
                padding: '4px 10px',
                fontSize: 10,
                color: 'var(--text-muted)',
                fontFamily: 'var(--font-mono)',
              }}>
                HEAD: {lastSyncResult.commitHash.slice(0, 7)}
              </div>
            )}
            <button
              onClick={handleSync}
              disabled={effectiveStatus === 'syncing'}
              style={menuItemStyle}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M23 4v6h-6" /><path d="M1 20v-6h6" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
              立即同步
            </button>
            <button onClick={handleConfigure} style={menuItemStyle}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              同步设置
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const menuItemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  width: '100%',
  padding: '7px 10px',
  borderRadius: 'var(--radius-sm)',
  fontSize: 12,
  color: 'var(--text-primary)',
  background: 'transparent',
  textAlign: 'left',
  cursor: 'pointer',
};

import React from 'react';
