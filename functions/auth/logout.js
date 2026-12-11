// POST /auth/logout: ends the session on this site (the Discord server roles stay).
import { destroySession, error, sameOrigin } from "../_lib/http.js";

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return error(403, "bad_origin", "Cross-site request refused.");
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": await destroySession(request, env), "Cache-Control": "no-store" },
  });
}
