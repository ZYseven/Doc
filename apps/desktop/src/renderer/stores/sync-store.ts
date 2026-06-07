import { create } from 'zustand';
import { desktopApi, type GitConfig, type GitRepoStatus, type SyncResult, type PullResult } from '../api';

type SyncStatus =
  | 'not_configured'
  | 'no_remote'
  | 'unsynced_file'
  | 'synced'
  | 'local_modified'
  | 'ahead'
  | 'behind'
  | 'diverged'
  | 'syncing'
  | 'refreshing'
  | 'conflict'
  | 'error';

interface SyncStore {
  status: SyncStatus;
  syncFolderPath: string | null;
  gitConfigured: boolean;
  hasRemoteConfigured: boolean;
  isGitRepoReady: boolean;
  /** true while refreshStatus() is in-flight — used to show transient "已保存" state */
  statusRefreshing: boolean;
  lastSyncResult: SyncResult | null;
  repoStatus: GitRepoStatus | null;
  fileTreeVersion: number;
  localFolderPath: string | null;
  workspacePath: string | null;

  setStatus: (status: SyncStatus) => void;
  setSyncFolderPath: (path: string | null) => void;
  setLocalFolderPath: (path: string | null) => void;
  setWorkspacePath: (path: string | null) => void;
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
  statusRefreshing: false,
  lastSyncResult: null,
  repoStatus: null,
  fileTreeVersion: 0,
  localFolderPath: null,
  workspacePath: null,

  setStatus: (status) => set({ status }),
  setSyncFolderPath: (path) => set({ syncFolderPath: path }),
  setLocalFolderPath: (path) => set({ localFolderPath: path }),
  setWorkspacePath: (path) => set({ workspacePath: path }),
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
          workspacePath: config.sync.workspacePath || null,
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
          // No remote — set as no_remote (local repo only)
          set({ isGitRepoReady: false, status: 'no_remote' });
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
      set({ status: 'not_configured', repoStatus: null, statusRefreshing: false });
      return;
    }

    if (!gitConfigured) {
      set({ status: 'not_configured', repoStatus: null, statusRefreshing: false });
      return;
    }

    if (!isGitRepoReady) {
      set({ status: 'not_configured', repoStatus: null, statusRefreshing: false });
      return;
    }

    if (!hasRemoteConfigured) {
      set({ status: 'no_remote', repoStatus: null, statusRefreshing: false });
      return;
    }

    set({ statusRefreshing: true, status: 'refreshing' });
    try {
      const repoStatus = await desktopApi.git.status(syncFolderPath);
      set({ repoStatus, statusRefreshing: false });

      if (repoStatus.status === 'conflict' || repoStatus.conflictedFiles.length > 0) {
        set({ status: 'conflict' });
        return;
      }

      const { ahead, behind, hasUpstream, hasLocalChanges, hasUntrackedFiles } = repoStatus;

      if (!hasUpstream) {
        set({ status: 'no_remote' });
        return;
      }

      // Diverged: both ahead and behind
      if (ahead > 0 && behind > 0) {
        set({ status: 'diverged' });
        return;
      }

      // Ahead only: local commits not yet pushed
      if (ahead > 0) {
        set({ status: 'ahead' });
        return;
      }

      // Behind only: remote has new commits
      if (behind > 0) {
        set({ status: 'behind' });
        return;
      }

      // Working tree has local changes (not committed yet)
      if (hasLocalChanges || hasUntrackedFiles) {
        set({ status: 'local_modified' });
        return;
      }

      // All clear: ahead=0, behind=0, no local changes, no conflicts
      set({ status: 'synced' });
    } catch (e) {
      console.error('[sync] refreshStatus failed:', e);
      set({ status: 'error', statusRefreshing: false });
    }
  },

  syncNow: async () => {
    const { syncFolderPath: syncFolderPath, status } = get();
    if (!syncFolderPath) return null;

    // Guard concurrent sync
    if (status === 'syncing') {
      return get().lastSyncResult;
    }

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
        // Push succeeded — refresh to get new ahead/behind counts
        await get().refreshStatus();
        // Refresh file tree
        get().bumpFileTreeVersion();
      } else if (result.status === 'conflict') {
        set({ status: 'conflict' });
      } else if (result.status === 'no_changes') {
        await get().refreshStatus();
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
      const updatedConfig = await desktopApi.settings.update({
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
        workspacePath: updatedConfig?.sync?.workspacePath || null,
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
      const updatedConfig = await desktopApi.settings.update({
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
        workspacePath: updatedConfig?.sync?.workspacePath || null,
      });
      await get().refreshStatus();
      return true;
    } catch {
      const updatedConfig = await desktopApi.settings.update({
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
        workspacePath: updatedConfig?.sync?.workspacePath || null,
      });
      await get().refreshStatus();
      return true;
    }
  },
}));