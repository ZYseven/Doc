import { create } from 'zustand';
import { desktopApi, type GitConfig, type GitRepoStatus, type SyncResult, type PullResult } from '../api';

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
  hasRemoteConfigured: boolean;
  isGitRepoReady: boolean;
  lastSyncResult: SyncResult | null;
  repoStatus: GitRepoStatus | null;
  fileTreeVersion: number;
  localFolderPath: string | null;

  setStatus: (status: SyncStatus) => void;
  setSyncFolderPath: (path: string | null) => void;
  setLocalFolderPath: (path: string | null) => void;
  setGitConfigured: (configured: boolean) => void;
  setHasRemoteConfigured: (v: boolean) => void;
  setIsGitRepoReady: (v: boolean) => void;
  setLastSyncResult: (result: SyncResult | null) => void;
  setRepoStatus: (status: GitRepoStatus | null) => void;
  bumpFileTreeVersion: () => void;

  detectGit: () => Promise<boolean>;
  refreshStatus: () => Promise<void>;
  checkGitRepoReady: () => Promise<void>;
  syncNow: () => Promise<SyncResult | null>;
  pullLatest: () => Promise<PullResult | null>;
  configureAndClone: (config: GitConfig, localPath: string) => Promise<boolean>;
  configureLocal: (config: GitConfig, localPath: string) => Promise<boolean>;
  initFromSettings: () => Promise<void>;
}

