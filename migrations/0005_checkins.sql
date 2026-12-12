-- Virtual check-in at chapter events (the kickoff first). Anyone can check in
-- with just a name; no sign-in. A device keeps a random cookie so it can answer
-- the "did you RSVP?" question for the names it checked in, and checking in the
-- same name twice from one device doesn't add a second row. Only organizers
-- (CTF_ADMIN_IDS) can read the list.
CREATE TABLE IF NOT EXISTS checkins (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  event       TEXT NOT NULL,             -- e.g. kickoff-2026
  name        TEXT NOT NULL,             -- as typed, trimmed (2 to 60 characters)
  name_key    TEXT NOT NULL,             -- lowercased, for "same name again"
  device_hash TEXT NOT NULL,             -- SHA-256 of the device cookie
  ip_hash     TEXT NOT NULL,             -- keyed hash of the IP, only for the rate limit
  rsvp        TEXT,                      -- yes | no | NULL (not answered)
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  UNIQUE (event, device_hash, name_key)
);
CREATE INDEX IF NOT EXISTS checkins_event_created ON checkins(event, created_at);
CREATE INDEX IF NOT EXISTS checkins_ip_created ON checkins(ip_hash, created_at);
