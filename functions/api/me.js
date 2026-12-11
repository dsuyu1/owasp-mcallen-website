// GET /api/me: who is signed in, and which projects they follow.
// DELETE /api/me: removes the member's project roles and everything stored about them.
import { removeProjectRole } from "../_lib/discord.js";
import { authConfigured, destroySession, error, getUser, json, publicUser, sameOrigin } from "../_lib/http.js";

export async function onRequestGet({ request, env }) {
  const configured = authConfigured(env);
  const user = configured ? await getUser(request, env) : null;
  let following = [];
  if (user) {
    const { results } = await env.DB.prepare("SELECT project FROM interests WHERE user_id = ?").bind(user.id).all();
    following = results.map((r) => r.project);
  }
  return json({ configured, user: publicUser(user), following });
}

export async function onRequestDelete({ request, env }) {
  if (!sameOrigin(request)) return error(403, "bad_origin", "Cross-site request refused.");
  const user = authConfigured(env) ? await getUser(request, env) : null;
  if (!user) return error(401, "signed_out", "Sign in first.");

  const { results } = await env.DB.prepare("SELECT project FROM interests WHERE user_id = ?").bind(user.id).all();
  for (const { project } of results) await removeProjectRole(env, user.id, project);
  const clear = await destroySession(request, env);
  // Cascades to sessions and interests.
  await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id).run();
  return new Response(null, { status: 204, headers: { "Set-Cookie": clear, "Cache-Control": "no-store" } });
}
