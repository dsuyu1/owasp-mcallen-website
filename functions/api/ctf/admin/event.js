// PUT /api/ctf/admin/event { phase?, disabled?: [mission ids], prSince?: unix seconds | null }
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { MISSION } from "../../../_lib/ctf/missions.js";
import { EVENT_PHASES, audit, eventState, getSetting, setSetting } from "../../../_lib/ctf/store.js";
import { error, json, now } from "../../../_lib/http.js";

export async function onRequestPut({ request, env }) {
  const ctx = await ctfAdmin(request, env, { write: true });
  if (ctx.res) return ctx.res;
  let body;
  try { body = await request.json(); } catch { body = {}; }
  if (!body || typeof body !== "object") body = {};

  if (body.phase !== undefined) {
    if (!EVENT_PHASES.includes(body.phase)) return error(422, "invalid", "Unknown phase.");
    if (body.phase !== ctx.event.phase) {
      await setSetting(env, "phase", body.phase);
      if (body.phase === "live" && !ctx.event.liveSince) await setSetting(env, "live_since", now());
      await audit(env, ctx.user, "phase", body.phase, { from: ctx.event.phase });
    }
  }
  if (body.disabled !== undefined) {
    if (!Array.isArray(body.disabled) || body.disabled.some((id) => !MISSION[id])) return error(422, "invalid", "Unknown mission.");
    const list = [...new Set(body.disabled)];
    await setSetting(env, "disabled", JSON.stringify(list));
    await audit(env, ctx.user, "missions_off", null, list);
  }
  if (body.prSince !== undefined) {
    const t = body.prSince === null ? null : Number(body.prSince);
    if (t !== null && !(Number.isInteger(t) && t > 1.7e9 && t < 2.2e9)) return error(422, "invalid", "Bad start time.");
    if (t === null) await env.DB.prepare("DELETE FROM ctf_settings WHERE key = 'pr_since'").run();
    else await setSetting(env, "pr_since", t);
    await audit(env, ctx.user, "pr_since", t === null ? null : String(t));
  }
  const prSince = await getSetting(env, "pr_since");
  return json({ ok: true, event: { ...(await eventState(env)), prSince: prSince ? Number(prSince) : null } });
}
