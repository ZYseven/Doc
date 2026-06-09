-- Migration 002: Trash entries for deleted files
CREATE TABLE IF NOT EXISTS trash_entries (
  id TEXT PRIMARY KEY,
  original_abs_path TEXT NOT NULL,
  trash_abs_path TEXT NOT NULL,
  root_abs_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  deleted_at TEXT NOT NULL,
  source_area TEXT NOT NULL CHECK(source_area IN ('local', 'workspace', 'external')),
  size INTEGER NOT NULL DEFAULT 0,
  is_directory INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_trash_root ON trash_entries(root_abs_path);
CREATE INDEX IF NOT EXISTS idx_trash_source_area ON trash_entries(source_area);

INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (2, datetime('now'));
