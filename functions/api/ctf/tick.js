// GET/POST /api/ctf/tick: the Mission Zero autopilot's heartbeat. The
// owaspmcallen-ctf-clock Worker calls it every minute on kickoff day, but anyone
// can, so it's harmless: it only works from 3 hours before the hunt to 12 hours
// after it, runs one at a time (a lease in ctf_settings) at most every 20
// seconds, and does a bounded amount per call. Each run:
//   1. registers /mission-zero with Discord (once per setup version),
//   2. reviews up to CTF_AUTOPILOT_BATCH pending submissions (default 2, so a run
//      stays under the Workers Free plan's 50 D1 queries; set 5 on Workers Paid),
//      unless ctf_settings "autopilot" is "off" (functions/_lib/ctf/autopilot.js),
//   3. during the breaks, posts the @everyone Mission Zero reminders once each
//      (functions/_lib/ctf/reminders.js),
//   4. after close, posts the final standings once (functions/_lib/ctf/results.js).
// The answer is a small status: counts only, no participant data, no secrets.
import { autopilotControls, reviewPending } from "../../_lib/ctf/autopilot.js";
import { claudeConfigured } from "../../_lib/ctf/claude.js";
import { ensureDiscordSetup } from "../../_lib/ctf/commands.js";
import { postReminder } from "../../_lib/ctf/reminders.js";
import { postResults } from "../../_lib/ctf/results.js";
import { getSetting, schedule } from "../../_lib/ctf/store.js";
import { json, now } from "../../_lib/http.js";

const KEY = "autopilot_tick";
const MIN_GAP = 20;  // seconds between the end of one run and the start of the next
const STALE = 90;    // a run that started this long ago and never finished is taken over
const BEFORE = 3 * 3600, AFTER = 12 * 3600;

// Value: "<started>:<finished>" (finished 0 while running).
async function claimTick(env, t) {
  const fresh = `${t}:0`;
  const { meta } = await env.DB.prepare("INSERT OR IGNORE INTO ctf_settings (key, value) VALUES (?, ?)").bind(KEY, fresh).run();
  if (meta.changes) return { claim: fresh };
  const value = await getSetting(env, KEY);
  const [started, finished] = String(value || "0:0").split(":").map(Number);
  if (!finished && t - started < STALE) return { status: "busy" };
  if (finished && t - finished < MIN_GAP) return { status: "too_soon" };
  const swap = await env.DB.prepare("UPDATE ctf_settings SET value = ? WHERE key = ? AND value = ?").bind(fresh, KEY, value).run();
  return swap.meta.changes ? { claim: fresh } : { status: "busy" };
}

async function tick(env, waitUntil) {
  if (!env.DB) return { status: "unavailable" };
  const t = now();
  const { liveAt, closeAt } = schedule(env);
  if (t < liveAt - BEFORE || t >= closeAt + AFTER) return { status: "idle" };
  const { claim, status } = await claimTick(env, t);
  if (!claim) return { status };
  const out = { status: "ran", claude: claudeConfigured(env) ? "ok" : "missing" };
  try {
    out.setup = (await ensureDiscordSetup(env)).status;
    // Break reminders first: they're time-sensitive, and their own failure
    // mustn't stop the reviews.
    try { out.reminder = (await postReminder(env)).status; } catch (e) { console.error("reminder step failed", e.message); out.reminder = "error"; }
    const controls = await autopilotControls(env);
    const max = Math.min(10, Math.max(1, Math.floor(Number(env.CTF_AUTOPILOT_BATCH)) || 2));
    if (controls.off) out.autopilot = "off";
    else out.reviews = await reviewPending(env, { max, budgetMs: 25000, waitUntil, controls });
    out.results = (await postResults(env)).status;
    // gave_up: pending ones the bot stopped trying, waiting for an organizer.
    const pending = await env.DB.prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN st.value LIKE 'gave_up:%' THEN 1 ELSE 0 END), 0) AS gave_up
       FROM ctf_submissions s LEFT JOIN ctf_settings st ON st.key = 'autopilot:' || s.id WHERE s.status = 'pending'`
    ).first();
    out.pending = pending?.n ?? 0;
    out.gave_up = pending?.gave_up ?? 0;
    // A full batch: the clock may call again before the next minute.
    out.more = Object.values(out.reviews || {}).reduce((a, b) => a + b, 0) >= max;
  } catch (e) {
    console.error("tick failed", e.message);
    out.status = "error";
  } finally {
    await env.DB.prepare("UPDATE ctf_settings SET value = ? WHERE key = ? AND value = ?").bind(`${t}:${now()}`, KEY, claim).run();
  }
  return out;
}

export const onRequestGet = async ({ env, waitUntil }) => json(await tick(env, waitUntil));
export const onRequestPost = onRequestGet;
