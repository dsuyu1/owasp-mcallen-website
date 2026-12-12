// How each Mission Zero submission is checked. Each grader returns
//   { status, message, evidence, checks }
// status: accepted (scores now) | pending (an organizer decides) | wrong.
// `message` is shown to the participant; `checks` only to organizers.
import { guildMember } from "../discord.js";
import { githubCode, labConfigured, labFlag, signalFlag } from "./crypto.js";
import { GitHubUnavailable, githubUser, parsePrUrl, parseRepoUrl, pullRequest, repository, validLogin } from "./github.js";
import { MISSION, explainsServerSideAuthz, gradeStc, notForMission, notForMissionUrl, owaspRepo } from "./missions.js";
import { getSetting } from "./store.js";

// Pull requests must be opened on or after this time (midnight, Dec 12 2026,
// in McAllen) unless an organizer sets "pr_since".
const DEFAULT_PR_SINCE = Date.UTC(2026, 11, 12, 6, 0, 0) / 1000;

export class Invalid extends Error {
  constructor(message, fields) { super(message); this.fields = fields; }
}

const text = (v) => (typeof v === "string" ? v.trim() : "");

// Checks a form's fields against the mission definition. Returns the values
// and an error per bad field, so a grader can add its own errors to the same pass.
function collectFields(mission, body) {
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
  return { values: out, errors: fields };
}

// The error for a form: a single field's own message when it says more than
// "check the fields" (ZAP, a fork, a flag's format), otherwise the usual line.
// Errors go in the form's order, so the page focuses the topmost bad field.
function invalidForm(errors, single, mission) {
  const keys = Object.keys(errors);
  const ordered = mission ? Object.fromEntries(mission.fields.filter((f) => f.name in errors).map((f) => [f.name, errors[f.name]])) : errors;
  return new Invalid(keys.length === 1 && single && errors[keys[0]] === single ? single : "Check the highlighted fields.", ordered);
}

function readFields(mission, body) {
  const { values, errors } = collectFields(mission, body);
  if (Object.keys(errors).length) throw invalidForm(errors);
  return values;
}

// Flags are often copied with the words around them ("Vault key: MZ{…}", the
// whole comment line). The first MZ{…} in the text is the answer.
const FLAG_FORMAT = "Flags look like MZ{...}. Copy everything from MZ{ to the closing }.";
const findFlag = (value) => /MZ\{[^}\s]+\}/i.exec(String(value || ""))?.[0] || null;

// For a repository outside the OWASP list: is it a fork, and of what? GitHub
// being down or slow only means nobody knows; an organizer still checks it.
async function lookUpRepo(env, repo) {
  try {
    const data = await repository(env, repo);
    if (!data) return { found: false };
    return { found: true, parent: data.fork ? data.parent?.full_name || null : null };
  } catch (e) {
    if (!(e instanceof GitHubUnavailable)) console.error("repository lookup failed", e.message);
    return { found: null };
  }
}

// When a pull request had to be opened by, in McAllen time.
const mcallenTime = (seconds) => new Date(seconds * 1000).toLocaleString("en-US", {
  timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});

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

// 02, 07 and 08 are proven with a /mission-zero proof screenshot. While one is
// still being checked, a website submission would replace (supersede) it, so
// it's refused instead (422, nothing recorded).
async function proofInReview(env, userId, mission) {
  const row = await env.DB.prepare(
    "SELECT 1 AS x FROM ctf_submissions WHERE user_id = ? AND mission = ? AND status = 'pending' AND json_extract(evidence, '$.via') = 'discord' LIMIT 1"
  ).bind(userId, mission).first();
  if (row) throw new Invalid("Your /mission-zero screenshot for this mission is still being checked. Wait for the result in Discord or on this page, or send a new screenshot with /mission-zero proof.");
}

