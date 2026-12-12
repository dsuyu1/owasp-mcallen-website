// Discord calls the Mission Zero autopilot needs that functions/_lib/discord.js
// doesn't have: the application, guild slash commands, interaction responses,
// request signatures and attachment downloads. Same conventions as discord.js
// (DISCORD_API_BASE for tests, the DiscordBot user agent, DiscordError).
import { DiscordError } from "../discord.js";
import { getSetting, setSetting } from "./store.js";

const api = (env) => env.DISCORD_API_BASE || "https://discord.com/api/v10";
const USER_AGENT = "DiscordBot (https://owaspmcallen.org, 1.0)";
export const SITE = (env) => String(env.SITE_URL || "https://owaspmcallen.org").replace(/\/+$/, "");

// Bot (or, for interaction webhooks, unauthenticated) API call with a timeout.
export async function botCall(env, path, { method = "GET", body, auth = true, timeoutMs = 10000 } = {}) {
  const headers = { "User-Agent": USER_AGENT };
  if (auth) headers.Authorization = `Bot ${env.DISCORD_BOT_TOKEN}`;
  let payload;
  if (body !== undefined) { payload = JSON.stringify(body); headers["Content-Type"] = "application/json"; }
  const res = await fetch(api(env) + path, { method, headers, body: payload, signal: AbortSignal.timeout(timeoutMs) });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new DiscordError(res.status, data);
  return data;
}

// Discord markdown: aliases and user text can't add formatting, links or mentions.
export const escapeMd = (s) => String(s ?? "").replace(/([\\`*_~|>#\[\]()<@:-])/g, "\\$1");
export const NO_MENTIONS = { parse: [] };

// ---- Signatures ------------------------------------------------------------------
const hexBytes = (hex) => {
  if (typeof hex !== "string" || !/^(?:[0-9a-f]{2})+$/i.test(hex)) return null;
  return new Uint8Array(hex.match(/../g).map((h) => parseInt(h, 16)));
};

// The application's public key: DISCORD_PUBLIC_KEY, or the one Discord reports
// for the bot's application (cached in ctf_settings).
export async function publicKey(env) {
  if (env.DISCORD_PUBLIC_KEY) return env.DISCORD_PUBLIC_KEY.trim();
  const cached = await getSetting(env, "discord_public_key");
  if (cached) return cached;
  if (!env.DISCORD_BOT_TOKEN) return null;
  const app = await botCall(env, "/applications/@me");
  if (!app?.verify_key) return null;
  await setSetting(env, "discord_public_key", app.verify_key);
  if (app.id) await setSetting(env, "discord_app_id", app.id);
  return app.verify_key;
}

// Ed25519 over timestamp + raw body. Timestamps older or newer than 5 minutes fail.
export async function verifySignature(env, request, rawBody) {
  const sig = hexBytes(request.headers.get("X-Signature-Ed25519") || "");
  const ts = request.headers.get("X-Signature-Timestamp") || "";
  if (!sig || sig.length !== 64 || !/^\d{1,12}$/.test(ts)) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  let keyHex;
  try { keyHex = await publicKey(env); } catch (e) { console.error("discord public key lookup failed", e.message); return false; }
  const keyBytes = hexBytes(keyHex || "");
  if (!keyBytes || keyBytes.length !== 32) return false;
  try {
    const key = await crypto.subtle.importKey("raw", keyBytes, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, sig, new TextEncoder().encode(ts + rawBody));
  } catch (e) {
    console.error("signature check failed", e.message);
    return false;
  }
}

// ---- Interaction responses ------------------------------------------------------
// Edits the deferred reply. Every message the bot sends mentions nobody.
export const editReply = (env, appId, token, content) =>
  botCall(env, `/webhooks/${appId}/${token}/messages/@original`, {
    method: "PATCH", auth: false, body: { content: String(content).slice(0, 1900), allowed_mentions: NO_MENTIONS },
  });

// ---- Attachments -----------------------------------------------------------------
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
// The API takes images up to 5 MB once base64-encoded, which is 3.75 MiB of raw
// bytes. Participants are told 3.5 MB.
export const MAX_IMAGE = Math.floor((5 * 1024 * 1024 * 3) / 4);
export const MAX_IMAGE_TEXT = "3.5 MB";
const CDN_HOSTS = ["cdn.discordapp.com", "media.discordapp.net"];

// Only Discord's own CDN over https (DISCORD_CDN_TEST_HOST adds one http host, for local tests).
export function allowedAttachmentUrl(env, value) {
  let url;
  try { url = new URL(String(value)); } catch { return false; }
  if (url.username || url.password) return false;
  if (url.protocol === "https:" && CDN_HOSTS.includes(url.hostname) && !url.port) return true;
  return Boolean(env.DISCORD_CDN_TEST_HOST) && ["http:", "https:"].includes(url.protocol) && url.host === env.DISCORD_CDN_TEST_HOST;
}

// What the bytes say the image is (the declared type can lie).
function sniff(b) {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return "image/gif";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

export class AttachmentError extends Error {
  constructor(message, transient = false) { super(message); this.transient = transient; }
}

// Downloads an image attachment and returns { mediaType, base64, sha256 } (sha256 in hex).
export async function downloadImage(env, url) {
  if (!allowedAttachmentUrl(env, url)) throw new AttachmentError("not a Discord attachment");
  let res;
  try {
    res = await fetch(url, { redirect: "manual", headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
  } catch (e) {
    throw new AttachmentError(`download failed: ${e.message}`, true);
  }
  if (res.status >= 500 || res.status === 429) throw new AttachmentError(`download ${res.status}`, true);
  if (res.status !== 200) throw new AttachmentError(`download ${res.status}`);
  const declared = Number(res.headers.get("Content-Length") || 0);
  if (declared > MAX_IMAGE) throw new AttachmentError("too large");
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > MAX_IMAGE || buf.length === 0) throw new AttachmentError("too large or empty");
  const mediaType = sniff(buf);
  if (!mediaType) throw new AttachmentError("not a PNG, JPEG, WebP or GIF image");
  let bin = "";
  let base64;
  if (typeof buf.toBase64 === "function") base64 = buf.toBase64(); // native: about 20x less CPU than the loop
  else { for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000)); base64 = btoa(bin); }
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
  return { mediaType, base64, sha256: [...digest].map((b) => b.toString(16).padStart(2, "0")).join("") };
}
