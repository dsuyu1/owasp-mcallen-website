// Checks shared by the routes that change something for the signed-in member.
import { UNKNOWN_MEMBER } from "./discord.js";
import { authConfigured, error, getUser, sameOrigin } from "./http.js";

// Returns { user } or { res } (an error response to send back).
export async function signedInMember(request, env) {
  if (!sameOrigin(request)) return { res: error(403, "bad_origin", "Cross-site request refused.") };
  if (!authConfigured(env)) return { res: error(503, "unavailable", "Discord sign-in isn't set up yet.") };
  const user = await getUser(request, env);
  if (!user) return { res: error(401, "signed_out", "Sign in with Discord first.") };
  return { user };
}

// Turns a failed Discord call into a response the page understands.
export function discordFailure(e, what) {
  // They left the Discord server since signing in: signing in again re-adds them.
  if (e.code === UNKNOWN_MEMBER) return error(409, "not_in_server", "Rejoin the Discord server first.");
  console.error(`${what} failed`, e.status, e.code, e.message);
  if (e.status === 429) return error(503, "discord_busy", "Discord is busy. Try again in a few seconds.");
  return error(502, "discord_error", "Discord didn't accept the change. Try again in a minute.");
}
