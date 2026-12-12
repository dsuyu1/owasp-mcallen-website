// POST /api/discord/interactions: Discord's HTTP interactions endpoint for the
// /mission-zero command (functions/_lib/ctf/commands.js). Every request must
// carry a valid Ed25519 signature from the application's key (X-Signature-Ed25519
// over X-Signature-Timestamp + body), or it gets a 401.
import { handleCommand } from "../../_lib/ctf/commands.js";
import { verifySignature } from "../../_lib/ctf/bot.js";
import { json } from "../../_lib/http.js";

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return new Response("unavailable", { status: 503 });
  const raw = await request.text();
  if (raw.length > 100_000) return new Response("too large", { status: 413 });
  if (!(await verifySignature(env, request, raw))) return new Response("invalid request signature", { status: 401 });
  let i;
  try { i = JSON.parse(raw); } catch { return new Response("bad request", { status: 400 }); }
  if (i?.type === 1) return json({ type: 1 }); // PING
  if (i?.type !== 2) return json({ type: 4, data: { content: "Nothing to do here.", flags: 64, allowed_mentions: { parse: [] } } });
  try {
    return await handleCommand(env, i, waitUntil);
  } catch (e) {
    console.error("interaction failed", e.message);
    return json({ type: 4, data: { content: "Something went wrong. Try again in a minute.", flags: 64, allowed_mentions: { parse: [] } } });
  }
}
