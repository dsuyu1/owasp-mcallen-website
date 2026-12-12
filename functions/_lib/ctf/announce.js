// Discord webhooks for Mission Zero (both optional):
//   CTF_LIVE_WEBHOOK_URL         #ctf-live: milestones of participants who opted in
//   CTF_LEADERBOARD_WEBHOOK_URL  #ctf-leaderboard: standings, posted by an organizer
// Messages never mention anyone (allowed_mentions parse: []), and aliases are
// escaped so they can't add Discord formatting.
const escapeMd = (s) => String(s).replace(/([\\`*_~|>#\[\]()<@:-])/g, "\\$1");

async function post(url, content) {
  if (!url) return false;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "DiscordBot (https://owaspmcallen.org, 1.0)" },
    body: JSON.stringify({ content, username: "Mission Zero", allowed_mentions: { parse: [] } }),
  });
  if (!res.ok) throw new Error(`webhook ${res.status}`);
  return true;
}

// Called after a participant scores; announces only big moments, and only for
// people who said yes.
export async function announceMilestone(env, participant, { done, of, points, mission }) {
  if (!participant?.announce || !env.CTF_LIVE_WEBHOOK_URL) return;
  const who = `**${escapeMd(participant.alias)}**`;
  let text = null;
  if (mission === "pr") text = `🚀 ${who} opened their first OWASP pull request!`;
  else if (done === of) text = `🏁 ${who} completed all ${of} missions of Mission Zero with ${points} points!`;
  else if (done === 5) text = `⚡ ${who} is halfway through Mission Zero.`;
  if (!text) return;
  try { await post(env.CTF_LIVE_WEBHOOK_URL, text); } catch (e) { console.error("live announcement failed", e.message); }
}

export async function postStandings(env, rows, title) {
  const lines = rows.slice(0, 10).map((r) => `${r.rank}. ${escapeMd(r.alias)} — ${r.points} pts (${r.done}/${r.of})`);
  const text = `🏆 **${title}**\n${lines.length ? lines.join("\n") : "No scores yet."}`;
  return post(env.CTF_LEADERBOARD_WEBHOOK_URL, text);
}
