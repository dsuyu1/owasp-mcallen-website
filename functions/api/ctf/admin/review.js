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
  try {
    return json({ ok: true, ...(await decide(env, ctx.user, id, body.decision, note, waitUntil)) });
  } catch (e) {
    if (e instanceof ReviewConflict) return error(409, "conflict", e.message);
    throw e;
  }
}
