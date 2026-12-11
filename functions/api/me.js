// GET /api/me: who is signed in, what they follow, which groups they're in,
// and whether each group can be joined yet.
// DELETE /api/me: removes the member's roles and everything stored about them.
import { deleteMessage, removeRole } from "../_lib/discord.js";
import { signedInMember } from "../_lib/guard.js";
import { GROUPS, channelUrl, groupConfigured } from "../_lib/groups.js";
import { authConfigured, destroySession, getUser, json, publicUser } from "../_lib/http.js";

export async function onRequestGet({ request, env }) {
  const configured = authConfigured(env);
  const user = configured ? await getUser(request, env) : null;
  let following = [];
  let memberOf = [];
  let application = null;
  if (user) {
    const [interests, groups, app] = await env.DB.batch([
      env.DB.prepare("SELECT project FROM interests WHERE user_id = ?").bind(user.id),
      env.DB.prepare("SELECT grp FROM group_members WHERE user_id = ?").bind(user.id),
      env.DB.prepare("SELECT created_at FROM lead_applications WHERE user_id = ?").bind(user.id),
    ]);
    following = interests.results.map((r) => r.project);
    memberOf = groups.results.map((r) => r.grp);
    if (app.results[0]) application = { submittedAt: app.results[0].created_at };
  }
  const groups = Object.fromEntries(Object.keys(GROUPS).map((name) => [name, {
    available: configured && groupConfigured(env, name),
    member: memberOf.includes(name),
    channelUrl: configured ? channelUrl(env, name) : null,
  }]));
  return json({ configured, user: publicUser(user), following, groups, application });
}

export async function onRequestDelete({ request, env }) {
  const { res, user } = await signedInMember(request, env);
  if (res) return res;

  const [interests, groups, app] = await env.DB.batch([
    env.DB.prepare("SELECT project FROM interests WHERE user_id = ?").bind(user.id),
    env.DB.prepare("SELECT grp FROM group_members WHERE user_id = ?").bind(user.id),
    env.DB.prepare("SELECT message_channel_id, message_id FROM lead_applications WHERE user_id = ?").bind(user.id),
  ]);
  try {
    for (const { project } of interests.results) await removeRole(env, user.id, `project:${project}`);
    for (const { grp } of groups.results) if (GROUPS[grp]) await removeRole(env, user.id, `group:${grp}`);
    const posted = app.results[0];
    if (posted?.message_id) await deleteMessage(env, posted.message_channel_id, posted.message_id);
  } catch (e) {
    // Keep the data so the member can retry; deleting it now would orphan the roles.
    console.error("data removal failed", e.status, e.code, e.message);
    return json({ error: "discord_error", message: "Discord didn't accept the change. Try again in a minute." }, 502);
  }

  const clear = await destroySession(request, env);
  // Cascades to sessions, interests, group memberships and the application.
  await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id).run();
  return new Response(null, { status: 204, headers: { "Set-Cookie": clear, "Cache-Control": "no-store" } });
}
