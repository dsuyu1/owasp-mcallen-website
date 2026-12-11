// GET /auth/discord/login?project=<slug>&next=<path>
// Starts Discord sign-in. If a project is given, the member follows it once signed in.
import { authorizeUrl } from "../../_lib/discord.js";
import { authConfigured, cookie, randomToken, safeNext } from "../../_lib/http.js";
import { isProject } from "../../_lib/projects.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  const project = url.searchParams.get("project");

  if (!authConfigured(env)) {
    return Response.redirect(new URL(next + (next.includes("?") ? "&" : "?") + "auth=unavailable", url.origin), 302);
  }

  const state = randomToken(24);
  const pending = { state, next, project: isProject(project) ? project : null };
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
