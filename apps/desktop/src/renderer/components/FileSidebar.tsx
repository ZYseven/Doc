import { useDocumentStore } from '../stores/document-store';
import { useEditorStore } from '../stores/editor-store';
import { useSyncStore } from '../stores/sync-store';
import { useModalStore } from '../stores/modal-store';
import { desktopApi } from '../api';
import { useState, useEffect } from 'react';
import type { FileTreeNode } from '../api';

export function FileSidebar() {
  const openDocuments = useDocumentStore((s) => s.openDocuments);
  const activeDocumentId = useDocumentStore((s) => s.activeDocumentId);
  const setActiveDocument = useDocumentStore((s) => s.setActiveDocument);
  const openFile = useDocumentStore((s) => s.openFile);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);
  const openModal = useModalStore((s) => s.openModal);

  const [tree, setTree] = useState<FileTreeNode[]>([]);

  const activeDoc = openDocuments.find((d) => d.id === activeDocumentId);
  const unsyncedFiles = openDocuments.filter((d) => !d.isInSyncFolder);

  useEffect(() => {
    if (syncFolderPath) {
      desktopApi.file.listTree(syncFolderPath).then(setTree).catch(() => setTree([]));
    }
  }, [syncFolderPath]);

  const handleOpenFile = async () => {
    try {
      const filePath = await desktopApi.dialog.openFile();
      if (filePath) await openFile(filePath);
    } catch { /* cancelled */ }
  };

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '2px 14px 14px' }}>
      {/* Unsynced files section */}
      {unsyncedFiles.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{
            fontSize: 11,
            fontWeight: 600,
            color: 'var(--text-muted)',
            letterSpacing: '0.3px',
            padding: '0 8px',
            marginBottom: 8,
          }}>
            未同步文档
          </div>
          {unsyncedFiles.map((doc) => (
            <button
              key={doc.id}
              onClick={() => setActiveDocument(doc.id)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '11px 12px',
                borderRadius: '14px',
                background: activeDocumentId === doc.id ? 'var(--accent-softer)' : 'var(--surface-muted)',
                color: 'var(--text-primary)',
                textAlign: 'left',
                marginBottom: 6,
                transition: 'all 0.15s',
                border: `1px solid ${activeDocumentId === doc.id ? 'var(--accent-border)' : 'transparent'}`,
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: 0.5 }}>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13 }}>
                {doc.fileName}
              </span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0, letterSpacing: '0.02em' }}>
                未同步
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Synced folder section */}
      {syncFolderPath ? (
        <div>
          <div style={{
            fontSize: 11,
            fontWeight: 600,
            color: 'var(--text-muted)',
            letterSpacing: '0.3px',
            padding: '0 8px',
            marginBottom: 8,
          }}>
            我的文档
          </div>
          {tree.length > 0 ? (
            <FileTreeView
              nodes={tree}
              activeId={activeDoc?.filePath ?? null}
              onSelect={async (node) => {
                if (node.type === 'markdown') {
                  await openFile(node.absolutePath);
                }
              }}
            />
          ) : (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
              空文件夹
            </div>
          )}
        </div>
      ) : (
        <div style={{
          padding: '24px 16px',
          textAlign: 'center',
        }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
            还没有同步文件夹
          </div>
          <button
            onClick={() => openModal('sync-settings')}
            style={softPrimaryButtonStyle}
          >
            配置同步
          </button>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 16 }}>
            或直接打开 Markdown 文件编辑
          </div>
          <button
            onClick={handleOpenFile}
            style={secondaryButtonStyle}
          >
            打开文件
          </button>
        </div>
      )}
    </div>
  );
}

function FileTreeView({
  nodes,
  depth = 0,
  activeId,
  onSelect,
}: {
  nodes: FileTreeNode[];
  depth?: number;
  activeId: string | null;
  onSelect: (node: FileTreeNode) => void;
}) {
  return (
    <>
      {nodes.map((node) => (
        <FileTreeNodeItem
          key={node.id}
          node={node}
          depth={depth}
          activeId={activeId}
          onSelect={onSelect}
        />
      ))}
    </>
  );
}

function FileTreeNodeItem({
  node,
  depth,
  activeId,
  onSelect,
}: {
  node: FileTreeNode;
  depth: number;
  activeId: string | null;
  onSelect: (node: FileTreeNode) => void;
}) {
  const [expanded, setExpanded] = useState(node.expanded ?? false);

  if (node.type === 'folder') {
    return (
      <div>
        <button
          onClick={() => setExpanded(!expanded)}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: '5px 8px',
            paddingLeft: 8 + depth * 16,
            background: 'transparent',
            color: 'var(--text-secondary)',
            fontSize: 13,
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <span style={{ fontSize: 10, width: 16 }}>{expanded ? '▾' : '▸'}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--warning)" strokeWidth="2" style={{ flexShrink: 0 }}>
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
          </svg>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {node.name}
          </span>
        </button>
        {expanded && node.children && (
          <FileTreeView
            nodes={node.children}
            depth={depth + 1}
            activeId={activeId}
            onSelect={onSelect}
          />
        )}
      </div>
    );
  }

  const isMarkdown = node.type === 'markdown';
  const isActive = node.absolutePath === activeId;

  return (
    <button
      onClick={() => isMarkdown && onSelect(node)}
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '7px 10px',
        paddingLeft: 8 + depth * 16 + 18,
        background: isActive ? 'var(--accent-softer)' : 'transparent',
        color: isActive ? 'var(--text-primary)' : isMarkdown ? 'var(--text-primary)' : 'var(--text-muted)',
        fontSize: 13,
        borderRadius: 'var(--radius-sm)',
        textAlign: 'left',
        opacity: isMarkdown ? 1 : 0.6,
        border: `1px solid ${isActive ? 'var(--accent-border)' : 'transparent'}`,
      }}
    >
      <FileIcon type={node.type} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
        {node.name}
      </span>
      {node.type === 'markdown' && (
        <span style={{
          width: 5,
          height: 5,
          borderRadius: '50%',
          background: isActive ? 'var(--accent)' : 'var(--border-strong)',
          flexShrink: 0,
          opacity: isActive ? 1 : 0.7,
        }} />
      )}
    </button>
  );
}

function FileIcon({ type }: { type: string }) {
  const color = type === 'markdown' ? 'var(--text-secondary)' : type === 'image' ? 'var(--text-muted)' : 'var(--text-muted)';
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

const softPrimaryButtonStyle: React.CSSProperties = {
  padding: '8px 16px',
  background: 'var(--accent-soft)',
  color: 'var(--accent)',
  borderRadius: 'var(--radius-pill)',
  border: '1px solid var(--accent-border)',
  fontSize: 13,
  marginBottom: 6,
  fontWeight: 600,
};

const secondaryButtonStyle: React.CSSProperties = {
  padding: '8px 16px',
  background: 'var(--surface-muted)',
  color: 'var(--text-primary)',
  borderRadius: 'var(--radius-pill)',
  fontSize: 13,
  marginTop: 8,
  border: '1px solid var(--border)',
};

import React from 'react';
