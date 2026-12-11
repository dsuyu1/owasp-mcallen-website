// Following projects and joining groups. The Discord role is changed first so
// the database never claims a role the member lacks.
import { addRole, removeRole } from "./discord.js";
import { now } from "./http.js";

export async function followProject(env, userId, project) {
  await addRole(env, userId, `project:${project}`);
  await env.DB.prepare("INSERT OR IGNORE INTO interests (user_id, project, created_at) VALUES (?, ?, ?)")
    .bind(userId, project, now()).run();
}

export async function unfollowProject(env, userId, project) {
  await removeRole(env, userId, `project:${project}`);
  await env.DB.prepare("DELETE FROM interests WHERE user_id = ? AND project = ?").bind(userId, project).run();
}

export async function joinGroup(env, userId, group) {
  await addRole(env, userId, `group:${group}`);
  await env.DB.prepare("INSERT OR IGNORE INTO group_members (user_id, grp, created_at) VALUES (?, ?, ?)")
    .bind(userId, group, now()).run();
}

export async function leaveGroup(env, userId, group) {
  await removeRole(env, userId, `group:${group}`);
  await env.DB.prepare("DELETE FROM group_members WHERE user_id = ? AND grp = ?").bind(userId, group).run();
}
