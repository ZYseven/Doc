import { useDocumentStore } from '../stores/document-store';
import { useSyncStore } from '../stores/sync-store';
import { useModalStore } from '../stores/modal-store';
import { desktopApi } from '../api';
import { showContextMenu } from './ContextMenuLayer';
import { useState, useEffect, useRef, useCallback } from 'react';
import type { FileTreeNode } from '../api';

export function FileSidebar() {
  const openDocuments = useDocumentStore((s) => s.openDocuments);
  const activeDocumentId = useDocumentStore((s) => s.activeDocumentId);
  const setActiveDocument = useDocumentStore((s) => s.setActiveDocument);
  const openFile = useDocumentStore((s) => s.openFile);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);
  const syncStatus = useSyncStore((s) => s.status);
  const repoStatus = useSyncStore((s) => s.repoStatus);
  const hasRemote = useSyncStore((s) => s.hasRemoteConfigured);
  const isRepoReady = useSyncStore((s) => s.isGitRepoReady);
  const fileTreeVersion = useSyncStore((s) => s.fileTreeVersion);
  const pullLatest = useSyncStore((s) => s.pullLatest);
  const refreshStatus = useSyncStore((s) => s.refreshStatus);
  const bumpFileTreeVersion = useSyncStore((s) => s.bumpFileTreeVersion);
  const localFolderPath = useSyncStore((s) => s.localFolderPath);
  const setLocalFolderPath = useSyncStore((s) => s.setLocalFolderPath);
  const openModal = useModalStore((s) => s.openModal);

  const [localTree, setLocalTree] = useState<FileTreeNode[]>([]);
  const [syncTree, setSyncTree] = useState<FileTreeNode[]>([]);
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const [syncCollapsed, setSyncCollapsed] = useState(false);
  const [pulling, setPulling] = useState(false);

  // Resizable panel ratio (0..1, fraction for local panel)
  const [localRatio, setLocalRatio] = useState(0.5);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const unsyncedDocs = openDocuments.filter((d) => !d.isInSyncFolder);

  // Load sync tree
  useEffect(() => {
    if (syncFolderPath && isRepoReady) {
      desktopApi.file.listTree(syncFolderPath).then(setSyncTree).catch(() => setSyncTree([]));
    }
  }, [syncFolderPath, fileTreeVersion, isRepoReady]);

  // Load local tree
  useEffect(() => {
    if (localFolderPath) {
      desktopApi.file.listTree(localFolderPath).then(setLocalTree).catch(() => setLocalTree([]));
    } else setLocalTree([]);
  }, [localFolderPath]);

  const handleOpenLocalFolder = async () => {
    try {
      const folder = await desktopApi.dialog.openFolder();
      if (folder) {
        setLocalFolderPath(folder);
        desktopApi.settings.update({ workspace: { lastLocalFolderPath: folder } }).catch(() => {});
      }
    } catch { /* cancelled */ }
  };

  const handlePull = async () => {
    setPulling(true);
    try { const result = await pullLatest(); if (result) { bumpFileTreeVersion(); refreshStatus(); } }
    finally { setPulling(false); }
  };

  const handleMergeAbort = async () => {
    if (!syncFolderPath) return;
    try { await desktopApi.git.mergeAbort(syncFolderPath); refreshStatus(); bumpFileTreeVersion(); } catch { /* error */ }
  };

  const conflictFiles = repoStatus?.conflictedFiles || [];
  const hasConflict = syncStatus === 'conflict' && conflictFiles.length > 0;
  const showPull = syncFolderPath && isRepoReady && hasRemote && !hasConflict;

  // ── Splitter drag ──
  const onSplitterDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = true;
    const startY = e.clientY;
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const totalH = rect.height;
    const startRatio = localRatio;

    const onMove = (ev: MouseEvent) => {
      const dy = ev.clientY - startY;
      const newRatio = Math.max(0.1, Math.min(0.9, startRatio + dy / totalH));
      setLocalRatio(newRatio);
    };
    const onUp = () => { dragging.current = false; document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }, [localRatio]);

  // Effective heights
  const topH = localCollapsed ? 26 : syncCollapsed ? '100%' : `${localRatio * 100}%`;
  const bottomH = syncCollapsed ? 26 : localCollapsed ? '100%' : `${(1 - localRatio) * 100}%`;

  return (
    <div ref={containerRef} style={{ display: 'flex', flexDirection: 'column', height: '100%', userSelect: dragging.current ? 'none' : undefined }}>

      {/* ━━ Unsynced files — lightweight top list ━━ */}
      {unsyncedDocs.length > 0 && (
        <div style={{ flexShrink: 0, borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.3px', padding: '4px 8px 2px 20px', textTransform: 'uppercase' }}>未同步</div>
          {unsyncedDocs.map((doc) => (
            <UnsyncedRow key={doc.id} doc={doc} isActive={activeDocumentId === doc.id} onClick={() => setActiveDocument(doc.id)} />
          ))}
        </div>
      )}

      {/* ━━ Local Folder Panel ━━ */}
      <div style={{ flex: localCollapsed ? '0 0 26px' : syncCollapsed ? '1 1 0' : `0 0 ${topH}`, minHeight: localCollapsed ? 26 : 80, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <PanelHeader title="本地文件夹" collapsed={localCollapsed} onToggle={() => setLocalCollapsed(!localCollapsed)}
          actions={<IconBtn title="打开本地文件夹" onClick={handleOpenLocalFolder}><FolderOpenIcon /></IconBtn>}
        />
        {!localCollapsed && (
          <div style={{ flex: 1, overflow: 'auto' }}>
            {localFolderPath ? (localTree.length > 0 ? <Tree nodes={localTree} activeId={null} onSelect={async (n) => { if (n.type === 'markdown') await openFile(n.absolutePath); }} /> : <Hint text="文件夹为空" />) : <Hint text="打开一个本地文件夹" />}
          </div>
        )}
      </div>

      {/* ━━ Splitter ━━ */}
      {!localCollapsed && !syncCollapsed && (
        <div onMouseDown={onSplitterDown} style={{
          height: 4, flexShrink: 0, cursor: 'row-resize',
          background: 'transparent', transition: 'background 0.15s',
        }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'var(--accent-soft)'; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
        />
      )}

      {/* ━━ Sync Repo Panel ━━ */}
      <div style={{ flex: syncCollapsed ? '0 0 26px' : localCollapsed ? '1 1 0' : `0 0 ${bottomH}`, minHeight: syncCollapsed ? 26 : 80, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <PanelHeader title="同步区" collapsed={syncCollapsed} onToggle={() => setSyncCollapsed(!syncCollapsed)}
          actions={
            <div style={{ display: 'flex', gap: 2 }}>
              {hasConflict && <IconBtn title="放弃合并" onClick={handleMergeAbort} color="var(--danger)"><XIcon /></IconBtn>}
              {showPull && !hasConflict && (
                <IconBtn title="拉取远程更新" onClick={handlePull}>
                  {pulling ? <Spinner /> : <DownloadIcon />}
                </IconBtn>
              )}
            </div>
          }
        />
        {!syncCollapsed && (
          <div style={{ flex: 1, overflow: 'auto' }}>
            {hasConflict && (
              <div style={{ margin: '0 8px 6px', padding: '8px 10px', borderRadius: 6, background: 'rgba(239, 68, 68, 0.06)', border: '1px solid rgba(239, 68, 68, 0.15)', fontSize: 11, color: 'var(--danger)' }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>存在未解决冲突</div>
                {conflictFiles.map((f: string) => <div key={f} onClick={() => syncFolderPath && openFile(`${syncFolderPath}/${f}`)} style={{ cursor: 'pointer', textDecoration: 'underline', marginBottom: 2 }}>{f}</div>)}
                <div style={{ marginTop: 4, fontSize: 10, color: 'var(--text-muted)' }}>点击文件名打开，或点击 ✕ 放弃合并</div>
              </div>
            )}
            {!isRepoReady && syncFolderPath && <Hint text="同步区初始化中..." />}
            {isRepoReady && !hasRemote && <Hint text="配置远端后可同步" />}
            {isRepoReady && syncTree.length > 0 ? <Tree nodes={syncTree} activeId={activeDocumentId} onSelect={async (n) => { if (n.type === 'markdown') await openFile(n.absolutePath); }} /> : isRepoReady ? <Hint text="同步区暂无文件" /> : null}
            {!syncFolderPath && <Hint text="同步区未初始化" />}
          </div>
        )}
      </div>
    </div>
  );
}

// ━━ Panel header — chevron left, title next, actions right ━━
function PanelHeader({ title, collapsed, onToggle, actions }: { title: string; collapsed: boolean; onToggle: () => void; actions?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', height: 26, padding: '0 4px 0 4px', flexShrink: 0, cursor: 'pointer' }} onClick={onToggle}>
      <span style={{ width: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <span style={{ fontSize: 10, color: 'var(--text-muted)', transition: 'transform 0.1s', transform: collapsed ? 'rotate(-90deg)' : 'none' }}>▼</span>
      </span>
      <span style={{ flex: 1, fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.3px', marginLeft: 2 }}>{title}</span>
      <div style={{ display: 'flex', gap: 2, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>{actions}</div>
    </div>
  );
}

// ━━ Icon button ━━
function IconBtn({ title, onClick, children, color }: { title: string; onClick: () => void; children: React.ReactNode; color?: string }) {
  return (
    <button onClick={onClick} title={title} style={{ width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 4, background: 'transparent', border: 'none', color: color || 'var(--text-muted)', cursor: 'pointer', opacity: 0.7 }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)'; (e.currentTarget as HTMLElement).style.opacity = '1'; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'transparent'; (e.currentTarget as HTMLElement).style.opacity = '0.7'; }}
    >{children}</button>
  );
}

// ━━ Unsynced file row ━━
function UnsyncedRow({ doc, isActive, onClick }: { doc: { id: string; fileName: string; isDirty: boolean; isInSyncFolder: boolean }; isActive: boolean; onClick: () => void }) {
  const [hovered, setHovered] = useState(false);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);
  const openModal = useModalStore((s) => s.openModal);
  const h = useDocumentStore((s) => s);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, [
      { label: '打开', action: onClick },
      { label: '在系统中显示', action: () => desktopApi.system?.showInFolder?.(doc.id) },
      { separator: true },
      { label: '加入同步', action: () => { if (!syncFolderPath) { openModal('sync-settings'); return; } openModal('add-to-sync-folder', { documentId: doc.id, filePath: doc.id, fileName: doc.fileName }); } },
      { separator: true },
      { label: '关闭', action: () => h.closeFile(doc.id, true) },
    ]);
  };

  return (
    <div onClick={onClick} onContextMenu={handleContextMenu}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      style={{ height: 28, display: 'flex', alignItems: 'center', gap: 6, padding: '0 8px', paddingLeft: 24, background: isActive ? 'var(--accent-soft)' : 'transparent', color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)', fontSize: 13, cursor: 'pointer', userSelect: 'none' }}>
      <DocIcon />
      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.fileName}</span>
      {doc.isDirty && <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--warning)', flexShrink: 0 }} />}
      {hovered && syncFolderPath ? (
        <span onClick={(e) => { e.stopPropagation(); openModal('add-to-sync-folder', { documentId: doc.id, filePath: doc.id, fileName: doc.fileName }); }}
          style={{ padding: '1px 6px', fontSize: 10, fontWeight: 500, borderRadius: 10, background: 'var(--accent-soft)', color: 'var(--accent)', border: '1px solid var(--accent-border)', flexShrink: 0, cursor: 'pointer' }}>加入同步</span>
      ) : <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>待同步</span>}
    </div>
  );
}

// ━━ Tree ━━
function Tree({ nodes, depth = 0, activeId, onSelect }: { nodes: FileTreeNode[]; depth?: number; activeId: string | null; onSelect: (node: FileTreeNode) => void }) {
  return <>{nodes.map((n) => <TreeNodeItem key={n.id} node={n} depth={depth} activeId={activeId} onSelect={onSelect} />)}</>;
}
function TreeNodeItem({ node, depth, activeId, onSelect }: { node: FileTreeNode; depth: number; activeId: string | null; onSelect: (node: FileTreeNode) => void }) {
  const [expanded, setExpanded] = useState(node.expanded ?? false);
  const handleCtx = (e: React.MouseEvent) => {
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, [
      node.type === 'markdown' ? { label: '打开', action: () => onSelect(node) } : { label: '打开', disabled: true },
      { separator: true },
      { label: '在系统中显示', action: () => desktopApi.system?.showInFolder?.(node.absolutePath) },
    ]);
  };

  if (node.type === 'folder') {
    return (
      <div>
        <div onClick={() => setExpanded(!expanded)} onContextMenu={handleCtx} style={{ height: 26, display: 'flex', alignItems: 'center', gap: 4, padding: '0 8px', paddingLeft: 8 + depth * 16, color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer', userSelect: 'none' }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)'; }} onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}>
          <span style={{ width: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ fontSize: 10, color: 'var(--text-muted)', transform: expanded ? 'none' : 'rotate(-90deg)' }}>▼</span></span>
          <FolderIcon /><span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{node.name}</span>
        </div>
        {expanded && node.children && <Tree nodes={node.children} depth={depth + 1} activeId={activeId} onSelect={onSelect} />}
      </div>
    );
  }
  const isMd = node.type === 'markdown'; const isActive = node.absolutePath === activeId;
  return (
    <div onClick={() => isMd && onSelect(node)} onContextMenu={handleCtx} style={{ height: 26, display: 'flex', alignItems: 'center', gap: 6, padding: '0 8px', paddingLeft: 8 + depth * 16 + 20, background: isActive ? 'var(--accent-soft)' : 'transparent', color: isActive ? 'var(--text-primary)' : isMd ? 'var(--text-secondary)' : 'var(--text-muted)', fontSize: 13, cursor: isMd ? 'pointer' : 'default', opacity: isMd ? 1 : 0.5, userSelect: 'none' }}
      onMouseEnter={(e) => { if (!isActive) (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)'; }} onMouseLeave={(e) => { if (!isActive) (e.currentTarget as HTMLElement).style.background = 'transparent'; else (e.currentTarget as HTMLElement).style.background = 'var(--accent-soft)'; }}>
      <DocIcon /><span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{node.name}</span>
    </div>
  );
}

// ━━ Icons ━━
function DocIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: 0.5 }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>; }
function FolderIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--warning)" strokeWidth="1.5" style={{ flexShrink: 0 }}><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg>; }
function FolderOpenIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>; }
function DownloadIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>; }
function XIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>; }
function Spinner() { return <span style={{ display: 'inline-block', width: 10, height: 10, border: '2px solid var(--text-muted)', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />; }
function Hint({ text }: { text: string }) { return <div style={{ padding: '4px 8px 4px 24px', color: 'var(--text-muted)', fontSize: 12 }}>{text}</div>; }

import React from 'react';
