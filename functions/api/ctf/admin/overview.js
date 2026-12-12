// GET /api/ctf/admin/overview: everything the organizer page shows.
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { labConfigured } from "../../../_lib/ctf/crypto.js";
import { MISSIONS } from "../../../_lib/ctf/missions.js";
import { SHOWN_STATUSES, auditLog, getSetting, refreshAliasKeys, standings } from "../../../_lib/ctf/store.js";
import { json } from "../../../_lib/http.js";

// Submissions that were graded (tries that never were aren't counted).
const COUNTED = [...SHOWN_STATUSES, "superseded"];
const parse = (s) => { try { return JSON.parse(s || "null"); } catch { return null; } };
const discordName = (r) => (r.global_name ? `${r.global_name} (@${r.username})` : `@${r.username}`);
export const AUDIT_PAGE = 60;

export async function onRequestGet({ request, env }) {
  const ctx = await ctfAdmin(request, env);
  if (ctx.res) return ctx.res;
  const [queue, counts, audit, event, all, prSince, people, mentoring] = await Promise.all([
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
    auditLog(env, { limit: AUDIT_PAGE }),
    standings(env, { scope: "event", includeHidden: true, limit: 500 }),
    standings(env, { scope: "all", includeHidden: true, limit: 500 }),
    getSetting(env, "pr_since"),
    // Discord names for the standings and the search box (and alias keys to bring up to date).
    env.DB.prepare("SELECT p.user_id, p.alias, p.alias_key, u.username, u.global_name FROM ctf_participants p JOIN users u ON u.id = p.user_id").all(),
    // Mission 10 mentor requests marked "Mentor contacted" with no pull request
    // (or newer request) sent since, so someone can follow up.
    env.DB.prepare(
      `SELECT s.id, s.user_id, s.note, s.submitted_at, s.reviewed_at, p.alias, u.username, u.global_name
       FROM ctf_submissions s
       JOIN ctf_participants p ON p.user_id = s.user_id
       JOIN users u ON u.id = s.user_id
       WHERE s.mission = 'pr' AND s.status = 'mentored'
         AND NOT EXISTS (SELECT 1 FROM ctf_submissions t WHERE t.user_id = s.user_id AND t.mission = 'pr' AND t.id > s.id
                         AND t.status IN ('pending', 'accepted', 'rejected', 'superseded', 'mentored'))
         AND NOT EXISTS (SELECT 1 FROM ctf_completions c WHERE c.user_id = s.user_id AND c.mission = 'pr')
       ORDER BY s.reviewed_at ASC LIMIT 200`
    ).all(),
  ]);
  // Never let this get in the way of the desk.
  try { await refreshAliasKeys(env, people.results); } catch (e) { console.error("alias keys", e.message); }
  const discord = Object.fromEntries(people.results.map((r) => [r.user_id, discordName(r)]));
  const named = (rows) => rows.map((r) => ({ ...r, discord: discord[r.userId] || "" }));
  return json({
    event: { ...ctx.event, prSince: prSince ? Number(prSince) : null },
    missions: MISSIONS.map(({ id, n, title, points, bonus, requires }) => ({ id, n, title, points, bonus: Boolean(bonus), requires: requires || null })),
    counts,
    queue: queue.results.map((r) => ({
      id: r.id, userId: r.user_id, mission: r.mission, note: r.note, submittedAt: r.submitted_at, duringEvent: Boolean(r.during_event),
      alias: r.alias, handlerCode: r.handler_code, githubLogin: r.github_login, discord: discordName(r),
      evidence: parse(r.evidence),
    })),
    mentoring: mentoring.results.map((r) => ({
      id: r.id, userId: r.user_id, alias: r.alias, discord: discordName(r), note: r.note, submittedAt: r.submitted_at, contactedAt: r.reviewed_at,
    })),
    audit,
    auditMore: audit.length === AUDIT_PAGE,
    standings: { event: named(event), all: named(all) },
    config: {
      bot: Boolean(env.DISCORD_BOT_TOKEN),
      liveWebhook: Boolean(env.CTF_LIVE_WEBHOOK_URL),
      leaderboardWebhook: Boolean(env.CTF_LEADERBOARD_WEBHOOK_URL),
      githubToken: Boolean(env.GITHUB_TOKEN),
      lab: labConfigured(env),
    },
  });
}
