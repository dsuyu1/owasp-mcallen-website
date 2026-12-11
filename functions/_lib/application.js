// The chapter lead application: field rules, validation and the Discord post.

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

// Trims, normalizes newlines and strips control characters.
function clean(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
}

// Returns { data } or { errors: { field: message } }.
export function validate(input) {
  const data = {};
  const errors = {};
  for (const [field, required, max, min] of TEXT) {
    const v = clean(input[field]);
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

// Escapes Discord markdown so answers show exactly as typed.
const md = (s) => s.replace(/[\\`*_~|>[\]()#<@:-]/g, "\\$&");

const field = (name, value) => ({ name, value: md(value).slice(0, 1024), inline: false });

export function applicationMessage(userId, a) {
  const place = a.city ? `${CHOICES.location[a.location]} (${a.city})` : CHOICES.location[a.location];
  const fields = [
    { name: "Based in", value: md(place).slice(0, 1024), inline: true },
    { name: "Time", value: CHOICES.hours[a.hours], inline: true },
    { name: "OWASP member", value: CHOICES.owasp_member[a.owasp_member], inline: true },
    { name: "Background", value: md(a.affiliation ? `${CHOICES.background[a.background]}, ${a.affiliation}` : CHOICES.background[a.background]).slice(0, 1024), inline: true },
    field("Why they want to help lead", a.motivation),
  ];
  if (a.ideas) fields.push(field("Ideas for OWASP McAllen", a.ideas));
  if (a.experience) fields.push(field("Relevant experience", a.experience));
  return {
    content: `New chapter lead application from <@${userId}>`,
    allowed_mentions: { parse: [] },
    embeds: [{
      title: md(a.name).slice(0, 256),
      color: 0x003595,
      fields,
      footer: { text: "Submitted on owaspmcallen.org" },
      timestamp: new Date().toISOString(),
    }],
  };
}
