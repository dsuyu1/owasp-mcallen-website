// Mission 08 approvals by handler code.
//   GET  /api/ctf/admin/handler?code=MZ-ABCD-EFGH  who sent this code
//   POST /api/ctf/admin/handler { code }           approve it
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { ReviewConflict, decide, normalizeCode } from "../../../_lib/ctf/review.js";
import { acceptsSubmissions, audit, credit, recordSubmission } from "../../../_lib/ctf/store.js";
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
  // Handler codes only count while Mission Zero takes submissions, and expire with the event.
  if (!acceptsSubmissions(ctx.event)) {
    return error(403, "closed", ctx.event.phase === "closed" ? "Mission Zero is closed, so handler codes have expired." : "Scoring hasn't started yet. Approve handler codes once Mission Zero is live.");
  }
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const NOTE = "The handler got your message. Mission 09 is open.";
  // Twice at most: if someone else changes the submission in between, look again.
  for (let round = 0; round < 2; round++) {
    const found = await lookup(env, body?.code);
    if (found.res) return found.res;
    const { code, p } = found;
    if (p.done) return json(describe(code, p, "done"));
    // Without "I sent it" there's no record of when they messaged, so the
    // approval time is used. After the event that means no event points.
    if (!p.pending_id && ctx.event.phase !== "live" && body?.confirm !== true) {
      return json({
        ...describe(code, p, "not_sent"), error: "confirm",
        message: `${p.alias} never pressed “I sent it”, so approving now counts after the event: no event points. Approve anyway?`,
      }, 409);
    }
    try {
      if (p.pending_id) {
        await decide(env, ctx.user, p.pending_id, "accept", NOTE, waitUntil);
      } else {
        const sub = await recordSubmission(env, p.user_id, "handler", { evidence: { code }, status: "accepted", note: NOTE, duringEvent: ctx.event.phase === "live" });
        await credit(env, p.user_id, "handler", sub);
        await audit(env, ctx.user, "accept", `${p.user_id}:handler`, { submission: sub.id, code });
      }
      return json(describe(code, p, "done"));
    } catch (e) {
      if (!(e instanceof ReviewConflict)) throw e;
      // Rejected by another organizer meanwhile: don't overrule them. Anything
      // else (a newer "I sent it", or already approved): look again.
      const was = p.pending_id && await env.DB.prepare("SELECT status FROM ctf_submissions WHERE id = ?").bind(p.pending_id).first();
      if (was?.status === "rejected") {
        return json({ ...describe(code, p, "rejected"), error: "conflict", message: `Another organizer just rejected ${p.alias}’s “I sent it”. Check with them first.` }, 409);
      }
    }
  }
  const again = await lookup(env, body?.code);
  if (again.res) return again.res;
  const now = again.p.done ? "done" : again.p.pending_id ? "pending" : "not_sent";
  if (now === "done") return json(describe(again.code, again.p, "done"));
  return json({ ...describe(again.code, again.p, now), error: "conflict", message: "Someone else just changed that submission. Look the code up again." }, 409);
}
