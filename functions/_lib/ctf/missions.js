// Mission Zero: the ten missions and the bonus, what each asks for, and how
// each is checked. The page gets everything here except the answers (see
// publicMission). Points add up to 1,000; the bonus is extra.
//
// kinds:
//   check  the server checks something itself (Discord membership)
//   form   free answers, reviewed by an organizer unless `grade` decides
//   quiz   multiple choice, graded here
//   flag   a flag to find, checked here
//   code   the participant's handler code; an organizer approves it

export const PHASES = [
  { id: "recruitment", n: "01", title: "Recruitment", focus: "Discord and chapter" },
  { id: "recon", n: "02", title: "Reconnaissance", focus: "OWASP Top 10 and projects" },
  { id: "appsec", n: "03", title: "AppSec", focus: "Discovery and access control" },
  { id: "connection", n: "04", title: "Connection", focus: "Slack and chapter leader" },
  { id: "contribution", n: "05", title: "Contribution", focus: "GitHub and pull request" },
];

export const DISCORD_INVITE = "https://discord.gg/aNey2x23Vs";
export const SLACK_INVITE = "https://owasp.org/slack/invite";
export const CHAPTER_PAGE = "https://owasp.org/chapters/mcallen";
export const CHAPTER_SLACK = "https://join.slack.com/share/enQtMTIyNjI4MTY2OTA0MjAtOWU0ODIxNDBjZTRlOWE1MzkxYzJkZTA0N2JhNzlhNzFjM2MwODE5YjFiOTYzZmRhZjI5Zjk5YmU3NjlkYjRjMA";

// GitHub owners whose repositories are official OWASP projects (from the OWASP
// project list, owasp.org/api/public/projects/list). Orgs that also hold
// non-OWASP repos (DefectDojo, for one) are listed by repo instead. Anything
// else isn't refused: an organizer checks it.
export const OWASP_GITHUB_OWNERS = [
  "owasp", "juice-shop", "webgoat", "cyclonedx", "dependency-check", "dependencytrack", "owaspsamm",
  "coreruleset", "owtf", "owasp-amass", "owasp-modsecurity", "samuraiwtf", "owasp-vwad", "genai-security-project",
];
export const OWASP_GITHUB_REPOS = ["defectdojo/django-defectdojo", "corazawaf/coraza", "denispodgurskii/pentestkit", "radicallyopensecurity/pentext"];
export const NOT_OWASP_OWNERS = { zaproxy: "ZAP left OWASP in September 2023, so it doesn't count for this mission. Pick an OWASP project." };

export function owaspRepo(owner, repo) {
  const o = String(owner).toLowerCase();
  return OWASP_GITHUB_OWNERS.includes(o) || OWASP_GITHUB_REPOS.includes(`${o}/${String(repo).toLowerCase()}`);
}

const TOP10 = "https://owasp.org/Top10/2025/";
const A01 = "https://owasp.org/Top10/2025/A01_2025-Broken_Access_Control/";

