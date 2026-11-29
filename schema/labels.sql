-- Dashboard database (plan ac2d3da0 v5 2.4; card C4, design docs/reviews/C4-refine-design.md). Bound only to the
-- dashboard Worker; the gate has no binding to it. Part C4a: passkeys and owner-action challenges. Later parts add
-- enrollment requests, labels, the journal and restore flows.
CREATE TABLE meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  cred_rev INTEGER NOT NULL DEFAULT 0 CHECK (cred_rev >= 0) -- raised by every recovery (C4b)
);
INSERT INTO meta (id, cred_rev) VALUES (1, 0);
CREATE TABLE passkeys (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 1366), -- base64url credential id
  public_key BLOB NOT NULL, -- COSE key
  counter INTEGER NOT NULL DEFAULT 0 CHECK (counter >= 0),
  created_at INTEGER NOT NULL
);
CREATE TABLE action_challenges (
  id TEXT PRIMARY KEY CHECK (length(id) = 32),
  challenge TEXT NOT NULL UNIQUE, -- base64url, 32 random bytes
  action TEXT NOT NULL, -- canonical action bytes (src/dash-passkeys.mjs canonicalAction)
  sub TEXT NOT NULL, -- Access session: token subject ...
  iat INTEGER NOT NULL, -- ... and issue time
  cred_rev INTEGER NOT NULL,
  expires_at INTEGER NOT NULL, -- unix ms
  used INTEGER NOT NULL DEFAULT 0 CHECK (used IN (0, 1)),
  claim TEXT, -- the single-use claim of the batch that consumed it
  committed_at INTEGER
);
-- Part C4b: enrollment requests (plan 2.4 ceremony; P1). The request id is the one-time code Ben sets as the
-- dashboard Worker's ENROLL_CODE secret. Mode is fixed when the request is made. The registration challenge lives on
-- the request row, so a request has at most one live challenge. One waiting request at a time.
CREATE TABLE enroll_requests (
  id TEXT PRIMARY KEY CHECK (length(id) = 32),
  mode TEXT NOT NULL CHECK (mode IN ('add', 'recover')),
  sub TEXT NOT NULL,
  iat INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'used', 'void')),
  expires_at INTEGER NOT NULL,
  challenge TEXT,
  challenge_expires INTEGER,
  claim TEXT
);
CREATE UNIQUE INDEX one_waiting_request ON enroll_requests (state) WHERE state = 'waiting';
-- Part C4c: private labels (never in the registry, the gate or a URL) and the journal of narrowing actions.
CREATE TABLE labels (
  id INTEGER PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  app TEXT NOT NULL,
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  expires_at INTEGER NOT NULL, -- unix ms, absolute (UTC midnight)
  state TEXT NOT NULL CHECK (state IN ('minting', 'shown', 'void')),
  claim TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE journal (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, -- only grows
  kind TEXT NOT NULL CHECK (kind IN ('cancel', 'pause')),
  token_hash TEXT, -- cancel: the immutable target (never a registry row id)
  app TEXT,
  value INTEGER NOT NULL CHECK (value IN (0, 1)), -- pause: 1 pause, 0 un-pause
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'applied')),
  claim TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
-- Card C5a: display names for apps (design share-links refine/c5 C5-refine-design.md v4 sections 2-3). Ben's private
-- names, never in the registry or the gate. Read by C5a's views; written only by C5b's register action (pending ->
-- applied, or void when a pending one is older than 10 minutes).
CREATE TABLE app_names (
  app TEXT PRIMARY KEY CHECK (length(app) BETWEEN 1 AND 40),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  state TEXT NOT NULL CHECK (state IN ('pending', 'applied', 'void')),
  claim TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
