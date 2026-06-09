import { useState, useEffect, useCallback, useRef } from 'react';
import { useModalStore } from '../stores/modal-store';
import { desktopApi, type TrashEntry } from '../api';
import { showConfirmDialog } from './InputDialog';
import { useSyncStore } from '../stores/sync-store';
import { notifySuccess, notifyError } from '../stores/notification-store';

// ── sourceArea → badge mapping ──

const sourceAreaBadge: Record<TrashEntry['sourceArea'], { label: string; color: string; bg: string }> = {
  local:     { label: '本地',   color: 'var(--text-muted)', bg: 'var(--surface-muted)' },
  workspace: { label: '同步区', color: 'var(--accent)',     bg: 'var(--accent-soft)' },
  external:  { label: '外部',   color: 'var(--warning)',    bg: 'rgba(245, 158, 11, 0.10)' },
};

// ── Helpers ──

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return iso;
  }
}

function truncatePath(path: string, maxLen = 48): string {
  if (path.length <= maxLen) return path;
  return '…' + path.slice(-(maxLen - 1));
}

// ── Component ──

export function TrashDialog() {
  const closeModal = useModalStore((s) => s.closeModal);

  // Data state
  const [entries, setEntries] = useState<TrashEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Selection state — multi-select
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Action state
  const [restoring, setRestoring] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [emptying, setEmptying] = useState(false);

  // Cancellation guard for stale async
  const cancelRef = useRef(false);

  // ── fetchEntries: reusable for mount, refresh, retry ──
  const fetchEntries = useCallback(async () => {
    cancelRef.current = false;
    setLoading(true);
    setError(null);
    setSelectedIds(new Set());
    try {
      const list = await desktopApi.trash.list();
      if (cancelRef.current) return;
      setEntries(list);
    } catch (e) {
      if (cancelRef.current) return;
      setError((e as Error).message || '加载回收站失败');
    } finally {
      if (!cancelRef.current) setLoading(false);
    }
  }, []);

  // Load trash list on mount
  useEffect(() => {
    fetchEntries();
    return () => { cancelRef.current = true; };
  }, [fetchEntries]);

  // Auto-refresh on trash:changed (e.g. from file tree delete or other mutation)
  useEffect(() => {
    const unsub = desktopApi.on('trash:changed', () => {
      fetchEntries();
    });
    return unsub;
  }, [fetchEntries]);

  // ── Escape key closes dialog ──
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [closeModal]);

  const handleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  // ── Restore action ──
  const handleRestore = useCallback(async () => {
    if (selectedIds.size === 0 || restoring) return;

    setRestoring(true);
    const ids = [...selectedIds];
    try {
      for (const id of ids) {
        await desktopApi.trash.restore(id);
      }
      // Success: notify, remove entries, refresh file trees, clear selection
      notifySuccess(`已恢复 ${ids.length} 个文件`);
      setEntries((prev) => prev.filter((e) => !selectedIds.has(e.id)));
      useSyncStore.getState().bumpFileTreeVersion();

      // Fix binding for workspace files: re-evaluate source_exists + hashes
      const wsPath = useSyncStore.getState().workspacePath;
      if (wsPath) {
        const normWs = wsPath.replace(/\\/g, '/');
        for (const entry of entries) {
          if (entry.sourceArea === 'workspace' && ids.includes(entry.id)) {
            const normOriginal = entry.originalAbsPath.replace(/\\/g, '/');
            if (normOriginal.startsWith(normWs)) {
              const syncRelPath = normOriginal.slice(normWs.length).replace(/^\//, '');
              desktopApi.binding.refreshTrackedStatus(syncRelPath).catch(() => {});
            }
          }
        }
      }

      setSelectedIds(new Set());
    } catch (e) {
      notifyError((e as Error).message || '恢复失败');
    } finally {
      setRestoring(false);
    }
  }, [selectedIds, restoring]);

  const handleDeletePermanent = useCallback(() => {
    if (selectedIds.size === 0 || deleting) return;

    showConfirmDialog({
      title: '永久删除',
      message: `永久删除后将无法恢复，确认删除选中的 ${selectedIds.size} 个文件？`,
      confirmLabel: '永久删除',
      onConfirm: async () => {
        setDeleting(true);
        const ids = [...selectedIds];
        try {
          for (const id of ids) {
            await desktopApi.trash.deletePermanent(id);
          }
          setEntries((prev) => prev.filter((e) => !selectedIds.has(e.id)));
          setSelectedIds(new Set());
          notifySuccess('已永久删除');
        } catch (e) {
          notifyError((e as Error).message || '永久删除失败');
        } finally {
          setDeleting(false);
        }
      },
      onCancel: () => {},
    });
  }, [selectedIds, deleting]);

  const handleEmptyTrash = useCallback(() => {
    if (entries.length === 0) return;
    const count = entries.length;

    showConfirmDialog({
      title: '清空回收站',
      message: '清空回收站后所有文件将永久删除，确认清空？',
      confirmLabel: '清空',
      onConfirm: async () => {
        setEmptying(true);
        try {
          await desktopApi.trash.emptyTrash();
          setEntries([]);
          setSelectedIds(new Set());
          notifySuccess(`已清空 ${count} 个文件`);
        } catch (e) {
          notifyError((e as Error).message || '清空回收站失败');
        } finally {
          setEmptying(false);
        }
      },
      onCancel: () => {},
    });
  }, [entries]);

  // ── Loading state ──
  if (loading) {
    return (
      <DialogWrapper onClose={closeModal}>
        <DialogHeader onRefresh={fetchEntries} refreshing />
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            <div style={{
              width: 28,
              height: 28,
              border: '2px solid var(--info)',
              borderTopColor: 'transparent',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
              margin: '0 auto 12px',
            }} />
            加载中...
          </div>
        </div>
        <DialogFooter
          onClose={closeModal}
          disableActions
        />
      </DialogWrapper>
    );
  }

  // ── Error state ──
  if (error) {
    return (
      <DialogWrapper onClose={closeModal}>
        <DialogHeader onRefresh={fetchEntries} refreshing={false} />
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 40,
        }}>
          <div style={{ textAlign: 'center', maxWidth: 360 }}>
            <div style={{ fontSize: 40, marginBottom: 16, opacity: 0.4 }}>⚠️</div>
            <div style={{
              fontSize: 14,
              fontWeight: 500,
              color: 'var(--danger)',
              marginBottom: 8,
            }}>
              加载失败
            </div>
            <div style={{
              fontSize: 12,
              color: 'var(--danger)',
              lineHeight: 1.6,
              wordBreak: 'break-word',
              marginBottom: 16,
            }}>
              {error}
            </div>
            <button
              onClick={fetchEntries}
              style={{
                padding: '8px 20px',
                borderRadius: 'var(--radius-pill)',
                fontSize: 13,
                fontWeight: 600,
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
                border: '1px solid var(--accent-border)',
                cursor: 'pointer',
              }}
            >
              重试
            </button>
          </div>
        </div>
        <DialogFooter
          onClose={closeModal}
          disableActions
        />
      </DialogWrapper>
    );
  }

  // ── Empty state ──
  if (entries.length === 0) {
    return (
      <DialogWrapper onClose={closeModal}>
        <DialogHeader onRefresh={fetchEntries} refreshing={false} />
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 40,
        }}>
          <div style={{ textAlign: 'center', maxWidth: 360 }}>
            <div style={{ fontSize: 40, marginBottom: 16, opacity: 0.4 }}>🗑️</div>
            <div style={{
              fontSize: 14,
              fontWeight: 500,
              color: 'var(--text-primary)',
              marginBottom: 8,
            }}>
              回收站为空
            </div>
            <div style={{
              fontSize: 12,
              color: 'var(--text-muted)',
              lineHeight: 1.6,
            }}>
              回收站中暂无文件。
            </div>
          </div>
        </div>
        <DialogFooter
          onClose={closeModal}
          disableActions
        />
      </DialogWrapper>
    );
  }

  // ── Normal: entries present ──
  return (
    <DialogWrapper onClose={closeModal}>
      <DialogHeader onRefresh={fetchEntries} refreshing={restoring || deleting || emptying} count={entries.length} />

      {/* ── Scrollable list ── */}
      <div style={{
        flex: 1,
        overflow: 'auto',
        borderTop: '1px solid var(--border)',
        background: 'var(--surface-muted)',
      }}>
        {entries.map((entry) => {
          const isSelected = selectedIds.has(entry.id);
          const badge = sourceAreaBadge[entry.sourceArea];

          return (
            <button
              key={entry.id}
              onClick={() => handleSelect(entry.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                width: '100%',
                padding: '10px 16px',
                textAlign: 'left',
                background: isSelected
                  ? 'var(--accent-soft)'
                  : 'transparent',
                border: 'none',
                borderBottom: '1px solid var(--border)',
                cursor: 'pointer',
                transition: 'background-color var(--motion-fast) var(--motion-ease)',
              }}
            >
              {/* Selection indicator — checkbox style */}
              <div style={{
                width: 20,
                height: 20,
                borderRadius: 6,
                border: isSelected
                  ? '2px solid var(--accent)'
                  : '2px solid var(--border)',
                background: isSelected
                  ? 'var(--accent)'
                  : 'transparent',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                transition: 'all var(--motion-fast) var(--motion-ease)',
              }}>
                {isSelected && (
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path d="M2 5L4 7L8 3" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </div>

              {/* File icon + name */}
              <div style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: isSelected
                  ? 'rgba(255,255,255,0.1)'
                  : 'var(--surface)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 14,
                flexShrink: 0,
              }}>
                {entry.isDirectory ? '📁' : '📄'}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                  fontSize: 12,
                  fontWeight: isSelected ? 600 : 500,
                  color: 'var(--text-primary)',
                  marginBottom: 2,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}>
                  {entry.fileName}
                </div>
                <div style={{
                  fontSize: 10,
                  color: 'var(--text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  fontFamily: 'var(--font-mono)',
                }}>
                  {truncatePath(entry.originalAbsPath)}
                </div>
              </div>

              {/* Date + Badge */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexShrink: 0,
              }}>
                <span style={{
                  fontSize: 10,
                  color: 'var(--text-muted)',
                  fontFamily: 'var(--font-mono)',
                }}>
                  {formatDate(entry.deletedAt)}
                </span>
                <span style={{
                  fontSize: 10,
                  fontWeight: 500,
                  color: badge.color,
                  background: badge.bg,
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-pill)',
                  whiteSpace: 'nowrap',
                }}>
                  {badge.label}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Bottom action bar ── */}
      <DialogFooter
        onClose={closeModal}
        disableActions={false}
        hasSelection={selectedIds.size > 0}
        entriesCount={entries.length}
        onRestore={handleRestore}
        onDeletePermanent={handleDeletePermanent}
        onEmptyTrash={handleEmptyTrash}
        restoring={restoring}
        deleting={deleting}
        emptying={emptying}
      />
    </DialogWrapper>
  );
}

