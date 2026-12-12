// The chapter lead application: field rules, validation, where it is sent,
// and the email and Discord versions of it.
import { GROUPS, groupConfigured } from "./groups.js";
import { mailConfigured } from "./mail.js";

// Applications can go to a Discord channel only leads can see. Never the
// channel applicants are let into, or every applicant could read everyone's answers.
export function reviewChannel(env) {
  const channel = env.DISCORD_LEAD_APPLICATIONS_CHANNEL_ID;
  return channel && channel !== env[GROUPS.leads.channelEnv] ? channel : null;
}

// Applications are open once applicants have a channel to join and the leads
// have somewhere to read the answers: email, a review channel, or both.
export const applicationsOpen = (env) =>
  groupConfigured(env, "leads") && (mailConfigured(env) || Boolean(reviewChannel(env)));

export const CHOICES = {
  location: {
    mcallen: "McAllen",
    rgv: "Elsewhere in the Rio Grande Valley",
    texas: "Elsewhere in Texas",
    elsewhere: "Outside Texas",
  },
  hours: {
    lt2: "Less than 2 hours a month",
    "2-5": "2–5 hours a month",
    "5-10": "5–10 hours a month",
    "10plus": "More than 10 hours a month",
  },
  background: {
    student: "Student",
    developer: "Developer or engineer",
    security: "Security professional",
    research: "Researcher or policy",
    other: "Other",
  },
  owasp_member: { yes: "Yes", no: "No", unsure: "Not sure" },
};

// [field, required, max length, min length]
const TEXT = [
  ["name", true, 80, 1],
  ["city", false, 80, 0],
  ["affiliation", false, 120, 0],
  ["motivation", true, 1000, 20],
  ["ideas", false, 1000, 0],
  ["experience", false, 1000, 0],
];

const SINGLE_LINE = new Set(["name", "city", "affiliation"]);

// Trims, normalizes newlines and strips control characters.
function clean(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
}

// Returns { data } or { errors: { field: message } }.
export function validate(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) input = {};
  const data = {};
  const errors = {};
  for (const [field, required, max, min] of TEXT) {
    let v = clean(input[field]);
    if (SINGLE_LINE.has(field)) v = v.replace(/\s*\n\s*/g, " ");
    if (required && !v) errors[field] = "Required.";
    else if (v.length > max) errors[field] = `Keep it under ${max} characters.`;
    else if (v && v.length < min) errors[field] = `Tell us a bit more (at least ${min} characters).`;
    data[field] = v || null;
  }
  for (const [field, options] of Object.entries(CHOICES)) {
    const v = clean(input[field]);
    if (!Object.hasOwn(options, v)) errors[field] = "Pick one of the options.";
    data[field] = v;
  }
  const agreed = input.coc === true || input.coc === "on" || input.coc === "true";
  if (!agreed) errors.coc = "Please agree to the OWASP Code of Conduct.";
  return Object.keys(errors).length ? { errors } : { data };
}

// Escapes Discord markdown so answers show exactly as typed. Escaping makes the
// text longer, so it is cut to `max` characters afterwards, at a character
// boundary, with "…" to show it was cut. (The full answer is in the email.)
const MARKDOWN = /[\\`*_~|>[\]()#<@:-]/;
function md(s, max = 1024) {
  const full = s.replace(new RegExp(MARKDOWN.source, "g"), "\\$&");
  if (full.length <= max) return full;
  let out = "";
  for (const ch of s) {
    const piece = MARKDOWN.test(ch) ? "\\" + ch : ch;
    if (out.length + piece.length > max - 1) break;
    out += piece;
  }
  return out + "…";
}

const field = (name, value) => ({ name, value: md(value), inline: false });

export function applicationMessage(userId, a) {
  const place = a.city ? `${CHOICES.location[a.location]} (${a.city})` : CHOICES.location[a.location];
  const fields = [
    { name: "Based in", value: md(place), inline: true },
    { name: "Time", value: CHOICES.hours[a.hours], inline: true },
    { name: "OWASP member", value: CHOICES.owasp_member[a.owasp_member], inline: true },
    { name: "Background", value: md(a.affiliation ? `${CHOICES.background[a.background]}, ${a.affiliation}` : CHOICES.background[a.background]), inline: true },
    field("Why they want to help lead", a.motivation),
  ];
  if (a.ideas) fields.push(field("Ideas for OWASP McAllen", a.ideas));
  if (a.experience) fields.push(field("Relevant experience", a.experience));
  return {
    content: `New chapter lead application from <@${userId}>`,
    allowed_mentions: { parse: [] },
    embeds: [{
      title: md(a.name, 256),
      color: 0x003595,
      fields,
      footer: { text: "Submitted on owaspmcallen.org" },
      timestamp: new Date().toISOString(),
    }],
  };
}

// The application as an email to the chapter leads: plain text plus a simple
// HTML version. Every answer is escaped for HTML.
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function applicationEmail(user, a, submittedAt) {
  const discordName = user.global_name ? `${user.global_name} (@${user.username})` : `@${user.username}`;
  const profile = `https://discord.com/users/${user.id}`;
  const when = new Date(submittedAt * 1000).toLocaleString("en-US", {
    timeZone: "America/Chicago", dateStyle: "long", timeStyle: "short",
  });
  const rows = [
    ["Name", a.name],
    ["Discord", `${discordName}, ${profile}`],
    ["Based in", a.city ? `${CHOICES.location[a.location]} (${a.city})` : CHOICES.location[a.location]],
    ["Time they can give", CHOICES.hours[a.hours]],
    ["Background", CHOICES.background[a.background]],
    ["School or employer", a.affiliation],
    ["OWASP member", CHOICES.owasp_member[a.owasp_member]],
    ["Why they want to help lead", a.motivation],
    ["Ideas for OWASP McAllen", a.ideas],
    ["Relevant experience", a.experience],
    ["Submitted", `${when} (Central)`],
  ].filter(([, v]) => v);

  // Answers can contain newlines; keep them, but strip any that could reach a header.
  const subject = `Chapter lead application: ${a.name.replace(/\s+/g, " ")}`.slice(0, 150);
  const text = [
    "New chapter lead application from owaspmcallen.org.",
    "",
    ...rows.map(([k, v]) => `${k}:\n${v}\n`),
    "They now have the Lead Applicant role on Discord. Reply to them there.",
  ].join("\n");
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#1d2228;line-height:1.5">
<p>New chapter lead application from owaspmcallen.org.</p>
<table cellpadding="8" style="border-collapse:collapse;max-width:640px">
${rows.map(([k, v]) => `<tr><th align="left" valign="top" style="border-bottom:1px solid #e3e8f0;white-space:nowrap">${escapeHtml(k)}</th><td style="border-bottom:1px solid #e3e8f0;white-space:pre-wrap">${escapeHtml(v)}</td></tr>`).join("\n")}
</table>
<p>They now have the Lead Applicant role on Discord. Reply to them there: <a href="${escapeHtml(profile)}">${escapeHtml(discordName)}</a>.</p>
</body></html>`;
  return { subject, text, html };
}
