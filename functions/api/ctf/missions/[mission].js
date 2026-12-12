// POST /api/ctf/missions/<id>: submit a mission. Body depends on the mission
// (form fields, { answers: [...] } for quizzes, { flag } for flags).
import { announceMilestone } from "../../../_lib/ctf/announce.js";
import { ctfMember } from "../../../_lib/ctf/context.js";
import { GRADERS, Invalid } from "../../../_lib/ctf/grade.js";
import { MAIN_COUNT, MISSION } from "../../../_lib/ctf/missions.js";
import { abandonAttempt, acceptsSubmissions, completions, credit, finishAttempt, recentTries, reserveAttempt } from "../../../_lib/ctf/store.js";
import { isTransient } from "../../../_lib/discord.js";
import { error, json } from "../../../_lib/http.js";

const CLOSED = {
  registration: "Scoring hasn't started yet. You'll be able to submit when the organizers open Mission Zero.",
  closed: "Mission Zero has ended. Thanks for playing!",
};

export async function onRequestPost({ request, env, params, waitUntil }) {
  const mission = MISSION[params.mission];
  if (!mission) return error(404, "unknown_mission", "No such mission.");
  const ctx = await ctfMember(request, env);
  if (ctx.res) return ctx.res;
  const { user, participant, event, admin } = ctx;
  if (!participant) return error(409, "no_alias", "Pick an alias first.");
  // Organizers can try missions at any time, to test them.
  if (!acceptsSubmissions(event) && !admin) return error(403, "closed", CLOSED[event.phase]);
  if (event.disabled.includes(mission.id) && !admin) return error(403, "mission_off", "This mission is paused. Ask a volunteer.");

  const done = await completions(env, user.id);
  if (done[mission.id]) return json({ status: "accepted", message: "Already verified." });
  if (mission.requires && !done[mission.requires]) {
    return error(403, "locked", `Finish mission ${MISSION[mission.requires].n} first.`);
  }
  let body;
  const raw = await request.text();
  if (raw.length > 16_384) return error(413, "too_large", "That's too long to send.");
  try { body = JSON.parse(raw || "{}"); } catch { body = {}; }
  if (!body || typeof body !== "object" || Array.isArray(body)) body = {};

  // At most 12 tries a minute (CTF_RATE_PER_MIN changes it, for tests) and
  // 6 wrong answers per mission in 10 minutes. The slot is taken before
  // grading, so parallel requests can't all get through.
  const duringEvent = event.phase === "live";
  const perMinute = Number(env.CTF_RATE_PER_MIN) || 12;
  const attempt = await reserveAttempt(env, user.id, mission.id, { duringEvent, perMinute, pendingIsMiss: mission.id === "stc" });
  if (!attempt) {
    if ((await recentTries(env, user.id)) >= perMinute) return error(429, "slow_down", "Too many tries. Wait a minute.");
    return error(429, "slow_down", "Too many wrong answers. Take a few minutes. Stuck? Ask in #ctf-help on Discord or find a volunteer.");
  }

  let verdict;
  try {
    verdict = await GRADERS[mission.id]({ env, user, participant, body });
  } catch (e) {
    await abandonAttempt(env, attempt, e instanceof Invalid ? "invalid" : "error");
    if (e instanceof Invalid) return json({ error: "invalid", message: e.message, fields: e.fields || {} }, 422);
    if (e.status && isTransient(e)) return error(503, "discord_busy", "Discord is busy. Try again in a few seconds.");
    console.error("grading failed", mission.id, e.status, e.code, e.message);
    return error(502, "check_failed", "We couldn't check that just now. Try again in a minute.");
  }

  const evidence = verdict.evidence || verdict.checks ? { ...(verdict.evidence || {}), ...(verdict.checks ? { _checks: verdict.checks } : {}) } : undefined;
  await finishAttempt(env, attempt, user.id, mission.id, { evidence, status: verdict.status, note: verdict.message });
  const sub = attempt;
  if (verdict.status === "accepted") {
    await credit(env, user.id, mission.id, { id: sub.id, submitted_at: sub.submitted_at, during_event: duringEvent });
    const rows = Object.values({ ...done, [mission.id]: { mission: mission.id, points: mission.points } });
    const progress = { done: rows.filter((r) => r.mission !== "stc").length, of: MAIN_COUNT, points: rows.reduce((s, r) => s + r.points, 0), mission: mission.id };
    waitUntil?.(announceMilestone(env, participant, progress));
  }
  return json({ status: verdict.status, message: verdict.message });
}
