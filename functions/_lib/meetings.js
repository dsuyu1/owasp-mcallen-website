// Chapter meetings: the one list the site's meeting pages, calendar files and
// reminders are built from. After changing it, run `node tools/build-meetings.mjs`
// (it rewrites the schedule on /meetings/, the home page's meeting cards and the
// .ics files), then `python3 -I tools/bust-cache.py`.
//
// Times are McAllen wall-clock times (America/Chicago); the build works out CST
// or CDT for each date. `confirmed: false` shows a meeting as planned: the
// schedule tags it, and calendars get it as tentative.
// Only public meetings belong here: this repository is public.

export const TIME_ZONE = "America/Chicago";

export const VENUES = {
  "stc-v": {
    name: "STEM Building (V), South Texas College Pecan Campus",
    short: "STEM Building (V), STC Pecan Campus",
    // The home page's venue line: building, then campus.
    building: "STEM Building (V)",
    campus: "South Texas College, Pecan Campus",
    address: "3201 W. Pecan Blvd., McAllen, TX 78501",
    lat: 26.217863,
    lon: -98.255782,
  },
  "stc-pecan": {
    name: "South Texas College, Pecan Campus",
    short: "STC Pecan Campus",
    campus: "South Texas College, Pecan Campus",
    address: "3201 W. Pecan Blvd., McAllen, TX 78501",
    lat: 26.217863,
    lon: -98.255782,
  },
  sovereign: {
    name: "Sovereign Coffee Trenton",
    short: "Sovereign Coffee Trenton, Edinburg",
    address: "2500 W Trenton Rd, Edinburg, TX 78539",
  },
};

export const KINDS = {
  launch: "Season launch",
  event: "Event",
  meetup: "Monthly meetup",
  night: "AppSec Night",
  kickoff: "Kickoff",
  social: "Meetup",
};

// Oldest first.
export const MEETINGS = [
  {
    id: "2026-11-07-first-meeting",
    date: "2026-11-07", start: "08:00", end: "12:00",
    kind: "social",
    title: "OWASP McAllen First Meeting",
    summary: "Coffee and a chat about the Robot TARA project.",
    venue: "sovereign",
    confirmed: true,
    image: "/assets/img/meeting-first.webp",
    links: [{ label: "View on owasp.org", href: "https://owasp.org/meetings/24ca2048-e6ba-4f19-a492-45396256c743" }],
  },
  {
    id: "2026-12-12-kickoff",
    date: "2026-12-12", start: "08:00", end: "12:00",
    kind: "kickoff",
    title: "OWASP McAllen Kickoff",
    summary: "Breakfast tacos, short talks, and Mission Zero, the chapter’s AppSec scavenger hunt.",
    venue: "stc-v",
    confirmed: true,
    image: "/assets/img/meeting-kickoff.webp",
    links: [
      { label: "Kickoff agenda", href: "/agenda/" },
      { label: "View on owasp.org", href: "https://owasp.org/meetings/186dc889-a356-4650-a543-26ba589ca983" },
    ],
  },
  {
    id: "2027-01-30-secure-by-design",
    date: "2027-01-30", start: "09:00", end: "16:00",
    kind: "event",
    title: "Secure by Design",
    // As on Eventbrite. The agenda comes later.
    summary: "Join OWASP McAllen for Secure by Design, a free, hands-on application security event.",
    detail: "The event is open to students, developers, designers, and anyone curious about how secure software gets built. Beginners are welcome!",
    venue: "stc-pecan",
    confirmed: true,
    registration: "https://www.eventbrite.com/e/owasp-mcallen-secure-by-design-tickets-2007032737947",
    image: "/assets/img/meeting-secure-by-design.webp",
    // Wide art for the next-meeting card on /meetings/ (2:1).
    banner: "/assets/img/secure-by-design-banner.webp",
    links: [{ label: "Flyer", href: "/assets/img/secure-by-design-flyer.webp" }],
    // Changed since first published (times, venue, text): calendars replace their copy.
    sequence: 2,
    updated: "2026-12-17T00:30:00Z",
  },
  {
    id: "2027-02-27-api-security",
    date: "2027-02-27", start: "09:00", end: "12:00",
    kind: "meetup",
    title: "API Security",
    summary: "One talk and a guided API design exercise.",
    venue: "stc-v",
    confirmed: false,
  },
  {
    id: "2027-03-13-secure-ai-applications",
    date: "2027-03-13", start: "09:00", end: "12:00",
    kind: "meetup",
    title: "Secure AI Applications",
    summary: "Review the data boundaries and tool permissions of a sample app.",
    venue: "stc-v",
    confirmed: false,
  },
  {
    id: "2027-04-15-appsec-night",
    date: "2027-04-15", start: "18:00", end: "20:00",
    kind: "night",
    title: "AppSec Night",
    summary: "Small groups review a sample app and share what they’d change.",
    venue: "stc-v",
    confirmed: false,
  },
  {
    id: "2027-04-24-identity-and-access",
    date: "2027-04-24", start: "09:00", end: "12:00",
    kind: "meetup",
    title: "Identity and Access",
    summary: "Work through authentication and authorization decisions.",
    venue: "stc-v",
    confirmed: false,
  },
  {
    id: "2027-05-22-secure-software-delivery",
    date: "2027-05-22", start: "09:00", end: "12:00",
    kind: "meetup",
    title: "Secure Software Delivery",
    summary: "Review a sample CI/CD pipeline and its dependencies.",
    venue: "stc-v",
    confirmed: false,
  },
  {
    id: "2027-06-12-threat-modeling",
    date: "2027-06-12", start: "09:00", end: "12:00",
    kind: "meetup",
    title: "Threat Modeling Workshop",
    summary: "Take one app from requirements through release.",
    venue: "stc-v",
    confirmed: false,
  },
];

