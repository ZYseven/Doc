export type EditableSourceKind = 'workspace' | 'external';

export type FileContentSyncStatus =
  | 'synced'
  | 'unsynced'
  | 'missing_source'
  | 'unsynced_file';

export interface FileStatusComputationInput {
  hasSyncBaseline: boolean;
  sourceKind: EditableSourceKind;
  sourceExists: boolean;
  baselineHash: string | null;
  sourceHash: string | null;
}

export interface TrackedDocumentIdentityInput {
  syncRelPath: string;
  syncAbsPath: string;
  workspaceAbsPath: string;
}

export function createTrackedDocumentIdentity(input: TrackedDocumentIdentityInput) {
  return {
    documentId: `sync:${input.syncRelPath}`,
    syncRelPath: input.syncRelPath,
    syncAbsPath: input.syncAbsPath,
    workspaceAbsPath: input.workspaceAbsPath,
  };
}

export function computeFileSyncStatus(input: FileStatusComputationInput): FileContentSyncStatus {
  if (!input.hasSyncBaseline) return 'unsynced_file';
  if (input.sourceKind === 'external' && !input.sourceExists) return 'missing_source';
  if (!input.sourceHash || !input.baselineHash) return 'unsynced';
  return input.sourceHash === input.baselineHash ? 'synced' : 'unsynced';
}

/** Extract contentSyncStatus from a binding.refreshTrackedStatus result */
export function extractTrackedContentStatus(
  status: { contentStatus?: string } | null | undefined,
): 'synced' | 'unsynced' | 'missing_source' | 'unsynced_file' | undefined {
  if (!status?.contentStatus) return undefined;
  const cs = status.contentStatus;
  if (cs === 'synced' || cs === 'unsynced' || cs === 'missing_source' || cs === 'unsynced_file') return cs;
  return undefined;
}

/** Build a safe partial update for tracked status — returns null if the active doc changed (race guard). */
export function buildTrackedStatusUpdate(
  targetDocId: string,
  expectedActiveDocId: string | null,
  currentActiveDocId: string | null,
  contentStatus: string | undefined,
): { docId: string; contentStatus: typeof contentStatus } | null {
  // Race guard: if active document changed while refresh was in-flight, skip active pointer update
  if (expectedActiveDocId !== currentActiveDocId) return null;
  return { docId: targetDocId, contentStatus };
}

/** Compute syncRelPath from a file path inside the sync folder. */
export function computeSyncRelPath(filePath: string, syncFolderPath: string): string {
  const normalizedFile = filePath.replace(/\\/g, '/');
  const normalizedSync = syncFolderPath.replace(/\\/g, '/');
  if (normalizedFile.startsWith(normalizedSync)) {
    let rel = normalizedFile.slice(normalizedSync.length);
    if (rel.startsWith('/')) rel = rel.slice(1);
    return rel;
  }
  return '';
}

/** Normalize a syncRelPath to use forward slashes consistently. Handles null/undefined. */
export function normalizeSyncRelPath(input: string | null | undefined): string {
  if (!input) return '';
  return input.replace(/\\/g, '/');
}

/** Treat .md/.markdown names as markdown-like even if upstream node.type is stale or unknown. */
export function isMarkdownLikeName(name: string | null | undefined): boolean {
  if (!name) return false;
  return /\.(md|markdown)$/i.test(name.trim());
}
