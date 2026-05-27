import { create } from 'zustand';
import { desktopApi, type GitConfig, type GitRepoStatus, type SyncResult } from '../api';

type SyncStatus =
  | 'not_configured'
  | 'unsynced_file'
  | 'synced'
  | 'local_modified'
  | 'syncing'
  | 'conflict'
  | 'error';

interface SyncStore {
  status: SyncStatus;
  syncFolderPath: string | null;
  gitConfigured: boolean;
  lastSyncResult: SyncResult | null;
  repoStatus: GitRepoStatus | null;
  fileTreeVersion: number;

  setStatus: (status: SyncStatus) => void;
  setSyncFolderPath: (path: string | null) => void;
  setGitConfigured: (configured: boolean) => void;
  setLastSyncResult: (result: SyncResult | null) => void;
  setRepoStatus: (status: GitRepoStatus | null) => void;
  bumpFileTreeVersion: () => void;

  detectGit: () => Promise<boolean>;
  refreshStatus: () => Promise<void>;
  syncNow: () => Promise<SyncResult | null>;
  configureAndClone: (config: GitConfig, localPath: string) => Promise<boolean>;
  configureLocal: (config: GitConfig, localPath: string) => Promise<boolean>;
}

function loadSettings(): { config: GitConfig | null; path: string | null } {
  try {
    const raw = localStorage.getItem('doc.sync-settings');
    if (raw) {
      const parsed = JSON.parse(raw);
      return { config: parsed, path: parsed.syncFolderPath || null };
    }
  } catch { /* not configured */ }
  return { config: null, path: null };
}

function saveSettings(config: GitConfig): void {
  localStorage.setItem('doc.sync-settings', JSON.stringify(config));
}

const initialSettings = loadSettings();

export const useSyncStore = create<SyncStore>((set, get) => ({
  status: initialSettings.path ? 'synced' : 'not_configured',
  syncFolderPath: initialSettings.path,
  gitConfigured: !!initialSettings.config,
  lastSyncResult: null,
  repoStatus: null,
  fileTreeVersion: 0,

  setStatus: (status) => set({ status }),
  setSyncFolderPath: (path) => set({ syncFolderPath: path }),
  setGitConfigured: (configured) => set({ gitConfigured: configured }),
  setLastSyncResult: (result) => set({ lastSyncResult: result }),
  setRepoStatus: (status) => set({ repoStatus: status }),
  bumpFileTreeVersion: () => set((s) => ({ fileTreeVersion: s.fileTreeVersion + 1 })),

  detectGit: async () => {
    try {
      const info = await desktopApi.git.detect();
      return info.type !== 'none';
    } catch {
      return false;
    }
  },

  refreshStatus: async () => {
    const { syncFolderPath, gitConfigured } = get();
    if (!syncFolderPath) {
      set({ status: 'not_configured', repoStatus: null });
      return;
    }

    if (!gitConfigured) {
      set({ status: 'not_configured', repoStatus: null });
      return;
    }

    try {
      const repoStatus = await desktopApi.git.status(syncFolderPath);
      set({ repoStatus });

      if (repoStatus.status === 'conflict') set({ status: 'conflict' });
      else if (repoStatus.status === 'local_modified') set({ status: 'local_modified' });
      else set({ status: 'synced' });
    } catch {
      set({ status: 'error' });
    }
  },

  syncNow: async () => {
    const { syncFolderPath } = get();
    const settings = loadSettings();
    if (!syncFolderPath || !settings.config) return null;

    set({ status: 'syncing' });
    try {
      const result = await desktopApi.git.sync(syncFolderPath, settings.config);
      set({ lastSyncResult: result });

      if (result.status === 'success') set({ status: 'synced' });
      else if (result.status === 'conflict') set({ status: 'conflict' });
      else if (result.status === 'no_changes') set({ status: 'synced' });
      else set({ status: 'error' });

      // Refresh full status after sync
      try {
        const repoStatus = await desktopApi.git.status(syncFolderPath);
        set({ repoStatus });
      } catch { /* keep existing repoStatus */ }

      return result;
    } catch {
      set({ status: 'error' });
      return null;
    }
  },

  configureAndClone: async (config: GitConfig, localPath: string) => {
    set({ status: 'syncing' });
    try {
      await desktopApi.git.clone(config.remoteUrl, localPath, config);
      saveSettings({ ...config, syncFolderPath: localPath });
      set({
        syncFolderPath: localPath,
        gitConfigured: true,
      });
      // Refresh actual git status after clone
      await get().refreshStatus();
      return true;
    } catch {
      set({ status: 'error' });
      return false;
    }
  },

  configureLocal: async (config: GitConfig, localPath: string) => {
    try {
      // Verify it's a valid git repo
      await desktopApi.git.status(localPath);
      saveSettings({ ...config, syncFolderPath: localPath });
      set({
        syncFolderPath: localPath,
        gitConfigured: true,
      });
      // Refresh actual git status
      await get().refreshStatus();
      return true;
    } catch {
      // Not a git repo doesn't mean failure — user might configure first, repo later
      saveSettings({ ...config, syncFolderPath: localPath });
      set({
        syncFolderPath: localPath,
        gitConfigured: true,
      });
      await get().refreshStatus();
      return true;
    }
  },
}));
