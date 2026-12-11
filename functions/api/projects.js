// GET /api/projects: how many members follow each project.
import { json } from "../_lib/http.js";
import { PROJECTS } from "../_lib/projects.js";

export async function onRequestGet({ env }) {
  const counts = Object.fromEntries(Object.keys(PROJECTS).map((slug) => [slug, 0]));
  if (env.DB) {
    const { results } = await env.DB.prepare("SELECT project, COUNT(*) AS n FROM interests GROUP BY project").all();
    for (const r of results) if (r.project in counts) counts[r.project] = r.n;
  }
  return json({ counts });
}
