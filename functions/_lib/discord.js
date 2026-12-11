// Discord API calls: the OAuth code exchange, and bot calls that add members to
// the chapter server and give them project roles.
import { roleName } from "./projects.js";

const api = (env) => env.DISCORD_API_BASE || "https://discord.com/api/v10";

export class DiscordError extends Error {
  constructor(status, body) {
    super(`Discord API ${status}: ${body?.message || "error"}`);
    this.status = status;
    this.code = body?.code;
  }
}

// Discord JSON error codes we handle.
export const UNKNOWN_MEMBER = 10007;
export const UNKNOWN_ROLE = 10011;

async function call(env, path, { method = "GET", token, bot = true, body, form, reason } = {}) {
  const headers = { Authorization: bot ? `Bot ${env.DISCORD_BOT_TOKEN}` : `Bearer ${token}` };
  if (reason) headers["X-Audit-Log-Reason"] = encodeURIComponent(reason);
  let payload;
  if (form) { payload = new URLSearchParams(form); }
  else if (body !== undefined) { payload = JSON.stringify(body); headers["Content-Type"] = "application/json"; }
  const res = await fetch(api(env) + path, { method, headers, body: payload });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new DiscordError(res.status, data);
  return data;
}

export const authorizeUrl = (env, redirectUri, state) => {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: env.DISCORD_CLIENT_ID,
    scope: "identify guilds.join",
    redirect_uri: redirectUri,
    state,
    prompt: "none",
  });
  return `${env.DISCORD_AUTHORIZE_URL || "https://discord.com/oauth2/authorize"}?${params}`;
};

export async function exchangeCode(env, code, redirectUri) {
  const headers = { Authorization: "Basic " + btoa(`${env.DISCORD_CLIENT_ID}:${env.DISCORD_CLIENT_SECRET}`) };
  const res = await fetch(api(env) + "/oauth2/token", {
    method: "POST",
    headers,
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new DiscordError(res.status, data);
  return data.access_token;
}

export const currentUser = (env, accessToken) => call(env, "/users/@me", { bot: false, token: accessToken });

// Adds the user to the chapter server (no-op if they are already in it).
export const joinGuild = (env, userId, accessToken) =>
  call(env, `/guilds/${env.DISCORD_GUILD_ID}/members/${userId}`, { method: "PUT", body: { access_token: accessToken } });

// Returns the project's role id, creating the role the first time.
async function projectRole(env, project) {
  const row = await env.DB.prepare("SELECT role_id FROM project_roles WHERE project = ?").bind(project).first();
  if (row) return row.role_id;
  const role = await call(env, `/guilds/${env.DISCORD_GUILD_ID}/roles`, {
    method: "POST",
    body: { name: roleName(project), mentionable: true, permissions: "0" },
    reason: "Project role for owaspmcallen.org",
  });
  const { meta } = await env.DB.prepare("INSERT OR IGNORE INTO project_roles (project, role_id) VALUES (?, ?)").bind(project, role.id).run();
  if (meta.changes === 1) return role.id;
  // Another request created the role first: keep theirs, delete ours.
  await call(env, `/guilds/${env.DISCORD_GUILD_ID}/roles/${role.id}`, { method: "DELETE" }).catch(() => {});
  return (await env.DB.prepare("SELECT role_id FROM project_roles WHERE project = ?").bind(project).first()).role_id;
}

async function setRole(env, userId, project, add) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const roleId = await projectRole(env, project);
    try {
      return await call(env, `/guilds/${env.DISCORD_GUILD_ID}/members/${userId}/roles/${roleId}`, {
        method: add ? "PUT" : "DELETE",
        reason: `${add ? "Following" : "Unfollowed"} ${roleName(project)} on owaspmcallen.org`,
      });
    } catch (e) {
      // Someone deleted the role in Discord: forget it and create a new one.
      if (e.code === UNKNOWN_ROLE && attempt === 0) {
        await env.DB.prepare("DELETE FROM project_roles WHERE project = ? AND role_id = ?").bind(project, roleId).run();
        if (!add) return null;
        continue;
      }
      throw e;
    }
  }
}

export const addProjectRole = (env, userId, project) => setRole(env, userId, project, true);
export async function removeProjectRole(env, userId, project) {
  const row = await env.DB.prepare("SELECT 1 FROM project_roles WHERE project = ?").bind(project).first();
  if (!row) return null; // role never created, so nobody has it
  try {
    return await setRole(env, userId, project, false);
  } catch (e) {
    if (e.code === UNKNOWN_MEMBER) return null; // they left the server; nothing to remove
    throw e;
  }
}
