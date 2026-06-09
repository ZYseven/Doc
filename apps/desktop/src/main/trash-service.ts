import Database from 'better-sqlite3';
import { TrashEntryRepo, TrashEntryRow } from './db/trash-entry-repo';

export interface TrashEntry {
  id: string;
  originalAbsPath: string;
  trashAbsPath: string;
  rootAbsPath: string;
  fileName: string;
  deletedAt: string;
  sourceArea: 'local' | 'workspace' | 'external';
  size: number;
  isDirectory: boolean;
}

export class TrashService {
  private repo: TrashEntryRepo;

  constructor(private db: Database.Database) {
    this.repo = new TrashEntryRepo(db);
  }

  async moveToTrash(args: {
    targetPath: string;
    rootPath: string;
    sourceArea: string;
  }): Promise<TrashEntry> {
    void this.db;
    void this.repo;
    void args;
    throw new Error('NOT_IMPLEMENTED: moveToTrash');
  }

  async listTrash(args?: {
    rootPath?: string;
    sourceArea?: string;
  }): Promise<TrashEntry[]> {
    void this.db;
    void this.repo;
    void args;
    throw new Error('NOT_IMPLEMENTED: listTrash');
  }

  async restoreTrashEntry(args: { id: string }): Promise<TrashEntry> {
    void this.db;
    void this.repo;
    void args;
    throw new Error('NOT_IMPLEMENTED: restoreTrashEntry');
  }

  async deleteTrashEntryPermanently(args: { id: string }): Promise<void> {
    void this.db;
    void this.repo;
    void args;
    throw new Error('NOT_IMPLEMENTED: deleteTrashEntryPermanently');
  }

  async emptyTrash(args?: {
    rootPath?: string;
    sourceArea?: string;
  }): Promise<number> {
    void this.db;
    void this.repo;
    void args;
    throw new Error('NOT_IMPLEMENTED: emptyTrash');
  }
}
