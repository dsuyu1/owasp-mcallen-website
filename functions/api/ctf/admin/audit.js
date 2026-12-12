// GET /api/ctf/admin/audit?before=<entry id>: older organizer log entries, for
// "Show older entries" on the desk (the overview sends only the newest ones).
import { ctfAdmin } from "../../../_lib/ctf/context.js";
import { auditLog } from "../../../_lib/ctf/store.js";
import { error, json } from "../../../_lib/http.js";

const PAGE = 100;

export async function onRequestGet({ request, env }) {
  const ctx = await ctfAdmin(request, env);
  if (ctx.res) return ctx.res;
  const before = Number(new URL(request.url).searchParams.get("before"));
  if (!Number.isInteger(before) || before < 1) return error(422, "invalid", "Send the id of the oldest entry you have.");
  const audit = await auditLog(env, { before, limit: PAGE });
  return json({ audit, more: audit.length === PAGE });
}
