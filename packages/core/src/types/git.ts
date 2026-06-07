import type { SyncStatus } from './file';

export interface GitConfig {
  remoteUrl: string;
  username: string;
  email: string;
  token?: string;
  deviceName: string;
  defaultBranch: string;
}

export interface GitRepoStatus {
  repoPath: string;
  branch: string;
  headCommit?: string;
  hasLocalChanges: boolean;
  hasUntrackedFiles: boolean;
  hasRemoteChanges: boolean;
  ahead: number;
  behind: number;
  hasUpstream: boolean;
  conflictedFiles: string[];
  changedFiles: GitChangedFile[];
  status: SyncStatus;
}

export interface GitChangedFile {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked' | 'conflicted';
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

export interface FileVersion {
  commitHash: string;
  shortHash: string;
  filePath: string;
  message: string;
  authorName: string;
  authorEmail: string;
  deviceName?: string;
  createdAt: string;
  changeType: 'created' | 'modified' | 'deleted' | 'renamed';
}

export interface GitProviderInfo {
  type: 'bundled' | 'system' | 'none';
  version?: string;
  path?: string;
}
