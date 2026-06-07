import { useState, useEffect, useCallback } from 'react';
import { useModalStore } from '../stores/modal-store';
import { useDocumentStore } from '../stores/document-store';
import { useSyncStore } from '../stores/sync-store';
import { desktopApi, type FileVersion } from '../api';
import { DiffViewer } from './DiffViewer';

export function VersionHistoryDialog() {
  const closeModal = useModalStore((s) => s.closeModal);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);

  // Compute relative path from activeDocument: use syncRelPath for tracked docs
  const syncRelPath = (activeDocument as { syncRelPath?: string | null } | null)?.syncRelPath;
  const relativePath = syncRelPath || computeRelativePath(activeDocument?.filePath, syncFolderPath);
  // Accept as in-sync if it's a tracked document OR file is in sync folder
  const isInSync = !!syncRelPath || (activeDocument?.isInSyncFolder ?? false);
  const isDirty = activeDocument?.isDirty ?? false;
  const currentContent = activeDocument?.content ?? '';

  // Version list state
  const [versions, setVersions] = useState<FileVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Selected version state
  const [selectedVersion, setSelectedVersion] = useState<FileVersion | null>(null);
  const [historicalContent, setHistoricalContent] = useState<string | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);

  // Load version list on open (or when document/sync folder changes)
  useEffect(() => {
    // Reset state when document changes
    setVersions([]);
    setSelectedVersion(null);
    setHistoricalContent(null);
    setError(null);

    if (!activeDocument || !syncFolderPath || !activeDocument.filePath || !isInSync) {
      setLoadingVersions(false);
      return;
    }

    let cancelled = false;
    const load = async () => {
      setLoadingVersions(true);
      try {
        const history = await desktopApi.git.fileHistory(syncFolderPath, relativePath);
        if (cancelled) return;
        setVersions(history);
        // Auto-select first version
        if (history.length > 0) {
          setSelectedVersion(history[0]);
        }
      } catch (e) {
        if (cancelled) return;
        setError((e as Error).message || '加载版本历史失败');
      } finally {
        if (!cancelled) setLoadingVersions(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [activeDocument?.id, syncFolderPath, isInSync]);

  // Load historical content when selected version changes
  useEffect(() => {
    if (!selectedVersion || !syncFolderPath || !activeDocument?.filePath) return;

    let cancelled = false;
    const load = async () => {
      setLoadingContent(true);
      try {
        // Use the filePath from the version entry (commit-time path from --name-status)
        // This correctly handles renamed files where the old path differs from current
        const readPath = selectedVersion.filePath || relativePath;
        const content = await desktopApi.git.readAtCommit(
          syncFolderPath,
          readPath,
          selectedVersion.commitHash,
        );
        if (!cancelled) setHistoricalContent(content);
      } catch {
        if (!cancelled) setHistoricalContent(null);
      } finally {
        if (!cancelled) setLoadingContent(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [selectedVersion?.commitHash]);

  const handleSelectVersion = useCallback((v: FileVersion) => {
    setSelectedVersion(v);
  }, []);

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  // ── Non-sync file state ──
  if (!isInSync) {
    return (
      <DialogWrapper onClose={closeModal}>
        <DialogHeader title="版本历史" fileName={activeDocument?.fileName} />
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 40,
        }}>
          <div style={{ textAlign: 'center', maxWidth: 360 }}>
            <div style={{
              fontSize: 40,
              marginBottom: 16,
              opacity: 0.4,
            }}>
              📄
            </div>
            <div style={{
              fontSize: 14,
              fontWeight: 500,
              color: 'var(--text-primary)',
              marginBottom: 8,
            }}>
              当前文件未加入同步
            </div>
            <div style={{
              fontSize: 12,
              color: 'var(--text-muted)',
              lineHeight: 1.6,
            }}>
              当前文件未加入同步区，暂无版本历史。
              加入同步后，Doc. 会通过同步记录版本。
            </div>
          </div>
        </div>
        <DialogFooter onClose={closeModal} />
      </DialogWrapper>
    );
  }

  // ── Loading state ──
  if (loadingVersions) {
    return (
      <DialogWrapper onClose={closeModal}>
        <DialogHeader title="版本历史" fileName={activeDocument?.fileName} />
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
              border: '2px solid var(--border)',
              borderTopColor: 'var(--accent)',
              borderRadius: '50%',
              animation: 'spin 0.6s linear infinite',
              margin: '0 auto 12px',
            }} />
            加载版本历史...
          </div>
        </div>
        <DialogFooter onClose={closeModal} />
      </DialogWrapper>
    );
  }

  // ── Error state ──
  if (error) {
    return (
      <DialogWrapper onClose={closeModal}>
        <DialogHeader title="版本历史" fileName={activeDocument?.fileName} />
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 40,
        }}>
          <div style={{ textAlign: 'center', maxWidth: 360 }}>
            <div style={{
              fontSize: 40,
              marginBottom: 16,
              opacity: 0.4,
            }}>
              ⚠️
            </div>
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
              color: 'var(--text-muted)',
              lineHeight: 1.6,
              wordBreak: 'break-word',
            }}>
              {error}
            </div>
          </div>
        </div>
        <DialogFooter onClose={closeModal} />
      </DialogWrapper>
    );
  }

  // ── Empty state (sync folder, no commits for this file) ──
  if (versions.length === 0) {
    return (
      <DialogWrapper onClose={closeModal}>
        <DialogHeader title="版本历史" fileName={activeDocument?.fileName} />
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 40,
        }}>
          <div style={{ textAlign: 'center', maxWidth: 360 }}>
            <div style={{
              fontSize: 40,
              marginBottom: 16,
              opacity: 0.4,
            }}>
              🕐
            </div>
            <div style={{
              fontSize: 14,
              fontWeight: 500,
              color: 'var(--text-primary)',
              marginBottom: 8,
            }}>
              暂无版本历史
            </div>
            <div style={{
              fontSize: 12,
              color: 'var(--text-muted)',
              lineHeight: 1.6,
            }}>
              该文件在同步区中暂无提交记录。同步后将显示该文件的历史版本。
            </div>
          </div>
        </div>
        <DialogFooter onClose={closeModal} />
      </DialogWrapper>
    );
  }

  // ── Normal: has versions, show list + diff ──
  return (
    <DialogWrapper onClose={closeModal}>
      <DialogHeader
        title="版本历史"
        fileName={activeDocument?.fileName}
        extra={isDirty ? (
          <span style={{
            fontSize: 10,
            color: 'var(--warning)',
            background: 'rgba(245, 158, 11, 0.1)',
            padding: '2px 8px',
            borderRadius: 'var(--radius-pill)',
            fontWeight: 500,
            marginLeft: 8,
          }}>
            当前版本包含未保存修改
          </span>
        ) : null}
      />

      <div style={{
        flex: 1,
        display: 'flex',
        overflow: 'hidden',
        borderTop: '1px solid var(--border)',
      }}>
        {/* ── Left: Version List ── */}
        <div style={{
          width: 260,
          minWidth: 260,
          overflow: 'auto',
          borderRight: '1px solid var(--border)',
          background: 'var(--surface-muted)',
        }}>
          {versions.map((v, i) => (
            <button
              key={v.commitHash}
              onClick={() => handleSelectVersion(v)}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                width: '100%',
                padding: '10px 12px',
                textAlign: 'left',
                background: selectedVersion?.commitHash === v.commitHash
                  ? 'var(--accent-soft)'
                  : 'transparent',
                border: 'none',
                borderBottom: '1px solid var(--border)',
                cursor: 'pointer',
                transition: 'background-color var(--motion-fast) var(--motion-ease)',
              }}
            >
              <div style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: selectedVersion?.commitHash === v.commitHash
                  ? 'var(--accent)'
                  : 'var(--surface-hover)',
                color: selectedVersion?.commitHash === v.commitHash
                  ? '#fff'
                  : 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 10,
                fontWeight: 600,
                flexShrink: 0,
              }}>
                {i === 0 ? '最新' : versions.length - i}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                  fontSize: 12,
                  fontWeight: selectedVersion?.commitHash === v.commitHash ? 600 : 400,
                  color: 'var(--text-primary)',
                  marginBottom: 2,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}>
                  {v.message || '(无提交信息)'}
                </div>
                <div style={{
                  fontSize: 10,
                  color: 'var(--text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}>
                  {v.authorName} · {formatDate(v.createdAt)}
                </div>
              </div>
              <code style={{
                fontSize: 9,
                color: 'var(--text-muted)',
                background: 'var(--surface)',
                padding: '1px 5px',
                borderRadius: 3,
                fontFamily: 'var(--font-mono)',
                flexShrink: 0,
                marginTop: 2,
              }}>
                {v.shortHash}
              </code>
            </button>
          ))}
        </div>

        {/* ── Right: Diff View ── */}
        <div style={{
          flex: 1,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}>
          {loadingContent && (
            <div style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              fontSize: 12,
            }}>
              加载版本内容...
            </div>
          )}

          {!loadingContent && historicalContent === null && selectedVersion && (
            <div style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 24,
            }}>
              <div style={{
                textAlign: 'center',
                color: 'var(--text-muted)',
                fontSize: 12,
              }}>
                无法读取该版本的内容。
                <br />
                该文件可能在此版本中不存在或已被删除。
              </div>
            </div>
          )}

          {!loadingContent && historicalContent !== null && (
            <DiffViewer
              oldContent={historicalContent}
              newContent={currentContent}
              oldLabel={`${selectedVersion?.shortHash || '历史'} — ${selectedVersion?.message || ''}`}
              newLabel={isDirty ? '当前版本（含未保存修改）' : '当前版本'}
            />
          )}
        </div>
      </div>

      <DialogFooter onClose={closeModal} />
    </DialogWrapper>
  );
}

