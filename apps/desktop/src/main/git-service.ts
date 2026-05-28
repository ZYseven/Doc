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
      // stdio defaults — stderr visible for debugging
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

    // Use safe variants to avoid stderr noise on empty repos
    let branch = 'main';
    const branchResult = runGitSafe(['rev-parse --abbrev-ref HEAD'], resolved);
    if (branchResult.ok && branchResult.stdout) {
      branch = branchResult.stdout.trim();
    }

    let headCommit: string | undefined;
    const headResult = runGitSafe(['rev-parse HEAD'], resolved);
    if (headResult.ok && headResult.stdout) {
      headCommit = headResult.stdout.trim();
    }

    let hasRemoteChanges = false;
    // Only check remote if we have a HEAD commit
    if (headCommit) {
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
      // Step 0: Pre-check — unresolved conflicts block sync
      const preStatus = await this.getStatus(resolved);
      if (preStatus.conflictedFiles.length > 0) {
        return {
          status: 'conflict',
          pulled: false,
          committed: false,
          pushed: false,
          conflictedFiles: preStatus.conflictedFiles,
        };
      }

      // Step 1: Check repo status before sync
      const beforeStatus = preStatus;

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
      if (beforeStatus.headCommit) {
        try {
          const counts = runGit(
            ['rev-list --left-right --count HEAD...FETCH_HEAD'],
            resolved,
          );
          const [behind] = counts.split('\t').map(Number);
          hasRemoteUpdates = behind > 0;
        } catch {
          // Can't compare — probably no remote branch
        }
      } else {
        // No local commits yet — if we fetched anything, we have remote updates
        try {
          runGit(['rev-parse FETCH_HEAD'], resolved);
          hasRemoteUpdates = true;
        } catch { /* nothing fetched */ }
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

  async pullLatest(repoPath: string, config: GitConfig): Promise<PullResult> {
    const resolved = path.resolve(repoPath);

    // Pre-check: unresolved conflicts block pull
    const statusBefore = await this.getStatus(resolved);
    if (statusBefore.conflictedFiles.length > 0) {
      return {
        status: 'conflict',
        conflictedFiles: statusBefore.conflictedFiles,
      };
    }

    // Fetch first
    try {
      await this.fetch(resolved, config);
    } catch {
      // Fetch failed — may be no remote or network issue
    }

    // Then pull
    const pullResult = await this.pull(resolved, config);
    return pullResult;
  }

  async mergeAbort(repoPath: string): Promise<void> {
    const resolved = path.resolve(repoPath);
    runGit(['merge --abort'], resolved);
  }

  isGitRepo(repoPath: string): boolean {
    const resolved = path.resolve(repoPath);
    const result = runGitSafe(['rev-parse --is-inside-work-tree'], resolved);
    return result.ok && result.stdout.trim() === 'true';
  }

  hasHead(repoPath: string): boolean {
    const resolved = path.resolve(repoPath);
    if (!this.isGitRepo(resolved)) return false;
    const result = runGitSafe(['rev-parse --verify HEAD'], resolved);
    return result.ok && result.stdout.trim().length > 0;
  }

  private isDirectoryEmpty(repoPath: string): boolean {
    const resolved = path.resolve(repoPath);
    if (!require('fs').existsSync(resolved)) return true;
    const entries = require('fs').readdirSync(resolved);
    // Empty or only contains .git
    return entries.length === 0 || (entries.length === 1 && entries[0] === '.git');
  }

  async ensureSyncRepoReady(repoPath: string, config: GitConfig): Promise<{
    status: 'no_remote' | 'cloned' | 'ready' | 'needs_user_action' | 'error';
    message?: string;
    backupPath?: string;
  }> {
    const resolved = path.resolve(repoPath);
    const fs = require('fs');
    const hasRemote = !!(config.remoteUrl);

    // No remote URL configured — just ensure directory exists, do NOT git init
    if (!hasRemote) {
      if (!fs.existsSync(resolved)) {
        fs.mkdirSync(resolved, { recursive: true });
      }
      return { status: 'no_remote', message: '未配置远端仓库' };
    }

    // ── Remote URL IS configured ──
    const isRepo = this.isGitRepo(resolved);

    // Case 1: Directory doesn't exist or is empty → clone
    if (!fs.existsSync(resolved) || this.isDirectoryEmpty(resolved)) {
      // If there's a broken .git (no HEAD), remove it before clone
      if (isRepo && !this.hasHead(resolved)) {
        // Empty/bad repo — just remove the directory and clone fresh
        try {
          fs.rmSync(resolved, { recursive: true, force: true });
        } catch { /* best effort */ }
      }

      try {
        const parentDir = path.dirname(resolved);
        if (!fs.existsSync(parentDir)) {
          fs.mkdirSync(parentDir, { recursive: true });
        }

        let cloneUrl = config.remoteUrl;
        if (config.token) {
          cloneUrl = config.remoteUrl.replace(
            'https://',
            `https://${encodeURIComponent(config.username || '')}:${encodeURIComponent(config.token)}@`,
          );
          if (!config.username) {
            // GitCode OAuth style
            cloneUrl = config.remoteUrl.replace(
              'https://',
              `https://oauth2:${encodeURIComponent(config.token)}@`,
            );
          }
        }

        runGit(['clone', cloneUrl, resolved], parentDir);
        return { status: 'cloned', message: '已从远端克隆同步区' };
      } catch (e: unknown) {
        const err = e as { message?: string };
        return { status: 'error', message: `克隆失败: ${err.message || '未知错误'}` };
      }
    }

    // Case 2: Valid Git repo exists
    if (isRepo) {
      // Check if it's broken (no HEAD) but has user files
      if (!this.hasHead(resolved)) {
        if (this.isDirectoryEmpty(resolved)) {
          // Just .git, no files — safe to remove and clone
          try {
            fs.rmSync(resolved, { recursive: true, force: true });
          } catch { /* best effort */ }
          return this.ensureSyncRepoReady(repoPath, config);
        }
        // Has user files — can't auto-fix
        return {
          status: 'needs_user_action',
          message: '同步区中存在本地文件但 Git 仓库无效（无 HEAD）。请手动备份文件后重试。',
        };
      }

      // Valid repo — ensure origin matches
      await this.ensureRemote(resolved, config);

      // Check for unresolved conflicts
      const status = await this.getStatus(resolved);
      if (status.conflictedFiles.length > 0) {
        return {
          status: 'ready',
          message: `仓库存在未解决的冲突: ${status.conflictedFiles.join(', ')}`,
        };
      }

      return { status: 'ready' };
    }

    // Case 3: Directory has files but is NOT a git repo
    if (!this.isDirectoryEmpty(resolved)) {
      return {
        status: 'needs_user_action',
        message: '同步区中存在本地文件但不是 Git 仓库。请先移动文件或备份后重试。',
      };
    }

    // Fallback: empty directory, not a repo, has remote → shouldn't reach here but clone
    return this.ensureSyncRepoReady(repoPath, config);
  }

  /** @deprecated Use ensureSyncRepoReady instead */
  async initRepo(repoPath: string): Promise<void> {
    const resolved = path.resolve(repoPath);
    if (!require('fs').existsSync(resolved)) {
      require('fs').mkdirSync(resolved, { recursive: true });
    }
    runGit(['init'], resolved);
  }

  async ensureRemote(repoPath: string, config: GitConfig): Promise<void> {
    const resolved = path.resolve(repoPath);
    if (!config.remoteUrl) return;

    const remoteResult = runGitSafe(['remote get-url origin'], resolved);
    if (!remoteResult.ok) {
      // No origin set — add it
      const authUrl = buildAuthUrlWithToken(config);
      const url = authUrl || config.remoteUrl;
      runGit(['remote add origin', url], resolved);
    } else {
      // Origin exists — update if different
      const currentUrl = remoteResult.stdout.trim();
      const authUrl = buildAuthUrlWithToken(config);
      const newUrl = authUrl || config.remoteUrl;
      if (currentUrl !== newUrl && currentUrl !== config.remoteUrl) {
        runGit(['remote set-url origin', newUrl], resolved);
      }
    }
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
