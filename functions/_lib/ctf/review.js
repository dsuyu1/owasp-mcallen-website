// Organizer decisions on submissions, shared by the admin routes.
import { announceMilestone } from "./announce.js";
import { MAIN_COUNT, MISSION } from "./missions.js";
import { audit, completions, credit, getParticipant } from "./store.js";
import { now } from "../http.js";

export class ReviewConflict extends Error {}

const parse = (s) => { try { return JSON.parse(s || "null"); } catch { return null; } };

// Accepts or rejects one pending submission. Points go to the time the
// participant sent it, so review delays don't change the ranking.
export async function decide(env, admin, id, decision, note, waitUntil) {
  const sub = await env.DB.prepare("SELECT * FROM ctf_submissions WHERE id = ?").bind(id).first();
  if (!sub) throw new ReviewConflict("That submission doesn't exist.");
  const status = decision === "accept" ? "accepted" : "rejected";
  const message = note || (status === "accepted" ? "Verified by an organizer." : "An organizer couldn't verify this. Ask a volunteer what to fix.");
  const { meta } = await env.DB.prepare(
    "UPDATE ctf_submissions SET status = ?, note = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ? AND status = 'pending'"
  ).bind(status, message, now(), admin.id, id).run();
  if (meta.changes !== 1) throw new ReviewConflict("Someone already reviewed that submission.");

  if (status === "accepted") {
    const evidence = parse(sub.evidence) || {};
    // A GitHub link checked by hand: remember the account for mission 10.
    if (sub.mission === "github" && typeof evidence.login === "string") {
      await env.DB.prepare("UPDATE ctf_participants SET github_login = ? WHERE user_id = ?").bind(evidence.login, sub.user_id).run();
    }
    const awarded = await credit(env, sub.user_id, sub.mission, sub);
    if (awarded) waitUntil?.(milestone(env, sub.user_id, sub.mission));
  }
  await audit(env, admin, status === "accepted" ? "accept" : "reject", `${sub.user_id}:${sub.mission}`, { submission: id, note: note || null });
  return { status, mission: sub.mission, userId: sub.user_id };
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
