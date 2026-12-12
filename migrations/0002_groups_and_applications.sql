-- Discord roles the bot manages, keyed "project:<slug>" or "group:<name>".
-- Replaces project_roles. That table is copied, not dropped, so deployments made
-- before this migration keep working; a later migration can drop it.
CREATE TABLE IF NOT EXISTS discord_roles (
  key     TEXT PRIMARY KEY,
  role_id TEXT NOT NULL
);
INSERT OR IGNORE INTO discord_roles (key, role_id) SELECT 'project:' || project, role_id FROM project_roles;

-- Discord groups (volunteers, lead applicants) each member is in.
CREATE TABLE IF NOT EXISTS group_members (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  grp        TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, grp)
);

-- Chapter lead applications, one per member.
CREATE TABLE IF NOT EXISTS lead_applications (
  user_id     TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  location    TEXT NOT NULL,   -- mcallen | rgv | texas | elsewhere
  city        TEXT,
  hours       TEXT NOT NULL,   -- lt2 | 2-5 | 5-10 | 10plus (hours per month)
  background  TEXT NOT NULL,   -- student | developer | security | research | other
  affiliation TEXT,
  owasp_member TEXT NOT NULL,  -- yes | no | unsure
  motivation  TEXT NOT NULL,
  ideas       TEXT,
  experience  TEXT,
  created_at  INTEGER NOT NULL,
  message_channel_id TEXT,     -- where the bot posted it, so it can be deleted with the member's data
  message_id  TEXT
);

-- Interest lists are read newest-first per project.
CREATE INDEX IF NOT EXISTS interests_project_created ON interests(project, created_at DESC);
