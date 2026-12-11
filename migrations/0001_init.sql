-- Discord members who signed in on the site.
CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,          -- Discord user id
  username    TEXT NOT NULL,
  global_name TEXT,
  avatar      TEXT,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

-- Site sessions. Only the SHA-256 of the cookie token is stored.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

-- Which projects each member follows.
CREATE TABLE IF NOT EXISTS interests (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, project)
);
CREATE INDEX IF NOT EXISTS interests_project ON interests(project);

-- Discord role created for each project.
CREATE TABLE IF NOT EXISTS project_roles (
  project TEXT PRIMARY KEY,
  role_id TEXT NOT NULL
);
