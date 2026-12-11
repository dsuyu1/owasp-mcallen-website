// GET /auth/discord/callback: Discord redirects here after the member approves.
// Checks the state, adds the member to the chapter server, follows the pending
// project (if any) and starts a session. The Discord access token is used for
// this request only and is never stored.
import { currentUser, exchangeCode, joinGuild } from "../../_lib/discord.js";
import { followProject } from "../../_lib/follow.js";
import { authConfigured, cookie, createSession, getCookie, now, safeEqual, safeNext } from "../../_lib/http.js";
import { isProject } from "../../_lib/projects.js";

function back(origin, next, params, cookies = []) {
  const target = new URL(next, origin);
  for (const [k, v] of Object.entries(params)) target.searchParams.set(k, v);
  const headers = new Headers({ Location: target.toString(), "Cache-Control": "no-store" });
  headers.append("Set-Cookie", cookie("__Host-oauth", "", 0));
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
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
  const project = isProject(pending.project) ? pending.project : null;
  if (url.searchParams.get("error") || !url.searchParams.get("code")) return back(url.origin, next, { auth: "cancelled" });

  try {
    const accessToken = await exchangeCode(env, url.searchParams.get("code"), `${url.origin}/auth/discord/callback`);
    const me = await currentUser(env, accessToken);
    const t = now();
    await env.DB.prepare(
      `INSERT INTO users (id, username, global_name, avatar, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
       ON CONFLICT(id) DO UPDATE SET username = ?2, global_name = ?3, avatar = ?4, updated_at = ?5`
    ).bind(me.id, me.username, me.global_name ?? null, me.avatar ?? null, t).run();

    await joinGuild(env, me.id, accessToken);
    if (project) await followProject(env, me.id, project);

    const session = await createSession(env, me.id);
    return back(url.origin, next, project ? { auth: "ok", followed: project } : { auth: "ok" }, [session]);
  } catch (e) {
    console.error("Discord sign-in failed", e.status, e.code, e.message);
    return back(url.origin, next, { auth: "failed" });
  }
}
