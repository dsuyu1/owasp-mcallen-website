// Virtual check-in for the kickoff: a name, nothing else. See migrations/0005.
import { ctfSecret, hmacHex } from "./ctf/crypto.js";
import { getSetting, setSetting } from "./ctf/store.js";
import { postMessage } from "./discord.js";
import { cookie, getCookie, now, randomToken } from "./http.js";

export const EVENT = "kickoff-2026";
// Open all of Saturday, Dec 12 (McAllen time) until 6 PM, so people can check in
// on the way, at the door or a little late. The page shows the same window.
export const OPENS = Date.parse("2026-12-12T00:00:00-06:00") / 1000;
export const CLOSES = Date.parse("2026-12-12T18:00:00-06:00") / 1000;
export const EVENTBRITE = "https://www.eventbrite.com/e/owasp-mcallen-kickoff-tickets-2004667181504";

// Abuse limits. Everyone on the campus Wi-Fi can share one IP, so the per-IP
// limit sits well above the whole crowd (it only stops a script); the
// per-device one covers checking in a few friends. Signed-in organizers skip
// all three, so "ask a volunteer at the door" always works.
export const LIMITS = { perDevice: 10, perIpWindow: 600, perIp: 400, total: 20000 };

const DEVICE_COOKIE = "__Host-checkin";
const DEVICE_DAYS = 3;

export const isOpen = (t = now()) => t >= OPENS && t < CLOSES;

// Trim, fold whitespace (tabs and line breaks too) to one space, then drop
// control, format and private-use characters (bidi overrides, zero-width
// spaces) and the blank "filler" letters, so a name can't hide or reorder text
// in the organizer list. ZWJ and ZWNJ stay: emoji and Persian need them.
// 2 to 60 characters, with at least one visible letter.
const INVISIBLE = /(?![\u200C\u200D])[\p{Cc}\p{Cf}\p{Co}\p{Cs}\u115F\u1160\u3164\uFFA0\u2800]/gu;
export function cleanName(value) {
  if (typeof value !== "string") return { error: "Type your name." };
  const name = value.normalize("NFC").replace(/[\s\p{Zl}\p{Zp}]+/gu, " ").replace(INVISIBLE, "").replace(/ {2,}/g, " ").trim();
  if (!name) return { error: "Type your name." };
  if ([...name].length < 2) return { error: "Type at least 2 characters." };
  if ([...name].length > 60) return { error: "Keep it under 60 characters." };
  if (!/\p{L}/u.test(name)) return { error: "Use letters in your name." };
  return { name, key: name.toLocaleLowerCase("en-US") };
}

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The device cookie: returns its hash, and a Set-Cookie header when it's new.
export async function device(request, { create = false } = {}) {
  let token = getCookie(request, DEVICE_COOKIE);
  if (token && !/^[A-Za-z0-9_-]{20,64}$/.test(token)) token = null;
  if (!token && !create) return { hash: null, setCookie: null };
  let setCookie = null;
  if (!token) {
    token = randomToken(18);
    setCookie = cookie(DEVICE_COOKIE, token, DEVICE_DAYS * 86400);
  }
  return { hash: await sha256(`checkin-device:${token}`), setCookie };
}

// IPv6 hands each phone its own address in a /64, so count the /64.
export function ipBucket(ip) {
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.toLowerCase().split("%")[0].split("::");
  const a = head ? head.split(":") : [];
  const b = tail ? tail.split(":") : [];
  if (b.some((g) => g.includes(".")) || a.some((g) => g.includes("."))) return ip; // IPv4-mapped: rare, keep whole
  const groups = ip.includes("::") ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b] : a;
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

// A keyed hash of the IP, so the table never holds a raw address. It's only
// for the rate limit, so the POST clears it once a row is past the window.
export async function ipHash(request, env) {
  const ip = ipBucket(request.headers.get("CF-Connecting-IP") || "unknown");
  return (await hmacHex(await ctfSecret(env), `checkin-ip:${EVENT}:${ip}`)).slice(0, 32);
}

export const publicCheckin = (row) => ({ id: row.id, name: row.name, rsvp: row.rsvp, at: row.created_at });

