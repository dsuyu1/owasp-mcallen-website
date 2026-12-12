// GET /api/checkin/export: the kickoff check-ins as CSV, for organizers. Cells a
// spreadsheet would run as a formula are prefixed with ' (see csvCell).
import { EVENT } from "../../_lib/checkin.js";
import { ctfAdmin } from "../../_lib/ctf/context.js";
import { audit } from "../../_lib/ctf/store.js";
import { csvCell } from "../ctf/admin/export.js";

const central = (t) =>
  new Date(t * 1000).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export async function onRequestGet({ request, env }) {
  const ctx = await ctfAdmin(request, env);
  if (ctx.res) return ctx.res;
  const { results } = await env.DB.prepare(
    "SELECT name, rsvp, created_at FROM checkins WHERE event = ? ORDER BY created_at, id"
  ).bind(EVENT).all();
  const lines = [["name", "checked_in_central", "checked_in_utc", "said_they_rsvped"].map(csvCell).join(",")];
  for (const r of results) {
    const said = r.rsvp === "yes" ? "yes" : r.rsvp === "no" ? "no" : "";
    lines.push([r.name, central(r.created_at), new Date(r.created_at * 1000).toISOString(), said].map(csvCell).join(","));
  }
  await audit(env, ctx.user, "checkin_export", null, { rows: results.length });
  // The BOM makes Excel read the file as UTF-8, so accented names come out right.
  return new Response("\uFEFF" + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kickoff-check-ins-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
