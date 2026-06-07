import { useState } from 'react';
import { useModalStore } from '../stores/modal-store';
import { useDocumentStore } from '../stores/document-store';
import { useSyncStore } from '../stores/sync-store';
import { desktopApi } from '../api';
import { computeSyncRelPath } from '../lib/fileSyncStatus';

interface AddToSyncPayload {
  documentId?: string;
  filePath?: string;
  fileName?: string;
}

export function AddToSyncFolderDialog() {
  const closeModal = useModalStore((s) => s.closeModal);
  const modalPayload = useModalStore((s) => s.modalPayload);
  const openFile = useDocumentStore((s) => s.openFile);
  const closeFile = useDocumentStore((s) => s.closeFile);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);
  const refreshStatus = useSyncStore((s) => s.refreshStatus);
  const bumpFileTreeVersion = useSyncStore((s) => s.bumpFileTreeVersion);
  const openModal = useModalStore((s) => s.openModal);

  const payload = (modalPayload || {}) as AddToSyncPayload;
  const sourceFilePath = payload.filePath || activeDocument?.filePath || '';
  const sourceFileName = payload.fileName || activeDocument?.fileName || '';

  const [targetDir, setTargetDir] = useState('');
  const [targetFileName, setTargetFileName] = useState(sourceFileName);
  const [copying, setCopying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCopy = async () => {
    if (!syncFolderPath) return;
    if (!targetFileName.trim()) {
      setError('请输入目标文件名');
      return;
    }

    setCopying(true);
    setError(null);

    try {
      // Step 1: Copy the file into sync-repo as baseline
      const copiedPath = await desktopApi.file.copyToSyncFolder({
        sourcePath: sourceFilePath,
        syncFolderPath,
        targetRelativeDir: targetDir.trim() || undefined,
        targetFileName: targetFileName.trim(),
      });

      // Step 2: Compute syncRelPath from the copied path
      const syncRelPath = computeSyncRelPath(copiedPath, syncFolderPath);

      // Step 3: Bind the original file as external source
      await desktopApi.binding.bindExternalSource(syncRelPath, sourceFilePath);

      // Step 4: Close the old unsynced tab
      if (activeDocument && activeDocument.id === sourceFilePath) {
        await closeFile(activeDocument.id, true);
      }

      // Step 5: Open via tracked document flow (will resolve to original external file)
      const docStore = useDocumentStore.getState();
      if (docStore.openTrackedSyncDocument) {
        await docStore.openTrackedSyncDocument(syncRelPath);
      }

      // Refresh file tree and status
      bumpFileTreeVersion();
      refreshStatus();

      closeModal();
    } catch (e: unknown) {
      const msg = (e as Error).message || '复制失败';
      if (msg.includes('FILE_ALREADY_EXISTS')) {
        setError('目标文件已存在，请修改文件名或目标目录');
      } else if (msg.includes('FILE_NOT_FOUND')) {
        setError('原文件不存在，可能已被移动或删除');
      } else {
        setError(msg);
      }
    } finally {
      setCopying(false);
    }
  };

  const handleConfigureSync = () => {
    closeModal();
    openModal('sync-settings');
  };

  const noSyncFolder = !syncFolderPath;

  return (
    <div style={{
      background: 'var(--surface)',
      borderRadius: '20px',
      boxShadow: 'var(--shadow-soft)',
      border: '1px solid var(--border)',
      padding: 28,
      minWidth: 420,
      maxWidth: 500,
    }}>
      <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 6, color: 'var(--text-primary)' }}>
        加入同步
      </h2>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 24, lineHeight: 1.6 }}>
        Doc. 会将当前文件复制到同步文件夹，原文件不会被移动或删除。
      </p>

      {error && (
        <div style={{
          padding: '8px 12px',
          marginBottom: 14,
          borderRadius: 'var(--radius-sm)',
          background: '#FEE2E2',
          color: 'var(--danger)',
          fontSize: 12,
        }}>
          {error}
        </div>
      )}

      {noSyncFolder ? (
        <div style={{ marginBottom: 24 }}>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
            尚未配置同步文件夹。请先配置同步文件夹后再加入同步。
          </p>
          <button onClick={handleConfigureSync} style={{
            padding: '8px 20px',
            borderRadius: 'var(--radius-pill)',
            fontSize: 13,
            fontWeight: 600,
            background: 'var(--accent-soft)',
            color: 'var(--accent)',
            border: '1px solid var(--accent-border)',
          }}>
            打开同步设置
          </button>
        </div>
      ) : (
        <>
          {/* Source file info */}
          <div style={{
            padding: '10px 12px',
            borderRadius: '10px',
            background: 'var(--surface-muted)',
            marginBottom: 18,
            fontSize: 12,
            color: 'var(--text-secondary)',
          }}>
            <div style={{ fontWeight: 500, color: 'var(--text-primary)', marginBottom: 4 }}>
              {sourceFileName}
            </div>
            <div style={{ wordBreak: 'break-all', opacity: 0.7 }}>
              {sourceFilePath}
            </div>
          </div>

          {/* Target directory */}
          <Field label="目标目录（可选）">
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={targetDir}
                onChange={(e) => setTargetDir(e.target.value)}
                placeholder="留空 = 同步文件夹根目录"
                style={inputStyle}
                disabled={copying}
              />
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>
              同步文件夹：{syncFolderPath}
            </div>
          </Field>

          {/* Target filename */}
          <Field label="目标文件名">
            <input
              value={targetFileName}
              onChange={(e) => setTargetFileName(e.target.value)}
              placeholder="输入文件名..."
              style={inputStyle}
              disabled={copying}
            />
          </Field>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
            <button onClick={closeModal} disabled={copying} style={{
              padding: '8px 16px',
              borderRadius: 'var(--radius-pill)',
              fontSize: 13,
              background: 'var(--surface-muted)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border)',
            }}>
              取消
            </button>
            <button
              onClick={handleCopy}
              disabled={copying || !targetFileName.trim()}
              style={{
                padding: '8px 20px',
                borderRadius: 'var(--radius-pill)',
                fontSize: 13,
                fontWeight: 600,
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
                border: '1px solid var(--accent-border)',
                opacity: (copying || !targetFileName.trim()) ? 0.6 : 1,
              }}
            >
              {copying ? '复制中...' : '复制并加入同步'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 6 }}>
        {label}
      </label>
      {children}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 12px',
  borderRadius: '10px',
  border: '1px solid var(--border)',
  background: 'var(--page-bg)',
  color: 'var(--text-primary)',
  fontSize: 13,
  outline: 'none',
};

import React from 'react';