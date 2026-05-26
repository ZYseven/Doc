import { execSync, exec } from 'child_process';
import path from 'path';

export interface GitProviderInfo {
  type: 'bundled' | 'system' | 'none';
  version?: string;
  path?: string;
}

export interface GitRepoStatus {
  repoPath: string;
  branch: string;
  headCommit?: string;
  hasLocalChanges: boolean;
  hasUntrackedFiles: boolean;
  hasRemoteChanges: boolean;
  conflictedFiles: string[];
  changedFiles: { path: string; status: string }[];
  status: string;
}

export interface SyncResult {
  status: 'success' | 'conflict' | 'error' | 'no_changes';
  pulled: boolean;
  committed: boolean;
  pushed: boolean;
  commitHash?: string;
  error?: string;
}

export interface GitConfig {
  remoteUrl: string;
  username: string;
  email: string;
  token?: string;
  deviceName: string;
  defaultBranch: string;
  syncFolderPath?: string;
}

function runGit(args: string[], cwd: string): string {
  try {
    const result = execSync(`git ${args.join(' ')}`, {
      cwd,
      encoding: 'utf-8',
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      timeout: 30000,
    });
    return result.trim();
  } catch (e: unknown) {
    const err = e as { stderr?: string; stdout?: string; message?: string };
    throw new Error(err.stderr || err.message || 'git command failed');
  }
}

export class GitService {
  async detectGit(): Promise<GitProviderInfo> {
    try {
      const version = execSync('git --version', { encoding: 'utf-8' }).trim();
      return { type: 'system', version, path: 'git' };
    } catch {
      return { type: 'none' };
    }
  }

  async getStatus(repoPath: string): Promise<GitRepoStatus> {
    const resolved = path.resolve(repoPath);

    // Get branch
    let branch = 'unknown';
    try {
      branch = runGit(['rev-parse --abbrev-ref HEAD'], resolved);
    } catch { /* not a git repo */ }

    // Get head commit
    let headCommit: string | undefined;
    try {
      headCommit = runGit(['rev-parse HEAD'], resolved);
    } catch { /* no commits yet */ }

    // Check status
    let hasLocalChanges = false;
    let hasUntrackedFiles = false;
    let conflictedFiles: string[] = [];
    const changedFiles: { path: string; status: string }[] = [];

    try {
      const statusOutput = runGit(['status --porcelain'], resolved);
      if (statusOutput) {
        for (const line of statusOutput.split('\n')) {
          if (!line.trim()) continue;
          const statusCode = line.substring(0, 2).trim();
          const filePath = line.substring(3);

          if (statusCode.startsWith('U') || statusCode === 'AA' || statusCode === 'DU') {
            conflictedFiles.push(filePath);
          }

          if (statusCode === '??') {
            hasUntrackedFiles = true;
          } else if (statusCode !== '') {
            hasLocalChanges = true;
          }

          let st: string = 'modified';
          if (statusCode === '??') st = 'untracked';
          else if (statusCode === 'M ') st = 'modified';
          else if (statusCode === ' M') st = 'modified';
          else if (statusCode === 'A ') st = 'added';
          else if (statusCode === 'D ') st = 'deleted';
          else if (statusCode === 'R ') st = 'renamed';
          else if (conflictedFiles.includes(filePath)) st = 'conflicted';

          changedFiles.push({ path: filePath, status: st });
        }
      }
    } catch { /* repo might not be initialized */ }

    let statusStr = 'not_configured';
    if (conflictedFiles.length > 0) statusStr = 'conflict';
    else if (hasLocalChanges || hasUntrackedFiles) statusStr = 'local_modified';
    else statusStr = 'synced';

    return {
      repoPath: resolved,
      branch,
      headCommit,
      hasLocalChanges,
      hasUntrackedFiles,
      hasRemoteChanges: false,
      conflictedFiles,
      changedFiles,
      status: statusStr,
    };
  }

  async sync(repoPath: string, config: GitConfig): Promise<SyncResult> {
    const resolved = path.resolve(repoPath);
    try {
      // Configure git user if needed
      try {
        runGit([`config user.name "${config.username}"`], resolved);
        runGit([`config user.email "${config.email}"`], resolved);
      } catch { /* already configured */ }

      // Stage all changes
      runGit(['add -A'], resolved);

      // Check if there's anything to commit
      const statusOut = runGit(['status --porcelain'], resolved);
      if (statusOut.trim()) {
        // Create commit message
        const now = new Date();
        const dateStr = now.toISOString().replace('T', ' ').substring(0, 19);
        const message = `Doc: sync from ${config.deviceName} at ${dateStr}`;

        runGit([`commit -m "${message}"`], resolved);

        // Push
        if (config.token) {
          const remoteUrl = config.remoteUrl.replace(
            'https://',
            `https://${config.username}:${config.token}@`,
          );
          runGit(['push', remoteUrl, config.defaultBranch || 'main'], resolved);
        } else {
          runGit(['push', 'origin', config.defaultBranch || 'main'], resolved);
        }

        const headCommit = runGit(['rev-parse HEAD'], resolved);
        return {
          status: 'success',
          pulled: false,
          committed: true,
          pushed: true,
          commitHash: headCommit,
        };
      }

      return { status: 'no_changes', pulled: false, committed: false, pushed: false };
    } catch (e: unknown) {
      const err = e as { message?: string };
      return {
        status: 'error',
        pulled: false,
        committed: false,
        pushed: false,
        error: err.message || 'Sync failed',
      };
    }
  }

  async getFileHistory(
    repoPath: string,
    relativePath: string,
  ): Promise<Array<{
    commitHash: string;
    shortHash: string;
    filePath: string;
    message: string;
    authorName: string;
    authorEmail: string;
    createdAt: string;
    changeType: string;
  }>> {
    const resolved = path.resolve(repoPath);
    try {
      const log = runGit(
        [`log --follow --format="%H|%h|%s|%an|%ae|%aI" -- "${relativePath}"`],
        resolved,
      );

      return log.split('\n').filter(Boolean).map((line) => {
        const [commitHash, shortHash, message, authorName, authorEmail, createdAt] =
          line.split('|');
        return {
          commitHash,
          shortHash,
          filePath: relativePath,
          message,
          authorName,
          authorEmail,
          createdAt,
          changeType: 'modified' as const,
        };
      });
    } catch {
      return [];
    }
  }

  async readFileAtCommit(
    repoPath: string,
    relativePath: string,
    commitHash: string,
  ): Promise<string> {
    const resolved = path.resolve(repoPath);
    return runGit([`show ${commitHash}:"${relativePath}"`], resolved);
  }

  async clone(remoteUrl: string, localPath: string, config: GitConfig): Promise<void> {
    const resolved = path.resolve(localPath);
    const parentDir = path.dirname(resolved);

    if (!require('fs').existsSync(parentDir)) {
      require('fs').mkdirSync(parentDir, { recursive: true });
    }

    let cloneUrl = remoteUrl;
    if (config.token) {
      cloneUrl = remoteUrl.replace(
        'https://',
        `https://${config.username}:${config.token}@`,
      );
    }

    runGit(['clone', cloneUrl, resolved], parentDir);
  }

  async pull(repoPath: string, config: GitConfig): Promise<void> {
    const resolved = path.resolve(repoPath);

    if (config.token) {
      const remoteUrl = config.remoteUrl.replace(
        'https://',
        `https://${config.username}:${config.token}@`,
      );
      runGit(['pull', remoteUrl, config.defaultBranch || 'main'], resolved);
    } else {
      runGit(['pull', 'origin', config.defaultBranch || 'main'], resolved);
    }
  }
}
