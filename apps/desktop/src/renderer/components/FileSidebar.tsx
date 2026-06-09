import { useDocumentStore } from '../stores/document-store';
import { useSyncStore } from '../stores/sync-store';
import { useModalStore } from '../stores/modal-store';
import { notifySuccess } from '../stores/notification-store';
import { desktopApi } from '../api';
import { computeSyncRelPath, normalizeSyncRelPath, isMarkdownLikeName } from '../lib/fileSyncStatus';
import { showContextMenu } from './ContextMenuLayer';
import { showInputDialog, showConfirmDialog } from './InputDialog';
import { useState, useEffect, useRef, useCallback } from 'react';
import type { FileTreeNode } from '../api';

export function FileSidebar() {
  const openDocuments = useDocumentStore((s) => s.openDocuments);
  const activeDocumentId = useDocumentStore((s) => s.activeDocumentId);
  const setActiveDocument = useDocumentStore((s) => s.setActiveDocument);
  const openFile = useDocumentStore((s) => s.openFile);
  const openTrackedSyncDocument = useDocumentStore((s) => s.openTrackedSyncDocument);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const closeFile = useDocumentStore((s) => s.closeFile);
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
  const workspacePath = useSyncStore((s) => s.workspacePath);
  const openModal = useModalStore((s) => s.openModal);

  const [localTree, setLocalTree] = useState<FileTreeNode[]>([]);
  const [syncTree, setSyncTree] = useState<FileTreeNode[]>([]);
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const [syncCollapsed, setSyncCollapsed] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [localRatio, setLocalRatio] = useState(0.5);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const unsyncedDocs = openDocuments.filter((d) => !d.isInSyncFolder);

  const refreshLocalTree = useCallback(() => {
    if (localFolderPath) {
      desktopApi.file.listTree(localFolderPath)
        .then(setLocalTree)
        .catch((err) => { console.error('[FileSidebar] refreshLocalTree failed:', err); });
    } else {
      setLocalTree([]);
    }
  }, [localFolderPath]);
  const refreshSyncTree = useCallback(() => {
    if (workspacePath) {
      desktopApi.file.listTree(workspacePath)
        .then(setSyncTree)
        .catch((err) => { console.error('[FileSidebar] refreshSyncTree failed:', err); });
    } else {
      setSyncTree([]);
    }
  }, [workspacePath]);

  useEffect(() => { refreshSyncTree(); }, [refreshSyncTree, fileTreeVersion]);
  useEffect(() => { refreshLocalTree(); }, [refreshLocalTree]);

  // Keep a ref to the latest refreshSyncTree for the IPC listener
  const refreshSyncTreeRef = useRef(refreshSyncTree);
  refreshSyncTreeRef.current = refreshSyncTree;

  // Listen for workspace filesystem changes from main process
  useEffect(() => {
    const unsub1 = desktopApi.on('workspace:changed', () => {
      refreshSyncTreeRef.current();
    });
    const unsub2 = desktopApi.on('workspace:path-changed', (...args: unknown[]) => {
      const newPath = args[0] as string | undefined;
      if (newPath) useSyncStore.getState().setWorkspacePath(newPath);
    });
    return () => {
      unsub1();
      unsub2();
    };
  }, []);

  const refreshBoth = useCallback(() => {
    bumpFileTreeVersion(); refreshLocalTree(); refreshSyncTree(); refreshStatus();
  }, [bumpFileTreeVersion, refreshLocalTree, refreshSyncTree, refreshStatus]);

  const doCreateFile = (parentDir: string, isSync: boolean) => {
    showInputDialog({ title: '新建文件', placeholder: '文件名.md', confirmLabel: '创建',
      onConfirm: async (name: string) => {
        const fname = name.includes('.') ? name : `${name}.md`;
        if (isSync && syncFolderPath) {
          // parentDir is now a workspace path (syncTree root = workspacePath)
          const parentRelDir = computeSyncRelPath(parentDir, workspacePath || '');
          const result = await desktopApi.binding.createWorkspaceDocument({
            parentSyncRelDir: parentRelDir,
            fileName: fname,
            content: '',
          });
          refreshBoth();
          await openTrackedSyncDocument(result.syncRelPath);
        } else {
          // Local folder: create with auto-numbering (P0-1)
          const createdPath = `${parentDir}/${fname}`;
          let finalPath = createdPath;
          try {
            const result = await desktopApi.file.create(createdPath, '');
            finalPath = result.filePath;
          } catch {
            await desktopApi.file.save(createdPath, '');
          }
          await openFile(finalPath);
          refreshLocalTree();
        }
      } });
  };
  const doCreateFolder = (parentDir: string, isSync: boolean) => {
    showInputDialog({ title: '新建文件夹', placeholder: '文件夹名', confirmLabel: '创建',
      onConfirm: async (name: string) => {
        if (isSync && syncFolderPath && workspacePath) {
          // P0-2: Create folder in workspace, NOT in sync-repo
          const parentRelDir = computeSyncRelPath(parentDir, workspacePath || '');
          const wsParent = parentRelDir ? `${workspacePath}/${parentRelDir}` : workspacePath;
          await desktopApi.file.createFolder(wsParent, name);
          refreshBoth();
        } else {
          await desktopApi.file.createFolder(parentDir, name);
          if (isSync) refreshBoth(); else refreshLocalTree();
        }
      } });
  };
  const doDelete = (targetPath: string, isSync: boolean) => {
    const name = targetPath.split(/[/\\]/).pop() || '';
    if (isSync) {
      const rootPath = workspacePath!;
      const sourceArea = 'workspace';
      showConfirmDialog({
        title: '删除工作副本',
        message: `确认删除 "${name}"？工作副本将移至回收站，同步基线不受影响。`,
        confirmLabel: '删除',
        onConfirm: async () => {
          await desktopApi.trash.move({ targetPath, rootPath, sourceArea });
          notifySuccess('已移入回收站，可恢复');
          if (useDocumentStore.getState().activeDocumentId === targetPath) await closeFile(targetPath, true);
          const openDocs = useDocumentStore.getState().openDocuments;
          const trashedDoc = openDocs.find(d => d.filePath === targetPath);
          if (trashedDoc?.syncRelPath) {
            desktopApi.binding.markSourceLost(trashedDoc.syncRelPath).catch(() => {});
          }
          refreshBoth();
        },
      });
    } else {
      showConfirmDialog({
        title: '移动到回收站',
        message: `确认删除 "${name}"？文件将移至系统回收站。`,
        confirmLabel: '删除',
        onConfirm: async () => {
          await desktopApi.system.trashItem(targetPath);
          notifySuccess('已移入系统回收站');
          if (useDocumentStore.getState().activeDocumentId === targetPath) await closeFile(targetPath, true);
          refreshLocalTree();
        },
      });
    }
  };
  const doRename = async (oldPath: string, newName: string, isSync: boolean) => {
    await desktopApi.file.rename(oldPath, newName);
    const docStore = useDocumentStore.getState();
    const renamed = docStore.openDocuments.find(d => d.id === oldPath);
    if (renamed) {
      const dir = oldPath.split(/[/\\]/).slice(0, -1).join('/');
      const np = `${dir}/${newName}`;
      useDocumentStore.setState(s => ({
        openDocuments: s.openDocuments.map(d => d.id === oldPath ? { ...d, id: np, filePath: np, fileName: newName } : d),
        activeDocumentId: s.activeDocumentId === oldPath ? np : s.activeDocumentId,
        activeDocument: s.activeDocument?.id === oldPath ? { ...s.activeDocument, id: np, filePath: np, fileName: newName } : s.activeDocument,
      }));
    }
    if (isSync) refreshBoth(); else refreshLocalTree();
  };

  // ── Context menus ──
  const ctxUnsynced = (doc: typeof openDocuments[0]) => [
    { label: '打开', action: () => setActiveDocument(doc.id) },
    { label: '加入同步', action: () => openModal('add-to-sync-folder', { documentId: doc.id, filePath: doc.id, fileName: doc.fileName }) },
    { separator: true },
    { label: '在系统中显示', action: () => desktopApi.system?.showInFolder?.(doc.id) },
    { separator: true },
    { label: '关闭', action: () => closeFile(doc.id, true) },
  ];
  const ctxFile = (node: FileTreeNode, isSync: boolean, startRename: () => void) => {
    const items: Array<{ label?: string; action?: () => void; separator?: boolean }> = [
      { label: '打开', action: () => {
        if (node.type === 'markdown' || isMarkdownLikeName(node.name)) {
          if (isSync && node.relativePath) {
            openTrackedSyncDocument(normalizeSyncRelPath(node.relativePath));
            // Refresh workspace tree in case materialization created new files
            refreshLocalTree();
          } else {
            openFile(node.absolutePath);
          }
        }
      }},
    ];
    if (!isSync) items.push({ label: '加入同步', action: () => openModal('add-to-sync-folder', { filePath: node.absolutePath, fileName: node.name }) });
    if (isSync) items.push({ label: '查看版本历史', action: () => openModal('version-history') });
    items.push({ separator: true });
    items.push({ label: '重命名', action: startRename });
    items.push({ label: '删除到回收站', action: () => doDelete(node.absolutePath, isSync) });
    items.push({ separator: true });
    items.push({ label: '在系统中显示', action: () => desktopApi.system?.showInFolder?.(node.absolutePath) });
    return items;
  };
  const ctxFolder = (node: FileTreeNode, isSync: boolean, startRename: () => void) => [
    { label: '新建文件', action: () => doCreateFile(node.absolutePath, isSync) },
    { label: '新建文件夹', action: () => doCreateFolder(node.absolutePath, isSync) },
    { separator: true },
    { label: '重命名', action: startRename },
    { label: '删除到回收站', action: () => doDelete(node.absolutePath, isSync) },
    { separator: true },
    { label: '在系统中显示', action: () => desktopApi.system?.showInFolder?.(node.absolutePath) },
    { separator: true },
    { label: '刷新', action: () => isSync ? refreshBoth() : refreshLocalTree() },
  ];
  const ctxBlankLocal = () => [
    { label: '新建文件', action: () => doCreateFile(localFolderPath || '', false) },
    { label: '新建文件夹', action: () => doCreateFolder(localFolderPath || '', false) },
    { separator: true },
    { label: '刷新', action: () => refreshLocalTree() },
  ];
  const ctxBlankSync = () => [
    { label: '新建文件', action: () => doCreateFile(workspacePath || '', true) },
    { label: '新建文件夹', action: () => doCreateFolder(workspacePath || '', true) },
    { separator: true },
    { label: '刷新', action: () => refreshBoth() },
  ];

  // ── Tree with inline rename ──
  const TreeView = ({ nodes, depth = 0, isSync }: { nodes: FileTreeNode[]; depth?: number; isSync: boolean }) => (
    <>{nodes.map(n => <TreeNode key={n.id} node={n} depth={depth} isSync={isSync} />)}</>
  );
  const TreeNode = ({ node, depth, isSync }: { node: FileTreeNode; depth: number; isSync: boolean }) => {
    const [expanded, setExpanded] = useState(node.expanded ?? false);
    const [editing, setEditing] = useState(false);
    const [editVal, setEditVal] = useState(node.name);
    const inputRef = useRef<HTMLInputElement>(null);

    const startRename = () => { setEditing(true); setEditVal(node.name); setTimeout(() => inputRef.current?.select(), 50); };
    const commitRename = async () => {
      const trimmed = editVal.trim();
      if (!trimmed || trimmed === node.name) { setEditing(false); return; }
      await doRename(node.absolutePath, trimmed, isSync);
      setEditing(false);
    };
    const cancelRename = () => setEditing(false);

    if (node.type === 'folder') {
      return (
        <div>
          <div onClick={() => setExpanded(!expanded)} onContextMenu={e => { e.preventDefault(); showContextMenu(e.clientX, e.clientY, ctxFolder(node, isSync, startRename)); }}
            style={{ height: 26, display: 'flex', alignItems: 'center', gap: 4, padding: '0 8px', paddingLeft: 8 + depth * 16, color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer', userSelect: 'none' }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}>
            <span style={{ width: 16, display: 'flex', justifyContent: 'center' }}><span style={{ fontSize: 10, color: 'var(--text-muted)', transform: expanded ? 'none' : 'rotate(-90deg)' }}>▼</span></span>
            <FldIcon />
            {editing ? (
              <input ref={inputRef} value={editVal} onChange={e => setEditVal(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') cancelRename(); }}
                onBlur={commitRename}
                style={{ flex: 1, padding: '1px 4px', fontSize: 13, border: '1px solid var(--accent)', borderRadius: 4, background: 'var(--page-bg)', color: 'var(--text-primary)', outline: 'none' }}
                onClick={e => e.stopPropagation()} />
            ) : (
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{node.name}</span>
            )}
          </div>
          {expanded && node.children && <TreeView nodes={node.children} depth={depth + 1} isSync={isSync} />}
        </div>
      );
    }
    const isMd = node.type === 'markdown' || isMarkdownLikeName(node.name);
    const normRelPath = normalizeSyncRelPath(node.relativePath);
    // For sync tree nodes, match by syncRelPath; for local/unsynced, match by absolutePath
    const isActive = isSync
      ? !!(activeDocument?.syncRelPath && normRelPath === activeDocument.syncRelPath)
      : node.absolutePath === activeDocumentId;
    return (
      <div onClick={() => {
        if (isMd) {
          if (isSync && normRelPath) {
            openTrackedSyncDocument(normRelPath);
            // Refresh workspace tree in case materialization created new files
            refreshLocalTree();
          } else {
            openFile(node.absolutePath);
          }
        }
      }} onContextMenu={e => { e.preventDefault(); showContextMenu(e.clientX, e.clientY, ctxFile(node, isSync, startRename)); }}
        style={{ height: 26, display: 'flex', alignItems: 'center', gap: 6, padding: '0 8px', paddingLeft: 8 + depth * 16 + 20, background: isActive ? 'var(--accent-soft)' : 'transparent', color: isActive ? 'var(--text-primary)' : isMd ? 'var(--text-secondary)' : 'var(--text-muted)', fontSize: 13, cursor: isMd ? 'pointer' : 'default', opacity: isMd ? 1 : 0.5, userSelect: 'none' }}
        onMouseEnter={e => { if (!isActive) (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)'; }}
        onMouseLeave={e => { if (!isActive) (e.currentTarget as HTMLElement).style.background = 'transparent'; else (e.currentTarget as HTMLElement).style.background = 'var(--accent-soft)'; }}>
        <DocIcon />
        {editing ? (
          <input ref={inputRef} value={editVal} onChange={e => setEditVal(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') cancelRename(); }}
            onBlur={commitRename}
            style={{ flex: 1, padding: '1px 4px', fontSize: 13, border: '1px solid var(--accent)', borderRadius: 4, background: 'var(--page-bg)', color: 'var(--text-primary)', outline: 'none' }}
            onClick={e => e.stopPropagation()} />
        ) : (
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{node.name}</span>
        )}
      </div>
    );
  };

  // ── Pull ──
  const handlePull = async () => { setPulling(true); try { const r = await pullLatest(); if (r) { bumpFileTreeVersion(); refreshStatus(); } } finally { setPulling(false); } };
  const handleMergeAbort = async () => { if (!syncFolderPath) return; try { await desktopApi.git.mergeAbort(syncFolderPath); refreshStatus(); bumpFileTreeVersion(); } catch { /* */ } };
  const conflictFiles = repoStatus?.conflictedFiles || [];
  const hasConflict = syncStatus === 'conflict' && conflictFiles.length > 0;
  const showPull = syncFolderPath && isRepoReady && hasRemote && !hasConflict;

  const onSplitterDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault(); dragging.current = true; const startY = e.clientY, startRatio = localRatio;
    const container = containerRef.current; if (!container) return;
    const totalH = container.getBoundingClientRect().height;
    const onMove = (ev: MouseEvent) => { setLocalRatio(Math.max(0.1, Math.min(0.9, startRatio + (ev.clientY - startY) / totalH))); };
    const onUp = () => { dragging.current = false; document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
    document.addEventListener('mousemove', onMove); document.addEventListener('mouseup', onUp);
  }, [localRatio]);

  const openLocalFolder = async () => { try { const f = await desktopApi.dialog.openFolder(); if (f) { setLocalFolderPath(f); desktopApi.settings.update({ workspace: { lastLocalFolderPath: f } }).catch(() => {}); } } catch { /* */ } };

  return (
    <>
    <div ref={containerRef} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, userSelect: dragging.current ? 'none' : undefined }}>
      {/* Unsynced */}
      {unsyncedDocs.length > 0 && (
        <div style={{ flexShrink: 0, borderBottom: '1px solid var(--border)' }}>
          {unsyncedDocs.map(doc => (
            <div key={doc.id} onClick={() => setActiveDocument(doc.id)} onContextMenu={e => { e.preventDefault(); showContextMenu(e.clientX, e.clientY, ctxUnsynced(doc)); }}
              style={{ height: 28, display: 'flex', alignItems: 'center', gap: 6, padding: '0 8px', paddingLeft: 24, background: activeDocumentId === doc.id ? 'var(--accent-soft)' : 'transparent', color: activeDocumentId === doc.id ? 'var(--text-primary)' : 'var(--text-secondary)', fontSize: 13, cursor: 'pointer', userSelect: 'none' }}>
              <DocIcon /><span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.fileName}</span>
            </div>
          ))}
        </div>
      )}

      {/* Workspace / Local folder panel */}
      <div style={{ flex: localCollapsed ? '0 0 26px' : syncCollapsed ? '1 1 0' : `0 0 ${localRatio * 100}%`, minHeight: localCollapsed ? 26 : 80, overflow: 'hidden', display: 'flex', flexDirection: 'column',  }}>
        <PanelHdr title="本地文件夹" collapsed={localCollapsed} onToggle={() => setLocalCollapsed(!localCollapsed)} actions={<IcoBtn title="打开本地文件夹" onClick={openLocalFolder}><FldIcon /></IcoBtn>} />
        {!localCollapsed && (
          <div style={{ flex: 1, overflow: 'auto', minHeight: 0, animation: 'fadeIn 180ms ease-out' }}>
            {localFolderPath ? (localTree.length > 0 ? <TreeView nodes={localTree} isSync={false} /> : <Hint text="文件夹为空" onContext={ctxBlankLocal} />) : <Hint text="尚未打开本地文件夹" />}
          </div>
        )}
      </div>
      {/* Splitter */}
      {!localCollapsed && !syncCollapsed && <div onMouseDown={onSplitterDown} className="splitter-hover" style={{ height: 4, flexShrink: 0, cursor: 'row-resize', background: 'transparent', transition: 'background-color var(--motion-fast) var(--motion-ease)' }} onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--accent-soft)'; }} onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }} />}
      {/* Sync panel */}
      <div style={{ flex: syncCollapsed ? '0 0 26px' : localCollapsed ? '1 1 0' : `0 0 ${(1 - localRatio) * 100}%`, minHeight: syncCollapsed ? 26 : 80, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <PanelHdr title="同步区" collapsed={syncCollapsed} onToggle={() => setSyncCollapsed(!syncCollapsed)}
          actions={<div style={{ display: 'flex', gap: 2 }}>
            {workspacePath && <>
              <IcoBtn title="根目录新建文件" onClick={() => doCreateFile(workspacePath, true)}><PlusIcon /></IcoBtn>
              <IcoBtn title="根目录新建文件夹" onClick={() => doCreateFolder(workspacePath, true)}><FldPlusIcon /></IcoBtn>
            </>}
            {hasConflict && <IcoBtn title="放弃合并" onClick={handleMergeAbort} color="var(--danger)"><XIcon /></IcoBtn>}
            {showPull && !hasConflict && <IcoBtn title="拉取远程更新" onClick={handlePull}>{pulling ? <Spinner /> : <DownIcon />}</IcoBtn>}
          </div>} />
        {!syncCollapsed && (
          <div
            style={{ flex: 1, overflow: 'auto', minHeight: 0, animation: 'fadeIn 180ms ease-out' }}
            onContextMenu={(e) => {
              // Allow root-level create even when tree is non-empty
              if (syncFolderPath && isRepoReady && syncTree.length > 0 && e.target === e.currentTarget) {
                e.preventDefault();
                showContextMenu(e.clientX, e.clientY, ctxBlankSync());
              }
            }}
          >
            {hasConflict && <div style={{ margin: '0 8px 6px', padding: '8px 10px', borderRadius: 6, background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)', fontSize: 11, color: 'var(--danger)' }}><div style={{ fontWeight: 600, marginBottom: 4 }}>存在未解决冲突</div>{conflictFiles.map((f: string) => <div key={f} onClick={() => syncFolderPath && openFile(`${syncFolderPath}/${f}`)} style={{ cursor: 'pointer', textDecoration: 'underline', marginBottom: 2 }}>{f}</div>)}</div>}
            {!isRepoReady && syncFolderPath && <Hint text="同步区初始化中..." />}
            {isRepoReady && !hasRemote && <Hint text="配置远端后可同步" />}
            {workspacePath ? (
              syncTree.length > 0 ? <TreeView nodes={syncTree} isSync={true} /> : <Hint text="同步区暂无文件" onContext={ctxBlankSync} />
            ) : <Hint text="工作区未配置" />}
          </div>
        )}
      </div>
    </div>
      {/* Trash entry — fixed footer */}
      <div style={{ 
        flexShrink: 0, 
        borderTop: '1px solid var(--border)',
        padding: '4px 8px',
        display: 'flex',
        alignItems: 'center',
        height: 30,
        cursor: 'pointer',
        userSelect: 'none',
        fontSize: 13,
        color: 'var(--text-secondary)',
        transition: 'background-color var(--motion-fast) var(--motion-ease)',
      }}
        onClick={() => openModal('trash')}
        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)'; }}
        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
      >
        <TrashIcon />
        <span style={{ marginLeft: 6 }}>回收站</span>
      </div>
    </>
  );
}

// ── Trash icon ──
function TrashIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: 0.5 }}><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" /><line x1="10" y1="11" x2="10" y2="17" /><line x1="14" y1="11" x2="14" y2="17" /></svg>; }

// ── Panel header ──
function PanelHdr({ title, collapsed, onToggle, actions }: { title: string; collapsed: boolean; onToggle: () => void; actions?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', height: 26, padding: '0 4px 0 4px', flexShrink: 0, cursor: 'pointer', userSelect: 'none', transition: 'background-color var(--motion-fast) var(--motion-ease)' }} onClick={onToggle}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)'; }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}>
      <span style={{ width: 16, display: 'flex', justifyContent: 'center', flexShrink: 0 }}><span style={{ fontSize: 10, color: 'var(--text-muted)', transform: collapsed ? 'rotate(-90deg)' : 'none', transition: 'transform var(--motion-fast) var(--motion-ease)', display: 'inline-block' }}>▼</span></span>
      <span style={{ flex: 1, fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.3px', marginLeft: 2 }}>{title}</span>
      <div style={{ display: 'flex', gap: 2, flexShrink: 0 }} onClick={e => e.stopPropagation()}>{actions}</div>
    </div>
  );
}
function IcoBtn({ title, onClick, children, color }: { title: string; onClick: () => void; children: React.ReactNode; color?: string }) {
  return <button onClick={onClick} title={title} style={{ width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 4, background: 'transparent', border: 'none', color: color || 'var(--text-muted)', cursor: 'pointer', opacity: 0.7 }}
    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)'; (e.currentTarget as HTMLElement).style.opacity = '1'; }}
    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; (e.currentTarget as HTMLElement).style.opacity = '0.7'; }}>{children}</button>;
}
function Hint({ text, onContext }: { text: string; onContext?: () => Array<{ label?: string; action?: () => void; separator?: boolean; disabled?: boolean }> }) {
  return <div style={{ padding: '4px 8px 4px 24px', color: 'var(--text-muted)', fontSize: 12, userSelect: 'none' }}
    onContextMenu={onContext ? e => { e.preventDefault(); showContextMenu(e.clientX, e.clientY, onContext()); } : undefined}>{text}</div>;
}
function DocIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: 0.5 }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>; }
function FldIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5" style={{ flexShrink: 0, opacity: 0.6 }}><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg>; }
function DownIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>; }
function XIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>; }
function Spinner() { return <span style={{ display: 'inline-block', width: 10, height: 10, border: '2px solid var(--text-muted)', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />; }
function PlusIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>; }
function FldPlusIcon() { return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>; }

import React from 'react';