// ── Helpers ──

function computeRelativePath(
  filePath: string | null | undefined,
  syncFolderPath: string | null | undefined,
): string {
  if (!filePath || !syncFolderPath) return '';
  // Normalize to forward slashes for comparison
  const normalizedFile = filePath.replace(/\\/g, '/');
  const normalizedSync = syncFolderPath.replace(/\\/g, '/');
  if (normalizedFile.startsWith(normalizedSync)) {
    let rel = normalizedFile.slice(normalizedSync.length);
    // Remove leading slash
    if (rel.startsWith('/')) rel = rel.slice(1);
    return rel;
  }
  return '';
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
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        width: '80vw',
        maxWidth: 1100,
        height: '75vh',
        maxHeight: 800,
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
    >
      {children}
    </div>
  );
}

function DialogHeader({
  title,
  fileName,
  extra,
}: {
  title: string;
  fileName?: string;
  extra?: React.ReactNode;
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
          {title}
        </h2>
        {fileName && (
          <span style={{
            fontSize: 11,
            color: 'var(--text-muted)',
          }}>
            {fileName}
          </span>
        )}
        {extra}
      </div>
    </div>
  );
}

function DialogFooter({ onClose }: { onClose: () => void }) {
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'flex-end',
      padding: '10px 20px',
      borderTop: '1px solid var(--border)',
      flexShrink: 0,
    }}>
      <button
        onClick={onClose}
        style={{
          padding: '7px 18px',
          borderRadius: 'var(--radius-pill)',
          fontSize: 12,
          fontWeight: 500,
          background: 'var(--surface-muted)',
          color: 'var(--text-secondary)',
          border: '1px solid var(--border)',
          cursor: 'pointer',
        }}
      >
        关闭
      </button>
    </div>
  );
}
