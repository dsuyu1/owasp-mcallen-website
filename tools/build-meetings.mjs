#!/usr/bin/env node
// Builds the meeting pages from functions/_lib/meetings.js:
//   public/meetings/index.html   the next-meeting card, the schedule, past meetings, JSON-LD
//   public/index.html            the home page's two meeting cards
//   public/meetings/owasp-mcallen.ics   the subscribable calendar (every meeting)
//   public/meetings/ics/<id>.ics        one file per meeting ("Add to calendar")
// Run from the repository root: node tools/build-meetings.mjs
// Then run python3 -I tools/bust-cache.py. The output only depends on the list
// and today's date (which meetings are past), so running it twice changes nothing.
import { readFileSync, writeFileSync, readdirSync, unlinkSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  MEETINGS, TIME_ZONE, SITE, FEED_PATH, instant, startOf, endOf, upcoming, past, venueOf, kindOf,
  locationOf, eventName, timeRange, shortDate, longDate, shortDay, dateParts, icsPath, pageUrl, googleLink,
} from "../functions/_lib/meetings.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const now = new Date(process.env.MEETINGS_NOW || Date.now());

// ---------------------------------------------------------------- checks
const ids = new Set();
for (const m of MEETINGS) {
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(m.id) || !m.id.startsWith(m.date)) throw new Error(`bad id ${m.id}`);
  if (ids.has(m.id)) throw new Error(`duplicate id ${m.id}`);
  ids.add(m.id);
  if (!venueOf(m)) throw new Error(`${m.id}: unknown venue ${m.venue}`);
  if (!(endOf(m) > startOf(m))) throw new Error(`${m.id}: ends before it starts`);
  if (m.registration && !/^https:\/\//.test(m.registration)) throw new Error(`${m.id}: registration must be https`);
}
for (let i = 1; i < MEETINGS.length; i++) {
  if (startOf(MEETINGS[i]) < startOf(MEETINGS[i - 1])) throw new Error("MEETINGS must be oldest first");
}

// ---------------------------------------------------------------- html
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const iso = (t) => t.toISOString().replace(".000Z", "Z");
const ext = (href) => /^https?:/.test(href);
// "9 AM" stays on one line.
const times = (s) => esc(s).replace(/ (AM|PM)\b/g, "&nbsp;$1");
const linkAttrs = (href) => (ext(href) ? ' target="_blank" rel="noopener"' : "");

function registration(m) {
  if (m.registration) return `<a class="mt-act mt-act--go" href="${esc(m.registration)}" target="_blank" rel="noopener">Register</a>`;
  if (m.registrationOpens) {
    const opens = instant(m.registrationOpens, "00:00");
    // main.js hides the note once the day comes, even if nobody has rebuilt the page.
    if (now < opens) return `<span class="mt-act mt-act--note" data-show-until="${iso(opens)}">Registration opens ${esc(shortDay(m.registrationOpens))}</span>`;
  }
  return "";
}

function calLinks(m) {
  return `<a class="mt-act" href="${esc(googleLink(m))}" target="_blank" rel="noopener">Google Calendar</a>`
    + `<a class="mt-act" href="${icsPath(m)}" download>Apple or Outlook (.ics)</a>`;
}

function scheduleItem(m) {
  const v = venueOf(m);
  const p = dateParts(m);
  const tags = [`<span class="mt-tag mt-tag--${m.kind}">${esc(kindOf(m))}</span>`];
  if (m.cancelled) tags.push('<span class="mt-tag mt-tag--cancelled">Cancelled</span>');
  else if (!m.confirmed) tags.push('<span class="mt-tag mt-tag--planned">Planned</span>');
  const where = `${esc(v.short)}${m.room ? `, Room ${esc(m.room)}` : ""}`;
  const extra = (m.links || []).map((l) => `<a class="mt-act" href="${esc(l.href)}"${linkAttrs(l.href)}>${esc(l.label)}</a>`).join("");
  return `
        <li class="mt-item mt-item--${m.kind}${m.cancelled ? " is-cancelled" : m.confirmed ? "" : " is-planned"}" id="${m.id}" data-start="${iso(startOf(m))}" data-end="${iso(endOf(m))}">
          <p class="mt-item__date" aria-hidden="true"><span class="mt-item__dow">${p.dow}</span><span class="mt-item__day">${p.day}</span><span class="mt-item__mon">${p.month}</span></p>
          <div class="mt-item__body">
            <p class="mt-item__tags">${tags.join("")}</p>
            <h3 class="mt-item__title">${esc(m.title)}</h3>
            <p class="mt-item__when"><time datetime="${iso(startOf(m))}">${esc(longDate(m))}</time> · ${times(timeRange(m))}</p>
            <p class="mt-item__where">${where}</p>
            <p class="mt-item__desc">${esc(m.summary)}${m.detail ? ` ${esc(m.detail)}` : ""}</p>
            <p class="mt-item__acts">${m.cancelled ? "" : `${registration(m)}${calLinks(m)}`}${extra}</p>
          </div>
        </li>`;
}

