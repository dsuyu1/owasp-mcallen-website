// POST /api/ctf/admin/revoke { userId, mission, note }: takes back a mission's
// points (for example, a shared flag). The participant can submit it again.
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { MISSION } from "../../../_lib/ctf/missions.js";
import { audit } from "../../../_lib/ctf/store.js";
import { error, json, now } from "../../../_lib/http.js";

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
  await env.DB.batch([
    env.DB.prepare("DELETE FROM ctf_completions WHERE user_id = ? AND mission = ?").bind(userId, body.mission),
    env.DB.prepare("UPDATE ctf_submissions SET status = 'rejected', note = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ?")
      .bind(note, now(), ctx.user.id, row.submission_id),
  ]);
  await audit(env, ctx.user, "revoke", `${userId}:${body.mission}`, { note });
  return json({ ok: true });
}
