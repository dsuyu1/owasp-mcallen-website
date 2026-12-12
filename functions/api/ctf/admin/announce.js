// POST /api/ctf/admin/announce { scope }: posts the top 10 to #ctf-leaderboard.
import { postStandings } from "../../../_lib/ctf/announce.js";
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { audit, standings } from "../../../_lib/ctf/store.js";
import { error, json } from "../../../_lib/http.js";

export async function onRequestPost({ request, env }) {
  const ctx = await ctfAdmin(request, env, { write: true });
  if (ctx.res) return ctx.res;
  if (!env.CTF_LEADERBOARD_WEBHOOK_URL) return error(503, "no_webhook", "Set CTF_LEADERBOARD_WEBHOOK_URL first.");
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const scope = body?.scope === "all" ? "all" : "event";
  const rows = await standings(env, { scope, limit: 10 });
  try {
    await postStandings(env, rows, scope === "all" ? "Mission Zero: all verified points" : "Mission Zero leaderboard");
  } catch (e) {
    console.error("standings post failed", e.message);
    return error(502, "webhook_failed", "Discord didn't take the post. Check the webhook.");
  }
  await audit(env, ctx.user, "post_standings", scope);
  return json({ ok: true, posted: rows.length });
}