function schedule() {
  const list = upcoming(now);
  if (!list.length) {
    return `
      <p class="mt-empty">The next meetings are being planned. Get reminders and you’ll hear as soon as they’re set.</p>
      `;
  }
  return `
      <ol class="mt-list">${list.map(scheduleItem).join("")}
      </ol>
      `;
}

function nextCard() {
  const m = upcoming(now).find((x) => !x.cancelled);
  if (!m) {
    return `
      <div class="mt-next" data-next>
        <p class="mt-next__eyebrow">Next meeting</p>
        <p class="mt-next__title">To be announced</p>
        <p class="mt-next__meta">Get reminders and you’ll hear as soon as it’s set.</p>
      </div>
      `;
  }
  const v = venueOf(m);
  return `
      <div class="mt-next${m.banner ? " mt-next--art" : ""}" data-next data-next-id="${m.id}">${m.banner ? `
        <img class="mt-next__banner" src="${esc(m.banner)}" alt="${esc(m.title)}, ${esc(longDate(m))}" width="1600" height="800" data-next-banner />` : ""}
        <p class="mt-next__eyebrow"><span data-next-label>Next meeting</span> <span class="mt-tag mt-tag--planned"${m.confirmed ? " hidden" : ""}>Planned</span></p>
        <p class="mt-next__title"><a href="#${m.id}" data-next-title>${esc(m.title)}</a></p>
        <p class="mt-next__meta" data-next-meta>${esc(longDate(m))} · ${times(timeRange(m))} · ${esc(v.short)}${m.room ? `, Room ${esc(m.room)}` : ""}</p>
        <p class="mt-next__count" data-next-count></p>
        <div class="ag-actions" data-next-acts>
          ${m.registration ? `<a class="btn btn--yellow ag-btn" href="${esc(m.registration)}" target="_blank" rel="noopener" data-next-reg>Register, free</a>
          <a class="btn btn--outline ag-btn ag-btn--dark" href="#${m.id}" data-next-link>Details</a>` : `<a class="btn btn--yellow ag-btn" href="#${m.id}" data-next-link>Details</a>`}
          <a class="btn btn--outline ag-btn ag-btn--dark" href="#map">Map and directions</a>
        </div>
      </div>
      `;
}

function pastList() {
  const list = past(now);
  if (!list.length) return `
      <p class="mt-empty">No past meetings yet.</p>
      `;
  return `
      <ol class="mt-plist">${list.map((m) => {
    const v = venueOf(m);
    const links = (m.links || []).map((l) => `<a class="mt-act" href="${esc(l.href)}"${linkAttrs(l.href)}>${esc(l.label)}</a>`).join("");
    return `
        <li class="mt-pitem" id="${m.id}">
          <p class="mt-pitem__when"><time datetime="${iso(startOf(m))}">${esc(shortDate(m))}, ${dateParts(m).year}</time></p>
          <h3 class="mt-pitem__title">${esc(m.title)}</h3>
          <p class="mt-pitem__desc">${esc(m.summary)} <span class="mt-pitem__where">${esc(v.short)}.</span></p>
          ${links ? `<p class="mt-item__acts">${links}</p>` : ""}
        </li>`;
  }).join("")}
      </ol>
      `;
}

