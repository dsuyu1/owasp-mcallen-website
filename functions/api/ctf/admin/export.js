// GET /api/ctf/admin/export: a CSV of every participant, for prizes and the
// chapter's records. Cells that a spreadsheet would run as a formula are
// prefixed with ' so opening the file can't run anything.
//
// Rows follow the event leaderboard: event_rank is the rank on the public
// event board (empty for organizers, unranked agents and agents with no event
// points), and those rows come last. Times are McAllen time (America/Chicago),
// "YYYY-MM-DD HH:MM". The file starts with a UTF-8 BOM so Excel reads accents.
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { MISSIONS } from "../../../_lib/ctf/missions.js";
import { audit, standings } from "../../../_lib/ctf/store.js";

export function csvCell(value) {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r|%]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

const CHICAGO = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
export function localTime(t) {
  if (!t) return "";
  const p = Object.fromEntries(CHICAGO.formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export async function onRequestGet({ request, env }) {
  const ctx = await ctfAdmin(request, env);
  if (ctx.res) return ctx.res;
  const [{ results: people }, { results: done }, { results: pending }, board, everyone] = await Promise.all([
    env.DB.prepare(
      `SELECT p.user_id, p.alias, p.on_leaderboard, p.announce, p.github_login, p.created_at, u.username, u.global_name
       FROM ctf_participants p JOIN users u ON u.id = p.user_id ORDER BY p.created_at`
    ).all(),
    env.DB.prepare("SELECT user_id, mission, points, submitted_at, during_event FROM ctf_completions").all(),
    env.DB.prepare("SELECT user_id, COUNT(*) AS n FROM ctf_submissions WHERE status = 'pending' GROUP BY user_id").all(),
    standings(env, { scope: "event", limit: 100000 }),
    standings(env, { scope: "event", includeHidden: true, limit: 100000 }),
  ]);
  const rank = Object.fromEntries(board.map((r) => [r.userId, r.rank]));
  const order = Object.fromEntries(everyone.map((r, i) => [r.userId, i]));
  const sortKey = (p) => [rank[p.user_id] ?? Infinity, order[p.user_id] ?? Infinity];
  people.sort((a, b) => {
    const [ra, oa] = sortKey(a), [rb, ob] = sortKey(b);
    return ra - rb || oa - ob;
  });
  const byUser = {};
  for (const c of done) (byUser[c.user_id] ||= []).push(c);
  const pend = Object.fromEntries(pending.map((r) => [r.user_id, r.n]));
  const latest = (rows) => localTime(Math.max(0, ...rows.map((r) => r.submitted_at)) || null);
  const head = ["event_rank", "alias", "discord_username", "discord_name", "event_points", "total_points", "missions_done", "bonus",
    "pending", "last_event_submission", "last_credited_submission", "on_leaderboard", "announce_ok", "github", "joined",
    ...MISSIONS.map((m) => `m${m.n}_${m.id}`)];
  const lines = [head.map(csvCell).join(",")];
  for (const p of people) {
    const rows = byUser[p.user_id] || [];
    const live = rows.filter((r) => r.during_event);
    const has = Object.fromEntries(rows.map((r) => [r.mission, r]));
    lines.push([
      rank[p.user_id] ?? "", p.alias, p.username, p.global_name, live.reduce((s, r) => s + r.points, 0),
      rows.reduce((s, r) => s + r.points, 0), rows.filter((r) => r.mission !== "stc").length, has.stc ? "yes" : "",
      pend[p.user_id] || 0, latest(live), latest(rows), p.on_leaderboard ? "yes" : "no",
      p.announce ? "yes" : "no", p.github_login, localTime(p.created_at), ...MISSIONS.map((m) => (has[m.id] ? localTime(has[m.id].submitted_at) : "")),
    ].map(csvCell).join(","));
  }
  await audit(env, ctx.user, "export", null, { rows: people.length });
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="mission-zero-${localTime(Math.floor(Date.now() / 1000)).slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
