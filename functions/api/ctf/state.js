// GET /api/ctf/state: the Mission Zero page's data. Missions (without answers),
// the event phase, and for a signed-in participant their alias, codes,
// progress and score.
import { githubCode, labConfigured } from "../../_lib/ctf/crypto.js";
import { CHAPTER_PAGE, DISCORD_INVITE, MAIN_COUNT, MAIN_TOTAL, MISSIONS, PHASES, SLACK_INVITE, publicMission } from "../../_lib/ctf/missions.js";
import { completions, eventState, getParticipant, isAdmin, latestSubmissions, missionStatus } from "../../_lib/ctf/store.js";
import { authConfigured, getUser, json, publicUser } from "../../_lib/http.js";

// Mission 06 after an organizer turns down the explanation (or takes the points
// back): the flag the participant sent, so the page can fill it in again and
// they only rework the explanation. Their own submission, to them only.
function draftFor(m, s, done) {
  if (m.id !== "lab" || done[m.id] || s?.status !== "rejected") return null;
  let evidence = null;
  try { evidence = JSON.parse(s.evidence || "null"); } catch { return null; }
  return typeof evidence?.flag === "string" && evidence.flag ? { flag: evidence.flag.slice(0, 200) } : null;
}

export async function onRequestGet({ request, env }) {
  const configured = authConfigured(env);
  const base = { configured, phases: PHASES, total: MAIN_TOTAL, count: MAIN_COUNT, links: { discord: DISCORD_INVITE, slack: SLACK_INVITE, chapter: CHAPTER_PAGE } };
  if (!env.DB) return json({ ...base, event: { phase: "registration" }, missions: MISSIONS.map(publicMission) });

  const event = await eventState(env);
  const user = configured ? await getUser(request, env) : null;
  const participant = user ? await getParticipant(env, user.id) : null;
  let done = {}, latest = {};
  if (participant) [done, latest] = await Promise.all([completions(env, user.id), latestSubmissions(env, user.id)]);

  const missions = MISSIONS.map((m) => {
    const out = publicMission(m);
    if (!participant) return { ...out, status: event.disabled.includes(m.id) ? "off" : "open" };
    const s = latest[m.id];
    // A verified mission keeps the note it was accepted with ("Good find. Keep
    // it for mission 10.", "Linked GitHub account @…"); older ones say "Verified."
    const message = done[m.id]
      ? (s?.status === "accepted" && s.note) || "Verified."
      : (s && s.status !== "accepted" ? s.note : null);
    const draft = draftFor(m, s, done);
    return {
      ...out,
      status: missionStatus(m, { done, latest, event }),
      message,
      submittedAt: s?.submitted_at ?? null,
      ...(draft ? { draft } : {}),
    };
  });

  let me = null;
  if (participant) {
    const rows = Object.values(done);
    me = {
      alias: participant.alias,
      onLeaderboard: Boolean(participant.on_leaderboard),
      announce: Boolean(participant.announce),
      handlerCode: participant.handler_code,
      githubCode: await githubCode(env, user.id),
      githubLogin: participant.github_login,
      points: rows.reduce((s, r) => s + r.points, 0),
      eventPoints: rows.filter((r) => r.during_event).reduce((s, r) => s + r.points, 0),
      done: rows.filter((r) => r.mission !== "stc").length,
      pending: missions.filter((m) => m.status === "pending").length,
    };
  }
  return json({
    ...base,
    event: { phase: event.phase },
    user: publicUser(user),
    participant: me,
    admin: isAdmin(env, user),
    lab: labConfigured(env),
    missions,
  });
}