function jsonLd() {
  const events = upcoming(now).map((m) => {
    const v = venueOf(m);
    return {
      "@type": "Event",
      name: eventName(m),
      description: m.summary,
      startDate: startOf(m).toISOString(),
      endDate: endOf(m).toISOString(),
      eventStatus: m.cancelled ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      isAccessibleForFree: true,
      url: pageUrl(m),
      ...(m.banner || m.image ? { image: `${SITE}${m.banner || m.image}` } : {}),
      location: { "@type": "Place", name: `${v.name}${m.room ? `, Room ${m.room}` : ""}`, address: v.address },
      organizer: { "@type": "Organization", name: "OWASP McAllen", url: SITE },
    };
  });
  if (!events.length) return "";
  // "</" can't appear inside the script element.
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": events }).replace(/</g, "\\u003c");
  return `<script type="application/ld+json">${json}</script>`;
}

// "STEM Building (V)<br />South Texas College, Pecan Campus"; a venue without a
// campus gets its name and street address.
function venueLines(m) {
  const v = venueOf(m);
  if (!v.campus) return `${esc(v.name)}<br />${esc(v.address)}`;
  const first = [v.building, m.room ? `Room ${m.room}` : ""].filter(Boolean).join(", ");
  return first ? `${esc(first)}<br />${esc(v.campus)}` : esc(v.campus);
}

// Home page: the next meeting and the most recent past one. The page is static,
// so it carries a card for each meeting it may need until the last one is over,
// each with the window it's shown in; main.js shows the ones for today, and
// without JavaScript the ones for the build date show.
function homeCards() {
  const all = MEETINGS.filter((m) => !m.cancelled);
  const card = (m, isPast, from, until) => {
    const v = venueOf(m);
    const p = dateParts(m);
    const img = m.image
      ? `<img src="${esc(m.image)}" alt="${esc(m.title)}" loading="lazy" />`
      : `<span class="event__date" aria-hidden="true"><span>${p.dow}</span><strong>${p.day}</strong><span>${p.month} ${p.year}</span></span>`;
    const links = isPast
      ? (m.links || []).map((l) => `<a href="${esc(l.href)}" class="event__cal"${linkAttrs(l.href)}>${esc(l.label)}</a>`).join("\n              ")
      : `${m.registration ? `<a href="${esc(m.registration)}" class="event__cal" target="_blank" rel="noopener">Register, free</a>
              ` : ""}<a href="/meetings/#${m.id}" class="event__cal">Details and map</a>
              <a href="${esc(googleLink(m))}" class="event__cal" target="_blank" rel="noopener"><img src="/assets/icons/add.svg" alt="" />Add to calendar</a>`;
    const shown = (!from || now >= from) && (!until || now < until);
    const win = `${from ? ` data-show-from="${iso(from)}"` : ""}${until ? ` data-show-until="${iso(until)}"` : ""}`;
    return `
        <article class="event${isPast ? " event--past" : ""}"${win}${shown ? "" : " hidden"}>
          <div class="event__img${m.image ? "" : " event__img--date"}">${img}<span class="event__tag">${isPast ? "Past meeting" : m.confirmed ? "Next meeting" : "Next meeting · planned"}</span></div>
          <div class="event__body">
            <h3 class="event__name">${esc(m.kind === "launch" ? `Season launch: ${m.title}` : m.title)}</h3>
            <dl>
              <div><dt>Venue</dt><dd>${venueLines(m)}</dd></div>
              <div><dt>Date</dt><dd>${esc(shortDate(m))}, ${p.year} · ${times(timeRange(m))}</dd></div>
              <div><dt>What</dt><dd>${esc(m.summary)}</dd></div>
            </dl>
            <div class="event__links">
              ${links}
            </div>
          </div>
        </article>`;
  };
  const cards = [];
  all.forEach((m, i) => {
    const prev = all[i - 1];
    const after = all[i + 1];
    // "Next meeting" from the end of the one before until it ends.
    if (endOf(m) > now) cards.push({ from: prev ? endOf(prev) : new Date(0), order: 0, html: card(m, false, prev ? endOf(prev) : null, endOf(m)) });
    // "Past meeting" from when it ends until the one after it ends.
    if (!after || endOf(after) > now) cards.push({ from: endOf(m), order: 1, html: card(m, true, endOf(m), after ? endOf(after) : null) });
  });
  // Next meeting on the left, the past one on the right.
  cards.sort((a, b) => a.from - b.from || a.order - b.order);
  return `
      <div class="events__grid">${cards.map((c) => c.html).join("")}
      </div>
      `;
}