// ---- The 8 AM "check-in is open" ping in #announcements --------------------------
// Posted once, between 8 AM and noon on the day. A cron Worker
// (workers/checkin-ping) asks for it at 8:00, 8:03 and 8:10, and the agenda
// page's first load after 8 AM asks too, so a missed cron still gets it out.
// Asking early, late or twice does nothing, so the route needs no secret.
const DEFAULT_CHANNEL = "1564352187566653494"; // #announcements
const ANNOUNCE_AT = Date.parse("2026-12-12T08:00:00-06:00") / 1000;
const ANNOUNCE_UNTIL = Date.parse("2026-12-12T12:00:00-06:00") / 1000;
const ANNOUNCED = "checkin_announced";

export const announceChannel = (env) => env.DISCORD_ANNOUNCEMENTS_CHANNEL_ID || DEFAULT_CHANNEL;
// Tests can move the time with CHECKIN_ANNOUNCE_AT (Unix seconds).
const announceAt = (env) => Number(env.CHECKIN_ANNOUNCE_AT) || ANNOUNCE_AT;

export const ANNOUNCEMENT =
  "@everyone Check-in for the OWASP McAllen kickoff is open! Breakfast tacos and coffee are in Room 1.202, " +
  "STEM Building (V), STC Pecan Campus. Check in with your name here: https://owaspmcallen.org/agenda/#check-in\n\n" +
  "Mission Zero, the kickoff CTF, is live now until noon: https://owaspmcallen.org/ctf/";

export const announceDue = (env, t = now()) => t >= announceAt(env) && t < ANNOUNCE_UNTIL;

// Discord returns the earlier message instead of posting a second one when the
// same bot sends the same nonce within a few minutes.
const NONCE = "checkin-kickoff-2026";
const LEASE = 60; // a claim older than this is taken over (a crashed or hung try)
const MAX_TRIES = 5;

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

// Claims are "claimed:<time>:<try>". Only one caller holds a fresh claim; a stale
// one is taken over with a compare-and-swap, so retries run at most once a minute.
async function claimAnnouncement(env, t) {
  const fresh = `claimed:${t}:1`;
  const { meta } = await env.DB.prepare("INSERT OR IGNORE INTO ctf_settings (key, value) VALUES (?, ?)").bind(ANNOUNCED, fresh).run();
  if (meta.changes) return { claim: fresh };
  const value = await getSetting(env, ANNOUNCED);
  const m = /^claimed:(\d+)(?::(\d+))?$/.exec(value || "");
  if (!m) return { status: "already" };
  const tries = Number(m[2] || 1);
  if (t - Number(m[1]) < LEASE) return { status: "in_progress" };
  if (tries >= MAX_TRIES) return { status: "gave_up" };
  const next = `claimed:${t}:${tries + 1}`;
  const swap = await env.DB.prepare("UPDATE ctf_settings SET value = ? WHERE key = ? AND value = ?").bind(next, ANNOUNCED, value).run();
  return swap.meta.changes ? { claim: next } : { status: "in_progress" };
}

export async function announceCheckin(env) {
  const t = now();
  if (t < announceAt(env)) return { status: "early" };
  if (t >= ANNOUNCE_UNTIL) return { status: "late" };
  if (!env.DB || !env.DISCORD_BOT_TOKEN) return { status: "unavailable" };
  // Claim it first, so two callers at the same moment post one message.
  const { claim, status } = await claimAnnouncement(env, t);
  if (!claim) return { status };
  let msg;
  try {
    msg = await withTimeout(postMessage(env, announceChannel(env), {
      content: ANNOUNCEMENT,
      allowed_mentions: { parse: ["everyone"] },
      nonce: NONCE,
      enforce_nonce: true,
    }), 10000);
  } catch (e) {
    // Keep the claim: the next ask after LEASE seconds tries again, and the nonce
    // stops a second @everyone if this one was actually posted.
    console.error("check-in announcement failed", e.status, e.code, e.message);
    return { status: "failed" };
  }
  try {
    await setSetting(env, ANNOUNCED, JSON.stringify({ at: t, channel: announceChannel(env), message: msg?.id ?? null }));
  } catch (e) {
    console.error("check-in announcement posted, but saving that failed", e.message);
  }
  return { status: "posted" };
}
