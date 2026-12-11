// Discord API calls: the OAuth code exchange, and bot calls that add members to
// the chapter server, give them roles and post lead applications.
import { GROUPS } from "./groups.js";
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
export const UNKNOWN_CHANNEL = 10003;
export const UNKNOWN_MESSAGE = 10008;
export const UNKNOWN_MEMBER = 10007;
export const UNKNOWN_ROLE = 10011;

// Permission bits.
const VIEW_CHANNEL = 1n << 10n;
const SEND_MESSAGES = 1n << 11n;
const READ_MESSAGE_HISTORY = 1n << 16n;
const CHANNEL_ACCESS = String(VIEW_CHANNEL | SEND_MESSAGES | READ_MESSAGE_HISTORY);

async function call(env, path, { method = "GET", token, bot = true, body, reason } = {}) {
  const headers = { Authorization: bot ? `Bot ${env.DISCORD_BOT_TOKEN}` : `Bearer ${token}` };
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

// ---------------------------------------------------------------------------
// Roles. Each managed role has a key: "project:<slug>" or "group:<name>".

function roleSpec(env, key) {
  const [kind, name] = key.split(":");
  if (kind === "project") return { name: roleName(name) };
  const group = GROUPS[name];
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

// Lets a group's role see its channel. Safe to repeat, so it runs on every join:
// that also repairs the overwrite if someone removed it in Discord.
async function grantChannel(env, key, roleId) {
  const { fixedId, channelId } = roleSpec(env, key);
  if (fixedId || !channelId) return; // an existing role's channel access is managed in Discord
  await call(env, `/channels/${channelId}/permissions/${roleId}`, {
    method: "PUT",
    body: { type: 0, allow: CHANNEL_ACCESS, deny: "0" },
    reason: "Role managed by owaspmcallen.org",
  });
}

async function setRole(env, userId, key, add) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const roleId = await ensureRole(env, key);
    try {
      if (add && key.startsWith("group:")) await grantChannel(env, key, roleId);
      await call(env, `/guilds/${env.DISCORD_GUILD_ID}/members/${userId}/roles/${roleId}`, {
        method: add ? "PUT" : "DELETE",
        reason: `${add ? "Joined" : "Left"} ${roleSpec(env, key).name} on owaspmcallen.org`,
      });
      return;
    } catch (e) {
      // Someone deleted a role the bot made: forget it and make a new one.
      if (e.code === UNKNOWN_ROLE && attempt === 0 && !roleSpec(env, key).fixedId) {
        await env.DB.prepare("DELETE FROM discord_roles WHERE key = ? AND role_id = ?").bind(key, roleId).run();
        if (!add) return;
        continue;
      }
      throw e;
    }
  }
}

export const addRole = (env, userId, key) => setRole(env, userId, key, true);

// Removing never creates a role, and a member who left the server has nothing to remove.
export async function removeRole(env, userId, key) {
  if (!roleSpec(env, key).fixedId && !(await storedRole(env, key))) return;
  try {
    await setRole(env, userId, key, false);
  } catch (e) {
    if (e.code !== UNKNOWN_MEMBER) throw e;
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
