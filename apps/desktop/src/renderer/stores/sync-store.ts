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

  setStatus: (status: SyncStatus) => void;
  setSyncFolderPath: (path: string | null) => void;
  setGitConfigured: (configured: boolean) => void;
  setLastSyncResult: (result: SyncResult | null) => void;
  setRepoStatus: (status: GitRepoStatus | null) => void;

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

export const useSyncStore = create<SyncStore>((set, get) => ({
  status: 'not_configured',
  syncFolderPath: loadSettings().path,
  gitConfigured: !!loadSettings().config,
  lastSyncResult: null,
  repoStatus: null,

  setStatus: (status) => set({ status }),
  setSyncFolderPath: (path) => set({ syncFolderPath: path }),
  setGitConfigured: (configured) => set({ gitConfigured: configured }),
  setLastSyncResult: (result) => set({ lastSyncResult: result }),
  setRepoStatus: (status) => set({ repoStatus: status }),

  detectGit: async () => {
    try {
      const info = await desktopApi.git.detect();
      return info.type !== 'none';
    } catch {
      return false;
    }
  },

  refreshStatus: async () => {
    const { syncFolderPath } = get();
    if (!syncFolderPath) return;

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
        status: 'synced',
      });
      return true;
    } catch {
      set({ status: 'error' });
      return false;
    }
  },

  configureLocal: async (config: GitConfig, localPath: string) => {
    try {
      await desktopApi.git.status(localPath);
      saveSettings({ ...config, syncFolderPath: localPath });
      set({
        syncFolderPath: localPath,
        gitConfigured: true,
        status: 'synced',
      });
      return true;
    } catch {
      saveSettings({ ...config, syncFolderPath: localPath });
      set({
        syncFolderPath: localPath,
        gitConfigured: true,
        status: 'synced',
      });
      return true;
    }
  },
}));