import { create } from 'zustand';
import { desktopApi, type OpenedFile } from '../api';
import { useSyncStore } from './sync-store';
import { useEditorStore } from './editor-store';
import { extractTrackedContentStatus, buildTrackedStatusUpdate, normalizeSyncRelPath } from '../lib/fileSyncStatus';
import { useModalStore } from './modal-store';

function hashContent(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(36);
}

function countWords(content: string): number {
  const text = content.replace(/[#*`\[\]()>|-]/g, ' ').trim();
  if (!text) return 0;
  return text.split(/\s+/).length;
}

let untitledCounter = 0;
let isSaving = false;

export async function refreshTrackedDocStatus(docId: string, syncRelPath: string) {
  const normalizedSyncRelPath = normalizeSyncRelPath(syncRelPath);
  const expectedActiveId = useDocumentStore.getState().activeDocumentId;
  try {
    const status = await desktopApi.binding.refreshTrackedStatus(normalizedSyncRelPath);
    const contentStatus = extractTrackedContentStatus(status);
    useDocumentStore.setState((state) => {
      // Race guard: skip active pointer update if user switched tabs during refresh
      const update = buildTrackedStatusUpdate(docId, expectedActiveId, state.activeDocumentId, contentStatus);
      if (!update) {
        // Active doc changed — silently update only the doc's contentSyncStatus, don't touch activeDocument
        const openDocuments = state.openDocuments.map((d) =>
          d.id === docId ? { ...d, contentSyncStatus: contentStatus } : d,
        );
        return { openDocuments };
      }
      const openDocuments = state.openDocuments.map((d) =>
        d.id === update.docId ? { ...d, contentSyncStatus: update.contentStatus as OpenDocumentState['contentSyncStatus'] } : d,
      );
      const activeDocument = openDocuments.find((d) => d.id === state.activeDocumentId) || null;
      return { openDocuments, activeDocument };
    });
  } catch {
    // Binding service not available or refresh failed — leave as-is
  }
}

/**
 * Complete tracked-sync flow: materialize source to baseline, execute git sync, refresh status.
 * Call this from any sync trigger point when the active document may be a tracked document.
 * Safe to call with null/undefined syncRelPath — no-ops the materialize/refresh steps.
 */
export async function syncWithTrackedMaterialize(syncRelPath: string | null | undefined) {
  const normalizedSyncRelPath = normalizeSyncRelPath(syncRelPath);
  if (normalizedSyncRelPath) {
    try { await desktopApi.binding.writeToBaseline(normalizedSyncRelPath); } catch { /* non-critical */ }
  }
  await useSyncStore.getState().syncNow();
  const doc = useDocumentStore.getState().activeDocument;
  if (doc?.syncRelPath) {
    refreshTrackedDocStatus(doc.id, doc.syncRelPath);
  }
}

function nextUntitledName(openDocs: { fileName: string }[]): string {
  untitledCounter++;
  const base = '未命名';
  const candidate = untitledCounter === 1 ? `${base}.md` : `${base}-${untitledCounter}.md`;
  const exists = openDocs.some((d) => d.fileName === candidate);
  if (exists) return nextUntitledName(openDocs);
  return candidate;
}

export interface OpenDocumentState {
  id: string;
  filePath: string | null;
  fileName: string;
  content: string;
  savedContentHash: string;
  isDirty: boolean;
  isUntitled: boolean;
  isInSyncFolder: boolean;
  syncStatus: string;
  wordCount: number;
  // Binding identity fields
  documentId?: string;
  syncRelPath?: string | null;
  syncAbsPath?: string | null;
  workspacePath?: string | null;
  sourceKind?: 'workspace' | 'external' | null;
  sourcePath?: string | null;
  contentSyncStatus?: 'synced' | 'unsynced' | 'missing_source' | 'unsynced_file';
}

interface DocumentStore {
  openDocuments: OpenDocumentState[];
  activeDocumentId: string | null;
  activeDocument: OpenDocumentState | null;
  loading: boolean;
  error: string | null;

  openFile: (filePath: string) => Promise<void>;
  openTrackedSyncDocument: (syncRelPath: string) => Promise<void>;
  closeFile: (id: string, skipSaveCheck?: boolean) => Promise<boolean>;
  setActiveDocument: (id: string) => void;
  updateContent: (id: string, content: string) => void;
  saveActiveDocument: () => Promise<boolean>;
  saveActiveDocumentAs: () => Promise<boolean>;
  createUntitled: () => void;
  recomputeSyncMembership: () => Promise<void>;
  clearError: () => void;
}

export const useDocumentStore = create<DocumentStore>((set, get) => ({
  openDocuments: [],
  activeDocumentId: null,
  activeDocument: null,
  loading: false,
  error: null,

  createUntitled: () => {
    const { openDocuments } = get();
    const fileName = nextUntitledName(openDocuments);
    const id = `untitled://${untitledCounter}`;
    const doc: OpenDocumentState = {
      id,
      filePath: null,
      fileName,
      content: '',
      savedContentHash: hashContent(''),
      isDirty: false,
      isUntitled: true,
      isInSyncFolder: false,
      syncStatus: 'unsynced_file',
      wordCount: 0,
    };
    set({
      openDocuments: [...openDocuments, doc],
      activeDocumentId: doc.id,
      activeDocument: doc,
    });
    // New untitled file → switch to hybrid mode for editing
    useEditorStore.getState().setMode('hybrid');
  },

  openFile: async (filePath: string) => {
    set({ loading: true, error: null });
    try {
      const file = await desktopApi.file.open(filePath);
      const syncFolderPath = useSyncStore.getState().syncFolderPath;
      const isInSync = syncFolderPath
        ? await desktopApi.file.isInSyncFolder(filePath, syncFolderPath).catch(() => false)
        : false;

      const doc: OpenDocumentState = {
        id: file.filePath,
        filePath: file.filePath,
        fileName: file.fileName,
        content: file.content,
        savedContentHash: file.hash,
        isDirty: false,
        isUntitled: false,
        isInSyncFolder: isInSync,
        syncStatus: isInSync ? 'synced' : 'unsynced_file',
        wordCount: countWords(file.content),
      };

      const { openDocuments } = get();
      const existing = openDocuments.find((d) => d.id === doc.id);
      if (existing) {
        set({ activeDocumentId: existing.id, activeDocument: existing, loading: false });
        useEditorStore.getState().setActiveOutlineId(null);
        return;
      }

      set({
        openDocuments: [...openDocuments, doc],
        activeDocumentId: doc.id,
        activeDocument: doc,
        loading: false,
      });
      useEditorStore.getState().setActiveOutlineId(null);
    } catch (e) {
      set({ loading: false, error: (e as Error).message });
    }
  },

  openTrackedSyncDocument: async (syncRelPath: string) => {
    set({ loading: true, error: null });
    try {
      const normalizedSyncRelPath = normalizeSyncRelPath(syncRelPath);
      const tracked = await desktopApi.binding.openSyncDocument(normalizedSyncRelPath);
      const file = await desktopApi.file.open(tracked.sourceAbsPath);

      const doc: OpenDocumentState = {
        id: `tracked:${normalizedSyncRelPath}`,
        filePath: file.filePath,
        fileName: file.fileName,
        content: file.content,
        savedContentHash: file.hash,
        isDirty: false,
        isUntitled: false,
        isInSyncFolder: true,
        syncStatus: 'synced',
        wordCount: countWords(file.content),
        documentId: `sync:${normalizedSyncRelPath}`,
        syncRelPath: normalizedSyncRelPath,
        syncAbsPath: tracked.syncAbsPath,
        workspacePath: tracked.workspaceAbsPath,
        sourceKind: tracked.sourceKind,
        sourcePath: tracked.sourceAbsPath,
        contentSyncStatus: undefined,
      };

      const { openDocuments } = get();
      const existing = openDocuments.find((d) => d.id === doc.id);
      if (existing) {
        set({ activeDocumentId: existing.id, activeDocument: existing, loading: false });
        useEditorStore.getState().setActiveOutlineId(null);
        // Refresh tracked status even for already-open tracked tab
        refreshTrackedDocStatus(existing.id, normalizedSyncRelPath);
        return;
      }

      set({
        openDocuments: [...openDocuments, doc],
        activeDocumentId: doc.id,
        activeDocument: doc,
        loading: false,
      });
      useEditorStore.getState().setActiveOutlineId(null);

      // Immediately refresh tracked status for content hash
      refreshTrackedDocStatus(doc.id, normalizedSyncRelPath);
    } catch (e) {
      set({ loading: false, error: (e as Error).message });
    }
  },

  closeFile: async (id: string, skipSaveCheck?: boolean) => {
    const { openDocuments } = get();
    const doc = openDocuments.find((d) => d.id === id);
    if (!doc) return true;

    if (doc.isDirty) {
      if (!skipSaveCheck) {
        return false; // caller should show unsaved dialog
      }
      // skipSaveCheck with dirty doc — file about to be trashed, warn about lost unsaved changes
      useModalStore.getState().openModal('unsaved-changes', { reason: 'trash' });
    }

    const remaining = openDocuments.filter((d) => d.id !== id);
    const newActiveId = remaining.length > 0
      ? (remaining.find((r) => r.id === get().activeDocumentId)?.id || remaining[0].id)
      : null;
    const newActiveDocument = newActiveId
      ? remaining.find((d) => d.id === newActiveId) || null
      : null;

    set({ openDocuments: remaining, activeDocumentId: newActiveId, activeDocument: newActiveDocument });
    useEditorStore.getState().setActiveOutlineId(null);
    useEditorStore.getState().setOutline([]);
    return true;
  },

  setActiveDocument: (id: string) => {
    const activeDocument = get().openDocuments.find((d) => d.id === id) || null;
    set({ activeDocumentId: id, activeDocument });
    useEditorStore.getState().setActiveOutlineId(null);
    useEditorStore.getState().setOutline([]);
    // Refresh tracked status when switching to a tracked document
    if (activeDocument?.syncRelPath) {
      refreshTrackedDocStatus(activeDocument.id, activeDocument.syncRelPath);
    }
  },

  updateContent: (id: string, content: string) => {
    set((state) => {
      const openDocuments = state.openDocuments.map((d) =>
        d.id === id
          ? {
              ...d,
              content,
              isDirty: hashContent(content) !== d.savedContentHash,
              wordCount: countWords(content),
            }
          : d,
      );
      const activeDocument = openDocuments.find((d) => d.id === state.activeDocumentId) || null;
      return { openDocuments, activeDocument };
    });
  },

  saveActiveDocument: async () => {
    if (isSaving) return false;
    const { activeDocument } = get();
    if (!activeDocument) return false;

    // Untitled or missing filePath → Save As
    if (activeDocument.isUntitled || !activeDocument.filePath) {
      return get().saveActiveDocumentAs();
    }

    isSaving = true;
    set({ error: null });
    try {
      await desktopApi.file.save(activeDocument.filePath, activeDocument.content);
      const newHash = hashContent(activeDocument.content);
      set((state) => {
        const openDocuments = state.openDocuments.map((d) =>
          d.id === activeDocument.id
            ? { ...d, savedContentHash: newHash, isDirty: false }
            : d,
        );
        const nextActiveDocument = openDocuments.find((d) => d.id === state.activeDocumentId) || null;
        return { openDocuments, activeDocument: nextActiveDocument };
      });

      if (activeDocument.isInSyncFolder) {
        useSyncStore.getState().refreshStatus();
      }

      // Refresh tracked document status after save
      if (activeDocument.syncRelPath) {
        refreshTrackedDocStatus(activeDocument.id, activeDocument.syncRelPath);
      }

      return true;
    } catch (e) {
      set({ error: (e as Error).message });
      return false;
    } finally {
      isSaving = false;
    }
  },

  saveActiveDocumentAs: async () => {
    if (isSaving) return false;
    const { activeDocument } = get();
    if (!activeDocument) return false;

    isSaving = true;
    set({ error: null });
    try {
      const defaultPath = activeDocument.filePath || activeDocument.fileName;
      const filePath = await desktopApi.dialog.saveFile(defaultPath);
      if (!filePath) { isSaving = false; return false; } // user cancelled

      await desktopApi.file.save(filePath, activeDocument.content);

      const syncFolderPath = useSyncStore.getState().syncFolderPath;
      const isInSync = syncFolderPath
        ? await desktopApi.file.isInSyncFolder(filePath, syncFolderPath).catch(() => false)
        : false;

      const fileName = filePath.split(/[/\\]/).pop() || filePath;
      const newHash = hashContent(activeDocument.content);

      set((state) => {
        const openDocuments = state.openDocuments.map((d) =>
          d.id === activeDocument.id
            ? {
                ...d,
                id: filePath,
                filePath,
                fileName,
                savedContentHash: newHash,
                isDirty: false,
                isUntitled: false,
                isInSyncFolder: isInSync,
                syncStatus: isInSync ? 'synced' : 'unsynced_file',
              }
            : d,
        );
        const newId = state.activeDocumentId === activeDocument.id ? filePath : state.activeDocumentId;
        const nextActiveDocument = openDocuments.find((d) => d.id === newId) || null;
        return { openDocuments, activeDocumentId: newId, activeDocument: nextActiveDocument };
      });

      if (isInSync) {
        useSyncStore.getState().bumpFileTreeVersion();
        useSyncStore.getState().refreshStatus();
      }

      return true;
    } catch (e) {
      set({ error: (e as Error).message });
      return false;
    } finally {
      isSaving = false;
    }
  },

  recomputeSyncMembership: async () => {
    const syncFolderPath = useSyncStore.getState().syncFolderPath;
    if (!syncFolderPath) return;
    const { openDocuments } = get();
    for (const doc of openDocuments) {
      if (doc.isUntitled || !doc.filePath) continue;
      try {
        const isInSync = await desktopApi.file.isInSyncFolder(doc.filePath, syncFolderPath);
        if (isInSync !== doc.isInSyncFolder) {
          set((state) => ({
            openDocuments: state.openDocuments.map((d) =>
              d.id === doc.id ? { ...d, isInSyncFolder: isInSync, syncStatus: isInSync ? 'synced' : 'unsynced_file' } : d
            ),
            activeDocument: state.activeDocument?.id === doc.id
              ? { ...state.activeDocument, isInSyncFolder: isInSync, syncStatus: isInSync ? 'synced' : 'unsynced_file' }
              : state.activeDocument,
          }));
        }
      } catch { /* skip */ }
    }
  },

  clearError: () => set({ error: null }),
}));