export const MISSIONS = [
  {
    id: "discord", n: "01", phase: "recruitment", points: 50, kind: "check",
    title: "Establish communications",
    task: "Sign in with Discord and join the OWASP McAllen server.",
    criteria: "You're a member of the OWASP McAllen Discord server. The site checks with Discord.",
    links: [{ label: "OWASP McAllen Discord", href: DISCORD_INVITE }],
    action: "Check my membership",
  },
  {
    id: "chapter", n: "02", phase: "recruitment", points: 100, kind: "form",
    title: "Local operative",
    task: "Join the McAllen chapter on owasp.org: open the chapter page, press Join Chapter and sign in with a free owasp.org account. No paid membership needed.",
    criteria: "An organizer confirms you joined. Show them on your phone, or tell us the name you joined with.",
    links: [{ label: "OWASP McAllen chapter page", href: CHAPTER_PAGE }],
    fields: [{ name: "joined_as", label: "Name or email username you joined with", max: 80, required: true }],
  },
  {
    id: "top10", n: "03", phase: "recon", points: 100, kind: "quiz",
    title: "Know your adversary",
    task: "Read the OWASP Top 10 (2025), especially A01 Broken Access Control and how to prevent it, then answer every question.",
    criteria: "All six answers correct. You can try again.",
    links: [{ label: "OWASP Top 10:2025", href: TOP10 }, { label: "A01:2025 Broken Access Control", href: A01 }],
    questions: [
      { q: "Which category is ranked #1 (A01) in the OWASP Top 10:2025?", choices: ["Injection", "Broken Access Control", "Security Misconfiguration", "Cryptographic Failures"], answer: 1 },
      { q: "A01:2025's prevention advice says that, except for public resources, access should be…", choices: ["Allowed for any logged-in user", "Denied by default", "Allowed to anyone who knows the URL", "Decided by JavaScript in the browser"], answer: 1 },
      { q: "Where is access control effective, according to A01:2025?", choices: ["In JavaScript running in the user's browser", "In hidden HTML form fields", "In trusted server-side code or serverless APIs", "In CSS that hides buttons"], answer: 2 },
      { q: "A user changes ?acct=12345 in the URL to someone else's account number and sees their account. What is this flaw called?", choices: ["Cross-site scripting (XSS)", "Insecure direct object reference (IDOR)", "A cryptographic failure", "Denial of service"], answer: 1 },
      { q: "Which A01:2025 prevention point stops users from reading or changing records that belong to someone else?", choices: ["Hide record IDs so they can't be guessed", "Model access controls should enforce record ownership", "Only check permissions in the mobile app", "Let every user read any record"], answer: 1 },
      { q: "Which 2021 Top 10 category was rolled into A01:2025 Broken Access Control?", choices: ["Server-Side Request Forgery (SSRF)", "Injection", "Insecure Design", "Cryptographic Failures"], answer: 0 },
    ],
  },
  {
    id: "project", n: "04", phase: "recon", points: 100, kind: "form",
    title: "Find your project",
    task: "Explore three OWASP projects in the project directory. Pick one, find its GitHub repository and its contribution rules (usually CONTRIBUTING.md), and spot a useful contribution you could make. Join its Slack channel if it has one.",
    criteria: "A real OWASP repository, its contribution rules, and a concrete idea. ZAP isn't an OWASP project anymore, so it doesn't count.",
    links: [{ label: "OWASP project directory", href: "https://owasp.org/projects" }, { label: "OWASP Nest: find a project", href: "https://nest.owasp.org/projects" }],
    fields: [
      { name: "explored", label: "The three projects you explored", max: 200, required: true },
      { name: "repo", label: "Repository of the one you picked (https://github.com/…)", max: 200, required: true, type: "url" },
      { name: "rules", label: "Link to its contribution rules", max: 300, required: true, type: "url" },
      { name: "idea", label: "A useful contribution you could make, and why", max: 600, required: true, multiline: true, min: 30 },
      { name: "channel", label: "Its Slack channel, if you joined one (optional)", max: 80 },
    ],
  },
  {
    id: "signal", n: "05", phase: "appsec", points: 75, kind: "flag",
    title: "Hidden in plain sight",
    task: "There's a flag on the signal page that you can't see on screen. Look at the page source, or at the response headers in your browser's developer tools. Every agent's flag is different, so sign in first.",
    criteria: "Your own flag, in the form MZ{…}.",
    links: [{ label: "Open the signal page", href: "/ctf/signal/" }],
    fields: [{ name: "flag", label: "Flag", max: 64, required: true, placeholder: "MZ{…}" }],
  },
  {
    id: "lab", n: "06", phase: "appsec", points: 175, kind: "flag",
    title: "Access denied?",
    task: "Pixel Vault is a photo site with synthetic data, built to be broken. Find a private photo you shouldn't be able to see, take the flag from it, and explain how the server should have stopped you. Only test the lab: never the chapter site, OWASP or STC systems.",
    criteria: "Your lab flag, plus an explanation of server-side authorization. A volunteer reads explanations that don't clearly cover it.",
    links: [{ label: "Open Pixel Vault (your lab)", href: "/api/ctf/lab" }, { label: "A01:2025 Broken Access Control", href: A01 }],
    fields: [
      { name: "flag", label: "Flag", max: 64, required: true, placeholder: "MZ{gallery-…}" },
      { name: "explanation", label: "What should the server check, and when?", max: 800, required: true, multiline: true, min: 40 },
    ],
  },
  {
    id: "slack", n: "07", phase: "connection", points: 50, kind: "form",
    title: "Global contact",
    task: "Join the OWASP Slack and introduce yourself in the OWASP McAllen channel, or another channel that welcomes introductions.",
    criteria: "An organizer finds your introduction. A link to the message makes that quick (in Slack: ⋮ More actions → Copy link).",
    links: [{ label: "Join OWASP Slack", href: SLACK_INVITE }, { label: "OWASP McAllen on Slack", href: CHAPTER_SLACK }],
    fields: [
      { name: "slack_name", label: "Your Slack display name", max: 80, required: true },
      { name: "permalink", label: "Link to your introduction (optional)", max: 300, type: "url" },
    ],
  },
  {
    id: "handler", n: "08", phase: "connection", points: 50, kind: "code",
    title: "Contact the handler",
    task: "Find Damian Villarreal on OWASP Slack and send him a direct message with your mission identifier (below). Then press the button so the handler knows to look.",
    criteria: "The handler finds your identifier and approves it. That unlocks mission 09.",
    links: [{ label: "OWASP Slack", href: "https://owasp.slack.com" }],
    action: "I sent it",
  },
  {
    id: "github", n: "09", phase: "contribution", points: 50, kind: "form", requires: "handler",
    title: "Establish your identity",
    task: "Link your GitHub account: add your GitHub code (below) anywhere in your GitHub profile bio, give your username, and answer three questions about forks, commits and pull requests. You can remove the code from your bio afterwards.",
    criteria: "Your bio shows the code and all three answers are correct.",
    links: [{ label: "Edit your GitHub profile", href: "https://github.com/settings/profile" }, { label: "GitHub: editing files in the browser", href: "https://docs.github.com/en/repositories/working-with-files/managing-files/editing-files" }],
    fields: [{ name: "login", label: "GitHub username", max: 39, required: true, placeholder: "octocat" }],
    questions: [
      { q: "What is a fork?", choices: ["A copy of someone else's repository under your own account, where you can make changes", "A command that deletes a branch", "A paid GitHub feature", "A bug report"], answer: 0 },
      { q: "What does a commit record?", choices: ["Who starred a repository", "A saved set of changes with a message describing them", "A chat message to the maintainers", "A copy of the whole internet"], answer: 1 },
      { q: "What is a pull request?", choices: ["A way to download a repository", "A request asking maintainers to review your changes and merge them into their project", "A password reset", "An automatic merge with no review"], answer: 1 },
    ],
  },
  {
    id: "pr", n: "10", phase: "contribution", points: 250, kind: "form", requires: "github",
    title: "Leave your mark",
    task: "Open one useful pull request to an OWASP project that accepts it. Follow its contribution rules (some need an issue or an assignment first), explain what changed and why, and say if you used AI. Ask a volunteer to look it over before you submit. Nobody has to merge it.",
    criteria: "A pull request you opened today on an OWASP repository, from the GitHub account you linked. An organizer reviews every one for quality. Not finished? Save a draft and ask for a mentor: the mission stays pending.",
    links: [
      { label: "GitHub: propose changes in the browser", href: "https://docs.github.com/en/repositories/working-with-files/managing-files/editing-files" },
      { label: "OWASP project directory", href: "https://owasp.org/projects" },
    ],
    fields: [
      { name: "url", label: "Pull request link (https://github.com/owner/repo/pull/123)", max: 200, type: "url" },
      { name: "summary", label: "What did you change, and why is it useful?", max: 800, multiline: true },
      { name: "mentor", label: "I need a mentor to finish this", type: "checkbox" },
    ],
  },
  {
    id: "stc", n: "B", phase: null, points: 50, kind: "form", bonus: true,
    title: "Local intelligence",
    task: "Our host is South Texas College. Find its cybersecurity program page and answer three questions.",
    criteria: "Correct answers score right away; a volunteer checks anything the site can't match.",
    links: [{ label: "STC Cybersecurity program", href: "https://www.southtexascollege.edu/academics/cybersecurity/" }],
    fields: [
      { name: "degree", label: "Which degree does the program offer?", max: 160, required: true },
      { name: "clinic", label: "What does the STC Cybersecurity Clinic do?", max: 400, required: true, multiline: true },
      { name: "certs", label: "Name two certifications the program lists", max: 200, required: true },
    ],
  },
];

