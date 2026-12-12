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
// limit is generous; the per-device one covers checking in a few friends.
export const LIMITS = { perDevice: 10, perIpWindow: 600, perIp: 60, total: 2000 };

const DEVICE_COOKIE = "__Host-checkin";
const DEVICE_DAYS = 3;

export const isOpen = (t = now()) => t >= OPENS && t < CLOSES;

// Trim, fold runs of spaces, drop control, format and private-use characters
// (zero-width, bidi overrides) so a name can't hide or reorder text in the
// organizer list. 2 to 60 characters, with at least one letter.
export function cleanName(value) {
  if (typeof value !== "string") return { error: "Type your name." };
  const name = value.normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}]/gu, "").replace(/\s+/gu, " ").trim();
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

// A keyed hash of the IP, so the table never holds a raw address.
export async function ipHash(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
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
  "STEM Building (V), STC Pecan Campus. Check in with your name here: https://owaspmcallen.org/agenda/#check-in";

export const announceDue = (env, t = now()) => t >= announceAt(env) && t < ANNOUNCE_UNTIL;

export async function announceCheckin(env) {
  const t = now();
  if (t < announceAt(env)) return { status: "early" };
  if (t >= ANNOUNCE_UNTIL) return { status: "late" };
  if (!env.DB || !env.DISCORD_BOT_TOKEN) return { status: "unavailable" };
  if (await getSetting(env, ANNOUNCED)) return { status: "already" };
  // Claim it first, so two callers at the same moment post one message.
  const claim = `claimed:${t}`;
  const { meta } = await env.DB.prepare("INSERT OR IGNORE INTO ctf_settings (key, value) VALUES (?, ?)").bind(ANNOUNCED, claim).run();
  if (!meta.changes) return { status: "already" };
  try {
    const msg = await postMessage(env, announceChannel(env), { content: ANNOUNCEMENT, allowed_mentions: { parse: ["everyone"] } });
    await setSetting(env, ANNOUNCED, JSON.stringify({ at: t, channel: announceChannel(env), message: msg?.id ?? null }));
    return { status: "posted" };
  } catch (e) {
    // Let the next ask try again.
    await env.DB.prepare("DELETE FROM ctf_settings WHERE key = ? AND value = ?").bind(ANNOUNCED, claim).run();
    console.error("check-in announcement failed", e.status, e.code, e.message);
    return { status: "failed" };
  }
}
