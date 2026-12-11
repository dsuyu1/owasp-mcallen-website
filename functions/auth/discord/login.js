// GET /auth/discord/login?intent=<intent>&next=<path>
// Starts Discord sign-in. The optional intent runs once signed in:
//   project:<slug>   follow a project
//   group:volunteers join the volunteers
import { authorizeUrl } from "../../_lib/discord.js";
import { authConfigured, cookie, randomToken, safeNext } from "../../_lib/http.js";
import { parseIntent } from "../../_lib/intent.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));

  if (!authConfigured(env)) {
    const back = new URL(next, url.origin);
    back.searchParams.set("auth", "unavailable");
    return Response.redirect(back.toString(), 302);
  }

  const state = randomToken(24);
  const pending = { state, next, intent: parseIntent(url.searchParams.get("intent")) };
  const redirectUri = `${url.origin}/auth/discord/callback`;

  return new Response(null, {
    status: 302,
    headers: {
      Location: authorizeUrl(env, redirectUri, state),
      "Set-Cookie": cookie("__Host-oauth", JSON.stringify(pending), 600),
      "Cache-Control": "no-store",
    },
  });
}
