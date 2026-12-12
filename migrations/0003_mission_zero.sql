-- Mission Zero, the kickoff scavenger hunt (/ctf/). Every table hangs off users,
-- so "Remove your data" deletes a participant's CTF data too.

-- A participant's hunt profile. The alias is the only thing shown publicly.
CREATE TABLE IF NOT EXISTS ctf_participants (
  user_id        TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  alias          TEXT NOT NULL,
  alias_key      TEXT NOT NULL UNIQUE,         -- lowercased alias, so two people can't share one
  on_leaderboard INTEGER NOT NULL DEFAULT 1,   -- 0: unranked, still tracked
  announce       INTEGER NOT NULL DEFAULT 0,   -- 1: OK to announce milestones on Discord
  handler_code   TEXT NOT NULL UNIQUE,         -- mission 08 identifier sent to the handler on Slack
  github_id      TEXT,                         -- linked in mission 09
  github_login   TEXT,
  created_at     INTEGER NOT NULL
);

-- Everything a participant sends in, right or wrong. status:
--   accepted | pending (waits for an organizer) | rejected (by an organizer)
--   wrong (failed an automatic check) | superseded (replaced by a newer submission)
CREATE TABLE IF NOT EXISTS ctf_submissions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mission      TEXT NOT NULL,
  evidence     TEXT,                 -- JSON
  status       TEXT NOT NULL,
  note         TEXT,                 -- automatic check results or the reviewer's note
  during_event INTEGER NOT NULL,     -- 1 if sent while the event was live
  submitted_at INTEGER NOT NULL,
  reviewed_at  INTEGER,
  reviewed_by  TEXT
);
CREATE INDEX IF NOT EXISTS ctf_submissions_user ON ctf_submissions(user_id, mission, submitted_at);
CREATE INDEX IF NOT EXISTS ctf_submissions_status ON ctf_submissions(status, submitted_at);

-- Points awarded: one row per participant and mission, so scoring is idempotent.
CREATE TABLE IF NOT EXISTS ctf_completions (
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mission       TEXT NOT NULL,
  points        INTEGER NOT NULL,
  submitted_at  INTEGER NOT NULL,    -- when the winning evidence was sent (ranking tiebreak)
  credited_at   INTEGER NOT NULL,
  during_event  INTEGER NOT NULL,
  submission_id INTEGER,
  PRIMARY KEY (user_id, mission)
);

-- Event state (phase, missions switched off) and the site's own CTF secret.
CREATE TABLE IF NOT EXISTS ctf_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- What organizers did, for the record.
CREATE TABLE IF NOT EXISTS ctf_audit (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id TEXT NOT NULL,
  action   TEXT NOT NULL,
  target   TEXT,
  detail   TEXT,
  at       INTEGER NOT NULL
);
