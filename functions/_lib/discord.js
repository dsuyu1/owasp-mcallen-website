// Discord API calls: the OAuth code exchange, and bot calls that add members to
// the chapter server, give them roles and post lead applications.
import { GROUPS } from "./groups.js";
import { isProject, roleName } from "./projects.js";

const api = (env) => env.DISCORD_API_BASE || "https://discord.com/api/v10";
// Discord asks every HTTP API client to identify itself this way.
const USER_AGENT = "DiscordBot (https://owaspmcallen.org, 1.0)";

export class DiscordError extends Error {
  constructor(status, body) {
    super(`Discord API ${status}: ${body?.message || "error"}`);
    this.status = status;
    this.code = body?.code;
  }
}

// Discord JSON error codes we handle.
export const UNKNOWN_CHANNEL = 10003;
export const UNKNOWN_MESSAGE = 10008;
export const UNKNOWN_MEMBER = 10007;
export const UNKNOWN_ROLE = 10011;

// Rate limits, Discord outages and network errors pass; a retry can succeed.
// Other errors (missing access, unknown role...) stay until someone fixes Discord.
export const isTransient = (e) => !(e instanceof DiscordError) || e.status === 429 || e.status >= 500;

// Permission bits.
const VIEW_CHANNEL = 1n << 10n;
const SEND_MESSAGES = 1n << 11n;
const READ_MESSAGE_HISTORY = 1n << 16n;
const CHANNEL_ACCESS = String(VIEW_CHANNEL | SEND_MESSAGES | READ_MESSAGE_HISTORY);

