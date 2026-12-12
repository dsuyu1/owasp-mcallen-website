// GET /api/ctf/admin/participant?id=<discord id>: one participant's history.
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { SHOWN_STATUSES } from "../../../_lib/ctf/store.js";
import { error, json } from "../../../_lib/http.js";

const parse = (s) => { try { return JSON.parse(s || "null"); } catch { return null; } };

export async function onRequestGet({ request, env }) {
  const ctx = await ctfAdmin(request, env);
  if (ctx.res) return ctx.res;
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^\d{5,25}$/.test(id)) return error(422, "invalid", "Bad id.");
  const p = await env.DB.prepare(
    `SELECT p.*, u.username, u.global_name FROM ctf_participants p JOIN users u ON u.id = p.user_id WHERE p.user_id = ?`
  ).bind(id).first();
  if (!p) return error(404, "not_found", "No such participant.");
  const [{ results: subs }, { results: done }] = await Promise.all([
    // Tries that were never graded (form errors, checks that couldn't run) aren't listed.
    env.DB.prepare(
      `SELECT id, mission, evidence, status, note, during_event, submitted_at, reviewed_at FROM ctf_submissions
       WHERE user_id = ? AND status IN (${[...SHOWN_STATUSES, "superseded"].map(() => "?").join(", ")}) ORDER BY id DESC LIMIT 200`
    ).bind(id, ...SHOWN_STATUSES, "superseded").all(),
    env.DB.prepare("SELECT mission, points, submitted_at, during_event FROM ctf_completions WHERE user_id = ?").bind(id).all(),
  ]);
  return json({
    participant: {
      userId: p.user_id, alias: p.alias, discord: p.global_name ? `${p.global_name} (@${p.username})` : `@${p.username}`,
      handlerCode: p.handler_code, githubLogin: p.github_login, onLeaderboard: Boolean(p.on_leaderboard), announce: Boolean(p.announce),
    },
    completions: done,
    submissions: subs.map((s) => ({ ...s, evidence: parse(s.evidence) })),
  });
}
