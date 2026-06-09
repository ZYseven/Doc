import { app } from 'electron';
import fs from 'fs';
import path from 'path';

export interface DocAppConfig {
  version: number;
  appearance: {
    themeMode: 'system' | 'light' | 'dark';
    accentColor: string;
  };
  window: {
    width?: number;
    height?: number;
    x?: number;
    y?: number;
    maximized?: boolean;
  };
  workspace: {
    lastLocalFolderPath?: string;
    recentLocalFolderPaths: string[];
    recentFiles: Array<{
      filePath: string;
      fileName: string;
      lastOpenedAt: string;
      isInSyncRepo: boolean;
    }>;
    lastActiveFilePath?: string;
  };
  sidebar: {
    localPanelCollapsed: boolean;
    syncPanelCollapsed: boolean;
    width?: number;
  };
  sync: {
    repoPath: string;
    workspacePath?: string;
    remoteUrl?: string;
    username?: string;
    email?: string;
    token?: string;
    deviceName?: string;
    defaultBranch: string;
    lastSyncAt?: string;
  };
}

type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

const CURRENT_VERSION = 1;

function getDefaultConfig(userDataPath: string): DocAppConfig {
  return {
    version: CURRENT_VERSION,
    appearance: {
      themeMode: 'system',
      accentColor: '#7E6BE8',
    },
    window: {
      width: 1400,
      height: 900,
    },
    workspace: {
      recentLocalFolderPaths: [],
      recentFiles: [],
    },
    sidebar: {
      localPanelCollapsed: false,
      syncPanelCollapsed: false,
    },
    sync: {
      repoPath: path.join(app.getPath('home'), 'Doc', 'sync-repo'),
      workspacePath: path.join(app.getPath('home'), 'Doc', 'workspace'),
      defaultBranch: 'main',
    },
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function deepMerge(target: any, source: any): any {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    const sv = source[key];
    const tv = target[key];
    if (sv !== undefined) {
      if (sv !== null && typeof sv === 'object' && !Array.isArray(sv) && tv !== null && typeof tv === 'object' && !Array.isArray(tv)) {
        result[key] = deepMerge(tv, sv);
      } else {
        result[key] = sv;
      }
    }
  }
  return result;
}

export class SettingsService {
  private userDataPath: string;
  private configPath: string;

  constructor() {
    this.userDataPath = app.getPath('userData');
    this.configPath = path.join(this.userDataPath, 'config.json');
    this.ensureUserDataDir();
  }

  private ensureUserDataDir(): void {
    if (!fs.existsSync(this.userDataPath)) {
      fs.mkdirSync(this.userDataPath, { recursive: true });
    }
  }

  getUserDataPath(): string {
    return this.userDataPath;
  }

  getDefaultManagedDocRoot(): string {
    return path.join(app.getPath('home'), 'Doc');
  }

  getDefaultSyncRepoPath(): string {
    return path.join(app.getPath('home'), 'Doc', 'sync-repo');
  }

  getDefaultWorkspacePath(): string {
    return path.join(app.getPath('home'), 'Doc', 'workspace');
  }

  getConfiguredSyncPaths(config?: Pick<DocAppConfig, 'sync'> | null): { syncRepoPath: string; workspacePath: string } {
    const syncRepoPath = config?.sync?.repoPath || this.getDefaultSyncRepoPath();
    const workspacePath = config?.sync?.workspacePath || this.getDefaultWorkspacePath();
    return { syncRepoPath, workspacePath };
  }

  ensureManagedDocDirs(): { syncRepoPath: string; workspacePath: string } {
    const { syncRepoPath, workspacePath } = this.getConfiguredSyncPaths();
    return this.ensureDocDirs(syncRepoPath, workspacePath);
  }

  ensureDocDirs(syncRepoPath: string, workspacePath: string): { syncRepoPath: string; workspacePath: string } {
    if (!fs.existsSync(syncRepoPath)) {
      fs.mkdirSync(syncRepoPath, { recursive: true });
    }
    if (!fs.existsSync(workspacePath)) {
      fs.mkdirSync(workspacePath, { recursive: true });
    }
    return { syncRepoPath, workspacePath };
  }

  private loadRaw(): DocAppConfig | null {
    try {
      if (!fs.existsSync(this.configPath)) return null;
      const raw = fs.readFileSync(this.configPath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return parsed as DocAppConfig;
    } catch {
      // Corrupt JSON — backup and return null
      try {
        const ts = Date.now();
        const backupPath = this.configPath.replace('.json', `.corrupt.${ts}.json`);
        if (fs.existsSync(this.configPath)) {
          fs.copyFileSync(this.configPath, backupPath);
        }
      } catch { /* best effort */ }
      return null;
    }
  }

  private migrateFromLocalStorage(config: DocAppConfig): DocAppConfig {
    // localStorage migration is best-effort and handled in renderer via settings:update on first load
    // The renderer reads old localStorage and pushes to config.json
    return config;
  }

  async getConfig(): Promise<DocAppConfig> {
    const loaded = this.loadRaw();
    if (loaded) {
      // Migrate version if needed
      if (!loaded.version || loaded.version < CURRENT_VERSION) {
        loaded.version = CURRENT_VERSION;
        if (!(loaded as { sync?: unknown }).sync) {
          loaded.sync = { repoPath: this.getDefaultSyncRepoPath(), defaultBranch: 'main' };
        }
        // Ensure workspacePath is always present after migration
        if (!loaded.sync.workspacePath) {
          loaded.sync.workspacePath = this.getDefaultWorkspacePath();
        }
        if (!(loaded as { sidebar?: unknown }).sidebar) {
          loaded.sidebar = { localPanelCollapsed: false, syncPanelCollapsed: false };
        }
        this.saveConfig(loaded);
      }
      return loaded;
    }

    const defaults = getDefaultConfig(this.userDataPath);
    this.saveConfig(defaults);
    return defaults;
  }

  private saveConfig(config: DocAppConfig): void {
    this.ensureUserDataDir();
    fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2), 'utf-8');
  }

  async updateConfig(partial: DeepPartial<DocAppConfig>): Promise<DocAppConfig> {
    const current = await this.getConfig();
    const merged = deepMerge(current, partial) as DocAppConfig;
    merged.version = CURRENT_VERSION;
    this.saveConfig(merged);
    return merged;
  }

  async resetConfig(): Promise<DocAppConfig> {
    const defaults = getDefaultConfig(this.userDataPath);
    this.saveConfig(defaults);
    return defaults;
  }

  /** Ensure the default sync repo directory exists */
  ensureSyncRepoDir(): string {
    const repoPath = this.getDefaultSyncRepoPath();
    if (!fs.existsSync(repoPath)) {
      fs.mkdirSync(repoPath, { recursive: true });
    }
    return repoPath;
  }
}
