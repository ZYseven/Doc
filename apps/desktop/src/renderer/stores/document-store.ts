import { create } from 'zustand';
import { desktopApi, type OpenedFile } from '../api';
import { useSyncStore } from './sync-store';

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

export interface OpenDocumentState {
  id: string;
  filePath: string;
  fileName: string;
  content: string;
  savedContentHash: string;
  isDirty: boolean;
  isInSyncFolder: boolean;
  syncStatus: string;
  wordCount: number;
}

interface DocumentStore {
  openDocuments: OpenDocumentState[];
  activeDocumentId: string | null;
  activeDocument: OpenDocumentState | null;
  loading: boolean;
  error: string | null;

  openFile: (filePath: string) => Promise<void>;
  closeFile: (id: string, skipSaveCheck?: boolean) => Promise<boolean>;
  setActiveDocument: (id: string) => void;
  updateContent: (id: string, content: string) => void;
  saveActiveDocument: () => Promise<boolean>;
  recomputeSyncMembership: () => Promise<void>;
  clearError: () => void;
}

export const useDocumentStore = create<DocumentStore>((set, get) => ({
  openDocuments: [],
  activeDocumentId: null,
  activeDocument: null,
  loading: false,
  error: null,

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
        isInSyncFolder: isInSync,
        syncStatus: isInSync ? 'synced' : 'unsynced_file',
        wordCount: countWords(file.content),
      };

      const { openDocuments } = get();
      const existing = openDocuments.find((d) => d.id === doc.id);
      if (existing) {
        set({ activeDocumentId: existing.id, activeDocument: existing, loading: false });
        return;
      }

      set({
        openDocuments: [...openDocuments, doc],
        activeDocumentId: doc.id,
        activeDocument: doc,
        loading: false,
      });
    } catch (e) {
      set({ loading: false, error: (e as Error).message });
    }
  },

  closeFile: async (id: string, skipSaveCheck?: boolean) => {
    const { openDocuments } = get();
    const doc = openDocuments.find((d) => d.id === id);
    if (!doc) return true;

    if (!skipSaveCheck && doc.isDirty) {
      return false; // caller should show unsaved dialog
    }

    const remaining = openDocuments.filter((d) => d.id !== id);
    const newActiveId = remaining.length > 0
      ? (remaining.find((r) => r.id === get().activeDocumentId)?.id || remaining[0].id)
      : null;
    const newActiveDocument = newActiveId
      ? remaining.find((d) => d.id === newActiveId) || null
      : null;

    set({ openDocuments: remaining, activeDocumentId: newActiveId, activeDocument: newActiveDocument });
    return true;
  },

  setActiveDocument: (id: string) => {
    const activeDocument = get().openDocuments.find((d) => d.id === id) || null;
    set({ activeDocumentId: id, activeDocument });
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
    const { activeDocument } = get();
    if (!activeDocument) return false;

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

      // Refresh sync status if file is in sync folder
      if (activeDocument.isInSyncFolder) {
        useSyncStore.getState().refreshStatus();
      }

      return true;
    } catch (e) {
      set({ error: (e as Error).message });
      return false;
    }
  },

  recomputeSyncMembership: async () => {
    const syncFolderPath = useSyncStore.getState().syncFolderPath;
    if (!syncFolderPath) return;
    const { openDocuments } = get();
    for (const doc of openDocuments) {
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
