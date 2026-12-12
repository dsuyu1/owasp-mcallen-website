// POST /api/ctf/admin/review { id, decision: "accept" | "reject" | "mentor", note }
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { ReviewConflict, decide } from "../../../_lib/ctf/review.js";
import { error, json } from "../../../_lib/http.js";

export async function onRequestPost({ request, env, waitUntil }) {
  const ctx = await ctfAdmin(request, env, { write: true });
  if (ctx.res) return ctx.res;
  let body;
  try { body = await request.json(); } catch { body = {}; }
  const id = Number(body?.id);
  if (!Number.isInteger(id) || !["accept", "reject", "mentor"].includes(body?.decision)) return error(422, "invalid", "Send a submission id and a decision.");
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : "";
  // Mission 08 is approved by the handler, who has the Slack messages, with the
  // code from the message (POST /api/ctf/admin/handler), not from the queue.
  if (body.decision === "accept") {
    const sub = await env.DB.prepare("SELECT mission FROM ctf_submissions WHERE id = ?").bind(id).first();
    if (sub?.mission === "handler") return error(409, "use_code", "Approve mission 08 with the code from the agent’s Slack message, in the Handler codes box.");
  }
  try {
    return json({ ok: true, ...(await decide(env, ctx.user, id, body.decision, note, waitUntil)) });
  } catch (e) {
    if (e instanceof ReviewConflict) return error(409, "conflict", e.message);
    throw e;
  }
}
