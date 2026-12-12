// GET /api/ctf/leaderboard: public standings, aliases only.
//   ?scope=event  points sent while the event was live (the default)
//   ?scope=all    every verified point, including follow-up work
// Participants who chose to stay off the board aren't listed.
import { eventState, standings } from "../../_lib/ctf/store.js";
import { json } from "../../_lib/http.js";

export async function onRequestGet({ request, env }) {
  const scope = new URL(request.url).searchParams.get("scope") === "all" ? "all" : "event";
  if (!env.DB) return json({ scope, phase: "registration", rows: [], updatedAt: Date.now() });
  const [event, rows] = await Promise.all([eventState(env), standings(env, { scope, limit: 100 })]);
  return json({
    scope,
    phase: event.phase,
    updatedAt: Date.now(),
    rows: rows.map(({ rank, alias, points, done, of, bonus, pending }) => ({ rank, alias, points, done, of, bonus, pending })),
  }, 200, { "Cache-Control": "public, max-age=5" });
}
