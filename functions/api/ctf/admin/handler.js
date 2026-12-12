// Mission 08 approvals by handler code.
//   GET  /api/ctf/admin/handler?code=MZ-ABCD-EFGH  who sent this code
//   POST /api/ctf/admin/handler { code }           approve it
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { ReviewConflict, decide, normalizeCode } from "../../../_lib/ctf/review.js";
import { audit, credit, recordSubmission } from "../../../_lib/ctf/store.js";
import { error, json } from "../../../_lib/http.js";

async function lookup(env, value) {
  const code = normalizeCode(value);
  if (!code) return { res: error(422, "invalid", "Handler codes look like MZ-ABCD-EFGH.") };
  const p = await env.DB.prepare(
    `SELECT p.user_id, p.alias, u.username, u.global_name,
            (SELECT 1 FROM ctf_completions c WHERE c.user_id = p.user_id AND c.mission = 'handler') AS done,
            (SELECT MAX(id) FROM ctf_submissions s WHERE s.user_id = p.user_id AND s.mission = 'handler' AND s.status = 'pending') AS pending_id
     FROM ctf_participants p JOIN users u ON u.id = p.user_id WHERE p.handler_code = ?`
  ).bind(code).first();
  if (!p) return { res: error(404, "unknown_code", `No agent has ${code}.`) };
  return { code, p };
}

const describe = (code, p, status) => ({
  code, alias: p.alias, discord: p.global_name ? `${p.global_name} (@${p.username})` : `@${p.username}`, status,
});

export async function onRequestGet({ request, env }) {
  const ctx = await ctfAdmin(request, env);
  if (ctx.res) return ctx.res;
  const found = await lookup(env, new URL(request.url).searchParams.get("code"));
  if (found.res) return found.res;
  const { code, p } = found;
  return json(describe(code, p, p.done ? "done" : p.pending_id ? "pending" : "not_sent"));
}

export async function onRequestPost({ request, env, waitUntil }) {
  const ctx = await ctfAdmin(request, env, { write: true });
  if (ctx.res) return ctx.res;
  // Handler codes expire with the event.
  if (ctx.event.phase === "closed") return error(403, "closed", "Mission Zero is closed, so handler codes have expired.");
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const found = await lookup(env, body?.code);
  if (found.res) return found.res;
  const { code, p } = found;
  if (p.done) return json(describe(code, p, "done"));
  try {
    if (p.pending_id) {
      await decide(env, ctx.user, p.pending_id, "accept", "The handler got your message. Mission 09 is open.", waitUntil);
    } else {
      // They messaged the handler but didn't press "I sent it": credit it now.
      const sub = await recordSubmission(env, p.user_id, "handler", {
        evidence: { code }, status: "accepted", note: "The handler got your message. Mission 09 is open.", duringEvent: ctx.event.phase === "live",
      });
      await credit(env, p.user_id, "handler", { ...sub, during_event: ctx.event.phase === "live" });
      await audit(env, ctx.user, "accept", `${p.user_id}:handler`, { submission: sub.id, code });
    }
  } catch (e) {
    if (!(e instanceof ReviewConflict)) throw e;
  }
  return json(describe(code, p, "done"));
}
