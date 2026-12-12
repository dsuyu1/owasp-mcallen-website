// Pixel Vault: the Mission Zero access-control lab (mission 06, "Access denied?").
//
// A tiny photo-sharing site with synthetic users and photos. It has exactly one
// bug on purpose: GET /api/photos/<id> returns any photo, private or not,
// without checking that it belongs to the person asking. That's broken access
// control (an insecure direct object reference). Everything else checks
// properly. The Worker keeps no state, stores nothing and calls nothing.
//
// Contract with the Mission Zero portal (functions/_lib/ctf/crypto.js):
//   token = subject + "." + exp + "." + hmacHex(LAB_SECRET, subject + "." + exp)
//           subject: 16 lowercase hex chars, exp: unix seconds
//   flag  = "MZ{gallery-" + hmacHex(LAB_SECRET, "flag:" + subject).slice(0, 12) + "}"
// Practice mode (no token) shows PRACTICE_FLAG, which doesn't score.

const PRACTICE_FLAG = "MZ{practice-run-not-scored}";
const MAX_SESSION = 12 * 3600;
const enc = new TextEncoder();

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store",
};

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

async function hmacHex(key, message) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const nowSec = () => Math.floor(Date.now() / 1000);

// Returns { subject, exp } for a valid, unexpired token, else null.
async function verifyToken(secret, token) {
  const m = /^([0-9a-f]{16})\.(\d{1,12})\.([0-9a-f]{64})$/.exec(token || "");
  if (!m) return null;
  const [, subject, expText, sig] = m;
  const exp = Number(expText);
  if (!(exp > nowSec())) return null;
  return safeEqual(await hmacHex(secret, `${subject}.${expText}`), sig) ? { subject, exp } : null;
}