// ---------------------------------------------------------------- time

// The UTC instant of a McAllen wall-clock time ("2027-03-13", "09:00").
export function instant(date, hm) {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = hm.split(":").map(Number);
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
  for (const offset of [6, 5]) { // CST, then CDT
    const t = new Date(Date.UTC(y, mo - 1, d, h + offset, mi));
    const p = Object.fromEntries(fmt.formatToParts(t).map((x) => [x.type, x.value]));
    if (`${p.year}-${p.month}-${p.day}` === date && `${p.hour}:${p.minute}` === hm) return t;
  }
  throw new Error(`no such McAllen time: ${date} ${hm}`);
}

export const startOf = (m) => instant(m.date, m.start);
export const endOf = (m) => instant(m.date, m.end);

export function upcoming(now = new Date()) {
  return MEETINGS.filter((m) => endOf(m) > now);
}

// Meetings that took place, most recent first. A cancelled one didn't happen.
export function past(now = new Date()) {
  return MEETINGS.filter((m) => endOf(m) <= now && !m.cancelled).reverse();
}

// ---------------------------------------------------------------- labels

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function parts(date) {
  const [y, mo, d] = date.split("-").map(Number);
  const dow = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  return { y, mo, d, dow };
}

// "9 AM", "8:30 AM", "noon", "3:30 PM"
export function clock(hm) {
  const [h, m] = hm.split(":").map(Number);
  if (h === 12 && m === 0) return "noon";
  const hour = ((h + 11) % 12) + 1;
  return `${hour}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

// "9 AM to noon", "8:30 AM to 3:30 PM", "6 to 8 PM"
export function timeRange(m) {
  const a = clock(m.start);
  const b = clock(m.end);
  const ap = a.slice(-2);
  if (a !== "noon" && b !== "noon" && ap === b.slice(-2)) return `${a.slice(0, -3)} to ${b}`;
  return `${a} to ${b}`;
}

export function dateParts(m) {
  const { y, mo, d, dow } = parts(m.date);
  return { year: y, day: d, month: MONTHS[mo - 1], monthLong: MONTHS_LONG[mo - 1], dow: DAYS[dow], dowLong: DAYS_LONG[dow] };
}

// "Sat, Jan 30"
export function shortDate(m) {
  const p = dateParts(m);
  return `${p.dow}, ${p.month} ${p.day}`;
}

// "Saturday, January 30, 2027"
export function longDate(m) {
  const p = dateParts(m);
  return `${p.dowLong}, ${p.monthLong} ${p.day}, ${p.year}`;
}

// "Jan 15"
export function shortDay(date) {
  const { mo, d } = parts(date);
  return `${MONTHS[mo - 1]} ${d}`;
}

export const venueOf = (m) => VENUES[m.venue];

// "STEM Building (V), South Texas College Pecan Campus, Room 1.202, 3201 W. Pecan Blvd., …"
export function locationOf(m) {
  const v = venueOf(m);
  if (!v) return "";
  return `${v.name}${m.room ? `, Room ${m.room}` : ""}, ${v.address}`;
}

// The name calendars and search engines get: "OWASP McAllen: API Security",
// without saying the chapter twice ("OWASP McAllen Kickoff").
export const eventName = (m) => (/^OWASP McAllen\b/.test(m.title) ? m.title : `OWASP McAllen: ${m.title}`);
export const kindOf = (m) => KINDS[m.kind] || "Meeting";

export const SITE = "https://owaspmcallen.org";
export const FEED_PATH = "/meetings/owasp-mcallen.ics";
export const icsPath = (m) => `/meetings/ics/${m.id}.ics`;
export const pageUrl = (m) => `${SITE}/meetings/#${m.id}`;

// Google Calendar "add event" link.
export function googleLink(m) {
  const z = (t) => t.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: eventName(m),
    dates: `${z(startOf(m))}/${z(endOf(m))}`,
    location: locationOf(m),
    details: `${m.summary}${m.confirmed ? "" : " Planned date; check owaspmcallen.org/meetings for changes."}\n\n${pageUrl(m)}`,
    ctz: TIME_ZONE,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}
