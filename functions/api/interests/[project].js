// PUT /api/interests/<slug>: follow a project (adds its Discord role).
// DELETE /api/interests/<slug>: unfollow it (removes the role).
import { removeProjectRole, UNKNOWN_MEMBER } from "../../_lib/discord.js";
import { followProject } from "../../_lib/follow.js";
import { authConfigured, error, getUser, json, sameOrigin } from "../../_lib/http.js";
import { isProject } from "../../_lib/projects.js";

async function guard(request, env, project) {
  if (!sameOrigin(request)) return { res: error(403, "bad_origin", "Cross-site request refused.") };
  if (!isProject(project)) return { res: error(404, "unknown_project", "No such project.") };
  if (!authConfigured(env)) return { res: error(503, "unavailable", "Discord sign-in isn't set up yet.") };
  const user = await getUser(request, env);
  if (!user) return { res: error(401, "signed_out", "Sign in with Discord first.") };
  return { user };
}

export async function onRequestPut({ request, env, params }) {
  const { res, user } = await guard(request, env, params.project);
  if (res) return res;
  try {
    await followProject(env, user.id, params.project);
  } catch (e) {
    // They left the Discord server since signing in: signing in again re-adds them.
    if (e.code === UNKNOWN_MEMBER) return error(409, "not_in_server", "Rejoin the Discord server first.");
    console.error("follow failed", e.status, e.code, e.message);
    return error(502, "discord_error", "Discord didn't accept the change. Try again in a minute.");
  }
  return json({ following: true });
}

export async function onRequestDelete({ request, env, params }) {
  const { res, user } = await guard(request, env, params.project);
  if (res) return res;
  try {
    await removeProjectRole(env, user.id, params.project);
  } catch (e) {
    console.error("unfollow failed", e.status, e.code, e.message);
    return error(502, "discord_error", "Discord didn't accept the change. Try again in a minute.");
  }
  await env.DB.prepare("DELETE FROM interests WHERE user_id = ? AND project = ?").bind(user.id, params.project).run();
  return json({ following: false });
}
