-- Gate stats (plan ac2d3da0 v4, section 1 and M6). Written only by the gate; read by the dashboard (C5).
-- Only link row id, UTC day, counts, last seen and gap days: no user agent, address, path, query, label or token.
CREATE TABLE counts (
  link_id INTEGER NOT NULL,
  day TEXT NOT NULL CHECK (length(day) = 10), -- UTC calendar day, YYYY-MM-DD
  opens INTEGER NOT NULL DEFAULT 0 CHECK (opens >= 0),
  previews INTEGER NOT NULL DEFAULT 0 CHECK (previews >= 0),
  last_seen INTEGER, -- unix ms of the latest open that day; NULL if the day has only previews
  PRIMARY KEY (link_id, day)
);
CREATE TABLE gaps ( -- a day on which a count could not be written: the dashboard shows "may be incomplete"
  day TEXT PRIMARY KEY CHECK (length(day) = 10)
);
