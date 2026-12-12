// GET /api/ctf/admin/participant?id=<discord id>: one participant's history.
// PUT /api/ctf/admin/participant { userId, alias } renames a participant, and
// { userId, reset: true } gives them a neutral "agent-xxxx" alias. Both use the
// same rules and uniqueness as a participant's own alias, and are audited.
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { SHOWN_STATUSES, audit, cleanAlias, getParticipant } from "../../../_lib/ctf/store.js";
import { error, json } from "../../../_lib/http.js";

const parse = (s) => { try { return JSON.parse(s || "null"); } catch { return null; } };

export async function onRequestGet({ request, env }) {
  const ctx = await ctfAdmin(request, env);
  if (ctx.res) return ctx.res;
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^\d{5,25}$/.test(id)) return error(422, "invalid", "Bad id.");
  const p = await env.DB.prepare(
    `SELECT p.*, u.username, u.global_name FROM ctf_participants p JOIN users u ON u.id = p.user_id WHERE p.user_id = ?`
  ).bind(id).first();
  if (!p) return error(404, "not_found", "No such participant.");
  const [{ results: subs }, { results: done }] = await Promise.all([
    // Tries that were never graded (form errors, checks that couldn't run) aren't listed.
    env.DB.prepare(
      `SELECT id, mission, evidence, status, note, during_event, submitted_at, reviewed_at FROM ctf_submissions
       WHERE user_id = ? AND status IN (${[...SHOWN_STATUSES, "superseded"].map(() => "?").join(", ")}) ORDER BY id DESC LIMIT 200`
    ).bind(id, ...SHOWN_STATUSES, "superseded").all(),
    env.DB.prepare("SELECT mission, points, submitted_at, during_event FROM ctf_completions WHERE user_id = ?").bind(id).all(),
  ]);
  return json({
    participant: {
      userId: p.user_id, alias: p.alias, discord: p.global_name ? `${p.global_name} (@${p.username})` : `@${p.username}`,
      handlerCode: p.handler_code, githubLogin: p.github_login, onLeaderboard: Boolean(p.on_leaderboard), announce: Boolean(p.announce),
    },
    completions: done,
    submissions: subs.map((s) => ({ ...s, evidence: parse(s.evidence) })),
  });
}

// agent-xxxx, from letters and digits that are hard to misread.
const TAG = "abcdefghjkmnpqrstuvwxyz23456789";
const neutralAlias = () => `agent-${[...crypto.getRandomValues(new Uint8Array(4))].map((b) => TAG[b % TAG.length]).join("")}`;

export async function onRequestPut({ request, env }) {
  const ctx = await ctfAdmin(request, env, { write: true });
  if (ctx.res) return ctx.res;
  let body;
  try { body = await request.json(); } catch { body = {}; }
  if (!body || typeof body !== "object") body = {};
  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!/^\d{5,25}$/.test(userId)) return error(422, "invalid", "Send a participant.");
  const reset = body.reset === true;
  const p = await getParticipant(env, userId);
  if (!p) return error(404, "not_found", "No such participant.");
  // A random alias can clash with one in use (or, very rarely, spell a
  // reserved word like "mod5"); try a few.
  for (let attempt = 0; attempt < (reset ? 5 : 1); attempt++) {
    const picked = cleanAlias(reset ? neutralAlias() : body.alias);
    if (picked.error && reset) continue;
    if (picked.error) return json({ error: "invalid", message: picked.error, fields: { alias: picked.error } }, 422);
    try {
      await env.DB.prepare("UPDATE ctf_participants SET alias = ?, alias_key = ? WHERE user_id = ?").bind(picked.alias, picked.key, userId).run();
    } catch (e) {
      if (!/alias_key/.test(e.message)) throw e;
      if (reset) continue;
      return json({ error: "alias_taken", message: "Another agent has that alias, or one that looks the same. Pick another.", fields: { alias: "Another agent has that alias, or one that looks the same." } }, 409);
    }
    // The target names the participant as "<id>:alias", so "Remove your data"
    // clears this entry like the others.
    await audit(env, ctx.user, "rename", `${userId}:alias`, { from: p.alias, to: picked.alias, ...(reset ? { reset: true } : {}) });
    return json({ ok: true, alias: picked.alias });
  }
  return error(409, "conflict", "Couldn't find a free alias. Try again.");
}
