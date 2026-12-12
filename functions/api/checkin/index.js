// /api/checkin: check in to the kickoff with just a name.
//   GET   whether check-in is open, and the names this device checked in.
//   POST  { name }: check in. JSON from the agenda page, or a plain form post
//         (no JavaScript), which is sent on to /agenda/checked-in/.
// Checking in the same name again from the same device returns the first row.
import { CLOSES, EVENT, EVENTBRITE, LIMITS, OPENS, announceCheckin, announceDue, cleanName, device, ipHash, isOpen, publicCheckin } from "../../_lib/checkin.js";
import { error, json, now, sameOrigin } from "../../_lib/http.js";

const DONE_PAGE = "/agenda/checked-in/";

const redirect = (request, path, headers = {}) =>
  new Response(null, { status: 303, headers: { Location: new URL(path, request.url).toString(), "Cache-Control": "no-store", ...headers } });

async function readInput(request) {
  const type = request.headers.get("Content-Type") || "";
  try {
    if (type.startsWith("application/json")) return { input: await request.json(), isForm: false };
    if (type.startsWith("application/x-www-form-urlencoded") || type.startsWith("multipart/form-data")) {
      const form = await request.formData();
      const name = form.get("name");
      return { input: { name: typeof name === "string" ? name : "" }, isForm: true };
    }
  } catch {
    return { input: {}, isForm: !type.startsWith("application/json") };
  }
  return { input: {}, isForm: false };
}

export async function onRequestGet({ request, env, waitUntil }) {
  if (!env.DB) return error(503, "unavailable", "Check-in isn't available right now.");
  // Backup for the 8 AM ping: the first agenda visit after 8 sends it if the cron didn't.
  if (announceDue(env)) waitUntil(announceCheckin(env).catch(() => {}));
  const { hash } = await device(request);
  let mine = [];
  if (hash) {
    const { results } = await env.DB.prepare(
      "SELECT id, name, rsvp, created_at FROM checkins WHERE event = ? AND device_hash = ? ORDER BY created_at"
    ).bind(EVENT, hash).all();
    mine = results.map(publicCheckin);
  }
  return json({ open: isOpen(), opensAt: OPENS, closesAt: CLOSES, eventbrite: EVENTBRITE, checkins: mine });
}

export async function onRequestPost({ request, env }) {
  const { input, isForm } = await readInput(request);
  // Form posts go back to the form with a code the page turns into a message.
  const fail = (status, code, message) =>
    (isForm ? redirect(request, `/agenda/?checkin=${code}#check-in`) : error(status, code, message));

  if (!sameOrigin(request)) return fail(403, "bad_origin", "Cross-site request refused.");
  if (!env.DB) return fail(503, "unavailable", "Check-in isn't available right now.");
  const t = now();
  if (t < OPENS) return fail(409, "not_open", "Check-in opens on Saturday, Dec 12.");
  if (t >= CLOSES) return fail(409, "closed", "Check-in for the kickoff has closed.");

  const { name, key, error: problem } = cleanName(input?.name);
  if (problem) return fail(422, "invalid_name", problem);

  const { hash, setCookie } = await device(request, { create: true });
  const headers = setCookie ? { "Set-Cookie": setCookie } : {};
  const reply = (status, body) => (isForm ? redirect(request, DONE_PAGE, headers) : json(body, status, headers));

  // Same name from this device: nothing new to store.
  const again = await env.DB.prepare(
    "SELECT id, name, rsvp, created_at FROM checkins WHERE event = ? AND device_hash = ? AND name_key = ?"
  ).bind(EVENT, hash, key).first();
  if (again) return reply(200, { checkin: publicCheckin(again), again: true, eventbrite: EVENTBRITE });

  const ip = await ipHash(request, env);
  const counts = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM checkins WHERE event = ?1 AND device_hash = ?2) AS device,
       (SELECT COUNT(*) FROM checkins WHERE ip_hash = ?3 AND created_at > ?4) AS ip,
       (SELECT COUNT(*) FROM checkins WHERE event = ?1) AS total`
  ).bind(EVENT, hash, ip, t - LIMITS.perIpWindow).first();
  if (counts.device >= LIMITS.perDevice) return fail(429, "too_many", "This phone has checked in enough people. Ask a volunteer at the door.");
  if (counts.ip >= LIMITS.perIp) return fail(429, "too_many", "Lots of check-ins from this network right now. Try again in a few minutes.");
  if (counts.total >= LIMITS.total) return fail(503, "full", "Check-in is full. Ask a volunteer at the door.");

  // INSERT OR IGNORE: a double tap that races past the check above stores one row.
  await env.DB.prepare(
    `INSERT OR IGNORE INTO checkins (event, name, name_key, device_hash, ip_hash, rsvp, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`
  ).bind(EVENT, name, key, hash, ip, t, t).run();
  const row = await env.DB.prepare(
    "SELECT id, name, rsvp, created_at FROM checkins WHERE event = ? AND device_hash = ? AND name_key = ?"
  ).bind(EVENT, hash, key).first();
  return reply(201, { checkin: publicCheckin(row), again: false, eventbrite: EVENTBRITE });
}
