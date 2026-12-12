// GET /api/avatar/<hash>: the Discord avatar of someone on a public follower
// list, fetched here so the page never shows their Discord user ID. Only people
// who follow a project are served, so this can't be used to check whether
// someone has signed in.
import { AVATAR_HASH } from "../../_lib/http.js";

const notFound = () => new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain", "Cache-Control": "public, max-age=300" } });

export async function onRequestGet({ request, env, params, waitUntil }) {
  const hash = String(params.hash || "");
  if (!AVATAR_HASH.test(hash) || !env.DB) return notFound();

  const cache = caches.default;
  const key = new Request(new URL(`/api/avatar/${hash}`, request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;

  const row = await env.DB.prepare(
    "SELECT u.id FROM users u WHERE u.avatar = ? AND EXISTS (SELECT 1 FROM interests i WHERE i.user_id = u.id) LIMIT 1"
  ).bind(hash).first();
  if (!row) return notFound();

  const cdn = env.DISCORD_CDN_BASE || "https://cdn.discordapp.com";
  let upstream;
  try {
    upstream = await fetch(`${cdn}/avatars/${row.id}/${hash}.png?size=64`, { cf: { cacheTtl: 86400 } });
  } catch {
    return notFound();
  }
  const type = upstream.headers.get("Content-Type") || "";
  if (!upstream.ok || !/^image\/(png|jpeg|webp|gif)$/.test(type)) return notFound();

  const res = new Response(upstream.body, {
    headers: {
      "Content-Type": type,
      // A new picture gets a new hash, so a cached one never goes stale.
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
  waitUntil(cache.put(key, res.clone()));
  return res;
}
