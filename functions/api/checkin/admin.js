// /api/checkin/admin: the kickoff check-in list, for organizers (CTF_ADMIN_IDS).
//   GET              every check-in, newest first, with counts.
//   DELETE ?id=N     remove one (a test entry or a duplicate). Logged in the audit log.
import { EVENT } from "../../_lib/checkin.js";
import { ctfAdmin } from "../../_lib/ctf/context.js";
import { audit } from "../../_lib/ctf/store.js";
import { error, json } from "../../_lib/http.js";

export async function onRequestGet({ request, env }) {
  const ctx = await ctfAdmin(request, env);
  if (ctx.res) return ctx.res;
  const { results } = await env.DB.prepare(
    "SELECT id, name, rsvp, created_at FROM checkins WHERE event = ? ORDER BY created_at DESC, id DESC"
  ).bind(EVENT).all();
  const rows = results.map((r) => ({ id: r.id, name: r.name, rsvp: r.rsvp, at: r.created_at }));
  return json({
    event: EVENT,
    counts: {
      total: rows.length,
      rsvpYes: rows.filter((r) => r.rsvp === "yes").length,
      rsvpNo: rows.filter((r) => r.rsvp === "no").length,
      unanswered: rows.filter((r) => !r.rsvp).length,
    },
    rows,
  });
}

export async function onRequestDelete({ request, env }) {
  const ctx = await ctfAdmin(request, env, { write: true });
  if (ctx.res) return ctx.res;
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) return error(400, "bad_request", "Which check-in?");
  const row = await env.DB.prepare("SELECT id, name FROM checkins WHERE id = ? AND event = ?").bind(id, EVENT).first();
  if (!row) return error(404, "not_found", "That check-in is already gone.");
  await env.DB.prepare("DELETE FROM checkins WHERE id = ?").bind(id).run();
  await audit(env, ctx.user, "checkin_delete", String(id), { name: row.name });
  return json({ deleted: id });
}
