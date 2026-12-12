// PUT /api/ctf/me: join Mission Zero, or change your alias and choices.
//   { alias, onLeaderboard, announce }
import { ctfMember } from "../../_lib/ctf/context.js";
import { newHandlerCode } from "../../_lib/ctf/crypto.js";
import { cleanAlias } from "../../_lib/ctf/store.js";
import { error, json, now } from "../../_lib/http.js";

export async function onRequestPut({ request, env }) {
  const ctx = await ctfMember(request, env);
  if (ctx.res) return ctx.res;
  let body;
  try { body = await request.json(); } catch { body = {}; }
  if (!body || typeof body !== "object") body = {};
  const { alias, key, error: aliasError } = cleanAlias(body.alias);
  if (aliasError) return json({ error: "invalid", message: aliasError, fields: { alias: aliasError } }, 422);
  const onLeaderboard = body.onLeaderboard === false ? 0 : 1;
  const announce = body.announce === true ? 1 : 0;

  try {
    if (ctx.participant) {
      await env.DB.prepare("UPDATE ctf_participants SET alias = ?, alias_key = ?, on_leaderboard = ?, announce = ? WHERE user_id = ?")
        .bind(alias, key, onLeaderboard, announce, ctx.user.id).run();
    } else {
      // A clash with another handler code is very unlikely; try a few times.
      for (let attempt = 0; ; attempt++) {
        try {
          await env.DB.prepare(
            `INSERT INTO ctf_participants (user_id, alias, alias_key, on_leaderboard, announce, handler_code, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).bind(ctx.user.id, alias, key, onLeaderboard, announce, newHandlerCode(), now()).run();
          break;
        } catch (e) {
          if (!/handler_code/.test(e.message) || attempt >= 4) throw e;
        }
      }
    }
  } catch (e) {
    if (/alias_key/.test(e.message)) {
      return json({ error: "alias_taken", message: "Another agent has that alias. Pick another.", fields: { alias: "Another agent has that alias." } }, 409);
    }
    if (/UNIQUE constraint failed: ctf_participants.user_id/.test(e.message)) return error(409, "conflict", "Try again.");
    throw e;
  }
  return json({ ok: true, alias });
}
