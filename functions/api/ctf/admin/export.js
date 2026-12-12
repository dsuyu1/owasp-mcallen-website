// GET /api/ctf/admin/export: a CSV of every participant, for prizes and the
// chapter's records. Cells that a spreadsheet would run as a formula are
// prefixed with ' so opening the file can't run anything.
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { MISSIONS } from "../../../_lib/ctf/missions.js";
import { audit } from "../../../_lib/ctf/store.js";

export function csvCell(value) {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r|%]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

const iso = (t) => (t ? new Date(t * 1000).toISOString() : "");

export async function onRequestGet({ request, env }) {
  const ctx = await ctfAdmin(request, env);
  if (ctx.res) return ctx.res;
  const [{ results: people }, { results: done }, { results: pending }] = await Promise.all([
    env.DB.prepare(
      `SELECT p.user_id, p.alias, p.on_leaderboard, p.announce, p.github_login, p.created_at, u.username, u.global_name
       FROM ctf_participants p JOIN users u ON u.id = p.user_id ORDER BY p.created_at`
    ).all(),
    env.DB.prepare("SELECT user_id, mission, points, submitted_at, during_event FROM ctf_completions").all(),
    env.DB.prepare("SELECT user_id, COUNT(*) AS n FROM ctf_submissions WHERE status = 'pending' GROUP BY user_id").all(),
  ]);
  const byUser = {};
  for (const c of done) (byUser[c.user_id] ||= []).push(c);
  const pend = Object.fromEntries(pending.map((r) => [r.user_id, r.n]));
  const head = ["alias", "discord_username", "discord_name", "event_points", "total_points", "missions_done", "bonus",
    "pending", "last_credited_submission", "on_leaderboard", "announce_ok", "github", "joined", ...MISSIONS.map((m) => `m${m.n}_${m.id}`)];
  const lines = [head.map(csvCell).join(",")];
  for (const p of people) {
    const rows = byUser[p.user_id] || [];
    const has = Object.fromEntries(rows.map((r) => [r.mission, r]));
    lines.push([
      p.alias, p.username, p.global_name, rows.filter((r) => r.during_event).reduce((s, r) => s + r.points, 0),
      rows.reduce((s, r) => s + r.points, 0), rows.filter((r) => r.mission !== "stc").length, has.stc ? "yes" : "",
      pend[p.user_id] || 0, iso(Math.max(0, ...rows.map((r) => r.submitted_at)) || null), p.on_leaderboard ? "yes" : "no",
      p.announce ? "yes" : "no", p.github_login, iso(p.created_at), ...MISSIONS.map((m) => (has[m.id] ? iso(has[m.id].submitted_at) : "")),
    ].map(csvCell).join(","));
  }
  await audit(env, ctx.user, "export", null, { rows: people.length });
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="mission-zero-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
