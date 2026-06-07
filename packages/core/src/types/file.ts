export type EditableSourceKind = 'workspace' | 'external';

export type FileContentSyncStatus =
  | 'synced'
  | 'unsynced'
  | 'missing_source'
  | 'unsynced_file';

export interface TrackedDocumentRecord {
  syncRelPath: string;
  syncAbsPath: string;
  workspaceAbsPath: string;
  sourceKind: EditableSourceKind;
  sourceAbsPath: string;
  lastSyncHash: string | null;
  lastSourceHash: string | null;
  sourceExists: boolean;
  lastComparedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type FileNodeType = 'folder' | 'markdown' | 'image' | 'pdf' | 'text' | 'unknown';

export interface FileTreeNode {
  id: string;
  name: string;
  absolutePath: string;
  relativePath?: string;
  type: FileNodeType;
  children?: FileTreeNode[];
  expanded?: boolean;
  selected?: boolean;
  syncStatus?: SyncStatus;
  modifiedAt?: string;
  size?: number;
}

export type SyncStatus =
  | 'not_configured'
  | 'no_remote'
  | 'unsynced_file'
  | 'synced'
  | 'local_modified'
  | 'ahead'
  | 'behind'
  | 'diverged'
  | 'remote_available'
  | 'syncing'
  | 'refreshing'
  | 'conflict'
  | 'error';

export interface OpenedFile {
  filePath: string;
  fileName: string;
  content: string;
  hash: string;
  size: number;
  modifiedAt: string;
  isInSyncFolder: boolean;
}

export interface FileMeta {
  path: string;
  name: string;
  extension: string;
  size: number;
  modifiedAt: string;
  hash?: string;
}