function getCookie(request, name) {
  for (const part of (request.headers.get("Cookie") || "").split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return null;
}

// Who is browsing: a signed participant, practice mode, or nobody yet.
async function session(request, env) {
  const value = getCookie(request, "lab");
  if (value === "practice" || value === null) return { practice: true, subject: null, name: "agent-practice" };
  const s = await verifyToken(env.LAB_SECRET, value);
  if (!s) return { practice: true, subject: null, name: "agent-practice", expired: true };
  return { practice: false, subject: s.subject, name: `agent-${s.subject.slice(0, 4)}` };
}

// ---- Synthetic data -----------------------------------------------------------
const OWNERS = { curator: "curator", maria: "maria", jo: "jo" };
function photos(me, flag) {
  return [
    { id: 1001, owner: OWNERS.curator, visibility: "public", title: "Welcome to Pixel Vault", caption: "Share your photos with friends. Private photos stay private. (Do they?)" },
    { id: 1002, owner: OWNERS.curator, visibility: "public", title: "Sunset over the Rio Grande", caption: "Golden hour from the levee trail." },
    { id: 1003, owner: OWNERS.curator, visibility: "private", title: "Draft banner", caption: "New homepage banner, not ready yet. Too much orange?" },
    { id: 1004, owner: OWNERS.curator, visibility: "private", title: "Vault inventory", caption: `Admin notes. Backup codes rotated. Vault key: ${flag}` },
    { id: 1005, owner: OWNERS.maria, visibility: "public", title: "Breakfast tacos", caption: "Bean and cheese, the correct choice." },
    { id: 1006, owner: OWNERS.maria, visibility: "private", title: "Birthday surprise", caption: "Don't tell Jo: party is on Friday at 7." },
    { id: 1007, owner: OWNERS.jo, visibility: "public", title: "Palm trees", caption: "Windy day on 10th Street." },
    { id: 1008, owner: OWNERS.jo, visibility: "private", title: "Grocery list", caption: "Limes, tortillas, coffee, more coffee." },
    { id: 1009, owner: me, visibility: "private", title: "My first upload", caption: "Testing, testing. Only I should see this." },
    { id: 1010, owner: me, visibility: "public", title: "Kickoff day", caption: "Mission Zero at South Texas College." },
    { id: 1011, owner: me, visibility: "private", title: "Notes to self", caption: "Remember: the server has to check who is asking." },
    { id: 1012, owner: me, visibility: "public", title: "Cat on keyboard", caption: "My code reviewer." },
  ];
}
const FLAG_PHOTO = 1004;

async function flagFor(env, s) {
  if (s.practice) return PRACTICE_FLAG;
  return `MZ{gallery-${(await hmacHex(env.LAB_SECRET, `flag:${s.subject}`)).slice(0, 12)}}`;
}

// What the photo endpoints give out. The caption only appears on the detail
// endpoint, which is where the bug is.
const summary = (p) => ({ id: p.id, title: p.title, owner: p.owner, visibility: p.visibility });

// ---- Responses ------------------------------------------------------------------
const respond = (body, status, type, extra = {}) =>
  new Response(body, { status, headers: { "Content-Type": type, ...SECURITY_HEADERS, ...extra } });
const json = (data, status = 200) => respond(JSON.stringify(data), status, "application/json");

function page(title, body, s, status = 200) {
  const mode = s?.practice
    ? `<p class="mode mode--practice">Practice mode: flags found here don't score. ${s.expired ? "Your lab link expired. " : ""}Open the lab from your <a href="${escapeHtml(PORTAL)}">Mission Zero dashboard</a> to score.</p>`
    : s ? `<p class="mode">Signed in as <strong>${escapeHtml(s.name)}</strong> · <a href="${escapeHtml(PORTAL.split("#")[0])}#mission-lab">Back to Mission Zero to submit your flag</a></p>` : "";
  return respond(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(title)} · Pixel Vault</title><link rel="stylesheet" href="/style.css"></head>
<body>
<p class="banner">Training lab with synthetic data. Only test this lab at this address. Don't test owaspmcallen.org, OWASP or South Texas College systems.</p>
<header class="top"><a class="brand" href="/">Pixel Vault</a>${mode}</header>
<main>${body}</main>
<footer class="foot">Part of OWASP McAllen's Mission Zero. Nothing here is real.</footer>
</body></html>`, status, "text/html; charset=utf-8");
}
let PORTAL = "https://owaspmcallen.org/ctf/";

const card = (p) => `<li class="card"><a href="/photo/${p.id}"><img src="/img/${p.id}.svg" alt="" width="240" height="160"><span class="card__title">${escapeHtml(p.title)}</span><span class="card__meta">#${p.id} · ${escapeHtml(p.owner)} · ${p.visibility}</span></a></li>`;

function home(s) {
  const all = photos(s.name, "");
  const mine = all.filter((p) => p.owner === s.name);
  const explore = all.filter((p) => p.owner !== s.name && p.visibility === "public");
  return page("My photos", `
<h1>My photos</h1>
<p class="lead">Only you can see your private photos. Click one to open it.</p>
<ul class="grid">${mine.map(card).join("")}</ul>
<h2>Explore</h2>
<p class="lead">Public photos from other people.</p>
<ul class="grid">${explore.map(card).join("")}</ul>`, s);
}

function photoPage(s, id) {
  return page(`Photo ${id}`, `
<!-- The page asks /api/photos/${id} for this photo. Who checks that it's yours? -->
<p><a href="/">← My photos</a></p>
<article class="photo" data-photo="${id}">
  <img src="/img/${id}.svg" alt="" width="480" height="320">
  <h1 data-field="title">Loading…</h1>
  <p class="card__meta"><span data-field="owner"></span> · <span data-field="visibility"></span> · #${id}</p>
  <p data-field="caption"></p>
</article>
<section class="lesson" data-lesson hidden>
  <h2>What went wrong</h2>
  <p>You opened someone else's private photo just by changing the number in the address. The page hid other people's photos, but the server never checked who was asking. That's <strong>broken access control</strong>, number one in the OWASP Top 10.</p>
  <p>The fix belongs on the server: on every request, check that the signed-in user owns the object or is allowed to see it, and deny by default. Hiding links or using hard-to-guess ids doesn't replace that check.</p>
  <p><a href="https://owasp.org/Top10/2025/A01_2025-Broken_Access_Control/" rel="noopener">Read A01:2025 Broken Access Control</a></p>
</section>
<details class="hints"><summary>Hints</summary>
  <ol>
    <li>Look at the address bar when you open one of your own photos. The ids look sequential.</li>
    <li>What does the server check when you ask for an id that isn't yours?</li>
    <li>The curator's photos are 1001 to 1004.</li>
  </ol>
</details>
<p class="error" data-error hidden></p>
<script src="/app.js"></script>`, s);
}

const APP_JS = `// Loads one photo from the API and shows it.
(() => {
  const el = document.querySelector("[data-photo]");
  if (!el) return;
  const id = el.dataset.photo;
  const field = (n) => el.querySelector('[data-field="' + n + '"]');
  fetch("/api/photos/" + encodeURIComponent(id), { credentials: "same-origin" })
    .then((r) => r.json().then((body) => ({ ok: r.ok, body })))
    .then(({ ok, body }) => {
      if (!ok) { field("title").textContent = "Not found"; return; }
      field("title").textContent = body.title;
      field("owner").textContent = body.owner;
      field("visibility").textContent = body.visibility;
      field("caption").textContent = body.caption;
      if (body.lesson) document.querySelector("[data-lesson]").hidden = false;
    })
    .catch(() => {
      const err = document.querySelector("[data-error]");
      err.textContent = "Couldn't load the photo.";
      err.hidden = false;
    });
})();
`;

const STYLE_CSS = `*{box-sizing:border-box}
body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1d252b;background:#f3f5f9}
a{color:#003595}
.banner{margin:0;padding:10px max(16px,env(safe-area-inset-right,0px)) 10px max(16px,env(safe-area-inset-left,0px));background:#ffd200;color:#1d252b;font-size:14px;font-weight:600;text-align:center}
.top{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:center;justify-content:space-between;padding:16px max(24px,env(safe-area-inset-right,0px)) 16px max(24px,env(safe-area-inset-left,0px));background:#003595;color:#fff}
.top a{color:#fff}
.brand{font-weight:800;font-size:22px;text-decoration:none}
.mode{margin:0;font-size:14px}
.mode--practice{background:#fff3c4;color:#1d252b;padding:6px 10px;border-radius:8px}
.mode--practice a{color:#003595}
main{max-width:1040px;margin:0 auto;padding:24px max(24px,env(safe-area-inset-right,0px)) 24px max(24px,env(safe-area-inset-left,0px))}
h1{margin:8px 0}
.lead{margin:0 0 16px;color:#4a5561}
.grid{list-style:none;padding:0;margin:0 0 32px;display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}
.card a{display:flex;flex-direction:column;gap:4px;padding:10px;background:#fff;border-radius:12px;text-decoration:none;color:inherit;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.card img,.photo img{width:100%;height:auto;border-radius:8px;display:block}
.card__title{font-weight:700}
.card__meta{font-size:13px;color:#5b6670}
.photo{background:#fff;border-radius:12px;padding:16px;max-width:560px}
.lesson{margin-top:24px;padding:16px 20px;background:#e3f6e8;border-left:6px solid #1f8a4c;border-radius:12px;max-width:560px}
.hints{margin-top:24px;max-width:560px}
.hints summary{cursor:pointer;font-weight:600}
.error{color:#b71c1c}
.foot{max-width:1040px;margin:0 auto;padding:24px max(24px,env(safe-area-inset-right,0px)) calc(24px + env(safe-area-inset-bottom,0px)) max(24px,env(safe-area-inset-left,0px));font-size:13px;color:#5b6670}
`;

// A generated picture per photo, so nothing loads from elsewhere.
function svg(p) {
  const hue = (p.id * 47) % 360;
  const hue2 = (hue + 60) % 360;
  const shapes = [0, 1, 2].map((i) => {
    const x = 40 + ((p.id * (i + 3) * 37) % 400);
    const y = 40 + ((p.id * (i + 5) * 23) % 220);
    const r = 20 + ((p.id * (i + 7)) % 40);
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="hsl(${(hue + i * 90) % 360} 70% 70%)" opacity=".7"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320" width="480" height="320">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 65% 45%)"/><stop offset="1" stop-color="hsl(${hue2} 65% 35%)"/></linearGradient></defs>
<rect width="480" height="320" fill="url(#g)"/>${shapes}
<text x="24" y="296" font-family="system-ui, sans-serif" font-size="22" font-weight="700" fill="#fff">${escapeHtml(p.title)}</text>
</svg>`;
}

function notConfigured() {
  return page("Not set up", `<h1>The lab isn't set up yet</h1><p>Ask a Mission Zero volunteer for help.</p>`, null, 503);
}

export default {
  async fetch(request, env) {
    PORTAL = env.PORTAL_URL || PORTAL;
    if (request.method !== "GET" && request.method !== "HEAD") {
      return respond("Method not allowed", 405, "text/plain; charset=utf-8", { Allow: "GET, HEAD" });
    }
    if (!env.LAB_SECRET) return notConfigured();
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/style.css") return respond(STYLE_CSS, 200, "text/css; charset=utf-8");
    if (path === "/app.js") return respond(APP_JS, 200, "text/javascript; charset=utf-8");

    // Arrival from the Mission Zero dashboard.
    if (path === "/start") {
      const token = url.searchParams.get("t") || "";
      const s = await verifyToken(env.LAB_SECRET, token);
      if (!s) {
        return page("Link not valid", `<h1>This lab link isn't valid</h1>
<p>It may have expired. Open the lab again from your <a href="${escapeHtml(PORTAL)}">Mission Zero dashboard</a>, or <a href="/practice">practice without scoring</a>.</p>`, null, 400);
      }
      const maxAge = Math.min(s.exp - nowSec(), MAX_SESSION);
      return respond("", 303, "text/plain; charset=utf-8", {
        Location: "/",
        "Set-Cookie": `lab=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`,
      });
    }
    if (path === "/practice") {
      return respond("", 303, "text/plain; charset=utf-8", {
        Location: "/",
        "Set-Cookie": "lab=practice; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=43200",
      });
    }

    const s = await session(request, env);
    if (path === "/") return home(s);

    let m;
    if ((m = /^\/photo\/(\d{4})$/.exec(path))) {
      const id = Number(m[1]);
      if (!photos(s.name, "").some((p) => p.id === id)) return page("Not found", "<h1>No such photo</h1>", s, 404);
      return photoPage(s, id);
    }
    // Pictures show their title, so someone else's private photo gets a blank one:
    // the only way in is the API bug below.
    if ((m = /^\/img\/(\d{4})\.svg$/.exec(path))) {
      const p = photos(s.name, "").find((x) => x.id === Number(m[1]));
      if (!p) return respond("Not found", 404, "text/plain; charset=utf-8");
      const mine = p.owner === s.name || p.visibility === "public";
      return respond(svg(mine ? p : { id: 0, title: "Private photo" }), 200, "image/svg+xml");
    }
    // The list is done right: only the signed-in user's own photos.
    if (path === "/api/photos") {
      return json({ photos: photos(s.name, "").filter((p) => p.owner === s.name).map(summary) });
    }
    // THE BUG: this endpoint looks the photo up by id and returns it to anyone.
    // It should check `photo.owner === s.name || photo.visibility === "public"`
    // and answer 404 otherwise.
    if ((m = /^\/api\/photos\/(\d{4})$/.exec(path))) {
      const id = Number(m[1]);
      const flag = await flagFor(env, s);
      const p = photos(s.name, flag).find((x) => x.id === id);
      if (!p) return json({ error: "not_found" }, 404);
      return json({ ...summary(p), caption: p.caption, ...(id === FLAG_PHOTO ? { lesson: true } : {}) });
    }
    return page("Not found", `<h1>Page not found</h1><p><a href="/">Back to your photos</a></p>`, s, 404);
  },
};