// ---------------------------------------------------------------- ics
const icsText = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsTime = (t) => iso(t).replace(/[-:]/g, "");

// Lines are at most 75 octets; longer ones continue on the next line after a space.
function fold(line) {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const out = [];
  let cur = "";
  let len = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch, "utf8");
    if (len + n > (out.length ? 74 : 75)) { out.push(cur); cur = ""; len = 0; }
    cur += ch;
    len += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

// A stamp that only changes when the meeting does, so rebuilding is a no-op.
function stamp(m) {
  return m.updated ? icsTime(new Date(m.updated)) : "20261216T000000Z";
}

function vevent(m) {
  const v = venueOf(m);
  const lines = [
    "BEGIN:VEVENT",
    `UID:${m.id}@owaspmcallen.org`,
    `DTSTAMP:${stamp(m)}`,
    `SEQUENCE:${m.sequence || 0}`,
    `DTSTART:${icsTime(startOf(m))}`,
    `DTEND:${icsTime(endOf(m))}`,
    `SUMMARY:${icsText(eventName(m))}`,
    `DESCRIPTION:${icsText(`${m.summary}${m.detail ? ` ${m.detail}` : ""}${m.confirmed ? "" : "\n\nPlanned date: check the website for changes."}\n\n${pageUrl(m)}`)}`,
    `LOCATION:${icsText(locationOf(m))}`,
    ...(v.lat ? [`GEO:${v.lat};${v.lon}`] : []),
    `URL:${pageUrl(m)}`,
    `STATUS:${m.cancelled ? "CANCELLED" : m.confirmed ? "CONFIRMED" : "TENTATIVE"}`,
    "TRANSP:OPAQUE",
  ];
  if (endOf(m) > now && !m.cancelled) {
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(`${eventName(m)} tomorrow`)}`, "TRIGGER:-P1D", "END:VALARM");
  }
  lines.push("END:VEVENT");
  return lines;
}

function calendar(list, name) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OWASP McAllen//Meetings//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...(name ? [
      `X-WR-CALNAME:${icsText(name)}`,
      `X-WR-CALDESC:${icsText("OWASP McAllen chapter meetings. owaspmcallen.org/meetings")}`,
      `X-WR-TIMEZONE:${TIME_ZONE}`,
      "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
      "X-PUBLISHED-TTL:PT12H",
    ] : []),
    ...list.flatMap(vevent),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------- write
function replaceBlock(file, name, html) {
  const path = join(ROOT, file);
  const text = readFileSync(path, "utf8");
  const re = new RegExp(`(<!-- build-meetings:${name} -->)[\\s\\S]*?(<!-- /build-meetings:${name} -->)`);
  if (!re.test(text)) throw new Error(`${file}: no build-meetings:${name} block`);
  const out = text.replace(re, (_, a, b) => `${a}${html}${b}`);
  if (out !== text) writeFileSync(path, out);
  return out !== text;
}

function writeIfChanged(rel, content) {
  const path = join(ROOT, rel);
  let old = null;
  try { old = readFileSync(path, "utf8"); } catch {}
  if (old === content) return false;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  return true;
}

const changed = [];
const note = (did, what) => { if (did) changed.push(what); };
note(replaceBlock("public/meetings/index.html", "next", nextCard()), "meetings: next");
note(replaceBlock("public/meetings/index.html", "schedule", schedule()), "meetings: schedule");
note(replaceBlock("public/meetings/index.html", "past", pastList()), "meetings: past");
note(replaceBlock("public/meetings/index.html", "jsonld", jsonLd()), "meetings: JSON-LD");
note(replaceBlock("public/index.html", "home", homeCards()), "home: meeting cards");
note(writeIfChanged(`public${FEED_PATH}`, calendar(MEETINGS, "OWASP McAllen meetings")), FEED_PATH);
const keep = new Set();
for (const m of MEETINGS) {
  keep.add(`${m.id}.ics`);
  note(writeIfChanged(`public${icsPath(m)}`, calendar([m])), icsPath(m));
}
for (const f of readdirSync(join(ROOT, "public/meetings/ics"))) {
  if (f.endsWith(".ics") && !keep.has(f)) { unlinkSync(join(ROOT, "public/meetings/ics", f)); changed.push(`removed ${f}`); }
}
console.log(changed.length ? changed.join("\n") : "no changes");