// ── Sub-components ──

function DialogWrapper({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div style={{
      width: '80vw',
      maxWidth: 800,
      height: '70vh',
      maxHeight: 650,
      background: 'var(--surface)',
      borderRadius: '20px',
      boxShadow: 'var(--shadow-soft)',
      border: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      backdropFilter: 'blur(20px)',
      animation: 'overlayIn var(--motion-fast) var(--motion-ease)',
    }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </div>
  );
}

function DialogHeader({
  count,
  onRefresh,
  refreshing,
}: {
  count?: number;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '16px 20px',
      flexShrink: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <h2 style={{
          fontSize: 15,
          fontWeight: 600,
          color: 'var(--text-primary)',
          margin: 0,
        }}>
          回收站
        </h2>
        {count !== undefined && (
          <span style={{
            fontSize: 11,
            color: 'var(--text-muted)',
          }}>
            {count} 项
          </span>
        )}
      </div>
      <button
        onClick={onRefresh}
        disabled={refreshing}
        title="刷新"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '4px 10px',
          borderRadius: 'var(--radius-pill)',
          fontSize: 11,
          fontWeight: 500,
          color: 'var(--text-secondary)',
          background: 'var(--surface-muted)',
          border: '1px solid var(--border)',
          cursor: refreshing ? 'default' : 'pointer',
          opacity: refreshing ? 0.6 : 1,
        }}
      >
        {refreshing ? (
          <span
            style={{
              display: 'inline-block',
              width: 10,
              height: 10,
              border: '2px solid var(--info)',
              borderTopColor: 'transparent',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
            }}
          />
        ) : (
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
          </svg>
        )}
        刷新
      </button>
    </div>
  );
}

