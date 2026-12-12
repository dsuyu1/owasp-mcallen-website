// GitHub checks for missions 09 and 10, through GitHub's REST API only.
// Unauthenticated calls share a small hourly limit per IP address, and Workers
// share IP addresses, so set GITHUB_TOKEN (a fine-grained token with no extra
// permissions reads public data) for the event. When GitHub can't be reached,
// the submission waits for an organizer instead of failing.
// GITHUB_API_BASE is only for local tests.
const api = (env) => env.GITHUB_API_BASE || "https://api.github.com";

export class GitHubUnavailable extends Error {}

async function gh(env, path) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "owaspmcallen-mission-zero",
  };
  if (env.GITHUB_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  let res;
  try {
    // A GitHub that hangs counts as down, so a submission never waits forever.
    res = await fetch(api(env) + path, { headers, signal: AbortSignal.timeout(8000) });
  } catch (e) {
    throw new GitHubUnavailable(e.message);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new GitHubUnavailable(`GitHub ${res.status}`);
  return res.json();
}

export const validLogin = (login) => /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(login);

export const githubUser = (env, login) => gh(env, `/users/${encodeURIComponent(login)}`);

// https://github.com/<owner>/<repo>/pull/<n>, with nothing else that matters.
// Returns the parts in lower case, with the canonical URL.
export function parsePrUrl(value) {
  let url;
  try { url = new URL(String(value).trim()); } catch { return null; }
  if (url.protocol !== "https:" || !["github.com", "www.github.com"].includes(url.hostname)) return null;
  const m = /^\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})\/pull\/(\d{1,9})(?:\/(?:files|commits|checks)?)?\/?$/.exec(url.pathname);
  if (!m) return null;
  // GitHub names aren't case-sensitive, so the same pull request has one URL here.
  const owner = m[1].toLowerCase(), repo = m[2].toLowerCase(), number = Number(m[3]);
  return { owner, repo, number, url: `https://github.com/${owner}/${repo}/pull/${number}` };
}

export const pullRequest = (env, { owner, repo, number }) =>
  gh(env, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}`);

// A repository's details (fork, parent...), or null if GitHub doesn't know it.
export const repository = (env, { owner, repo }) =>
  gh(env, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);

// https://github.com/<owner>/<repo>[/...]
export function parseRepoUrl(value) {
  let url;
  try { url = new URL(String(value).trim()); } catch { return null; }
  if (url.protocol !== "https:" || !["github.com", "www.github.com"].includes(url.hostname)) return null;
  const m = /^\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})(?:\/.*)?$/.exec(url.pathname);
  return m ? { owner: m[1], repo: m[2].replace(/\.git$/, "") } : null;
}
