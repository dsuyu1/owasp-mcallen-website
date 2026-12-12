// The final standings, posted once in #announcements after the hunt closes
// (schedule(env).closeAt, noon in McAllen). The post waits until no submission
// sent during the event is still pending, or 30 minutes after close, whichever
// comes first, so late reviews still count. Same "post once" pattern as the
// check-in ping (functions/_lib/checkin.js): a claim in ctf_settings, a Discord
// nonce with enforce_nonce, and a 10-second timeout. It never pings anyone.
import { announceChannel } from "../checkin.js";
import { postMessage } from "../discord.js";
import { postStandings } from "./announce.js";
import { escapeMd } from "./bot.js";
import { getSetting, schedule, setSetting, standings } from "./store.js";
import { now } from "../http.js";

const KEY = "results_announced";
const NONCE = "mz-results-2026";
const WAIT = 30 * 60;      // longest wait for pending reviews after close
const UNTIL = 12 * 3600;   // after this, don't post a stale result
const LEASE = 60;
const MAX_TRIES = 5;
export const LEADERBOARD = "https://owaspmcallen.org/ctf/leaderboard/";

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

async function claimResults(env, t) {
  const fresh = `claimed:${t}:1`;
  const { meta } = await env.DB.prepare("INSERT OR IGNORE INTO ctf_settings (key, value) VALUES (?, ?)").bind(KEY, fresh).run();
  if (meta.changes) return { claim: fresh };
  const value = await getSetting(env, KEY);
  const m = /^claimed:(\d+):(\d+)$/.exec(value || "");
  if (!m) return { status: "already" };
  if (t - Number(m[1]) < LEASE) return { status: "in_progress" };
  const tries = Number(m[2]);
  if (tries >= MAX_TRIES) return { status: "gave_up" };
  const next = `claimed:${t}:${tries + 1}`;
  const swap = await env.DB.prepare("UPDATE ctf_settings SET value = ? WHERE key = ? AND value = ?").bind(next, KEY, value).run();
  return swap.meta.changes ? { claim: next } : { status: "in_progress" };
}

export function resultsMessage(rows) {
  const lines = rows.slice(0, 10).map((r) => `${r.rank}. **${escapeMd(r.alias)}**: ${r.points} points (${r.done}/${r.of} missions${r.bonus ? " + bonus" : ""})`);
  return [
    "🏁 **Mission Zero is over!** Final standings from the kickoff:",
    "",
    lines.length ? lines.join("\n") : "Nobody scored during the event this time.",
    "",
    "Thank you to every agent who played, and to South Texas College for hosting us. Missions you didn't finish still count toward completing Mission Zero.",
    `Full leaderboard: ${LEADERBOARD}`,
  ].join("\n");
}

export async function postResults(env) {
  const t = now();
  const { closeAt } = schedule(env);
  if (t < closeAt) return { status: "early" };
  if (t >= closeAt + UNTIL) return { status: "late" };
  if (!env.DB || !env.DISCORD_BOT_TOKEN) return { status: "unavailable" };
  if ((await getSetting(env, KEY))?.startsWith("{")) return { status: "already" };
  if (t < closeAt + WAIT) {
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM ctf_submissions WHERE status IN ('pending', 'checking') AND during_event = 1").first();
    if (row?.n) return { status: "waiting", pending: row.n };
  }
  const { claim, status } = await claimResults(env, t);
  if (!claim) return { status };
  const rows = await standings(env, { scope: "event", limit: 10 });
  let msg;
  try {
    msg = await withTimeout(postMessage(env, announceChannel(env), {
      content: resultsMessage(rows),
      allowed_mentions: { parse: [] },
      nonce: NONCE,
      enforce_nonce: true,
    }), 10000);
  } catch (e) {
    // Keep the claim: the next tick after LEASE seconds tries again, and the
    // nonce returns the first message if this one did go through.
    console.error("results post failed", e.status, e.code, e.message);
    return { status: "failed" };
  }
  try {
    await setSetting(env, KEY, JSON.stringify({ at: t, channel: announceChannel(env), message: msg?.id ?? null }));
  } catch (e) {
    console.error("results posted, but saving that failed", e.message);
  }
  if (env.CTF_LEADERBOARD_WEBHOOK_URL) {
    try { await withTimeout(postStandings(env, rows, "Mission Zero final standings"), 10000); } catch (e) { console.error("leaderboard webhook failed", e.message); }
  }
  return { status: "posted", top: rows.length };
}
