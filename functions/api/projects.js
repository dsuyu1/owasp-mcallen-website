// GET /api/projects: for each project, how many members follow it and the most
// recent followers' Discord names and avatars (shown next to the button).
import { json, publicUser } from "../_lib/http.js";
import { PROJECTS } from "../_lib/projects.js";

const SHOWN = 8; // avatars returned per project

export async function onRequestGet({ env }) {
  const projects = Object.fromEntries(Object.keys(PROJECTS).map((slug) => [slug, { count: 0, people: [] }]));
  if (env.DB) {
    const [counts, recent] = await env.DB.batch([
      env.DB.prepare("SELECT project, COUNT(*) AS n FROM interests GROUP BY project"),
      env.DB.prepare(
        `SELECT project, id, username, global_name, avatar FROM (
           SELECT i.project, u.id, u.username, u.global_name, u.avatar,
                  ROW_NUMBER() OVER (PARTITION BY i.project ORDER BY i.created_at DESC, u.id) AS rank
           FROM interests i JOIN users u ON u.id = i.user_id
         ) WHERE rank <= ? ORDER BY project, rank`
      ).bind(SHOWN),
    ]);
    for (const r of counts.results) if (projects[r.project]) projects[r.project].count = r.n;
    for (const r of recent.results) {
      if (!projects[r.project]) continue;
      const { id, name, avatar } = publicUser(r);
      projects[r.project].people.push({ id, name, avatar });
    }
  }
  return json({ projects });
}
