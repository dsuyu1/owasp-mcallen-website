import { addProjectRole } from "./discord.js";
import { now } from "./http.js";

// Gives the member the project's Discord role, then records the interest.
// The role is set first so the database never claims a role the member lacks.
export async function followProject(env, userId, project) {
  await addProjectRole(env, userId, project);
  await env.DB.prepare("INSERT OR IGNORE INTO interests (user_id, project, created_at) VALUES (?, ?, ?)")
    .bind(userId, project, now()).run();
}
