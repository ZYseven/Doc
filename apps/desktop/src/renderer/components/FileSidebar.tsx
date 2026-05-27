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
  const fileTreeVersion = useSyncStore((s) => s.fileTreeVersion);
  const openModal = useModalStore((s) => s.openModal);

  const [tree, setTree] = useState<FileTreeNode[]>([]);

  const activeDoc = openDocuments.find((d) => d.id === activeDocumentId);
  const unsyncedFiles = openDocuments.filter((d) => !d.isInSyncFolder);

  useEffect(() => {
    if (syncFolderPath) {
      desktopApi.file.listTree(syncFolderPath).then(setTree).catch(() => setTree([]));
    }
  }, [syncFolderPath, fileTreeVersion]);

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '8px 8px 14px' }}>
      {/* Unsynced files section - integrated into file tree */}
      {unsyncedFiles.length > 0 && (
        <div style={{ marginBottom: 4 }}>
          <div style={sectionTitleStyle}>待同步</div>
          {unsyncedFiles.map((doc) => (
            <FileTreeRow
              key={doc.id}
              name={doc.fileName}
              docId={doc.id}
              isActive={activeDocumentId === doc.id}
              isUnsynced={true}
              onClick={() => setActiveDocument(doc.id)}
            />
          ))}
        </div>
      )}

      {/* Synced folder section */}
      {syncFolderPath ? (
        <div>
          <div style={sectionTitleStyle}>我的文档</div>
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
            <div style={{ padding: '8px 8px', color: 'var(--text-muted)', fontSize: 12 }}>
              空文件夹
            </div>
          )}
        </div>
      ) : (
        <div style={{ padding: '16px 8px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
            同步文件夹空
          </div>
        </div>
      )}
    </div>
  );
}

function FileTreeRow({
  name,
  docId,
  isActive,
  isUnsynced,
  onClick,
  depth = 0,
}: {
  name: string;
  docId?: string;
  isActive: boolean;
  isUnsynced?: boolean;
  onClick: () => void;
  depth?: number;
}) {
  const [hovered, setHovered] = useState(false);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);
  const openModal = useModalStore((s) => s.openModal);

  const handleAddToSync = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!syncFolderPath) {
      openModal('sync-settings');
      return;
    }
    openModal('add-to-sync-folder', {
      documentId: docId,
      filePath: docId,
      fileName: name,
    });
  };

  return (
    <button
      onClick={onClick}
      onMouseEnter={(e) => {
        setHovered(true);
        if (!isActive) (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)';
      }}
      onMouseLeave={(e) => {
        setHovered(false);
        if (!isActive) (e.currentTarget as HTMLElement).style.background = 'transparent';
        else (e.currentTarget as HTMLElement).style.background = 'var(--accent-soft)';
      }}
      style={{
        width: '100%',
        height: 28,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '0 8px',
        paddingLeft: 8 + depth * 16,
        background: isActive ? 'var(--accent-soft)' : 'transparent',
        color: isUnsynced ? 'var(--text-muted)' : 'var(--text-secondary)',
        fontSize: 13,
        borderRadius: 6,
        textAlign: 'left',
        border: 'none',
        transition: 'background 0.1s',
      }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: 0.5 }}>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
      </svg>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
        {name}
      </span>
      {isUnsynced && hovered && syncFolderPath && (
        <button
          onClick={handleAddToSync}
          title="加入同步"
          style={{
            padding: '2px 8px',
            fontSize: 10,
            fontWeight: 500,
            borderRadius: 'var(--radius-pill)',
            background: 'var(--accent-soft)',
            color: 'var(--accent)',
            border: '1px solid var(--accent-border)',
            flexShrink: 0,
            cursor: 'pointer',
          }}
        >
          加入同步
        </button>
      )}
      {isUnsynced && (!hovered || !syncFolderPath) && (
        <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>待同步</span>
      )}
    </button>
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
            height: 28,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '0 8px',
            paddingLeft: 8 + depth * 16,
            background: 'transparent',
            color: 'var(--text-secondary)',
            fontSize: 13,
            borderRadius: 6,
            border: 'none',
            textAlign: 'left',
            transition: 'background 0.1s',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'transparent';
          }}
        >
          <span style={{ fontSize: 10, width: 14, display: 'inline-block', textAlign: 'center' }}>
            {expanded ? '▼' : '▶'}
          </span>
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
        height: 28,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '0 8px',
        paddingLeft: 8 + depth * 16 + 20,
        background: isActive ? 'var(--accent-soft)' : 'transparent',
        color: isActive ? 'var(--text-primary)' : isMarkdown ? 'var(--text-secondary)' : 'var(--text-muted)',
        fontSize: 13,
        borderRadius: 6,
        textAlign: 'left',
        border: 'none',
        opacity: isMarkdown ? 1 : 0.6,
        transition: 'background 0.1s',
      }}
      onMouseEnter={(e) => {
        if (!isActive) (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)';
      }}
      onMouseLeave={(e) => {
        if (!isActive) (e.currentTarget as HTMLElement).style.background = 'transparent';
        else (e.currentTarget as HTMLElement).style.background = 'var(--accent-soft)';
      }}
    >
      <FileIcon type={node.type} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
        {node.name}
      </span>
      {node.type === 'markdown' && (
        <span style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: isActive ? 'var(--accent)' : 'var(--border-strong)',
          flexShrink: 0,
          opacity: isActive ? 1 : 0.5,
        }} />
      )}
    </button>
  );
}

function FileIcon({ type }: { type: string }) {
  const color = type === 'markdown' ? 'var(--text-secondary)' : 'var(--text-muted)';
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

const sectionTitleStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 600,
  color: 'var(--text-muted)',
  letterSpacing: '0.3px',
  padding: '4px 8px',
  marginBottom: 2,
};