async function call(env, path, { method = "GET", token, bot = true, body, reason } = {}) {
  const headers = { Authorization: bot ? `Bot ${env.DISCORD_BOT_TOKEN}` : `Bearer ${token}`, "User-Agent": USER_AGENT };
  if (reason) headers["X-Audit-Log-Reason"] = encodeURIComponent(reason);
  let payload;
  if (body !== undefined) { payload = JSON.stringify(body); headers["Content-Type"] = "application/json"; }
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
  const headers = { Authorization: "Basic " + btoa(`${env.DISCORD_CLIENT_ID}:${env.DISCORD_CLIENT_SECRET}`), "User-Agent": USER_AGENT };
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

// The member's server profile, or null if they aren't in the server.
export async function guildMember(env, userId) {
  try {
    return await call(env, `/guilds/${env.DISCORD_GUILD_ID}/members/${userId}`);
  } catch (e) {
    if (e.code === UNKNOWN_MEMBER) return null;
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Roles. Each managed role has a key: "project:<slug>" or "group:<name>".

function roleSpec(env, key) {
  const [kind, name] = key.split(":");
  const group = kind === "group" && GROUPS[name];
  if (!group) return { name: roleName(name) };
  return { name: group.roleName, fixedId: env[group.roleEnv], channelId: env[group.channelEnv] };
}

const storedRole = async (env, key) =>
  (await env.DB.prepare("SELECT role_id FROM discord_roles WHERE key = ?").bind(key).first())?.role_id;

// Returns the role id for a key, creating the role the first time.
async function ensureRole(env, key) {
  const spec = roleSpec(env, key);
  if (spec.fixedId) return spec.fixedId;
  const existing = await storedRole(env, key);
  if (existing) return existing;
  const role = await call(env, `/guilds/${env.DISCORD_GUILD_ID}/roles`, {
    method: "POST",
    body: { name: spec.name, mentionable: true, permissions: "0" },
    reason: "Role managed by owaspmcallen.org",
  });
  const { meta } = await env.DB.prepare("INSERT OR IGNORE INTO discord_roles (key, role_id) VALUES (?, ?)").bind(key, role.id).run();
  if (meta.changes === 1) return role.id;
  // Another request created the role first: keep theirs, delete ours.
  await call(env, `/guilds/${env.DISCORD_GUILD_ID}/roles/${role.id}`, { method: "DELETE" }).catch(() => {});
  return storedRole(env, key);
}

// Lets a group's role see its channel. Runs on every join, but only adds the
// overwrite when the role has none on that channel, so changes moderators make
// to it in Discord (say, making applicants read-only) stay as they are.
async function grantChannel(env, key, roleId) {
  const { fixedId, channelId } = roleSpec(env, key);
  if (fixedId || !channelId) return; // an existing role's channel access is managed in Discord
  const channel = await call(env, `/channels/${channelId}`);
  if (channel?.permission_overwrites?.some((o) => o.id === roleId)) return;
  await call(env, `/channels/${channelId}/permissions/${roleId}`, {
    method: "PUT",
    body: { type: 0, allow: CHANNEL_ACCESS, deny: "0" },
    reason: "Role managed by owaspmcallen.org",
  });
}

export async function addRole(env, userId, key) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const roleId = await ensureRole(env, key);
    try {
      if (key.startsWith("group:")) await grantChannel(env, key, roleId);
      await call(env, `/guilds/${env.DISCORD_GUILD_ID}/members/${userId}/roles/${roleId}`, {
        method: "PUT",
        reason: `Joined ${roleSpec(env, key).name} on owaspmcallen.org`,
      });
      return;
    } catch (e) {
      // Someone deleted a role the bot made: forget it and make a new one.
      if (e.code === UNKNOWN_ROLE && attempt === 0 && !roleSpec(env, key).fixedId) {
        await env.DB.prepare("DELETE FROM discord_roles WHERE key = ? AND role_id = ?").bind(key, roleId).run();
        continue;
      }
      throw e;
    }
  }
}

// Removing never creates a role. It takes away both the configured role and the
// one the bot made, in case the configured role was set after members joined.
// A member who left the server, or a role someone deleted, has nothing to remove.
export async function removeRole(env, userId, key) {
  const stored = await storedRole(env, key);
  const ids = new Set([roleSpec(env, key).fixedId, stored].filter(Boolean));
  for (const roleId of ids) {
    try {
      await call(env, `/guilds/${env.DISCORD_GUILD_ID}/members/${userId}/roles/${roleId}`, {
        method: "DELETE",
        reason: `Left ${roleSpec(env, key).name} on owaspmcallen.org`,
      });
    } catch (e) {
      if (e.code === UNKNOWN_MEMBER) return;
      if (e.code !== UNKNOWN_ROLE) throw e;
      if (roleId === stored) await env.DB.prepare("DELETE FROM discord_roles WHERE key = ? AND role_id = ?").bind(key, roleId).run();
    }
  }
}

// Gives a member back the roles the site has on record for them that they don't
// have on Discord: Discord drops every role when someone leaves the server, and
// a moderator may have deleted a role the bot made. Does nothing for someone
// who isn't in the server.
export async function restoreRoles(env, userId) {
  const [interests, groups] = await env.DB.batch([
    env.DB.prepare("SELECT project FROM interests WHERE user_id = ?").bind(userId),
    env.DB.prepare("SELECT grp FROM group_members WHERE user_id = ?").bind(userId),
  ]);
  const keys = [
    ...interests.results.filter(({ project }) => isProject(project)).map(({ project }) => `project:${project}`),
    ...groups.results.filter(({ grp }) => GROUPS[grp]).map(({ grp }) => `group:${grp}`),
  ];
  if (!keys.length) return;
  const member = await guildMember(env, userId);
  if (!member) return;
  const has = new Set(member.roles || []);
  for (const key of keys) {
    const roleId = roleSpec(env, key).fixedId || (await storedRole(env, key));
    if (roleId && has.has(roleId)) continue;
    await addRole(env, userId, key);
  }
}

// ---------------------------------------------------------------------------
// Messages.

export const postMessage = (env, channelId, message) =>
  call(env, `/channels/${channelId}/messages`, { method: "POST", body: message });

export async function deleteMessage(env, channelId, messageId) {
  try {
    await call(env, `/channels/${channelId}/messages/${messageId}`, { method: "DELETE" });
  } catch (e) {
    if (e.code !== UNKNOWN_MESSAGE && e.code !== UNKNOWN_CHANNEL) throw e;
  }
}
