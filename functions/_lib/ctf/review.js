// Organizer decisions on submissions, shared by the admin routes.
import { announceMilestone } from "./announce.js";
import { MAIN_COUNT, MISSION } from "./missions.js";
import { audit, completions, credit, getParticipant } from "./store.js";
import { now } from "../http.js";

export class ReviewConflict extends Error {}

const parse = (s) => { try { return JSON.parse(s || "null"); } catch { return null; } };

const STATUS = { accept: "accepted", reject: "rejected", mentor: "mentored" };
const DEFAULT_NOTE = {
  accepted: "Verified by an organizer.",
  rejected: "An organizer couldn't verify this. Ask a volunteer what to fix.",
  mentored: "A mentor is on the way. Send your pull request link here once it's open.",
};

// Accepts or rejects one pending submission, or marks a mission 10 mentor
// request as handled ("mentor"). Points go to the time the participant sent
// it, so review delays don't change the ranking.
export async function decide(env, admin, id, decision, note, waitUntil) {
  const sub = await env.DB.prepare("SELECT * FROM ctf_submissions WHERE id = ?").bind(id).first();
  if (!sub) throw new ReviewConflict("That submission doesn't exist.");
  const status = STATUS[decision];
  if (!status) throw new ReviewConflict("Unknown decision.");
  const evidence = parse(sub.evidence) || {};
  const mentorRequest = sub.mission === "pr" && !evidence.url;
  if (status === "mentored" && !mentorRequest) throw new ReviewConflict("Only mentor requests can be marked “Mentor contacted”.");
  if (status === "accepted") await checkAccept(env, sub, evidence);
  const message = note || DEFAULT_NOTE[status];
  const { meta } = await env.DB.prepare(
    "UPDATE ctf_submissions SET status = ?, note = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ? AND status = 'pending'"
  ).bind(status, message, now(), admin.id, id).run();
  if (meta.changes !== 1) throw new ReviewConflict("Someone already reviewed that submission.");

  if (status === "accepted") {
    // A GitHub link checked by hand: remember the account for mission 10. The
    // id stays empty, so mission 10 matches pull requests by login.
    if (sub.mission === "github" && typeof evidence.login === "string") {
      await env.DB.prepare("UPDATE ctf_participants SET github_login = ?, github_id = NULL WHERE user_id = ?").bind(evidence.login, sub.user_id).run();
    }
    const awarded = await credit(env, sub.user_id, sub.mission, sub);
    if (awarded) waitUntil?.(milestone(env, sub.user_id, sub.mission));
  }
  await audit(env, admin, decision, `${sub.user_id}:${sub.mission}`, { submission: id, note: note || null });
  return { status, mission: sub.mission, userId: sub.user_id };
}

// Things an organizer can't accept, checked before anything changes.
async function checkAccept(env, sub, evidence) {
  const needs = MISSION[sub.mission]?.requires;
  if (needs) {
    const ok = await env.DB.prepare("SELECT 1 FROM ctf_completions WHERE user_id = ? AND mission = ?").bind(sub.user_id, needs).first();
    if (!ok) throw new ReviewConflict(`Mission ${MISSION[needs].n} isn't verified for them any more, so this can't be accepted.`);
  }
  if (sub.mission === "pr" && !evidence.url) {
    throw new ReviewConflict("That's a mentor request, not a pull request. Mark it “Mentor contacted” instead.");
  }
  if (sub.mission === "pr") {
    const other = await env.DB.prepare(
      `SELECT p.alias FROM ctf_submissions s JOIN ctf_participants p ON p.user_id = s.user_id
       WHERE s.mission = 'pr' AND s.status = 'accepted' AND s.user_id != ? AND lower(json_extract(s.evidence, '$.url')) = lower(?) LIMIT 1`
    ).bind(sub.user_id, evidence.url).first();
    if (other) throw new ReviewConflict(`That pull request already counted for ${other.alias}.`);
  }
  if (sub.mission === "github" && typeof evidence.login === "string") {
    const other = await env.DB.prepare(
      "SELECT alias FROM ctf_participants WHERE lower(github_login) = lower(?) AND user_id != ?"
    ).bind(evidence.login, sub.user_id).first();
    if (other) throw new ReviewConflict(`@${evidence.login} is already linked to ${other.alias}.`);
  }
}

async function milestone(env, userId, mission) {
  const [participant, done] = await Promise.all([getParticipant(env, userId), completions(env, userId)]);
  const rows = Object.values(done);
  await announceMilestone(env, participant, {
    done: rows.filter((r) => r.mission !== "stc").length,
    of: MAIN_COUNT,
    points: rows.reduce((s, r) => s + r.points, 0),
    mission,
  });
}

// Handler codes look like MZ-ABCD-EFGH; accept them typed any way.
export function normalizeCode(value) {
  const raw = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^MZ/, "");
  return raw.length === 8 ? `MZ-${raw.slice(0, 4)}-${raw.slice(4)}` : null;
}

export const missionLabel = (id) => (MISSION[id] ? `${MISSION[id].n} ${MISSION[id].title}` : id);
