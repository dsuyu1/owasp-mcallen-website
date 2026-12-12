// GET /api/ctf/lab: opens Pixel Vault, the mission 06 lab, for the signed-in
// participant. The lab gets a signed, pseudonymous token that expires, never
// the participant's Discord identity.
import { labConfigured, labToken } from "../../_lib/ctf/crypto.js";
import { getParticipant } from "../../_lib/ctf/store.js";
import { getUser } from "../../_lib/http.js";

const back = (request, why) => Response.redirect(new URL(`/ctf/?lab=${why}#mission-lab`, request.url).href, 303);

export async function onRequestGet({ request, env }) {
  if (!labConfigured(env)) return back(request, "unavailable");
  const lab = String(env.LAB_URL).replace(/\/+$/, "");
  const user = await getUser(request, env);
  // Without an alias you can still practise; the practice flag doesn't score.
  if (!user || !(await getParticipant(env, user.id))) return Response.redirect(`${lab}/practice`, 303);
  const res = Response.redirect(`${lab}/start?t=${encodeURIComponent(await labToken(env, user.id))}`, 303);
  return new Response(null, { status: 303, headers: { Location: res.headers.get("Location"), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
