// How each Mission Zero submission is checked. Each grader returns
//   { status, message, evidence, checks }
// status: accepted (scores now) | pending (an organizer decides) | wrong.
// `message` is shown to the participant; `checks` only to organizers.
import { guildMember } from "../discord.js";
import { githubCode, labConfigured, labFlag, signalFlag } from "./crypto.js";
import { GitHubUnavailable, githubUser, parsePrUrl, parseRepoUrl, pullRequest, validLogin } from "./github.js";
import { MISSION, NOT_OWASP_OWNERS, explainsServerSideAuthz, gradeStc, owaspRepo } from "./missions.js";
import { getSetting } from "./store.js";

// Pull requests must be opened on or after this time (midnight, Dec 12 2026,
// in McAllen) unless an organizer sets "pr_since".
const DEFAULT_PR_SINCE = Date.UTC(2026, 11, 12, 6, 0, 0) / 1000;

export class Invalid extends Error {
  constructor(message, fields) { super(message); this.fields = fields; }
}

const text = (v) => (typeof v === "string" ? v.trim() : "");

// Checks a form's fields against the mission definition.
function readFields(mission, body) {
  const out = {};
  const fields = {};
  for (const f of mission.fields || []) {
    if (f.type === "checkbox") { out[f.name] = body[f.name] === true; continue; }
    const value = text(body[f.name]).slice(0, f.max ?? 500);
    if (f.required && !value) fields[f.name] = "Required.";
    else if (f.min && value && value.length < f.min) fields[f.name] = `Write at least ${f.min} characters.`;
    else if (f.type === "url" && value) {
      let ok = false;
      try { ok = new URL(value).protocol === "https:"; } catch { /* not a URL */ }
      if (!ok) fields[f.name] = "Enter a full https:// link.";
    }
    out[f.name] = value;
  }
  if (Object.keys(fields).length) throw new Invalid("Check the highlighted fields.", fields);
  return out;
}

function quizScore(mission, answers) {
  const list = Array.isArray(answers) ? answers : [];
  const correct = mission.questions.filter((q, i) => Number(list[i]) === q.answer).length;
  return { correct, of: mission.questions.length };
}

// What gets stored of a quiz: one small number (or nothing) per question.
const keptAnswers = (mission, answers) =>
  mission.questions.map((_, i) => {
    const n = Array.isArray(answers) ? Number(answers[i]) : NaN;
    return Number.isInteger(n) && n >= 0 && n < 100 ? n : null;
  });

const sameFlag = (a, b) => text(a).toLowerCase() === String(b).toLowerCase();

