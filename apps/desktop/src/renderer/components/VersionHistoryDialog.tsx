import { useState, useEffect } from 'react';
import { useModalStore } from '../stores/modal-store';
import { useDocumentStore } from '../stores/document-store';
import { useSyncStore } from '../stores/sync-store';
import { desktopApi, type FileVersion } from '../api';

export function VersionHistoryDialog() {
  const closeModal = useModalStore((s) => s.closeModal);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);

  const [versions, setVersions] = useState<FileVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<FileVersion | null>(null);
  const [viewContent, setViewContent] = useState<string | null>(null);
  const [viewingContent, setViewingContent] = useState(false);

  useEffect(() => {
    if (!activeDocument || !syncFolderPath || !activeDocument.filePath) return;

    const load = async () => {
      setLoading(true);
      try {
        const relativePath = activeDocument.filePath!.replace(syncFolderPath, '').replace(/^[/\\]/, '');
        const history = await desktopApi.git.fileHistory(syncFolderPath, relativePath);
        setVersions(history);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [activeDocument?.id, syncFolderPath]);

  const handleViewVersion = async (v: FileVersion) => {
    if (!syncFolderPath || !activeDocument || !activeDocument.filePath) return;
    setViewingContent(true);
    try {
      const relativePath = activeDocument.filePath!.replace(syncFolderPath, '').replace(/^[/\\]/, '');
      const content = await desktopApi.git.readAtCommit(syncFolderPath, relativePath, v.commitHash);
      setViewContent(content);
      setSelectedVersion(v);
    } catch {
      setViewContent('无法读取该版本内容');
    } finally {
      setViewingContent(false);
    }
  };

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString('zh-CN', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div style={{
      background: 'var(--surface)',
      borderRadius: '20px',
      boxShadow: 'var(--shadow-soft)',
      border: '1px solid var(--border)',
      padding: 28,
      minWidth: 540,
      maxWidth: 700,
      maxHeight: '80vh',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    }}>
      <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 4, color: 'var(--text-primary)', flexShrink: 0 }}>
        版本历史
      </h2>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16, flexShrink: 0 }}>
        {activeDocument?.fileName || '当前文档'}
      </p>

      {loading && (
        <div style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)', fontSize: 13 }}>
          加载中...
        </div>
      )}

      {error && (
        <div style={{ padding: 12, color: 'var(--danger)', fontSize: 12, background: '#FEE2E2', borderRadius: 'var(--radius-sm)', marginBottom: 12 }}>
          {error}
        </div>
      )}

      {!loading && !error && versions.length === 0 && (
        <div style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)', fontSize: 13 }}>
          暂无提交记录
        </div>
      )}

      {versions.length > 0 && (
        <div style={{ flex: 1, overflow: 'auto', borderTop: '1px solid var(--border)' }}>
          {versions.map((v, i) => (
            <button
              key={v.commitHash}
              onClick={() => handleViewVersion(v)}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 12,
                width: '100%',
                padding: '10px 12px',
                textAlign: 'left',
                background: selectedVersion?.commitHash === v.commitHash ? 'var(--accent-soft)' : 'transparent',
                border: 'none',
                borderBottom: i < versions.length - 1 ? '1px solid var(--border)' : 'none',
                cursor: 'pointer',
              }}
            >
              <div style={{
                width: 32, height: 32, borderRadius: '50%',
                background: 'var(--accent-softer)',
                color: 'var(--accent)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 600, flexShrink: 0,
              }}>
                {i === 0 ? 'HEAD' : versions.length - i}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', marginBottom: 2 }}>
                  {v.message}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {v.authorName} · {formatDate(v.createdAt)}
                </div>
              </div>
              <code style={{
                fontSize: 10,
                color: 'var(--text-muted)',
                background: 'var(--surface-muted)',
                padding: '2px 6px',
                borderRadius: 4,
                fontFamily: 'var(--font-mono)',
                flexShrink: 0,
              }}>
                {v.shortHash}
              </code>
            </button>
          ))}
        </div>
      )}

      {/* Preview panel for selected version */}
      {selectedVersion && (
        <div style={{
          marginTop: 12,
          borderTop: '1px solid var(--border)',
          paddingTop: 12,
          flexShrink: 0,
        }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
            版本 {selectedVersion.shortHash} — {selectedVersion.message}
          </div>
          {viewingContent ? (
            <div style={{ textAlign: 'center', padding: 12, color: 'var(--text-muted)', fontSize: 12 }}>
              加载中...
            </div>
          ) : (
            <pre style={{
              maxHeight: 180,
              overflow: 'auto',
              padding: 14,
              background: 'var(--page-bg)',
              borderRadius: '12px',
              border: '1px solid var(--border)',
              fontSize: 12,
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-primary)',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              margin: 0,
            }}>
              {viewContent || ''}
            </pre>
          )}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16, flexShrink: 0 }}>
        <button onClick={closeModal} style={{
          padding: '8px 20px',
          borderRadius: 'var(--radius-pill)',
          fontSize: 13,
          background: 'var(--surface-muted)',
          color: 'var(--text-secondary)',
          border: '1px solid var(--border)',
        }}>
          关闭
        </button>
      </div>
    </div>
  );
}

import React from 'react';
