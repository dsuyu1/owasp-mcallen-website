// /api/checkin: check in to the kickoff with just a name.
//   GET   whether check-in is open, and the names this device checked in.
//   POST  { name }: check in. JSON from the agenda page, or a plain form post
//         (no JavaScript), which is sent on to /agenda/checked-in/.
// Checking in the same name again from the same device returns the first row.
import { CLOSES, EVENT, EVENTBRITE, LIMITS, OPENS, announceCheckin, announceDue, cleanName, device, ipHash, isOpen, publicCheckin } from "../../_lib/checkin.js";
import { isAdmin } from "../../_lib/ctf/store.js";
import { error, getUser, json, now, sameOrigin } from "../../_lib/http.js";

const DONE_PAGE = "/agenda/checked-in/";

const redirect = (request, path, headers = {}) =>
  new Response(null, { status: 303, headers: { Location: new URL(path, request.url).toString(), "Cache-Control": "no-store", ...headers } });

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Without JavaScript the browser shows whatever the POST returns, so a problem
// gets a small page that says what went wrong, with a way back.
const problemPage = (status, message) =>
  new Response(
    `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Check-in problem | OWASP McAllen</title>
<link rel="stylesheet" href="/css/styles.css">
</head>
<body class="page-agenda">
<main>
  <section class="ag-head">
    <h1 class="ag-title">We couldn’t check you in</h1>
  </section>
  <section class="ag-checkin">
    <div class="ag-checkin__card">
      <p class="ag-checkin__reply">${escapeHtml(message)}</p>
      <a class="btn btn--yellow ag-btn" href="/agenda/#check-in">Back to check-in</a>
    </div>
  </section>
</main>
</body>
</html>
`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );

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

const UNAVAILABLE = "Check-in isn’t available right now. Ask a volunteer at the door.";

export async function onRequestGet({ request, env, waitUntil }) {
  if (!env.DB) return error(503, "unavailable", UNAVAILABLE);
  // Backup for the 8 AM ping: the first agenda visit after 8 sends it if the cron didn't.
  if (announceDue(env)) waitUntil(announceCheckin(env).catch(() => {}));
  try {
    const { hash } = await device(request);
    let mine = [];
    if (hash) {
      const { results } = await env.DB.prepare(
        "SELECT id, name, rsvp, created_at FROM checkins WHERE event = ? AND device_hash = ? ORDER BY created_at"
      ).bind(EVENT, hash).all();
      mine = results.map(publicCheckin);
    }
    return json({ open: isOpen(), opensAt: OPENS, closesAt: CLOSES, eventbrite: EVENTBRITE, checkins: mine });
  } catch (e) {
    console.error("check-in GET failed", e.message);
    return error(503, "unavailable", UNAVAILABLE);
  }
}

const findMine = (env, hash, key) =>
  env.DB.prepare("SELECT id, name, rsvp, created_at FROM checkins WHERE event = ? AND device_hash = ? AND name_key = ?")
    .bind(EVENT, hash, key).first();

export async function onRequestPost(context) {
  const { request } = context;
  let isForm = !(request.headers.get("Content-Type") || "").startsWith("application/json");
  const fail = (status, code, message) => (isForm ? problemPage(status, message) : error(status, code, message));
  try {
    return await checkIn(context, (v) => { isForm = v; }, fail);
  } catch (e) {
    console.error("check-in POST failed", e.message);
    return fail(503, "unavailable", UNAVAILABLE);
  }
}

async function checkIn({ request, env, waitUntil }, setForm, fail) {
  const { input, isForm } = await readInput(request);
  setForm(isForm);

  if (!sameOrigin(request)) return fail(403, "bad_origin", "That came from another site, so it was refused. Open owaspmcallen.org/agenda and try again.");
  if (!env.DB) return fail(503, "unavailable", UNAVAILABLE);
  const t = now();
  if (t < OPENS) return fail(409, "not_open", "Check-in opens on Saturday, Dec 12.");
  if (t >= CLOSES) return fail(409, "closed", "Check-in for the kickoff has closed.");

  const { name, key, error: problem } = cleanName(input?.name);
  if (problem) return fail(422, "invalid_name", problem);

  const { hash, setCookie } = await device(request, { create: true });
  const headers = setCookie ? { "Set-Cookie": setCookie } : {};
  const reply = (status, body) => (isForm ? redirect(request, DONE_PAGE, headers) : json(body, status, headers));

  // Same name from this device: nothing new to store.
  const again = await findMine(env, hash, key);
  if (again) return reply(200, { checkin: publicCheckin(again), again: true, eventbrite: EVENTBRITE });

  const ip = await ipHash(request, env);
  // The IP hash is only for the rate limit: clear it once a row is past the window.
  waitUntil(env.DB.prepare("UPDATE checkins SET ip_hash = '' WHERE event = ? AND created_at < ? AND ip_hash != ''")
    .bind(EVENT, t - LIMITS.perIpWindow).run().catch(() => {}));

  // Organizers checking people in at the door skip the limits.
  const organizer = isAdmin(env, await getUser(request, env).catch(() => null));

  // The limits are checked inside the INSERT, so a burst of parallel requests
  // can't race past them. OR IGNORE: a double tap stores one row.
  const { meta } = await env.DB.prepare(
    `INSERT OR IGNORE INTO checkins (event, name, name_key, device_hash, ip_hash, rsvp, created_at, updated_at)
     SELECT ?1, ?2, ?3, ?4, ?5, NULL, ?6, ?6
     WHERE ?7 = 1 OR (
           (SELECT COUNT(*) FROM checkins WHERE event = ?1 AND device_hash = ?4) < ?8
       AND (SELECT COUNT(*) FROM checkins WHERE ip_hash = ?5 AND created_at > ?9) < ?10
       AND (SELECT COUNT(*) FROM checkins WHERE event = ?1) < ?11)`
  ).bind(EVENT, name, key, hash, ip, t, organizer ? 1 : 0, LIMITS.perDevice, t - LIMITS.perIpWindow, LIMITS.perIp, LIMITS.total).run();

  const row = await findMine(env, hash, key);
  if (row) return reply(meta.changes ? 201 : 200, { checkin: publicCheckin(row), again: !meta.changes, eventbrite: EVENTBRITE });

  // Not stored: say which limit stopped it.
  const counts = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM checkins WHERE event = ?1 AND device_hash = ?2) AS device,
       (SELECT COUNT(*) FROM checkins WHERE event = ?1) AS total`
  ).bind(EVENT, hash).first();
  if (counts.device >= LIMITS.perDevice) return fail(429, "too_many", "This phone has checked in enough people. Ask a volunteer at the door.");
  if (counts.total >= LIMITS.total) return fail(503, "full", "Check-in is full. Ask a volunteer at the door.");
  return fail(429, "too_many", "Lots of check-ins from this network right now. Try again in a few minutes, or ask a volunteer at the door.");
}