export const GRADERS = {
  async discord({ env, user }) {
    if (!env.DISCORD_BOT_TOKEN) return { status: "pending", message: "An organizer will check that you're in the server." };
    const member = await guildMember(env, user.id);
    if (member) return { status: "accepted", message: "You're in the OWASP McAllen server." };
    return { status: "wrong", message: "You aren't in the OWASP McAllen server yet. Join it, then check again." };
  },

  async chapter({ body }) {
    const evidence = readFields(MISSION.chapter, body);
    return { status: "pending", evidence, message: "Waiting for an organizer to confirm you joined the chapter." };
  },

  async top10({ body }) {
    const { correct, of } = quizScore(MISSION.top10, body.answers);
    const evidence = { answers: keptAnswers(MISSION.top10, body.answers) };
    if (correct === of) return { status: "accepted", message: "All correct.", evidence };
    return { status: "wrong", message: `${correct} of ${of} correct. Check the Top 10 pages and try again.`, evidence };
  },

  async project({ body }) {
    const evidence = readFields(MISSION.project, body);
    const repo = parseRepoUrl(evidence.repo);
    if (!repo) throw new Invalid("Check the highlighted fields.", { repo: "Give the project's GitHub repository, like https://github.com/OWASP/ASVS." });
    const notOwasp = NOT_OWASP_OWNERS[repo.owner.toLowerCase()];
    if (notOwasp) throw new Invalid(notOwasp, { repo: notOwasp });
    if (!owaspRepo(repo.owner, repo.repo)) {
      return { status: "pending", evidence, checks: { repo: "not on the OWASP owner list" }, message: "We don't recognize that repository as an OWASP project; an organizer will check it." };
    }
    return { status: "accepted", evidence, message: "Good find. Keep it for mission 10." };
  },

  async signal({ env, user, body }) {
    const flag = text(body.flag).slice(0, 64);
    if (sameFlag(flag, await signalFlag(env, user.id))) return { status: "accepted", message: "Signal received." };
    return { status: "wrong", evidence: { flag }, message: "That isn't your signal. Make sure you're signed in when you open the signal page." };
  },

  async lab({ env, user, body }) {
    const evidence = readFields(MISSION.lab, body);
    if (/practice/i.test(evidence.flag)) {
      return { status: "wrong", evidence, message: "That's the practice flag. Open Pixel Vault from this page so your own flag shows." };
    }
    // Without LAB_SECRET nobody can get a real flag, so there's nothing to review.
    if (!labConfigured(env)) throw new Invalid("Pixel Vault isn't open yet. Ask a volunteer.");
    if (!sameFlag(evidence.flag, await labFlag(env, user.id))) return { status: "wrong", evidence, message: "That isn't your lab flag." };
    if (explainsServerSideAuthz(evidence.explanation)) return { status: "accepted", evidence, message: "Flag and explanation accepted." };
    return { status: "pending", evidence, checks: { flag: "correct" }, message: "Your flag is right. A volunteer will read your explanation." };
  },

  async slack({ body }) {
    const evidence = readFields(MISSION.slack, body);
    if (evidence.permalink && !/^https:\/\/[a-z0-9-]+\.slack\.com\//i.test(evidence.permalink)) {
      throw new Invalid("Check the highlighted fields.", { permalink: "Paste a Slack message link (https://….slack.com/…), or leave it empty." });
    }
    return { status: "pending", evidence, message: "Waiting for an organizer to find your introduction." };
  },

  async handler({ participant }) {
    return { status: "pending", evidence: { code: participant.handler_code }, message: `The handler will look for ${participant.handler_code} in their messages.` };
  },

  async github({ env, user, participant, body }) {
    const { login } = readFields(MISSION.github, body);
    if (!validLogin(login)) throw new Invalid("Check the highlighted fields.", { login: "That isn't a valid GitHub username." });
    const { correct, of } = quizScore(MISSION.github, body.answers);
    if (correct < of) return { status: "wrong", evidence: { login }, message: `${correct} of ${of} answers correct. Try again.` };
    const code = await githubCode(env, user.id);
    let gh;
    try {
      gh = await githubUser(env, login);
    } catch (e) {
      if (!(e instanceof GitHubUnavailable)) throw e;
      return { status: "pending", evidence: { login, code }, checks: { github: e.message }, message: "GitHub didn't answer. An organizer will check your bio." };
    }
    if (!gh) return { status: "wrong", evidence: { login }, message: `There's no GitHub user called ${login}.` };
    if (!String(gh.bio || "").toLowerCase().includes(code)) {
      return { status: "wrong", evidence: { login }, message: `Your GitHub bio doesn't show ${code} yet. Save your profile and try again in a minute.` };
    }
    const LINKED = { status: "wrong", evidence: { login }, message: "That GitHub account is linked to another agent." };
    const taken = await env.DB.prepare(
      "SELECT 1 FROM ctf_participants WHERE (github_id = ? OR lower(github_login) = lower(?)) AND user_id != ?"
    ).bind(String(gh.id), gh.login, user.id).first();
    if (taken) return LINKED;
    try {
      await env.DB.prepare("UPDATE ctf_participants SET github_id = ?, github_login = ? WHERE user_id = ?").bind(String(gh.id), gh.login, participant.user_id).run();
    } catch (e) {
      // Two agents linking the same account at once: the unique index stops the second.
      if (/UNIQUE/i.test(e.message)) return LINKED;
      throw e;
    }
    return { status: "accepted", evidence: { login: gh.login, id: gh.id }, message: `Linked GitHub account @${gh.login}.` };
  },

  async pr({ env, user, participant, body }) {
    const fields = readFields(MISSION.pr, body);
    if (!fields.url) {
      if (!fields.mentor) throw new Invalid("Check the highlighted fields.", { url: "Paste your pull request link, or tick “I need a mentor”." });
      return { status: "pending", evidence: fields, checks: { mentor: true }, message: "A mentor will reach out. Come back with your pull request link when it's open." };
    }
    const pr = parsePrUrl(fields.url);
    if (!pr) throw new Invalid("Check the highlighted fields.", { url: "Use the pull request's address, like https://github.com/OWASP/ASVS/pull/123." });
    const notOwasp = NOT_OWASP_OWNERS[pr.owner.toLowerCase()];
    if (notOwasp) throw new Invalid(notOwasp, { url: notOwasp });
    if (!fields.summary || fields.summary.length < 20) throw new Invalid("Check the highlighted fields.", { summary: "Tell us what you changed and why (at least 20 characters)." });
    const evidence = { ...fields, url: pr.url };
    // Each pull request counts once. A claim still waiting from while GitHub was
    // down (author not checked) doesn't block anyone: the organizer sees both.
    const claims = await env.DB.prepare(
      `SELECT status, json_extract(evidence, '$._checks.author') AS author FROM ctf_submissions
       WHERE mission = 'pr' AND user_id != ? AND status IN ('pending', 'accepted') AND lower(json_extract(evidence, '$.url')) = ?`
    ).bind(user.id, pr.url).all();
    const unchecked = (c) => c.status === "pending" && String(c.author || "").startsWith("NOT CHECKED");
    if (claims.results.some((c) => !unchecked(c))) return { status: "wrong", evidence, message: "Another agent already submitted that pull request. Each one counts once." };
    const since = Number(await getSetting(env, "pr_since")) || DEFAULT_PR_SINCE;

    const checks = claims.results.length ? { duplicate: "another agent also sent this pull request while GitHub was down" } : {};
    let data;
    try {
      data = await pullRequest(env, pr);
    } catch (e) {
      if (!(e instanceof GitHubUnavailable)) throw e;
      const who = participant.github_login ? `must be @${participant.github_login}` : "no GitHub account linked";
      return {
        status: "pending", evidence,
        checks: { ...checks, github: e.message, author: `NOT CHECKED: ${who}`, created_at: `NOT CHECKED: must be opened on or after ${new Date(since * 1000).toISOString()}`, repo: `${pr.owner}/${pr.repo}` },
        message: "GitHub didn't answer, so an organizer will check your pull request by hand.",
      };
    }
    if (!data) return { status: "wrong", evidence, message: "We couldn't find that pull request. Is the repository public?" };
    const author = data.user || {};
    const linked = participant.github_id ? String(author.id) === participant.github_id
      : participant.github_login && String(author.login).toLowerCase() === participant.github_login.toLowerCase();
    if (!linked) {
      return { status: "wrong", evidence, message: `That pull request was opened by @${author.login}, not the GitHub account you linked${participant.github_login ? ` (@${participant.github_login})` : ""}.` };
    }
    const created = Date.parse(data.created_at) / 1000;
    if (!(created >= since)) return { status: "wrong", evidence, message: "That pull request was opened before Mission Zero started. Open a new one today." };
    const base = data.base?.repo || {};
    checks.repo = base.full_name;
    checks.state = data.merged ? "merged" : data.state;
    checks.files = data.changed_files;
    checks.additions = data.additions;
    checks.deletions = data.deletions;
    checks.created_at = data.created_at;
    if (!owaspRepo(base.owner?.login || pr.owner, base.name || pr.repo)) {
      checks.owasp = false;
      return { status: "pending", evidence, checks, message: "That repository isn't on our OWASP list, so an organizer will check it along with your pull request." };
    }
    if (/^www-/i.test(base.name || "")) checks.note = "www- repositories are OWASP website pages, not projects";
    return { status: "pending", evidence, checks, message: "Pull request found. An organizer will review it." };
  },

  async stc({ body }) {
    const evidence = readFields(MISSION.stc, body);
    const g = gradeStc(evidence);
    if (g.all) return { status: "accepted", evidence, message: "All three right. Thanks for visiting STC!" };
    return { status: "pending", evidence, checks: g, message: "A volunteer will check your answers." };
  },
};
