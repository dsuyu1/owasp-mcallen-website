// POST /api/checkin/announce: post the "check-in is open" ping in #announcements.
// It only posts once, between 8 AM and noon on Dec 12 (see _lib/checkin.js), so
// calling it early, late or again does nothing; the cron Worker in
// workers/checkin-ping calls it at 8:00.
import { announceCheckin } from "../../_lib/checkin.js";
import { json } from "../../_lib/http.js";

export async function onRequestPost({ env }) {
  const { status } = await announceCheckin(env);
  const code = status === "posted" ? 201 : status === "failed" ? 502 : status === "unavailable" ? 503 : 200;
  return json({ status }, code);
}
