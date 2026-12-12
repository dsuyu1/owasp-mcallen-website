// GET /api/ctf/admin/overview: everything the organizer page shows.
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { labConfigured } from "../../../_lib/ctf/crypto.js";
import { MISSIONS } from "../../../_lib/ctf/missions.js";
import { SHOWN_STATUSES, getSetting, standings } from "../../../_lib/ctf/store.js";
import { json } from "../../../_lib/http.js";

// Submissions that were graded (tries that never were aren't counted).
const COUNTED = [...SHOWN_STATUSES, "superseded"];
const parse = (s) => { try { return JSON.parse(s || "null"); } catch { return null; } };

export async function onRequestGet({ request, env }) {
  const ctx = await ctfAdmin(request, env);
  if (ctx.res) return ctx.res;
  const [queue, counts, audit, event, all, prSince] = await Promise.all([
    env.DB.prepare(
      `SELECT s.id, s.user_id, s.mission, s.evidence, s.note, s.submitted_at, s.during_event,
              p.alias, p.handler_code, p.github_login, u.username, u.global_name
       FROM ctf_submissions s
       JOIN ctf_participants p ON p.user_id = s.user_id
       JOIN users u ON u.id = s.user_id
       WHERE s.status = 'pending' ORDER BY s.submitted_at ASC LIMIT 300`
    ).all(),
    env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM ctf_participants) AS participants,
              (SELECT COUNT(*) FROM ctf_completions) AS completions,
              (SELECT COUNT(*) FROM ctf_submissions WHERE status = 'pending') AS pending,
              (SELECT COUNT(*) FROM ctf_submissions WHERE status IN (${COUNTED.map(() => "?").join(", ")})) AS submissions`
    ).bind(...COUNTED).first(),
    env.DB.prepare(
      `SELECT a.id, a.action, a.target, a.detail, a.at, u.username AS admin
       FROM ctf_audit a LEFT JOIN users u ON u.id = a.admin_id ORDER BY a.id DESC LIMIT 60`
    ).all(),
    standings(env, { scope: "event", includeHidden: true, limit: 500 }),
    standings(env, { scope: "all", includeHidden: true, limit: 500 }),
    getSetting(env, "pr_since"),
  ]);
  return json({
    event: { ...ctx.event, prSince: prSince ? Number(prSince) : null },
    missions: MISSIONS.map(({ id, n, title, points, bonus, requires }) => ({ id, n, title, points, bonus: Boolean(bonus), requires: requires || null })),
    counts,
    queue: queue.results.map((r) => ({
      id: r.id, userId: r.user_id, mission: r.mission, note: r.note, submittedAt: r.submitted_at, duringEvent: Boolean(r.during_event),
      alias: r.alias, handlerCode: r.handler_code, githubLogin: r.github_login, discord: r.global_name ? `${r.global_name} (@${r.username})` : `@${r.username}`,
      evidence: parse(r.evidence),
    })),
    audit: audit.results.map((r) => ({ ...r, detail: parse(r.detail) })),
    standings: { event, all },
    config: {
      bot: Boolean(env.DISCORD_BOT_TOKEN),
      liveWebhook: Boolean(env.CTF_LIVE_WEBHOOK_URL),
      leaderboardWebhook: Boolean(env.CTF_LEADERBOARD_WEBHOOK_URL),
      githubToken: Boolean(env.GITHUB_TOKEN),
      lab: labConfigured(env),
    },
  });
}