export const useSyncStore = create<SyncStore>((set, get) => ({
  status: 'not_configured',
  syncFolderPath: null,
  gitConfigured: false,
  hasRemoteConfigured: false,
  isGitRepoReady: false,
  lastSyncResult: null,
  repoStatus: null,
  fileTreeVersion: 0,
  localFolderPath: null,

  setStatus: (status) => set({ status }),
  setSyncFolderPath: (path) => set({ syncFolderPath: path }),
  setLocalFolderPath: (path) => set({ localFolderPath: path }),
  setGitConfigured: (configured) => set({ gitConfigured: configured }),
  setHasRemoteConfigured: (v) => set({ hasRemoteConfigured: v }),
  setIsGitRepoReady: (v) => set({ isGitRepoReady: v }),
  setLastSyncResult: (result) => set({ lastSyncResult: result }),
  setRepoStatus: (status) => set({ repoStatus: status }),
  bumpFileTreeVersion: () => set((s) => ({ fileTreeVersion: s.fileTreeVersion + 1 })),

  initFromSettings: async () => {
    try {
      const config = await desktopApi.settings.get();
      if (config?.sync?.repoPath) {
        const repoPath = config.sync.repoPath;
        const hasRemote = !!(config.sync?.remoteUrl);
        set({
          syncFolderPath: repoPath,
          gitConfigured: true,
          hasRemoteConfigured: hasRemote,
        });

        if (hasRemote) {
          // Clone-first: ensure sync repo is ready (clone if needed)
          const gitConfig = {
            remoteUrl: config.sync.remoteUrl || '',
            username: config.sync.username || 'Doc User',
            email: config.sync.email || 'doc@local',
            token: config.sync.token,
            deviceName: config.sync.deviceName || 'Desktop',
            defaultBranch: config.sync.defaultBranch || 'main',
          };

          try {
            const result = await desktopApi.git.ensureSyncRepo(repoPath, gitConfig);
            console.log('[sync] ensureSyncRepo:', result.status, result.message || '');
            if (result.status === 'cloned' || result.status === 'ready') {
              set({ isGitRepoReady: true });
              await get().refreshStatus();
            } else if (result.status === 'no_remote') {
              set({ isGitRepoReady: false, status: 'not_configured' });
            } else {
              set({ isGitRepoReady: false, status: 'error' });
            }
          } catch {
            set({ isGitRepoReady: false, status: 'error' });
          }
        } else {
          // No remote — don't check git repo, don't refresh status
          set({ isGitRepoReady: false, status: 'not_configured' });
        }
      }
    } catch (e) {
      console.error('[sync] initFromSettings failed:', e);
    }
  },

  checkGitRepoReady: async () => {
    const { syncFolderPath: repoPath } = get();
    if (!repoPath) {
      set({ isGitRepoReady: false });
      return;
    }
    try {
      const ready = await desktopApi.git.isRepo(repoPath);
      set({ isGitRepoReady: ready });
    } catch (e) {
      console.error('[sync] checkGitRepoReady failed:', e);
      set({ isGitRepoReady: false });
    }
  },

  detectGit: async () => {
    try {
      const info = await desktopApi.git.detect();
      return info.type !== 'none';
    } catch {
      return false;
    }
  },

  refreshStatus: async () => {
    const { syncFolderPath: syncFolderPath, gitConfigured, hasRemoteConfigured, isGitRepoReady } = get();
    if (!syncFolderPath) {
      set({ status: 'not_configured', repoStatus: null });
      return;
    }

    if (!gitConfigured || !hasRemoteConfigured) {
      set({ status: 'not_configured', repoStatus: null });
      return;
    }

    if (!isGitRepoReady) {
      set({ status: 'not_configured', repoStatus: null });
      return;
    }

    try {
      const repoStatus = await desktopApi.git.status(syncFolderPath);
      set({ repoStatus });

      if (repoStatus.status === 'conflict') set({ status: 'conflict' });
      else if (repoStatus.status === 'local_modified') set({ status: 'local_modified' });
      else set({ status: 'synced' });
    } catch (e) {
      console.error('[sync] refreshStatus failed:', e);
      set({ status: 'error' });
    }
  },

  syncNow: async () => {
    const { syncFolderPath: syncFolderPath } = get();
    if (!syncFolderPath) return null;

    // Load git config from settings
    let gitConfig: GitConfig | null = null;
    try {
      const config = await desktopApi.settings.get();
      if (config?.sync?.remoteUrl) {
        gitConfig = {
          remoteUrl: config.sync.remoteUrl,
          username: config.sync.username || 'Doc User',
          email: config.sync.email || 'doc@local',
          token: config.sync.token,
          deviceName: config.sync.deviceName || 'Desktop',
          defaultBranch: config.sync.defaultBranch || 'main',
        };
      }
    } catch { /* use localStorage fallback */ }

    if (!gitConfig) {
      // Fallback to localStorage
      try {
        const raw = localStorage.getItem('doc.sync-settings');
        if (raw) gitConfig = JSON.parse(raw);
      } catch { /* not configured */ }
    }

    if (!gitConfig) return null;

    set({ status: 'syncing' });
    try {
      const result = await desktopApi.git.sync(syncFolderPath, gitConfig);
      set({ lastSyncResult: result });

      if (result.status === 'success') {
        // Push succeeded — refresh local status (no extra pull)
        try {
          const repoStatus = await desktopApi.git.status(syncFolderPath);
          set({ repoStatus });
          if (repoStatus.status === 'local_modified') set({ status: 'local_modified' });
          else if (repoStatus.status === 'conflict') set({ status: 'conflict' });
          else set({ status: 'synced' });
        } catch { set({ status: 'synced' }); }
        // Refresh file tree
        get().bumpFileTreeVersion();
      } else if (result.status === 'conflict') {
        set({ status: 'conflict' });
      } else if (result.status === 'no_changes') {
        set({ status: 'synced' });
      } else {
        set({ status: 'error' });
      }

      return result;
    } catch (e) {
      console.error('[sync] syncNow failed:', e);
      set({ status: 'error' });
      return null;
    }
  },

  pullLatest: async () => {
    const { syncFolderPath: syncFolderPath } = get();
    if (!syncFolderPath) return null;

    let gitConfig: GitConfig | null = null;
    try {
      const config = await desktopApi.settings.get();
      if (config?.sync?.remoteUrl) {
        gitConfig = {
          remoteUrl: config.sync.remoteUrl,
          username: config.sync.username || 'Doc User',
          email: config.sync.email || 'doc@local',
          token: config.sync.token,
          deviceName: config.sync.deviceName || 'Desktop',
          defaultBranch: config.sync.defaultBranch || 'main',
        };
      }
    } catch { /* fallback */ }

    if (!gitConfig) {
      try {
        const raw = localStorage.getItem('doc.sync-settings');
        if (raw) gitConfig = JSON.parse(raw);
      } catch { /* not configured */ }
    }

    if (!gitConfig) return null;

    set({ status: 'syncing' });
    try {
      const result = await desktopApi.git.pullLatest(syncFolderPath, gitConfig);

      if (result.status === 'conflict') {
        set({ status: 'conflict', lastSyncResult: null });
      } else {
        // Refresh full status
        await get().refreshStatus();
        get().bumpFileTreeVersion();
      }

      return result;
    } catch (e) {
      console.error('[sync] pullLatest failed:', e);
      set({ status: 'error' });
      return null;
    }
  },

  configureAndClone: async (config: GitConfig, localPath: string) => {
    set({ status: 'syncing' });
    try {
      await desktopApi.git.clone(config.remoteUrl, localPath, config);
      await desktopApi.settings.update({
        sync: {
          repoPath: localPath,
          remoteUrl: config.remoteUrl,
          username: config.username,
          email: config.email,
          token: config.token,
          deviceName: config.deviceName,
          defaultBranch: config.defaultBranch,
        },
      });
      set({
        syncFolderPath: localPath,
        gitConfigured: true,
      });
      await get().refreshStatus();
      return true;
    } catch {
      set({ status: 'error' });
      return false;
    }
  },

  configureLocal: async (config: GitConfig, localPath: string) => {
    try {
      await desktopApi.git.status(localPath);
      await desktopApi.settings.update({
        sync: {
          repoPath: localPath,
          remoteUrl: config.remoteUrl,
          username: config.username,
          email: config.email,
          token: config.token,
          deviceName: config.deviceName,
          defaultBranch: config.defaultBranch,
        },
      });
      set({
        syncFolderPath: localPath,
        gitConfigured: true,
      });
      await get().refreshStatus();
      return true;
    } catch {
      await desktopApi.settings.update({
        sync: {
          repoPath: localPath,
          remoteUrl: config.remoteUrl,
          username: config.username,
          email: config.email,
          token: config.token,
          deviceName: config.deviceName,
          defaultBranch: config.defaultBranch,
        },
      });
      set({
        syncFolderPath: localPath,
        gitConfigured: true,
      });
      await get().refreshStatus();
      return true;
    }
  },
}));