// GET /auth/discord/callback: Discord redirects here after the member approves.
// Checks the state and starts a session. If the sign-in was for something that
// needs the chapter server (following a project, joining the volunteers,
// applying), it also adds the member to the server and then does that. A plain
// sign-in never adds anyone to the server, so someone who left can still sign
// in to remove their data. The Discord access token is used for this request
// only and is never stored.
import { currentUser, exchangeCode, joinGuild, restoreRoles } from "../../_lib/discord.js";
import { followProject, joinGroup } from "../../_lib/follow.js";
import { groupConfigured } from "../../_lib/groups.js";
import { authConfigured, cookie, createSession, getCookie, now, safeEqual, safeNext } from "../../_lib/http.js";
import { parseIntent } from "../../_lib/intent.js";

const MAX_GUILDS = 30001; // Discord: the user is already in 100 servers
const BANNED = 40007; // Discord: the user is banned from this server

function back(origin, next, params, cookies = []) {
  const target = new URL(next, origin);
  for (const [k, v] of Object.entries(params)) target.searchParams.set(k, v);
  const headers = new Headers({ Location: target.toString(), "Cache-Control": "no-store" });
  headers.append("Set-Cookie", cookie("__Host-oauth", "", 0));
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
}

// Runs the intent; returns the query parameters that report how it went.
async function runIntent(env, userId, intent) {
  const [kind, name] = intent.split(":");
  if (kind === "server") return {};
  try {
    if (kind === "project") {
      await followProject(env, userId, name);
      return { followed: name };
    }
    if (!groupConfigured(env, name)) return { unavailable: name };
    await joinGroup(env, userId, name);
    return { joined: name };
  } catch (e) {
    console.error("sign-in intent failed", intent, e.status, e.code, e.message);
    return { intent_failed: intent };
  }
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  let pending = null;
  try { pending = JSON.parse(getCookie(request, "__Host-oauth") || "null"); } catch { /* ignore */ }

  if (!authConfigured(env)) return back(url.origin, "/projects/", { auth: "unavailable" });
  if (!pending || !safeEqual(url.searchParams.get("state"), pending.state)) {
    return back(url.origin, "/projects/", { auth: "expired" });
  }

  const next = safeNext(pending.next);
  const intent = parseIntent(pending.intent);
  if (url.searchParams.get("error") || !url.searchParams.get("code")) return back(url.origin, next, { auth: "cancelled" });

  let me, accessToken;
  try {
    accessToken = await exchangeCode(env, url.searchParams.get("code"), `${url.origin}/auth/discord/callback`);
    me = await currentUser(env, accessToken);
  } catch (e) {
    console.error("Discord sign-in failed", e.status, e.code, e.message);
    return back(url.origin, next, { auth: "failed" });
  }

  const t = now();
  await env.DB.prepare(
    `INSERT INTO users (id, username, global_name, avatar, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
     ON CONFLICT(id) DO UPDATE SET username = ?2, global_name = ?3, avatar = ?4, updated_at = ?5`
  ).bind(me.id, me.username, me.global_name ?? null, me.avatar ?? null, t).run();
  const session = await createSession(env, me.id);

  let result = {};
  if (intent) {
    try {
      await joinGuild(env, me.id, accessToken);
    } catch (e) {
      console.error("adding the member to the server failed", e.status, e.code, e.message);
      const guild = e.code === BANNED ? "banned" : e.code === MAX_GUILDS ? "limit" : "failed";
      return back(url.origin, next, { auth: "ok", guild }, [session]);
    }
  }
  // Someone who left the server and came back has lost their roles on Discord;
  // give back the ones the site says they have.
  try {
    await restoreRoles(env, me.id);
  } catch (e) {
    console.error("restoring roles failed", e.status, e.code, e.message);
  }
  if (intent) result = await runIntent(env, me.id, intent);
  return back(url.origin, next, { auth: "ok", ...result }, [session]);
}
