// Secrets and codes for Mission Zero.
//
// CTF_SECRET signs the per-participant flags and codes. It's generated on first
// use and kept in ctf_settings, so it needs no setup and survives deploys.
// LAB_SECRET is shared with the training lab Worker (workers/ctf-lab), which
// works out each participant's lab flag from the same formula.
import { getSetting } from "./store.js";

const enc = new TextEncoder();

export async function hmacHex(key, message) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomHex(bytes) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The site's own secret, created the first time it's needed.
export async function ctfSecret(env) {
  const existing = await getSetting(env, "secret");
  if (existing) return existing;
  await env.DB.prepare("INSERT OR IGNORE INTO ctf_settings (key, value) VALUES ('secret', ?)").bind(randomHex(32)).run();
  return getSetting(env, "secret");
}

// Mission 05: the flag hidden in /ctf/signal/.
export const signalFlag = async (env, userId) =>
  `MZ{signal-${(await hmacHex(await ctfSecret(env), `signal:${userId}`)).slice(0, 12)}}`;

// Mission 09: the code a participant puts in their GitHub bio to show the
// account is theirs.
export const githubCode = async (env, userId) =>
  `mz-${(await hmacHex(await ctfSecret(env), `github:${userId}`)).slice(0, 8)}`;

// Mission 08: the identifier a participant sends the handler on Slack. Random,
// short, and easy to read out (no 0/O, 1/I/L).
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export function newHandlerCode() {
  const pick = crypto.getRandomValues(new Uint8Array(8));
  const chars = [...pick].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
  return `MZ-${chars.slice(0, 4)}-${chars.slice(4)}`;
}

// ---- The training lab -------------------------------------------------------
// The lab never learns who someone is: it gets a pseudonymous subject.
//   subject = hmacHex(LAB_SECRET, "subject:" + userId).slice(0, 16)
//   token   = subject + "." + exp + "." + hmacHex(LAB_SECRET, subject + "." + exp)
//   flag    = "MZ{gallery-" + hmacHex(LAB_SECRET, "flag:" + subject).slice(0, 12) + "}"
export const labConfigured = (env) => Boolean(env.LAB_SECRET && env.LAB_URL);
const labSubject = async (env, userId) => (await hmacHex(env.LAB_SECRET, `subject:${userId}`)).slice(0, 16);

export async function labToken(env, userId, ttl = 6 * 3600) {
  const subject = await labSubject(env, userId);
  const exp = Math.floor(Date.now() / 1000) + ttl;
  return `${subject}.${exp}.${await hmacHex(env.LAB_SECRET, `${subject}.${exp}`)}`;
}

export async function labFlag(env, userId) {
  const subject = await labSubject(env, userId);
  return `MZ{gallery-${(await hmacHex(env.LAB_SECRET, `flag:${subject}`)).slice(0, 12)}}`;
}
