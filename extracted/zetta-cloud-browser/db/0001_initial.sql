PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS history (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  visited_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_history_user_date ON history(user_sub, visited_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_user_url ON history(user_sub, url);

CREATE TABLE IF NOT EXISTS bookmarks (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_sub, url)
);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON bookmarks(user_sub, created_at DESC);

CREATE TABLE IF NOT EXISTS tabs (
  user_sub TEXT PRIMARY KEY,
  tabs_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
