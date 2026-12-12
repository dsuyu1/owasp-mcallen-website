// POST /api/checkin/rsvp { id, rsvp: "yes" | "no" }: the answer to "did you
// already RSVP on Eventbrite?". Only the device that checked the name in can
// answer for it (the check-in cookie).
import { EVENT, EVENTBRITE, device, publicCheckin } from "../../_lib/checkin.js";
import { error, json, now, sameOrigin } from "../../_lib/http.js";

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return error(403, "bad_origin", "Cross-site request refused.");
  if (!env.DB) return error(503, "unavailable", "Check-in isn't available right now.");
  let body;
  try {
    body = await request.json();
  } catch {
    return error(400, "bad_request", "Send JSON.");
  }
  const id = Number(body?.id);
  const rsvp = body?.rsvp;
  if (!Number.isSafeInteger(id) || id < 1 || (rsvp !== "yes" && rsvp !== "no")) return error(400, "bad_request", "Answer yes or no.");

  const { hash } = await device(request);
  if (!hash) return error(404, "not_found", "Check in first.");
  const { meta } = await env.DB.prepare(
    "UPDATE checkins SET rsvp = ?, updated_at = ? WHERE id = ? AND event = ? AND device_hash = ?"
  ).bind(rsvp, now(), id, EVENT, hash).run();
  if (!meta.changes) return error(404, "not_found", "Check in first.");
  const row = await env.DB.prepare("SELECT id, name, rsvp, created_at FROM checkins WHERE id = ?").bind(id).first();
  return json({ checkin: publicCheckin(row), eventbrite: EVENTBRITE });
}
