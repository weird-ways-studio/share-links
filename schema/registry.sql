-- Link registry (plan ac2d3da0 v4, 2.2 and 2.6). Written only by the dashboard (C4); read by the gate.
-- Stores token hashes only, never tokens or labels (labels live in the dashboard's own database).
CREATE TABLE state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  generation INTEGER NOT NULL CHECK (generation >= 0),
  closed INTEGER NOT NULL DEFAULT 0 CHECK (closed IN (0, 1)),
  paused_all INTEGER NOT NULL DEFAULT 0 CHECK (paused_all IN (0, 1))
);
CREATE TABLE apps (
  app TEXT PRIMARY KEY CHECK (length(app) BETWEEN 1 AND 40),
  paused INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0, 1))
);
CREATE TABLE links (
  id INTEGER PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  app TEXT NOT NULL REFERENCES apps(app),
  expires_at INTEGER NOT NULL CHECK (expires_at >= 0), -- unix milliseconds, absolute
  revoked INTEGER NOT NULL DEFAULT 0 CHECK (revoked IN (0, 1))
);
