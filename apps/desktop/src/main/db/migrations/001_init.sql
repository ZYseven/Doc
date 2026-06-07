-- Migration 001: Initial schema for tracked documents
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tracked_documents (
  sync_rel_path TEXT PRIMARY KEY,
  sync_abs_path TEXT NOT NULL,
  workspace_abs_path TEXT NOT NULL,
  source_kind TEXT NOT NULL CHECK(source_kind IN ('workspace', 'external')),
  source_abs_path TEXT NOT NULL,
  last_sync_hash TEXT,
  last_source_hash TEXT,
  source_exists INTEGER NOT NULL DEFAULT 1,
  last_compared_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (1, datetime('now'));
