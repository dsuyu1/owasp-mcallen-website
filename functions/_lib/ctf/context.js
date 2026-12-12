// Who is asking, for the Mission Zero routes.
import { signedInMember } from "../guard.js";
import { authConfigured, error, getUser } from "../http.js";
import { eventState, getParticipant, isAdmin } from "./store.js";

// For changes: same-origin, signed in. Returns { res } on failure.
export async function ctfMember(request, env) {
  const { res, user } = await signedInMember(request, env);
  if (res) return { res };
  const [participant, event] = await Promise.all([getParticipant(env, user.id), eventState(env)]);
  return { user, participant, event, admin: isAdmin(env, user) };
}

// For organizer pages. Reads need only the session; changes also need the
// same-origin check.
export async function ctfAdmin(request, env, { write = false } = {}) {
  if (write) {
    const ctx = await ctfMember(request, env);
    if (ctx.res) return ctx;
    return ctx.admin ? ctx : { res: error(403, "not_admin", "Organizers only.") };
  }
  if (!authConfigured(env)) return { res: error(503, "unavailable", "Discord sign-in isn't set up yet.") };
  const user = await getUser(request, env);
  if (!user) return { res: error(401, "signed_out", "Sign in with Discord first.") };
  if (!isAdmin(env, user)) return { res: error(403, "not_admin", "Organizers only.") };
  return { user, event: await eventState(env), admin: true };
}