export const GRADERS = {
  async discord({ env, user }) {
    if (!env.DISCORD_BOT_TOKEN) return { status: "pending", message: "An organizer will check that you're in the server." };
    let member;
    try {
      member = await guildMember(env, user.id);
    } catch (e) {
      // Discord down, rate limited or the bot misconfigured: the organizer queue
      // can still credit it, and checking again later replaces this.
      console.error("discord member check failed", e.status, e.code, e.message);
      return { status: "pending", checks: { discord: e.message }, message: "Discord didn't answer. The bot will check again in a minute." };
    }
    if (member) return { status: "accepted", message: "You're in the OWASP McAllen server." };
    return { status: "wrong", message: "You aren't in the OWASP McAllen server yet. Join it, then check again." };
  },

  async chapter({ env, user, body }) {
    await proofInReview(env, user.id, "chapter");
    const evidence = readFields(MISSION.chapter, body);
    return { status: "pending", evidence, message: "Now post a screenshot of your owasp.org Memberships tab showing OWASP McAllen under Your Chapters with /mission-zero proof in our Discord so the bot can verify it." };
  },

  async top10({ body }) {
    const { correct, of } = quizScore(MISSION.top10, body.answers);
    const evidence = { answers: keptAnswers(MISSION.top10, body.answers) };
    if (correct === of) return { status: "accepted", message: "All correct.", evidence };
    return { status: "wrong", message: `${correct} of ${of} correct. Check the Top 10 pages and try again.`, evidence };
  },

  async project({ env, body }) {
    // Every field's error, the repository's included, comes back in one pass.
    const { values: evidence, errors } = collectFields(MISSION.project, body);
    const repo = evidence.repo && !errors.repo ? parseRepoUrl(evidence.repo) : null;
    let note = null;
    if (evidence.repo && !errors.repo) {
      note = repo ? notForMission(repo.owner, repo.repo) : notForMissionUrl(evidence.repo);
      if (note) errors.repo = note;
      else if (!repo) errors.repo = "Give the project's GitHub repository, like https://github.com/OWASP/ASVS.";
    }
    const known = repo && !note && owaspRepo(repo.owner, repo.repo);
    // Only repositories outside the list are looked up, to spot a student's fork.
    const looked = repo && !note && !known ? await lookUpRepo(env, repo) : null;
    if (looked?.parent) {
      const [owner, name] = looked.parent.split("/");
      note = notForMission(owner, name) || `That's your fork. Give the original repository: https://github.com/${looked.parent}`;
      errors.repo = note;
    }
    if (Object.keys(errors).length) throw invalidForm(errors, note, MISSION.project);
    if (!known) {
      const checks = { repo: "not on the OWASP owner list" };
      if (looked?.found === false) checks.github = "GitHub doesn't know this repository (private, renamed or a typo?)";
      if (looked?.found === null) checks.github = "not checked: GitHub didn't answer";
      return { status: "pending", evidence, checks, message: "We don't recognize that repository as an OWASP project, so the bot will look it up in a minute." };
    }
    if (/^www-/i.test(repo.repo)) {
      return { status: "accepted", evidence, message: "Good find. That repository holds the project's website page. If the project's code lives elsewhere, use the code repository for mission 10." };
    }
    return { status: "accepted", evidence, message: "Good find. Keep it for mission 10." };
  },

  async signal({ env, user, body }) {
    const typed = text(body.flag).slice(0, MISSION.signal.fields[0].max);
    const flag = findFlag(typed);
    // A format slip isn't a wrong answer: it doesn't count toward the limit.
    if (!flag) throw new Invalid(FLAG_FORMAT, { flag: FLAG_FORMAT });
    if (sameFlag(flag, await signalFlag(env, user.id))) return { status: "accepted", message: "Signal received." };
    if (/^MZ\{(gallery|practice)-/i.test(flag)) {
      return { status: "wrong", evidence: { flag: typed }, message: "That's a Pixel Vault flag, for mission 06. This mission needs the flag from the signal page." };
    }
    return { status: "wrong", evidence: { flag: typed }, message: "That isn't your signal. Every agent gets a different flag, so copy it from the signal page while you're signed in as yourself." };
  },

  async lab({ env, user, body }) {
    const { values: evidence, errors } = collectFields(MISSION.lab, body);
    const flag = errors.flag ? null : findFlag(evidence.flag);
    if (!errors.flag && !flag) errors.flag = FLAG_FORMAT;
    if (Object.keys(errors).length) throw invalidForm(errors, FLAG_FORMAT, MISSION.lab);
    if (/practice/i.test(flag)) {
      return { status: "wrong", evidence, message: "That's the practice flag. Open Pixel Vault from this page so your own flag shows." };
    }
    // Without LAB_SECRET nobody can get a real flag, so there's nothing to review.
    if (!labConfigured(env)) throw new Invalid("Pixel Vault isn't open yet. Ask a volunteer.");
    if (!sameFlag(flag, await labFlag(env, user.id))) {
      if (/^MZ\{signal-/i.test(flag)) return { status: "wrong", evidence, message: "That's your signal flag, for mission 05. This mission needs the flag from Pixel Vault." };
      return { status: "wrong", evidence, message: "That isn't your lab flag. Open Pixel Vault from this page so your own flag shows, then copy it again." };
    }
    if (explainsServerSideAuthz(evidence.explanation)) return { status: "accepted", evidence, message: "Flag and explanation accepted." };
    return { status: "pending", evidence, checks: { flag: "correct" }, message: "Your flag is right. The bot will read your explanation in a minute." };
  },

  async slack({ env, user, body }) {
    await proofInReview(env, user.id, "slack");
    const evidence = readFields(MISSION.slack, body);
    // A message's own link (⋮ → Copy link), not the channel's address in the web app.
    if (evidence.permalink && !/^https:\/\/[a-z0-9-]+\.slack\.com\/archives\/[A-Z0-9]+\/p\d+/i.test(evidence.permalink)) {
      throw new Invalid("Check the highlighted fields.", { permalink: "That isn't a message link. In Slack, open your message's ⋮ menu and choose Copy link, or leave this empty." });
    }
    return { status: "pending", evidence, message: "Now post a screenshot of your introduction with /mission-zero proof in our Discord so the bot can verify it." };
  },

  async handler({ env, user, participant }) {
    await proofInReview(env, user.id, "handler");
    return { status: "pending", evidence: { code: participant.handler_code }, message: `Now post a screenshot of your Slack message to Damian with ${participant.handler_code} in it, with /mission-zero proof in our Discord.` };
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
      return { status: "pending", evidence: { login, code, profile: `https://github.com/${login}` }, checks: { github: e.message }, message: "GitHub didn't answer. The bot will check your bio again in a minute." };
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
      return { status: "pending", evidence: fields, checks: { mentor: true }, message: "Ask /mission-zero help in our Discord, or find a volunteer in the room. Come back with your pull request link when it's open." };
    }
    const pr = parsePrUrl(fields.url);
    const offHub = pr ? null : notForMissionUrl(fields.url);
    if (offHub) throw new Invalid(offHub, { url: offHub });
    if (!pr) throw new Invalid("Check the highlighted fields.", { url: "Use the pull request's address, like https://github.com/OWASP/ASVS/pull/123." });
    const notOwasp = notForMission(pr.owner, pr.repo);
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
        checks: { ...checks, github: e.message, author: `NOT CHECKED: ${who}`, created_at: `NOT CHECKED: must be opened on or after ${mcallenTime(since)}`, repo: `${pr.owner}/${pr.repo}` },
        message: "GitHub didn't answer, so the bot will check your pull request again in a minute.",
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
    // Opened inside a fork (often the agent's own): it never reaches the project.
    if (base.fork) return { status: "wrong", evidence, message: "That pull request is inside a fork. Open it against the original OWASP repository and send it again." };
    checks.repo = base.full_name;
    checks.state = data.merged ? "merged" : data.state;
    checks.files = data.changed_files;
    checks.additions = data.additions;
    checks.deletions = data.deletions;
    checks.created_at = data.created_at;
    if (!owaspRepo(base.owner?.login || pr.owner, base.name || pr.repo)) {
      checks.owasp = false;
      return { status: "pending", evidence, checks, message: "That repository isn't on our OWASP list, so the bot will check it along with your pull request." };
    }
    if (/^www-/i.test(base.name || "")) checks.note = "www- repositories are OWASP website pages, not projects";
    return { status: "pending", evidence, checks, message: "Pull request found. The bot will review it in a minute." };
  },

  async stc({ body }) {
    const evidence = readFields(MISSION.stc, body);
    const g = gradeStc(evidence);
    if (g.all) return { status: "accepted", evidence, message: "All three right. Thanks for visiting STC!" };
    return { status: "pending", evidence, checks: g, message: "The bot will check your answers in a minute." };
  },
};
