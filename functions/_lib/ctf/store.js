// Mission Zero storage: event settings, participants, submissions and points.
import { MAIN_COUNT, MISSION, MISSIONS } from "./missions.js";

const nowSec = () => Math.floor(Date.now() / 1000);

// ---- Settings ------------------------------------------------------------------
export async function getSetting(env, key) {
  return (await env.DB.prepare("SELECT value FROM ctf_settings WHERE key = ?").bind(key).first())?.value ?? null;
}
export const setSetting = (env, key, value) =>
  env.DB.prepare("INSERT INTO ctf_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, String(value)).run();

// The event's phase, set by an organizer:
//   registration  sign in and pick an alias; nothing scores yet
//   live          the event: submissions score and count for the event ranking
//   followup      after the event: submissions still score, but only for the
//                 full-completion list, not the event ranking
//   closed        nothing more can be submitted
export const EVENT_PHASES = ["registration", "live", "followup", "closed"];

// The hunt also runs on a clock, so no one has to press a button: live at
// 8:00 AM and closed at noon, McAllen time, on Dec 12. An organizer can still
// move it along early (open early, close early), but the clock never moves it
// back. Tests can move the times with CTF_LIVE_AT / CTF_CLOSE_AT (Unix seconds).
export const LIVE_AT = Date.parse("2026-12-12T08:00:00-06:00") / 1000;
export const CLOSE_AT = Date.parse("2026-12-12T12:00:00-06:00") / 1000;
export const schedule = (env) => ({
  liveAt: Number(env.CTF_LIVE_AT) || LIVE_AT,
  closeAt: Number(env.CTF_CLOSE_AT) || CLOSE_AT,
});
export function scheduledPhase(env, t = nowSec()) {
  const { liveAt, closeAt } = schedule(env);
  return t >= closeAt ? "closed" : t >= liveAt ? "live" : "registration";
}

export async function eventState(env) {
  const [phase, disabled, liveSince] = await Promise.all([
    getSetting(env, "phase"), getSetting(env, "disabled"), getSetting(env, "live_since"),
  ]);
  let off = [];
  try { off = JSON.parse(disabled || "[]"); } catch { /* ignore */ }
  const set = EVENT_PHASES.includes(phase) ? phase : "registration";
  const clock = scheduledPhase(env);
  const effective = EVENT_PHASES.indexOf(clock) > EVENT_PHASES.indexOf(set) ? clock : set;
  const since = liveSince ? Number(liveSince) : null;
  return {
    phase: effective,
    disabled: off.filter((id) => MISSION[id]),
    liveSince: since ?? (effective !== "registration" && clock !== "registration" ? schedule(env).liveAt : null),
    schedule: schedule(env),
  };
}
export const acceptsSubmissions = (event) => event.phase === "live" || event.phase === "followup";

// ---- Admins ----------------------------------------------------------------------
// Organizers are listed by Discord user id in CTF_ADMIN_IDS (comma-separated).
const adminIds = (env) => String(env.CTF_ADMIN_IDS || "").split(/[\s,]+/).filter(Boolean);
export const isAdmin = (env, user) => Boolean(user) && adminIds(env).includes(user.id);

export const audit = (env, admin, action, target, detail) =>
  env.DB.prepare("INSERT INTO ctf_audit (admin_id, action, target, detail, at) VALUES (?, ?, ?, ?, ?)")
    .bind(admin.id, action, target ?? null, detail === undefined ? null : JSON.stringify(detail), nowSec()).run();

// ---- Participants ---------------------------------------------------------------
export const getParticipant = (env, userId) =>
  env.DB.prepare("SELECT * FROM ctf_participants WHERE user_id = ?").bind(userId).first();

// Aliases are public, so keep them short and plain: letters, digits, spaces and
// - _ . only, and no links.
export function cleanAlias(value) {
  const alias = String(value ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();
  if (alias.length < 2 || alias.length > 24) return { error: "Pick an alias of 2 to 24 characters." };
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(alias)) return { error: "Use letters, numbers, spaces, dots, dashes or underscores." };
  if (/(https?|www\.|\.com|\.org|discord\.gg)/i.test(alias)) return { error: "Aliases can't contain links." };
  return { alias, key: alias.toLowerCase() };
}

// ---- Submissions and points -----------------------------------------------------
// Submission statuses a participant sees (mentored: an organizer found them a
// mentor for mission 10). Three more never show:
//   checking  a try that has its rate-limit slot and is being graded
//   invalid / error  a try that never got graded (bad form, Discord down);
//             it still counts toward the per-minute limit
export const SHOWN_STATUSES = ["accepted", "pending", "rejected", "wrong", "mentored"];
const SHOWN = `(${SHOWN_STATUSES.map((s) => `'${s}'`).join(", ")})`;

// Each mission's latest submission, by when it was sent or reviewed, with
// has_pending set when one is still waiting for review (a later wrong answer
// doesn't cancel it).
export async function latestSubmissions(env, userId) {
  const { results } = await env.DB.prepare(
    `SELECT s.*,
            EXISTS (SELECT 1 FROM ctf_submissions p WHERE p.user_id = s.user_id AND p.mission = s.mission AND p.status = 'pending') AS has_pending
     FROM ctf_submissions s
     WHERE s.user_id = ? AND s.id = (
       SELECT t.id FROM ctf_submissions t
       WHERE t.user_id = s.user_id AND t.mission = s.mission AND t.status IN ${SHOWN}
       ORDER BY COALESCE(t.reviewed_at, t.submitted_at) DESC, t.id DESC LIMIT 1)`
  ).bind(userId).all();
  return Object.fromEntries(results.map((r) => [r.mission, r]));
}

export async function completions(env, userId) {
  const { results } = await env.DB.prepare("SELECT * FROM ctf_completions WHERE user_id = ?").bind(userId).all();
  return Object.fromEntries(results.map((r) => [r.mission, r]));
}

// Takes a rate-limit slot for one try, in a single statement so parallel
// requests can't all slip under the limits: at most `perMinute` tries a minute,
// and at most `wrongLimit` misses per mission in 10 minutes. Tries still being
// graded count as misses until they finish. With `pendingIsMiss` (the STC
// bonus, where a partly right answer goes to a volunteer) answers sent for
// review count too. Returns null when a limit is reached.
export async function reserveAttempt(env, userId, mission, { duringEvent, perMinute = 12, wrongLimit = 6, pendingIsMiss = false }) {
  const t = nowSec();
  const misses = pendingIsMiss ? "('wrong', 'checking', 'pending', 'superseded')" : "('wrong', 'checking')";
  const row = await env.DB.prepare(
    `INSERT INTO ctf_submissions (user_id, mission, status, during_event, submitted_at)
     SELECT ?, ?, 'checking', ?, ?
     WHERE (SELECT COUNT(*) FROM ctf_submissions WHERE user_id = ? AND submitted_at > ?) < ?
       AND (SELECT COUNT(*) FROM ctf_submissions WHERE user_id = ? AND mission = ? AND status IN ${misses} AND submitted_at > ?) < ?
     RETURNING id`
  ).bind(userId, mission, duringEvent ? 1 : 0, t, userId, t - 60, perMinute, userId, mission, t - 600, wrongLimit).first();
  return row ? { id: row.id, submitted_at: t, during_event: duringEvent ? 1 : 0 } : null;
}

// Records how a reserved attempt went. A pending or accepted result replaces
// the participant's earlier submissions for the mission that were still
// waiting for review; a wrong answer leaves them waiting.
export async function finishAttempt(env, attempt, userId, mission, { evidence, status, note }) {
  const statements = [];
  if (status !== "wrong") {
    statements.push(env.DB.prepare("UPDATE ctf_submissions SET status = 'superseded' WHERE user_id = ? AND mission = ? AND status = 'pending' AND id != ?")
      .bind(userId, mission, attempt.id));
  }
  statements.push(env.DB.prepare("UPDATE ctf_submissions SET status = ?, evidence = ?, note = ? WHERE id = ?")
    .bind(status, evidence === undefined ? null : JSON.stringify(evidence), note ?? null, attempt.id));
  await env.DB.batch(statements);
}
export const abandonAttempt = (env, attempt, status) =>
  env.DB.prepare("UPDATE ctf_submissions SET status = ? WHERE id = ?").bind(status, attempt.id).run();

// Records a submission outright (an organizer approving a handler code).
export async function recordSubmission(env, userId, mission, { evidence, status, note, duringEvent }) {
  const t = nowSec();
  const [, inserted] = await env.DB.batch([
    env.DB.prepare("UPDATE ctf_submissions SET status = 'superseded' WHERE user_id = ? AND mission = ? AND status = 'pending'").bind(userId, mission),
    env.DB.prepare(
      "INSERT INTO ctf_submissions (user_id, mission, evidence, status, note, during_event, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id"
    ).bind(userId, mission, evidence === undefined ? null : JSON.stringify(evidence), status, note ?? null, duringEvent ? 1 : 0, t),
  ]);
  return { id: inserted.results[0].id, submitted_at: t, during_event: duringEvent ? 1 : 0 };
}

// Awards a mission's points once. Returns true if this call awarded them.
export async function credit(env, userId, mission, submission) {
  const m = MISSION[mission];
  const { meta } = await env.DB.prepare(
    `INSERT OR IGNORE INTO ctf_completions (user_id, mission, points, submitted_at, credited_at, during_event, submission_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(userId, mission, m.points, submission.submitted_at, nowSec(), submission.during_event ? 1 : 0, submission.id).run();
  return meta.changes === 1;
}

// Tries in the last minute, to say which limit was hit.
export async function recentTries(env, userId, seconds = 60) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM ctf_submissions WHERE user_id = ? AND submitted_at > ?")
    .bind(userId, nowSec() - seconds).first();
  return row?.n ?? 0;
}

// Where each mission stands for one participant.
export function missionStatus(m, { done, latest, event }) {
  if (done[m.id]) return "done";
  if (m.requires && !done[m.requires]) return "locked";
  if (event.disabled.includes(m.id)) return "off";
  const s = latest[m.id];
  if (s?.status === "pending" || s?.has_pending) return "pending";
  if (s?.status === "rejected") return "rejected";
  return "open"; // also "mentored": the note says a mentor is coming
}

// ---- Leaderboard -----------------------------------------------------------------
// Ranks by verified points, then by who sent their last credited mission first.
// Review time doesn't count against anyone: the time used is when they sent it.
// `scope` "event" counts only what was sent while the event was live.
// Organizers (CTF_ADMIN_IDS) test the missions, so they're left out unless
// includeHidden is set.
// Agents with no points yet are left off the public board.
export async function standings(env, { scope = "event", includeHidden = false, limit = 200 } = {}) {
  const eventOnly = scope === "event" ? "AND c.during_event = 1" : "";
  const admins = adminIds(env);
  const where = includeHidden ? "" : `WHERE p.on_leaderboard = 1${admins.length ? ` AND p.user_id NOT IN (${admins.map(() => "?").join(", ")})` : ""}`;
  const { results } = await env.DB.prepare(
    `SELECT p.user_id, p.alias, p.on_leaderboard,
            COALESCE(SUM(c.points), 0) AS points,
            COUNT(c.mission) AS missions,
            SUM(CASE WHEN c.mission != 'stc' THEN 1 ELSE 0 END) AS main_done,
            MAX(c.submitted_at) AS last_at,
            (SELECT COUNT(*) FROM ctf_submissions s WHERE s.user_id = p.user_id AND s.status = 'pending') AS pending
     FROM ctf_participants p
     LEFT JOIN ctf_completions c ON c.user_id = p.user_id ${eventOnly}
     ${where}
     GROUP BY p.user_id
     ${includeHidden ? "" : "HAVING SUM(c.points) > 0"}
     ORDER BY points DESC, (last_at IS NULL), last_at ASC, p.created_at ASC
     LIMIT ?`
  ).bind(...(includeHidden ? [] : admins), limit).all();
  let rank = 0;
  return results.map((r) => ({
    rank: ++rank,
    userId: r.user_id,
    alias: r.alias,
    points: r.points,
    done: r.main_done ?? 0,
    of: MAIN_COUNT,
    bonus: r.missions > (r.main_done ?? 0),
    pending: r.pending,
    lastAt: r.last_at,
    hidden: !r.on_leaderboard || admins.includes(r.user_id),
  }));
}

export const missionIds = MISSIONS.map((m) => m.id);