export const MISSION = Object.assign(Object.create(null), Object.fromEntries(MISSIONS.map((m) => [m.id, m])));
export const MAIN_TOTAL = MISSIONS.filter((m) => !m.bonus).reduce((sum, m) => sum + m.points, 0); // 1000
export const MAIN_COUNT = MISSIONS.filter((m) => !m.bonus).length; // 10

// What the page sees: everything except quiz answers.
export function publicMission(m) {
  const { questions, ...rest } = m;
  return questions ? { ...rest, questions: questions.map(({ q, choices }) => ({ q, choices })) } : rest;
}

// ---- Free-text answers for the STC bonus ------------------------------------
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9+.\s]/g, " ").replace(/\s+/g, " ").trim();
const has = (text, words) => words.some((w) => text.includes(w));

// From the program page and the 2026-2027 catalog: the Cybersecurity Specialist
// AAS, the Cybersecurity Specialist Certificate and the Cybersecurity
// Technician Occupational Skills Award.
export const STC_DEGREE = ["associate of applied science", "applied science", "aas", "a.a.s", "associate", "cybersecurity specialist", "cyber security specialist", "certificate", "occupational skills award", "cybersecurity technician"];
// What the Clinic does (free services for local small businesses and
// nonprofits, by student teams). "free" alone doesn't describe it.
export const STC_CLINIC = ["small business", "nonprofit", "non profit", "under resourced", "local organization", "local business", "public entit", "risk assessment", "penetration", "pen test", "pentest", "vulnerability", "tabletop", "incident response", "awareness training", "student team"];
// One entry per certification; any spelling in the list counts for it.
export const STC_CERTS = {
  "security+": ["security+", "security plus", "sec+", "secplus"],
  ccent: ["ccent", "cisco certified entry"],
  "cellebrite cco": ["cellebrite certified operator", " cco"],
  "cellebrite ccpa": ["cellebrite certified physical analyzer", "ccpa"],
  "paraben cmo": ["paraben"],
  "blackbag mobilyze": ["mobilyze", "blackbag", "black bag"],
  splunk: ["splunk"],
};

