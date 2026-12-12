// GET /api/projects: for each project, how many members follow it and the most
// recent followers' Discord names and avatars (shown next to the button).
import { getUser, json, publicAvatar } from "../_lib/http.js";
import { PROJECTS } from "../_lib/projects.js";

const SHOWN = 8; // avatars returned per project

export async function onRequestGet({ request, env }) {
  const projects = Object.fromEntries(Object.keys(PROJECTS).map((slug) => [slug, { count: 0, people: [] }]));
  if (env.DB) {
    // Discord user IDs stay private. The signed-in member's own entry is marked
    // so the page can add or remove it when they click the button.
    const viewer = await getUser(request, env);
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
      const name = r.global_name || r.username;
      const avatar = publicAvatar(r);
      projects[r.project].people.push(viewer && r.id === viewer.id ? { name, avatar, self: true } : { name, avatar });
    }
  }
  return json({ projects });
}
