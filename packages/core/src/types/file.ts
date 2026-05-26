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
  | 'unsynced_file'
  | 'synced'
  | 'local_modified'
  | 'remote_available'
  | 'syncing'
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
