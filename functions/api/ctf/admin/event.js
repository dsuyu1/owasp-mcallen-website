// PUT /api/ctf/admin/event { phase?, disabled?: [mission ids], pause?: [ids], resume?: [ids], prSince?: unix seconds | null }
// pause/resume change the stored list of paused missions, so two organizers
// editing at once don't undo each other; disabled replaces the whole list.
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

  // Check everything before changing anything.
  if (body.phase !== undefined && !EVENT_PHASES.includes(body.phase)) return error(422, "invalid", "Unknown phase.");
  const badList = (v) => v !== undefined && (!Array.isArray(v) || v.some((id) => !MISSION[id]));
  if (badList(body.disabled) || badList(body.pause) || badList(body.resume)) return error(422, "invalid", "Unknown mission.");
  const t = body.prSince === undefined || body.prSince === null ? null : Number(body.prSince);
  if (t !== null && !(Number.isInteger(t) && t > 1.7e9 && t < 2.2e9)) return error(422, "invalid", "Bad start time.");

  if (body.phase !== undefined && body.phase !== ctx.event.phase) {
    await setSetting(env, "phase", body.phase);
    if (body.phase === "live" && !ctx.event.liveSince) await setSetting(env, "live_since", now());
    await audit(env, ctx.user, "phase", body.phase, { from: ctx.event.phase });
  }
  if (body.disabled !== undefined || body.pause !== undefined || body.resume !== undefined) {
    const base = body.disabled !== undefined ? body.disabled : ctx.event.disabled;
    const resume = body.resume || [];
    const list = [...new Set([...base.filter((id) => !resume.includes(id)), ...(body.pause || [])])];
    await setSetting(env, "disabled", JSON.stringify(list));
    await audit(env, ctx.user, "missions_off", null, list);
  }
  if (body.prSince !== undefined) {
    if (t === null) await env.DB.prepare("DELETE FROM ctf_settings WHERE key = 'pr_since'").run();
    else await setSetting(env, "pr_since", t);
    await audit(env, ctx.user, "pr_since", t === null ? null : String(t));
  }
  const prSince = await getSetting(env, "pr_since");
  return json({ ok: true, event: { ...(await eventState(env)), prSince: prSince ? Number(prSince) : null } });
}
