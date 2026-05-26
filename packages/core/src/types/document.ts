import type { SyncStatus } from './file';

export interface OpenDocumentState {
  id: string;
  filePath: string;
  fileName: string;
  content: string;
  savedContentHash: string;
  currentContentHash: string;
  isDirty: boolean;
  isInSyncFolder: boolean;
  syncStatus: SyncStatus;
  wordCount: number;
  updatedAt?: string;
}

export interface OutlineNode {
  id: string;
  level: 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  line: number;
  children?: OutlineNode[];
  active?: boolean;
}
