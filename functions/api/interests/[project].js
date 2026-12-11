// PUT /api/interests/<slug>: follow a project (adds its Discord role).
// DELETE /api/interests/<slug>: unfollow it (removes the role).
import { followProject, unfollowProject } from "../../_lib/follow.js";
import { discordFailure, signedInMember } from "../../_lib/guard.js";
import { error, json } from "../../_lib/http.js";
import { isProject } from "../../_lib/projects.js";

async function change(request, env, project, follow) {
  if (!isProject(project)) return error(404, "unknown_project", "No such project.");
  const { res, user } = await signedInMember(request, env);
  if (res) return res;
  try {
    await (follow ? followProject : unfollowProject)(env, user.id, project);
  } catch (e) {
    return discordFailure(e, follow ? "follow" : "unfollow");
  }
  return json({ following: follow });
}

export const onRequestPut = ({ request, env, params }) => change(request, env, params.project, true);
export const onRequestDelete = ({ request, env, params }) => change(request, env, params.project, false);
