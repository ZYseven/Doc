import { execSync } from 'child_process';
import path from 'path';

export interface GitProviderInfo {
  type: 'bundled' | 'system' | 'none';
  version?: string;
  path?: string;
}

export interface GitChangedFile {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked' | 'conflicted';
}

export interface GitRepoStatus {
  repoPath: string;
  branch: string;
  headCommit?: string;
  hasLocalChanges: boolean;
  hasUntrackedFiles: boolean;
  hasRemoteChanges: boolean;
  conflictedFiles: string[];
  changedFiles: GitChangedFile[];
  status: string;
}

export interface SyncResult {
  status: 'success' | 'conflict' | 'error' | 'no_changes';
  pulled: boolean;
  committed: boolean;
  pushed: boolean;
  commitHash?: string;
  changedFiles?: GitChangedFile[];
  conflictedFiles?: string[];
  error?: string;
}

export interface PullResult {
  status: 'success' | 'conflict' | 'error' | 'already_up_to_date';
  changedFiles?: GitChangedFile[];
  conflictedFiles?: string[];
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

function runGitSafe(args: string[], cwd: string): { stdout: string; ok: boolean } {
  try {
    const stdout = runGit(args, cwd);
    return { stdout, ok: true };
  } catch {
    return { stdout: '', ok: false };
  }
}

function buildAuthUrl(config: GitConfig): string {
  if (config.token) {
    return config.remoteUrl.replace(
      'https://',
      `https://${encodeURIComponent(config.username)}:${'[REDACTED]'}@`,
    );
  }
  return config.remoteUrl;
}

/** Returns the URL with the actual token injected (NOT for logging). */
function buildAuthUrlWithToken(config: GitConfig): string | null {
  if (config.token) {
    return config.remoteUrl.replace(
      'https://',
      `https://${encodeURIComponent(config.username)}:${encodeURIComponent(config.token)}@`,
    );
  }
  return null;
}

function parseStatusPorcelain(output: string): {
  conflictedFiles: string[];
  changedFiles: GitChangedFile[];
  hasLocalChanges: boolean;
  hasUntrackedFiles: boolean;
} {
  const conflictedFiles: string[] = [];
  const changedFiles: GitChangedFile[] = [];
  let hasLocalChanges = false;
  let hasUntrackedFiles = false;

  if (!output) return { conflictedFiles, changedFiles, hasLocalChanges, hasUntrackedFiles };

  for (const line of output.split('\n')) {
    if (!line.trim()) continue;
    const statusCode = line.substring(0, 2).trim();
    const filePath = line.substring(3);

    // Conflict markers: UU, AA, DU, UA, AU, DD, UD
    if (/^[UAD][UAD]$/.test(statusCode) && statusCode !== '??' && statusCode !== '!!') {
      if (statusCode === 'UU' || statusCode === 'AA' || statusCode === 'DU' ||
          statusCode === 'UA' || statusCode === 'AU' || statusCode === 'DD' || statusCode === 'UD') {
        conflictedFiles.push(filePath);
      }
    }

    if (statusCode === '??') {
      hasUntrackedFiles = true;
      changedFiles.push({ path: filePath, status: 'untracked' });
    } else if (statusCode !== '') {
      hasLocalChanges = true;
      let st: GitChangedFile['status'] = 'modified';
      if (statusCode.startsWith('M')) st = 'modified';
      else if (statusCode === 'A ') st = 'added';
      else if (statusCode === 'D ') st = 'deleted';
      else if (statusCode.startsWith('R')) st = 'renamed';
      if (conflictedFiles.includes(filePath)) st = 'conflicted';
      changedFiles.push({ path: filePath, status: st });
    }
  }

  return { conflictedFiles, changedFiles, hasLocalChanges, hasUntrackedFiles };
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

    let branch = 'unknown';
    try {
      branch = runGit(['rev-parse --abbrev-ref HEAD'], resolved);
    } catch { /* not a git repo */ }

    let headCommit: string | undefined;
    try {
      headCommit = runGit(['rev-parse HEAD'], resolved);
    } catch { /* no commits yet */ }

    let hasRemoteChanges = false;
    // Check if remote tracking branch exists and is ahead/behind
    try {
      const remoteBranch = `origin/${branch}`;
      const counts = runGit(
        [`rev-list --left-right --count HEAD...${remoteBranch}`],
        resolved,
      );
      const [behind, ahead] = counts.split('\t').map(Number);
      hasRemoteChanges = behind > 0;
    } catch {
      // No remote tracking branch yet — that's fine
    }

    const { conflictedFiles, changedFiles, hasLocalChanges, hasUntrackedFiles } = (() => {
      try {
        const statusOutput = runGit(['status --porcelain'], resolved);
        return parseStatusPorcelain(statusOutput);
      } catch {
        return {
          conflictedFiles: [] as string[],
          changedFiles: [] as GitChangedFile[],
          hasLocalChanges: false,
          hasUntrackedFiles: false,
        };
      }
    })();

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
      hasRemoteChanges,
      conflictedFiles,
      changedFiles,
      status: statusStr,
    };
  }

  async fetch(repoPath: string, config: GitConfig): Promise<void> {
    const resolved = path.resolve(repoPath);
    const authUrl = buildAuthUrlWithToken(config);

    if (authUrl) {
      runGit(['fetch', authUrl, config.defaultBranch || 'main'], resolved);
    } else {
      runGit(['fetch', 'origin'], resolved);
    }
  }

  async pull(repoPath: string, config: GitConfig): Promise<PullResult> {
    const resolved = path.resolve(repoPath);
    const branch = config.defaultBranch || 'main';

    try {
      // Check if local has any commits
      const headResult = runGitSafe(['rev-parse HEAD'], resolved);
      if (!headResult.ok) {
        // No commits yet — can't pull in the normal way
        // Just fetch (already done in sync flow) and return
        return { status: 'already_up_to_date' };
      }

      const authUrl = buildAuthUrlWithToken(config);
      // Use --no-rebase to get a merge commit (simpler conflict handling)
      if (authUrl) {
        runGit(['pull --no-rebase', authUrl, branch], resolved);
      } else {
        runGit(['pull --no-rebase', 'origin', branch], resolved);
      }

      return { status: 'success' };
    } catch (e: unknown) {
      // Check if conflict occurred
      const statusResult = runGitSafe(['status --porcelain'], resolved);
      if (statusResult.ok) {
        const { conflictedFiles } = parseStatusPorcelain(statusResult.stdout);
        if (conflictedFiles.length > 0) {
          return {
            status: 'conflict',
            conflictedFiles,
          };
        }
      }

      const err = e as { message?: string };
      return {
        status: 'error',
        error: err.message || 'Pull failed',
      };
    }
  }

  async sync(repoPath: string, config: GitConfig): Promise<SyncResult> {
    const resolved = path.resolve(repoPath);
    const branch = config.defaultBranch || 'main';

    try {
      // Step 1: Check repo status before sync
      const beforeStatus = await this.getStatus(resolved);

      // Step 2: Configure git user if needed
      try {
        runGit([`config user.name "${config.username}"`], resolved);
        runGit([`config user.email "${config.email}"`], resolved);
      } catch { /* already configured */ }

      let pulled = false;

      // Step 3: Fetch remote
      try {
        await this.fetch(resolved, config);
      } catch {
        // Fetch failed — may be no remote configured or network issue
        // Continue with local operations only
      }

      // Step 4: Check if remote has new commits
      let hasRemoteUpdates = false;
      try {
        const fetchBranch = `FETCH_HEAD`;
        const counts = runGit(
          [`rev-list --left-right --count HEAD...${fetchBranch}`],
          resolved,
        );
        const [behind] = counts.split('\t').map(Number);
        hasRemoteUpdates = behind > 0;
      } catch {
        // Can't compare — probably no remote branch
      }

      // Step 5: If remote has updates, pull first
      if (hasRemoteUpdates) {
        const pullResult = await this.pull(resolved, config);

        if (pullResult.status === 'conflict') {
          return {
            status: 'conflict',
            pulled: false,
            committed: false,
            pushed: false,
            conflictedFiles: pullResult.conflictedFiles,
          };
        }

        if (pullResult.status === 'error') {
          return {
            status: 'error',
            pulled: false,
            committed: false,
            pushed: false,
            error: pullResult.error || 'Pull failed',
          };
        }

        pulled = pullResult.status === 'success';

        // Re-check for conflicts after pull
        const postPullStatus = await this.getStatus(resolved);
        if (postPullStatus.conflictedFiles.length > 0) {
          return {
            status: 'conflict',
            pulled,
            committed: false,
            pushed: false,
            conflictedFiles: postPullStatus.conflictedFiles,
          };
        }
      }

      // Step 6: Stage all local changes
      runGit(['add -A'], resolved);

      // Step 7: Check if there's anything to commit
      const statusOut = runGit(['status --porcelain'], resolved);
      if (!statusOut.trim()) {
        // No changes to commit
        if (!pulled) {
          return {
            status: 'no_changes',
            pulled: false,
            committed: false,
            pushed: false,
          };
        }

        // Pulled but no local changes — try push (in case merge commit was created)
        try {
          const authUrl = buildAuthUrlWithToken(config);
          if (authUrl) {
            runGit(['push', authUrl, branch], resolved);
          } else {
            runGit(['push', 'origin', branch], resolved);
          }
          const headCommit = runGit(['rev-parse HEAD'], resolved);
          return {
            status: 'success',
            pulled: true,
            committed: false,
            pushed: true,
            commitHash: headCommit,
          };
        } catch {
          return {
            status: 'success',
            pulled: true,
            committed: false,
            pushed: false,
          };
        }
      }

      // Step 8: Commit
      const now = new Date();
      const dateStr = now.toISOString().replace('T', ' ').substring(0, 19);
      const message = `Doc: sync from ${config.deviceName} at ${dateStr}`;

      runGit([`commit -m "${message}"`], resolved);

      // Step 9: Push
      try {
        const authUrl = buildAuthUrlWithToken(config);
        if (authUrl) {
          runGit(['push', authUrl, branch], resolved);
        } else {
          runGit(['push', 'origin', branch], resolved);
        }

        const headCommit = runGit(['rev-parse HEAD'], resolved);

        // Get changed files for result
        const { changedFiles } = parseStatusPorcelain(statusOut);

        return {
          status: 'success',
          pulled,
          committed: true,
          pushed: true,
          commitHash: headCommit,
          changedFiles,
        };
      } catch (e: unknown) {
        // Push rejected — likely remote has new commits
        const err = e as { message?: string; stderr?: string };
        const errMsg = err.stderr || err.message || 'Push failed';

        return {
          status: 'error',
          pulled,
          committed: true,
          pushed: false,
          error: errMsg.includes('rejected')
            ? '推送被拒绝：远端有更新，请先同步后再试'
            : `推送失败: ${errMsg}`,
        };
      }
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
        `https://${encodeURIComponent(config.username)}:${encodeURIComponent(config.token)}@`,
      );
    }

    runGit(['clone', cloneUrl, resolved], parentDir);
  }
}
