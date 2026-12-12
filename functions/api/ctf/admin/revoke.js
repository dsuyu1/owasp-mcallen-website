// POST /api/ctf/admin/revoke { userId, mission, note }: takes back a mission's
// points (for example, a shared flag). The participant can submit it again.
// Missions that need it (08 -> 09 -> 10) are taken back with it, pending ones
// included, since they were unlocked by it.
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { MISSION, MISSIONS } from "../../../_lib/ctf/missions.js";
import { audit } from "../../../_lib/ctf/store.js";
import { error, json, now } from "../../../_lib/http.js";

// Every mission that needs `id`, directly or through another.
const dependents = (id) => MISSIONS.filter((m) => m.requires === id).flatMap((m) => [m.id, ...dependents(m.id)]);

export async function onRequestPost({ request, env }) {
  const ctx = await ctfAdmin(request, env, { write: true });
  if (ctx.res) return ctx.res;
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const userId = typeof body?.userId === "string" ? body.userId : "";
  if (!/^\d{5,25}$/.test(userId) || !MISSION[body?.mission]) return error(422, "invalid", "Send a participant and a mission.");
  const note = (typeof body.note === "string" && body.note.trim().slice(0, 300)) || "An organizer took these points back. Ask a volunteer why.";
  const row = await env.DB.prepare("SELECT submission_id FROM ctf_completions WHERE user_id = ? AND mission = ?").bind(userId, body.mission).first();
  if (!row) return error(404, "not_found", "They don't have points for that mission.");
  const after = dependents(body.mission);
  // Which of those they had points for, to tell the organizer.
  const credited = after.length
    ? (await env.DB.prepare(`SELECT mission FROM ctf_completions WHERE user_id = ? AND mission IN (${after.map(() => "?").join(", ")})`)
      .bind(userId, ...after).all()).results.map((r) => r.mission)
    : [];
  const t = now();
  const statements = [];
  if (after.length) {
    const marks = after.map(() => "?").join(", ");
    const why = `Taken back with mission ${MISSION[body.mission].n}. Ask a volunteer why.`;
    statements.push(env.DB.prepare(
      `UPDATE ctf_submissions SET status = 'rejected', note = ?, reviewed_at = ?, reviewed_by = ?
       WHERE user_id = ? AND mission IN (${marks})
         AND (status = 'pending' OR id IN (SELECT submission_id FROM ctf_completions WHERE user_id = ? AND mission IN (${marks})))`
    ).bind(why, t, ctx.user.id, userId, ...after, userId, ...after));
    statements.push(env.DB.prepare(`DELETE FROM ctf_completions WHERE user_id = ? AND mission IN (${marks})`).bind(userId, ...after));
  }
  statements.push(
    env.DB.prepare("DELETE FROM ctf_completions WHERE user_id = ? AND mission = ?").bind(userId, body.mission),
    env.DB.prepare("UPDATE ctf_submissions SET status = 'rejected', note = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ?")
      .bind(note, t, ctx.user.id, row.submission_id),
  );
  // Taking back mission 09 unlinks the GitHub account, so it can't be reused for mission 10.
  if (body.mission === "github" || after.includes("github")) {
    statements.push(env.DB.prepare("UPDATE ctf_participants SET github_id = NULL, github_login = NULL WHERE user_id = ?").bind(userId));
  }
  await env.DB.batch(statements);
  await audit(env, ctx.user, "revoke", `${userId}:${body.mission}`, { note, ...(credited.length ? { with: credited } : {}) });
  return json({ ok: true, alsoRevoked: credited });
}
