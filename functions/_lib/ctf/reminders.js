// Mission Zero reminders: @everyone posts in #announcements during the kickoff's
// breaks (9:55-10:05 and 10:50-11:00 in McAllen), two per break, plus one quiet
// update (no ping) at 10:40 explaining mission 02's screenshot step. The tick
// (functions/api/ctf/tick.js) calls postReminder() every minute. A reminder goes
// out only while the hunt is live and within WINDOW seconds of its time, so a
// late tick never posts a stale "break time". Each one posts once, with the same
// claim + Discord nonce pattern as the check-in ping (functions/_lib/checkin.js).
// To stop the rest: INSERT OR REPLACE INTO ctf_settings (key, value) VALUES ('reminders', 'off').
import { announceChannel } from "../checkin.js";
import { postMessage } from "../discord.js";
import { eventState, getSetting, setSetting } from "./store.js";
import { now } from "../http.js";

const at = (local) => Date.parse(`2026-12-12T${local}:00-06:00`) / 1000;
const PLAY = "https://owaspmcallen.org/ctf/";
const BOARD = "https://owaspmcallen.org/ctf/leaderboard/";
const SLACK_JOIN = "https://app.slack.com/t/owasp/join/HTbXGhGVKv7";

export const REMINDERS = [
  {
    id: "break1-start",
    at: at("09:55"),
    text: `@everyone ☕ Break time! Mission Zero, the kickoff CTF, is live until noon. Grab a snack and knock out a mission or two before the next talk at 10:05: ${PLAY}\n` +
      `Stuck? Type /mission-zero help right here in Discord. Standings: ${BOARD}`,
  },
  {
    id: "break1-end",
    at: at("10:01"),
    text: `@everyone 4 minutes left in the break. Haven't started Mission Zero yet? Sign in with Discord at ${PLAY} and finish the first mission now: it takes under a minute.\n` +
      "Next talk at 10:05 in Room 1.108: I’m a Firefox Nightly tester IAmA.",
  },
  {
    // Posted during the 10:05 talk, so it pings nobody.
    id: "update-m02",
    at: at("10:40"),
    ping: false,
    text: async (env) => {
      const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM ctf_participants").first())?.n || 0;
      return `📣 Mission Zero update: ${n} agents are playing and the board is moving: ${BOARD}\n` +
        "Stuck on mission 02? Sending the form on the site is only step one. Then take a screenshot of the owasp.org chapter page showing " +
        "“You're a member of OWASP McAllen”, type **/mission-zero proof** here in Discord, pick 02 and attach the screenshot. " +
        "The bot checks it in about a minute. Missions 07 and 08 work the same way.";
    },
  },
  {
    id: "break2-start",
    at: at("10:50"),
    text: "@everyone Second break! Mission Zero closes at noon. Stuck on mission 02? Sending the form on the site isn't enough. " +
      "Open your owasp.org dashboard, go to the Memberships tab and screenshot OWASP McAllen under Your Chapters, then type **/mission-zero proof** " +
      "here in Discord and attach it. Same for 07 and 08.\n" +
      `Can't get into OWASP Slack for 07 and 08? Join with this link, no owasp.org email needed: ${SLACK_JOIN}\nStandings: ${BOARD}`,
  },
  {
    id: "break2-end",
    at: at("10:56"),
    text: `@everyone Last call before Demo time! at 11:00 in Room 1.108. Mission Zero stays open for one more hour, and every mission you finish counts: ${PLAY}`,
  },
];

const WINDOW = 180;  // post only in the first 3 minutes after a reminder's time
const LEASE = 30;    // a claim this old with no post is retried
const MAX_TRIES = 3;

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

// Tests move every reminder by CTF_REMINDER_SHIFT seconds.
const due = (env, t) => {
  const shift = Number(env.CTF_REMINDER_SHIFT) || 0;
  return REMINDERS.find((r) => t >= r.at + shift && t < r.at + shift + WINDOW);
};

async function claim(env, key, t) {
  const fresh = `claimed:${t}:1`;
  const { meta } = await env.DB.prepare("INSERT OR IGNORE INTO ctf_settings (key, value) VALUES (?, ?)").bind(key, fresh).run();
  if (meta.changes) return { claim: fresh };
  const value = await getSetting(env, key);
  const m = /^claimed:(\d+):(\d+)$/.exec(value || "");
  if (!m) return { status: "already" };
  if (t - Number(m[1]) < LEASE) return { status: "in_progress" };
  if (Number(m[2]) >= MAX_TRIES) return { status: "gave_up" };
  const next = `claimed:${t}:${Number(m[2]) + 1}`;
  const swap = await env.DB.prepare("UPDATE ctf_settings SET value = ? WHERE key = ? AND value = ?").bind(next, key, value).run();
  return swap.meta.changes ? { claim: next } : { status: "in_progress" };
}

export async function postReminder(env) {
  const t = now();
  const r = due(env, t);
  if (!r) return { status: "none" };
  if (!env.DB || !env.DISCORD_BOT_TOKEN) return { status: "unavailable" };
  if ((await getSetting(env, "reminders")) === "off") return { status: "off" };
  if ((await eventState(env)).phase !== "live") return { status: "not_live" };
  const key = `reminder:${r.id}`;
  const { claim: c, status } = await claim(env, key, t);
  if (!c) return { status, id: r.id };
  let msg;
  try {
    msg = await withTimeout(postMessage(env, announceChannel(env), {
      content: typeof r.text === "function" ? await r.text(env) : r.text,
      allowed_mentions: { parse: r.ping === false ? [] : ["everyone"] },
      nonce: `mz-${r.id}`,
      enforce_nonce: true,
    }), 10000);
  } catch (e) {
    // Keep the claim: a tick after LEASE seconds tries again, and the nonce
    // stops a second @everyone if this one did go through.
    console.error("reminder failed", r.id, e.status, e.code, e.message);
    return { status: "failed", id: r.id };
  }
  try {
    await setSetting(env, key, JSON.stringify({ at: t, channel: announceChannel(env), message: msg?.id ?? null }));
  } catch (e) {
    console.error("reminder posted, but saving that failed", e.message);
  }
  return { status: "posted", id: r.id };
}
