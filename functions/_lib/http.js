// Small helpers shared by the API and auth routes.

const SESSION_COOKIE = "__Host-session";
const SESSION_DAYS = 30;

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
}

export const error = (status, code, message) => json({ error: code, message }, status);

export function getCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) {
      try {
        return decodeURIComponent(part.slice(i + 1));
      } catch {
        return null; // malformed: treat as signed out
      }
    }
  }
  return null;
}

export function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function randomToken(bytes = 32) {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...buf)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Constant-time comparison for the OAuth state value.
export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// State-changing requests must come from this site. Session cookies are
// SameSite=Lax as well; this check covers older browsers and same-site subdomains.
export function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return origin !== null && origin === new URL(request.url).origin;
}

// Only allow redirects back to a path on this site. URL parsers drop tabs and
// newlines and treat "\\" like "/", so "/\t/evil.example" would leave the site:
// reject those characters, then make sure the parsed URL stays on this origin.
export function safeNext(value, fallback = "/projects/") {
  if (typeof value !== "string" || !value.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  const base = "https://site.invalid";
  let url;
  try { url = new URL(value, base); } catch { return fallback; }
  const path = url.pathname + url.search + url.hash;
  // "/a/..//evil.example" normalizes to "//evil.example", which is protocol-relative.
  return url.origin === base && !path.startsWith("//") ? path : fallback;
}

// Where a top-level navigation (a GET with no Origin header) came from:
// "site" for a link on one of this site's pages, "typed" for the address bar
// or a bookmark, and "other" for another site. Browsers without Sec-Fetch-Site
// fall back to the Referer, which this site's pages always send to themselves.
export function navigationSource(request) {
  const site = request.headers.get("Sec-Fetch-Site");
  if (site === "same-origin") return "site";
  if (site === "none") return "typed";
  if (site) return "other";
  const referer = request.headers.get("Referer");
  try {
    return referer && new URL(referer).origin === new URL(request.url).origin ? "site" : "other";
  } catch {
    return "other";
  }
}

export const now = () => Math.floor(Date.now() / 1000);

export function authConfigured(env) {
  return Boolean(env.DB && env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET && env.DISCORD_BOT_TOKEN && env.DISCORD_GUILD_ID);
}

// Sessions are random tokens in an HttpOnly cookie; only their SHA-256 is stored.
export async function createSession(env, userId) {
  const token = randomToken();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now()),
    env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
      .bind(await sha256(token), userId, now() + SESSION_DAYS * 86400),
  ]);
  return cookie(SESSION_COOKIE, token, SESSION_DAYS * 86400);
}

export async function getUser(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || !env.DB) return null;
  return env.DB.prepare(
    `SELECT u.id, u.username, u.global_name, u.avatar FROM sessions s
     JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?`
  ).bind(await sha256(token), now()).first();
}

export async function destroySession(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (token && env.DB) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return cookie(SESSION_COOKIE, "", 0);
}

export function publicUser(u) {
  return u && { id: u.id, username: u.username, name: u.global_name || u.username, avatar: avatarUrl(u) };
}

function avatarUrl(u) {
  if (u.avatar) return `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64`;
  return defaultAvatar(u);
}

const defaultAvatar = (u) => `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(u.id) >> 22n) % 6n)}.png`;

// Discord avatar hashes: 32 hex characters, "a_" first for animated ones.
export const AVATAR_HASH = /^(?:a_)?[0-9a-f]{32}$/;

// The avatar of someone shown to everyone (project followers). Discord's own
// URL contains the member's user ID, so public lists link to /api/avatar/<hash>,
// which fetches the picture without revealing whose ID it is.
export function publicAvatar(u) {
  return u.avatar && AVATAR_HASH.test(u.avatar) ? `/api/avatar/${u.avatar}` : defaultAvatar(u);
}