export function gradeStc({ degree, clinic, certs }) {
  const d = norm(degree), c = norm(clinic), t = ` ${norm(certs)}`;
  const certsFound = Object.entries(STC_CERTS).filter(([, words]) => has(t, words)).map(([k]) => k);
  // "cellebrite" on its own names the vendor of two of them: count it once.
  if (!certsFound.some((k) => k.startsWith("cellebrite")) && t.includes("cellebrite")) certsFound.push("cellebrite");
  const result = { degree: has(d, STC_DEGREE), clinic: has(c, STC_CLINIC), certs: certsFound.length >= 2 };
  return { ...result, certsFound, all: result.degree && result.clinic && result.certs };
}

// Mission 06 explanations that clearly describe a server-side check score at
// once: a sentence that says the server (or backend) should or must do
// something, in an answer about who owns the photo or may see it. Anything
// else, including a description of the attack alone, goes to a volunteer.
const SERVER = /\b(server|backend|back end)\b/;
const SHOULD = /\b(should|must|needs? to|has to|have to|ought to|is supposed to|was supposed to)\b/;
const WHAT = /\b(owner|owners|owns|ownership|belong|belongs|authori[sz]\w*|permission|permissions|access control|allowed to see|allowed to view|has access|have access)\b/;
export function explainsServerSideAuthz(text) {
  const t = norm(text);
  if (!WHAT.test(t)) return false;
  return t.split(/[.!?;]+/).some((sentence) => SERVER.test(sentence) && SHOULD.test(sentence));
}