function DialogFooter({
  onClose,
  disableActions,
  hasSelection,
  entriesCount,
  onRestore,
  onDeletePermanent,
  onEmptyTrash,
  restoring,
  deleting,
  emptying,
}: {
  onClose: () => void;
  disableActions?: boolean;
  hasSelection?: boolean;
  entriesCount?: number;
  onRestore?: () => void;
  onDeletePermanent?: () => void;
  onEmptyTrash?: () => void;
  restoring?: boolean;
  deleting?: boolean;
  emptying?: boolean;
}) {
  const busy = restoring || deleting || emptying;
  const isDisabled = disableActions || busy;
  const restoreDisabled = !hasSelection || isDisabled;
  const deleteDisabled = !hasSelection || isDisabled;
  const emptyDisabled = isDisabled || (entriesCount === 0);

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '10px 20px',
      borderTop: '1px solid var(--border)',
      flexShrink: 0,
    }}>
      {/* Left: destructive / restore actions */}
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          onClick={onRestore}
          disabled={restoreDisabled}
          style={actionBtnStyle({
            accent: true,
            disabled: restoreDisabled,
          })}
        >
          {restoring && (
            <span style={{
              display: 'inline-block',
              width: 12,
              height: 12,
              border: '2px solid var(--border)',
              borderTopColor: 'var(--accent)',
              borderRadius: '50%',
              animation: 'spin 0.6s linear infinite',
              marginRight: 4,
              verticalAlign: 'middle',
            }} />
          )}
          恢复
        </button>
        <button
          onClick={onDeletePermanent}
          disabled={deleteDisabled}
          style={actionBtnStyle({
            danger: true,
            disabled: deleteDisabled,
          })}
        >
          {deleting && (
            <span style={{
              display: 'inline-block',
              width: 12,
              height: 12,
              border: '1.5px solid rgba(239, 68, 68, 0.3)',
              borderTopColor: 'var(--danger)',
              borderRadius: '50%',
              animation: 'spin 0.6s linear infinite',
              marginRight: 4,
              verticalAlign: 'middle',
            }} />
          )}
          彻底删除
        </button>
        <button
          onClick={onEmptyTrash}
          disabled={emptyDisabled}
          style={actionBtnStyle({
            danger: true,
            muted: true,
            disabled: emptyDisabled,
          })}
        >
          {emptying && (
            <span style={{
              display: 'inline-block',
              width: 12,
              height: 12,
              border: '1.5px solid rgba(239, 68, 68, 0.3)',
              borderTopColor: 'var(--danger)',
              borderRadius: '50%',
              animation: 'spin 0.6s linear infinite',
              marginRight: 4,
              verticalAlign: 'middle',
            }} />
          )}
          清空回收站
        </button>
      </div>

      {/* Right: close */}
      <button
        onClick={onClose}
        disabled={busy}
        style={{
          padding: '7px 18px',
          borderRadius: 'var(--radius-pill)',
          fontSize: 12,
          fontWeight: 500,
          background: 'var(--surface-muted)',
          color: 'var(--text-secondary)',
          border: '1px solid var(--border)',
          cursor: busy ? 'default' : 'pointer',
          opacity: busy ? 0.5 : 1,
        }}
      >
        关闭
      </button>
    </div>
  );
}

// ── Style helpers ──

function actionBtnStyle({
  accent,
  danger,
  muted,
  disabled,
}: {
  accent?: boolean;
  danger?: boolean;
  muted?: boolean;
  disabled?: boolean;
}): React.CSSProperties {
  const base: React.CSSProperties = {
    padding: '6px 14px',
    borderRadius: 'var(--radius-pill)',
    fontSize: 12,
    fontWeight: 500,
    border: '1px solid var(--border)',
    cursor: disabled ? 'default' : 'pointer',
    opacity: disabled ? 0.45 : 1,
    transition: 'opacity var(--motion-fast) var(--motion-ease)',
  };

  if (accent) {
    return {
      ...base,
      background: 'var(--accent-soft)',
      color: 'var(--accent)',
      borderColor: 'var(--accent-border)',
    };
  }
  if (danger && !muted) {
    return {
      ...base,
      background: 'rgba(239, 68, 68, 0.10)',
      color: 'var(--danger)',
      borderColor: 'var(--danger-border)',
    };
  }
  if (danger && muted) {
    return {
      ...base,
      background: 'transparent',
      color: 'var(--danger)',
      borderColor: 'var(--border)',
    };
  }
  return base;
}

import React from 'react';
