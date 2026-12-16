# OWASP McAllen Website

Website for the OWASP McAllen chapter, on Cloudflare Pages. The pages are plain HTML, CSS and JS with no build step. Discord sign-in, project interest, volunteering and the chapter-lead application run on Pages Functions with a D1 database. A small private Worker emails lead applications to the chapter leads.

## Run locally

Pages only (sign-in shows as unavailable):

```bash
python3 -m http.server 8000 --directory public
```

With sign-in, see [Local development with sign-in](#local-development-with-sign-in).

## Structure

```
public/                       everything served to visitors (Pages build output)
  index.html                  home page
  projects/index.html         Projects page: "I'm interested!" buttons, volunteer band
  meetings/index.html         Meetings page: next meeting, schedule, map, reminders (partly generated)
  meetings/owasp-mcallen.ics  the meetings calendar feed (generated), and meetings/ics/<id>.ics per meeting
  leads/apply/index.html      chapter-lead application form
  ctf/index.html              Mission Zero: landing page and the participant's missions
  ctf/leaderboard/index.html  Mission Zero leaderboard (projector-friendly, refreshes itself)
  ctf/resources/index.html    Mission Zero links and rules
  ctf/admin/index.html        Mission Zero organizer desk
  css/styles.css              all styles (desktop layout from the 1440px Figma frame, plus tablet/mobile breakpoints)
  js/main.js                  mobile menu, nav shadow on scroll
  js/auth.js                  sign-in state, nav chip, sign-in notices, "remove your data" (every page)
  js/interest.js              "I'm interested!" buttons and avatars of interested members
  js/involve.js               "Volunteer with us" buttons and "Apply to be a chapter lead" links
  js/lead-form.js             the application form (draft saving, errors, submit)
  js/ctf.js, ctf-board.js, ctf-admin.js   Mission Zero pages
  assets/                     images, icons and the Figma underline/curve vectors
  _headers                    security headers (CSP, HSTS, ...)
  _routes.json                only /api/*, /auth/* and /ctf/signal run Functions; everything else is static
functions/                    Pages Functions (server code, not served as files)
  _lib/projects.js            the list of followable projects
  _lib/meetings.js            the chapter's meetings (see Meetings below)
  _lib/groups.js              Discord groups: volunteers and leads
  _lib/application.js         lead application fields, validation, the email and the Discord message
  _lib/mail.js                sends email through the mailer Worker
  _lib/discord.js             Discord OAuth and bot API calls (roles, channel access, messages)
  _lib/follow.js              follow/unfollow a project, join/leave a group
  _lib/guard.js               checks shared by the API routes
  _lib/intent.js              what to do after sign-in (follow a project or join a group)
  _lib/http.js                sessions, cookies, request checks
  auth/discord/login.js       GET  /auth/discord/login
  auth/discord/callback.js    GET  /auth/discord/callback
  auth/logout.js              POST /auth/logout
  api/me.js                   GET/DELETE /api/me
  api/projects.js             GET  /api/projects (interest counts and avatars)
  api/interests/[project].js  PUT/DELETE /api/interests/<slug>
  api/groups/[group].js       PUT/DELETE /api/groups/volunteers
  api/lead-application.js     POST /api/lead-application
  api/checkin/                kickoff check-in: POST/GET /api/checkin, rsvp, announce, admin, export
  _lib/ctf/                   Mission Zero: missions and answers, checks, scoring, codes, GitHub, webhooks
  api/ctf/                    Mission Zero API: state, me, missions/<id>, leaderboard, lab, admin/*
  ctf/signal/index.js         /ctf/signal/, the page that hides mission 05's flag
migrations/                   D1 schema (0001 users/sessions/interests, 0002 groups and applications, 0003-0004 Mission Zero, 0005 check-ins)
workers/mailer/               owaspmcallen-mailer, the Worker that sends application emails
workers/ctf-lab/              owaspmcallen-ctf-lab, Pixel Vault, the deliberately vulnerable lab for mission 06
workers/checkin-ping/         owaspmcallen-checkin-ping, the cron that triggers the 8 AM check-in ping on kickoff day
workers/ctf-clock/            owaspmcallen-ctf-clock, the cron that runs the Mission Zero autopilot every minute on kickoff day
tools/build-preview.py        builds offline preview files
tools/build-meetings.mjs      builds the meeting schedule, home page cards and calendar files from _lib/meetings.js
```

## Discord features

Everything below needs a Discord sign-in. A signed-out visitor who clicks a button goes to Discord to approve the `identify` and `guilds.join` scopes. The callback adds them to the OWASP McAllen server if they aren't in it yet, then finishes what they clicked. Signing in from the nav chip only signs in: it never adds anyone to the server, so someone who left can still sign in and remove their data. A member who left and comes back through the site gets back the roles the site has on record for them. A banned account can still sign in, but can't follow projects or join groups. Only the site's own pages can start a sign-in: a link to `/auth/discord/login` from another site is sent back without signing in, because Discord skips its consent screen for people who approved the app before.

### "I'm interested!" on projects

Every project on the Projects page has the button, including Robot TARA while it's in planning. The home page's Robot TARA card has one too. Clicking it gives the member the project's role, `Project: <name>`, and adds their avatar next to the button with "N users are interested in this project." The bot creates each role the first time someone follows that project.

To ping followers, @mention the role in Discord, for example `@Project: Robot TARA`. Roles are mentionable. Clicking the button again unfollows and removes the role.

### Volunteers

"Volunteer with us" sits in the leaders section and the "Get involved" section of the home page, and at the bottom of the Projects page. It gives the member a `Volunteer` role that can see `#volunteers` (View Channel, Send Messages, Read Message History). The bot creates the role the first time and adds it to the channel's permissions. Ping everyone with `@Volunteer`. Clicking again leaves the group and removes the role.

### Chapter-lead applications

`/leads/apply/` asks for name, where they're based, hours per month, background, school or employer, OWASP membership, why they want to lead, ideas for the chapter, relevant experience, and agreement to the Code of Conduct. On submit the site:

1. saves the application in D1 (one per person),
2. gives them a `Lead Applicant` role that can see the leads channel,
3. emails it to damian.villarreal@owasp.org from applications@owaspmcallen.org, with the applicant's Discord name and profile link,
4. posts it in `DISCORD_LEAD_APPLICATIONS_CHANNEL_ID` too, if you set one. The post doesn't ping anyone. The site never posts applications in the leads channel itself, where every applicant could read everyone else's answers.

If neither the email nor the post goes through, the site says so and the member can send it again.

**Anyone who submits the form gets into the leads channel.** That matches the request, but it means a stranger can read the leads' conversations after filling in a form. If that channel holds anything private, point `DISCORD_LEADS_CHANNEL_ID` at a separate "lead applicants" channel and keep the real leads channel private.

The form saves a draft in the browser tab while someone fills it in, so signing in midway doesn't lose their answers.

### Privacy

D1 stores the Discord user ID, username, display name, avatar hash, followed projects, groups joined, the lead application (if sent) and session hashes. Display names and avatars of interested members show publicly on the project cards. Discord access tokens are used only during sign-in and never stored. Sessions are random tokens in an `HttpOnly; Secure; SameSite=Lax` `__Host-` cookie, stored only as SHA-256, and expire after 30 days. State-changing requests must carry a same-origin `Origin` header, and the OAuth `state` is checked against a short-lived cookie.

"Remove your data" (Projects page) removes every role the site gave, deletes the posted application message, and deletes the member's rows. They stay in the Discord server. It can't unsend an application email; the form says so. If Discord is down, nothing is deleted and the member can try again; if a cleanup step fails for good (the bot lost access to a channel, say), the data is deleted anyway and the failure is logged.

The public interest lists show names and avatars only, never Discord user IDs. Discord's avatar links contain the user ID, so these lists link to `/api/avatar/<avatar hash>` instead, which fetches the picture from Discord on the server. It only serves people who follow a project.

### One-time Discord setup

1. Create an application at https://discord.com/developers/applications (name it "OWASP McAllen").
2. **OAuth2 → Redirects**: add `https://owaspmcallen.org/auth/discord/callback`. The redirect is built from whatever host the visitor is on, so every host needs its own entry. `www.owaspmcallen.org` redirects to `owaspmcallen.org`, so it needs none. To sign in on a `pages.dev` address too, add that address's callback as well, e.g. `https://owasp-mcallen.pages.dev/auth/discord/callback`.
3. **Bot**: create the bot. Keep "Public bot" off. It needs no privileged intents.
4. Invite the bot to the server:
   `https://discord.com/oauth2/authorize?client_id=<CLIENT_ID>&scope=bot&permissions=268520449`
   That grants Manage Roles, Create Invite (needed to add members through `guilds.join`), View Channels, Send Messages, Embed Links and Read Message History.
5. `#volunteers` and the leads channel are private, so the bot can't see them yet. In each channel's **Edit Channel → Permissions**, add the bot's role with View Channel, Send Messages, Embed Links, Read Message History and Manage Permissions.
6. In **Server Settings → Roles**, keep the bot's role above `Volunteer`, `Lead Applicant` and the `Project: …` roles. New roles are created at the bottom, so this holds unless someone moves them.
7. If the server requires 2FA for moderation (**Server Settings → Safety Setup**), the account that owns the Discord application needs 2FA turned on, or role changes fail.
8. Copy the channel IDs: turn on **User Settings → Advanced → Developer Mode**, then right-click a channel → **Copy Channel ID**.
9. In Cloudflare **Workers & Pages → owasp-mcallen → Settings → Variables and Secrets**, add these for both Preview and Production, then redeploy:

| Name | Type | Value |
| --- | --- | --- |
| `DISCORD_CLIENT_ID` | Text | Application ID (General Information) |
| `DISCORD_CLIENT_SECRET` | Secret | OAuth2 → Client Secret |
| `DISCORD_BOT_TOKEN` | Secret | Bot → Token |
| `DISCORD_GUILD_ID` | Text | already set: `1564352185515511878` (OWASP McAllen server) |
| `DISCORD_VOLUNTEERS_CHANNEL_ID` | Text | ID of `#volunteers` |
| `DISCORD_LEADS_CHANNEL_ID` | Text | ID of the leads channel applicants join |
| `DISCORD_LEAD_APPLICATIONS_CHANNEL_ID` | Text | optional: a channel only leads can see, where applications are also posted. Ignored if it's the leads channel |
| `DISCORD_VOLUNTEER_ROLE_ID` | Text | optional: use an existing role instead of letting the bot create `Volunteer` |
| `DISCORD_LEAD_APPLICANT_ROLE_ID` | Text | optional: same, for `Lead Applicant` |

Until the first four are set, buttons say sign-in isn't set up yet and nothing is stored. Without a channel ID (or role ID), that group's button says sign-up opens soon. Lead applications also need somewhere to go: the `MAILER` binding below, a review channel, or both.

If you give an existing role ID, the bot hands out that role and doesn't touch channel permissions; give the role access to the channel yourself.

### Application emails

Pages Functions can't send email, so `workers/mailer` is a separate Worker, `owaspmcallen-mailer`, with a `send_email` binding. The Pages project calls it through a service binding named `MAILER` (**Settings → Bindings → Service binding**, both Preview and Production). The Worker has no workers.dev URL and no routes, so only the site can reach it. Its binding only allows sender `applications@owaspmcallen.org` and recipient `damian.villarreal@owasp.org`, so it can't email anyone else.

- Sending uses Cloudflare Email Service on `owaspmcallen.org`. It adds DNS records on `cf-bounce.owaspmcallen.org` (MX, SPF, DKIM) and a `_dmarc` record. It doesn't touch the domain's own MX, so it doesn't affect any other email or put the site online.
- The account can send to any address (up to 1,000 emails a day), so the recipient needs no verification step.
- To change the recipient, edit `allowed_destination_addresses` and `MAIL_TO` in `workers/mailer/wrangler.jsonc` and run `npx wrangler deploy` in `workers/mailer`.
- **Email preview** is off for the sending domain, so the Email Service activity log keeps delivery status but not the application text.
- If the mailer fails, the Function logs the error code. `E_EMAIL_SENDING_NOT_READY` means the DNS records above are missing or not yet verified.

Already configured in Cloudflare: D1 database `owasp-mcallen` (`29de6568-2ddf-4ed4-967f-d731d0a7e7cc`) bound as `DB`, with migrations 0001 and 0002 applied.

### Adding a project

1. Add it to `PROJECTS` in `functions/_lib/projects.js` with a new slug.
2. In `public/projects/index.html`, either copy a card under "Most popular" (`<article class="pcard" id="<slug>">`) or copy a logo bubble into one of the four quadrants of the map under "More to explore" (`<li class="pmap__item pmap__item--<slug>"><details class="pbub …" id="<slug>">`). Either way it needs `id="<slug>"`, a button with `data-project="<slug>"` and `data-name="<name>"`, and a `<div class="interest__who" data-who="<slug>">`.

The map has two axes: left is something you read (a standard, risk list, guide, course or card deck), right is something you try (a game, lab, scanner, library or app); higher up needs less background. The quadrants are Easy reading, Try it today, Deep reading and Next-step tools, each its own `<section class="pmap__quad">` with a list, so phones and screen readers get four labelled lists. Above 1100px the quadrants become one chart and each logo sits at its spot: `--fx` and `--fy` (0 to 1 from the quadrant's left and top) in the generated `pmap:begin` block of `styles.css`, as `.pmap__item--<slug> { --fx: …; --fy: …; }`. The placements are our judgment, and the page says so; check a new logo doesn't overlap its neighbours at 1120, 1280 and 1440px wide.

Bubbles come in three sizes (`pbub--sm`, `pbub--md`, `pbub--lg`; bigger for Flagship and Production projects and for projects with many GitHub stars) and three shapes (`pbub--round` for square logos, `pbub--oval` for logos up to about 2.5 times wider than tall, `pbub--pill` for long wordmarks). Give the logo `<img>` its `width` and `height` so the bubble has its final size before the image loads. A logo that needs a dark background gets `pbub__btn--dark`; a project without a logo gets `pbub__btn--text` and its name in `<span class="pbub__text" aria-hidden="true">` (the `sr-only` span in the `<summary>` carries the name for screen readers, and must include any visible short name, like "(OCSD)"). Projects about AI models or agents get `<span class="pbub__ai" aria-hidden="true">AI</span>` and ", an AI project" in the `sr-only` name. `js/pcloud.js` opens a bubble when you point at it, keeps one open at a time, keeps it on screen, and opens `/projects/#<slug>` links once the page has loaded; without JavaScript the pop-up sits in the page flow under its bubble.

Renaming a project doesn't rename its existing Discord role; rename that in Discord. "Most popular" is the six most-starred OWASP Flagship projects on the page (Cheat Sheet Series, Juice Shop, WSTG, Top 10, ASVS, GenAI Security Project, as of December 2026). Edit it to match what the chapter works on.

### Local development with sign-in

Local sign-in needs a real Discord application with `http://localhost:8788/auth/discord/callback` as a redirect. Create `wrangler.toml` **only locally** (a committed one would override the dashboard settings on Pages):

```toml
name = "owasp-mcallen"
pages_build_output_dir = "public"
compatibility_date = "2026-12-01"
[[d1_databases]]
binding = "DB"
database_name = "owasp-mcallen"
database_id = "29de6568-2ddf-4ed4-967f-d731d0a7e7cc"
migrations_dir = "migrations"
```

Put the `DISCORD_*` values in `.dev.vars` (git-ignored), then:

```bash
npx wrangler d1 migrations apply owasp-mcallen --local
```

```bash
npx wrangler pages dev
```

## Meetings (/meetings/)

`/meetings/` has the next meeting with a countdown, the schedule, the STC Pecan Campus map and directions, past meetings, and a bell that opens "Get meeting reminders".

- **One list.** Every meeting is in `MEETINGS` in `functions/_lib/meetings.js`: date, McAllen start and end time, title, summary, venue, optional room and registration link, and `confirmed` (false shows it as *Planned*, and calendars get it as tentative). This repository is public, so private sessions don't go in it.
- **After changing it**, run `node tools/build-meetings.mjs` (Node 22.7 or later, or 20.19 or later: the data file is an ES module and the repository has no `package.json`), then `python3 -I tools/bust-cache.py`. The build checks the list, works out CST or CDT for each date, and rewrites the generated blocks (`<!-- build-meetings:… -->`) in `public/meetings/index.html` and the home page, the calendar feed `public/meetings/owasp-mcallen.ics`, and one `.ics` per meeting in `public/meetings/ics/`. Running it twice changes nothing.
- **Changing a meeting someone may have in their calendar**: also raise its `sequence` (and set `updated` to now), so calendar apps replace the old copy. To call one off, set `cancelled: true` and rebuild instead of deleting it, so subscribed calendars show it as cancelled. A cancelled meeting stays in the schedule, struck through, until its date passes, and never appears under past meetings.
- **Nothing goes stale.** The home page carries a card for each meeting still to come, each with the dates it shows between (`data-show-from` / `data-show-until`, applied by `js/main.js`), so "Next meeting" moves on by itself after each meeting. On `/meetings/`, `js/meetings.js` dims meetings that are over and moves "Next meeting" along, to "To be announced" once the schedule runs out. A "Registration opens" note hides itself on that day. The past-meetings list and the event data for search engines update on the next build.
- **Reminders.** The bell offers the calendar feed (`webcal://owaspmcallen.org/meetings/owasp-mcallen.ics`, or Google Calendar's subscribe link). The feed asks for refreshes every 12 hours; Apple and Outlook mostly follow that, Google refreshes on its own schedule (often a day or more). Each upcoming meeting carries an alert for the day before, but subscribed calendars don't always keep it: Apple's subscribe sheet removes alerts unless you untick that, and Google ignores them, so the dialog tells people how to turn alerts on. The bell turns yellow after someone picks a calendar (remembered in the browser only). An email option in the dialog stays hidden until `GET /api/meetings/subscribe` answers `{"email": true}`; it's asked once, when the dialog first opens.
- **The map** is shared with `/agenda/`: `js/campus-map.js` runs any `[data-cmap]` map and `[data-gmap]` button on the page. The SVG is in each page. Per page, `data-arrived` on `[data-cmap]` is what it says when you reach Building V, and `data-target-note` is the line under Building V's name in its tooltip.

## Kickoff check-in (/agenda/#check-in)

On kickoff day the banner on every page says "Check in" and links to a box at the top of `/agenda/`. People type their name and nothing else. Then the page asks whether they already RSVP'd on Eventbrite; "Not yet" shows the Eventbrite link, which is how the chapter gets their email.

- Names go in the `checkins` table (migration 0005), with the answer to the RSVP question. Check-in is open Saturday, Dec 12 from midnight to 6 PM, McAllen time (`functions/_lib/checkin.js`).
- No sign-in. A random `__Host-checkin` cookie lets a phone answer the RSVP question for the names it checked in, and the same name twice from one phone stays one row. Limits: 10 names per phone, 400 per network in 10 minutes (an IPv4 address or an IPv6 /64; the campus Wi-Fi shares one IP, so this only stops a script) and 20,000 in all. The limits are checked inside the INSERT, so parallel requests can't race past them. A signed-in organizer (`CTF_ADMIN_IDS`) skips all of them, so a volunteer can check people in at the door on one phone. IPs are stored only as a keyed hash, and the POST blanks that hash once a row is older than the 10-minute window.
- Organizers see the list, counts and a CSV download on `/ctf/admin/` (Discord ids in `CTF_ADMIN_IDS`). Removing a row is logged in the audit log.
- Without JavaScript the form still works and lands on `/agenda/checked-in/`. A refused check-in gets a short page that says why, with a link back.

At 8 AM the Discord bot posts "@everyone check-in is open" in #announcements (channel `1564352187566653494`, or `DISCORD_ANNOUNCEMENTS_CHANNEL_ID`). `POST /api/checkin/announce` posts it once, only between 8 AM and noon on the day, so it needs no secret. A caller claims the post first; if Discord fails or hangs (10-second timeout), the claim stays and the next call after a minute retries, up to 5 tries. The message carries a Discord nonce with `enforce_nonce`, so a retry after a post that did go through returns the first message instead of a second @everyone. The `owaspmcallen-checkin-ping` Worker calls it at 8:00, 8:03 and 8:10, and the first agenda page load after 8 AM calls it too. The bot needs Send Messages and Mention @everyone in that channel. Delete the Worker after the kickoff.

## Mission Zero (/ctf/)

Mission Zero is the kickoff's AppSec scavenger hunt: ten missions worth 1,000 points, plus a 50-point bonus. Participants sign in with Discord (which also adds them to the server), pick a public alias, and work through five phases. The missions, their answers and the checks live in `functions/_lib/ctf/missions.js` and `grade.js`. The page never gets an answer or a flag.

| # | Mission | Points | How it's checked |
| --- | --- | --- | --- |
| 01 | Join the Discord server | 50 | The bot checks membership |
| 02 | Join the chapter on owasp.org | 100 | Screenshot through `/mission-zero proof`, checked by the bot |
| 03 | Top 10:2025 quiz | 100 | All six answers right |
| 04 | Find an OWASP project | 100 | Repo on the OWASP list scores at once; the bot checks other repos; ZAP is refused |
| 05 | Hidden flag on `/ctf/signal/` | 75 | Per-person flag in an HTML comment and the `X-Mission-Zero-Signal` header |
| 06 | Pixel Vault access-control lab | 175 | Per-person flag, plus an explanation; the bot reads explanations the site can't match |
| 07 | Introduce yourself on OWASP Slack | 50 | Screenshot through `/mission-zero proof`, checked by the bot |
| 08 | DM the handler a code on Slack | 50 | Screenshot of the DM through `/mission-zero proof`; the bot matches the code (the handler can still approve codes on the desk); unlocks 09 |
| 09 | Link GitHub | 50 | Per-person code in the GitHub bio, plus a three-question quiz |
| 10 | Open a pull request to an OWASP project | 250 | GitHub checks (author is the linked account, opened after the start, unique), then the bot reviews every one |
| B | STC questions | +50 | Matching answers score at once; the bot checks the rest |

Scoring is idempotent: each mission scores once. The leaderboard ranks by points, then by who sent their last scoring mission first; the time used is when they sent it, so slow reviews don't cost anyone. It shows aliases only, and anyone can play unranked. Milestones go to `#ctf-live` only for people who opted in. Submissions are rate-limited (12 a minute, 6 wrong answers per mission in 10 minutes).

**Organizers** are the Discord user IDs in `CTF_ADMIN_IDS`. The organizer desk at `/ctf/admin/` sets the phase, pauses missions, reviews submissions, approves handler codes, takes points back, posts the top 10 to Discord and exports a CSV (cells that would run as spreadsheet formulas are escaped). Every action goes in the audit log. Organizers can submit missions in any phase to test them, and they're left off the public leaderboard.

**Phases** (set on the organizer desk): *registration* (sign in and pick aliases, nothing scores), *live* (scores count for the event ranking), *follow-up* (scores count toward full completion only), *closed* (nothing can be sent, handler codes expire). Pull requests count if opened after midnight on Dec 12, 2026, McAllen time, unless the desk sets another start.

**Settings** (Pages → Settings → Variables and Secrets, Preview and Production):

| Name | Type | What |
| --- | --- | --- |
| `CTF_ADMIN_IDS` | text | Organizers' Discord user IDs, comma-separated |
| `LAB_SECRET` | secret | Shared with the lab Worker (see `workers/ctf-lab/README.md`) |
| `LAB_URL` | text | The lab's workers.dev address |
| `CTF_LIVE_WEBHOOK_URL` | secret | Discord webhook for `#ctf-live` (optional) |
| `CTF_LEADERBOARD_WEBHOOK_URL` | secret | Discord webhook for `#ctf-leaderboard` (optional) |
| `GITHUB_TOKEN` | secret | Fine-grained GitHub token with no extra permissions, for a higher API limit (optional but recommended) |

Mission 01 needs the Discord bot. When Discord or GitHub can't be reached, those missions wait as pending instead of failing, and the autopilot checks them again a minute later. The site makes its own secret for flags and codes the first time it needs one and keeps it in D1 (`ctf_settings`).

### Mission Zero autopilot

Nobody has to staff the organizer desk: the chapter's Discord bot and Claude do the reviews, and the results post themselves at noon.

- **What's automatic.** `GET/POST /api/ctf/tick` (`functions/api/ctf/tick.js`) runs once a minute. Each run registers the `/mission-zero` command, reviews up to `CTF_AUTOPILOT_BATCH` pending submissions (default 2), oldest first (`functions/_lib/ctf/autopilot.js`), and after close posts the final standings once (`functions/_lib/ctf/results.js`). Anyone can call it: it only works from 3 hours before the hunt to 12 hours after, runs one at a time, at most every 20 seconds, and returns counts only (`claude: "missing"` means `ANTHROPIC_API_KEY` isn't set on the Pages project; `gave_up` counts submissions waiting for an organizer). The default batch keeps a run under the Workers Free plan's 50 D1 queries per request; on Workers Paid set `CTF_AUTOPILOT_BATCH=5`. Screenshot reviews need Workers Paid to be safe: on Free, each request gets 10 ms of CPU, and a large screenshot can come close to that.
- **Break reminders.** During the kickoff's two breaks, the tick posts four @everyone reminders to play Mission Zero in #announcements (9:55, 10:01, 10:50 and 10:56 AM), plus a quiet update at 10:40 (no ping) explaining mission 02's screenshot step (`functions/_lib/ctf/reminders.js`). Each posts once, only while the hunt is live and within 3 minutes of its time. To stop the rest: `npx wrangler d1 execute owasp-mcallen --remote --command "INSERT OR REPLACE INTO ctf_settings (key, value) VALUES ('reminders','off')"`.
- **Reviews.** Deterministic checks come first: the bot re-checks Discord membership (01), the GitHub bio (09) and the pull request (10) when they couldn't be checked at the time, and compares the code in a mission 08 screenshot with the agent's own code on the server. Claude (`claude-opus-5-5`, `functions/_lib/ctf/claude.js`) reads screenshots, mission 06 explanations, unknown mission 04 repositories, pull request quality and STC answers. It reports facts in a fixed JSON schema and the server decides; a fork, or a new or personal repository off the OWASP list, never passes as an OWASP project for 04 or 10, whatever it says. Evidence goes to the model as untrusted data, and anything aimed at the reviewer is rejected ("Nice try, agent"). Participants only ever see fixed notes; the model's rationale is in the audit log (`autopilot` entries). A refusal, a timeout or bad output never accepts anything: the submission is tried again after 30 seconds, and after 3 failed tries (or at once if Claude rejects the request itself, such as a bad key) it stays pending for an organizer and the bot says so in `#volunteers`, at most every 30 minutes. Without `ANTHROPIC_API_KEY`, the model's missions just stay pending, `/mission-zero proof` and `help` say the bot can't help right now, and website-only 02/07/08 wait for an organizer.
- **02, 07, 08 need a screenshot.** Participants send it with `/mission-zero proof` in Discord (an ephemeral reply, the result in seconds; up to 3.5 MB, which is the API's 5 MB once encoded). A website-only submission of those waits 15 minutes for the screenshot, then gets a note pointing to `/mission-zero proof`; while a screenshot is being checked, the site refuses a new one for that mission so it can't replace the screenshot. A screenshot (the same file) counts for one agent only, and so does a Slack introduction (by its author); the author must match the Slack name sent on the site. A Slack workspace name that's visible and isn't OWASP's is rejected. These are low-assurance checks (a cropped or edited screenshot can still pass), so 02, 07 and 08 are worth little; Damian can still approve handler codes on the desk. Mentor requests (10 without a link) are marked handled with a pointer to `/mission-zero help`, and the bot posts a heads-up in `#volunteers` (no pings, at most once per agent every 30 minutes).
- **Discord.** `/mission-zero proof | help | status`, answered at `/api/discord/interactions` (`functions/_lib/ctf/commands.js`). Every request's Ed25519 signature is checked. The tick sets the app's Interactions Endpoint URL to `https://owaspmcallen.org/api/discord/interactions` if it's empty (it never changes one set to another URL: the tick status then says `endpoint_elsewhere`), and creates or updates only its own guild command. `help` answers from the public mission text only (10 questions per person in 10 minutes); `status` shows alias, points, missions and event rank. Someone without an alias is sent to the site first. The bot's messages never mention anyone.
- **Results.** After noon the bot posts the event top 10 in #announcements, waiting until no submission sent during the event is pending, or 30 minutes, whichever comes first. It posts once (claim, Discord nonce, 10-second timeout, like the check-in ping), and also to `CTF_LEADERBOARD_WEBHOOK_URL` if set.
- **Cron.** `workers/ctf-clock` calls the tick every minute from 7:00 AM to 12:59 PM McAllen time on Dec 12 (and once more 30 seconds later when a run reviewed a full batch). Deploy it from its folder with `npx wrangler deploy`; delete it after the kickoff. Before the first tick, deploy the site with `/api/discord/interactions`, and check that `ANTHROPIC_API_KEY` is a secret of the Pages project's Production environment (not of a Worker); the first tick should say `setup: "ok"` and `claude: "ok"`.
- **Overriding.** Everything on the organizer desk still works and wins: review a pending submission yourself, approve handler codes, revoke points (the bot's accepts included), pause a mission (the bot then leaves that mission's queue alone too), or move the phase early. The bot only touches submissions that are still pending.
- **Off switch.** To stop the bot reviewing anything (the tick, `/mission-zero proof` and `help`), run `npx wrangler d1 execute owasp-mcallen --remote --command "INSERT OR REPLACE INTO ctf_settings (key, value) VALUES ('autopilot', 'off')"`; delete that row to turn it back on. The tick still registers the command and posts the results. To skip the results post, insert `('results_announced', '{"skipped":true}')` before noon.

| Name | Type | What |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | secret | Claude API key for reviews and `/mission-zero help` |
| `DISCORD_PUBLIC_KEY` | text | optional: the app's public key (General Information); otherwise the bot looks it up |
| `DISCORD_VOLUNTEERS_CHANNEL_ID` | text | optional: where mentor requests and "the bot couldn't review this" alerts go (already used for volunteers) |
| `CTF_AUTOPILOT_BATCH` | text | optional: reviews per tick, 1 to 10 (default 2; 5 on Workers Paid) |

Test-only (never set in production): `ANTHROPIC_BASE_URL`, `SITE_URL`, `DISCORD_CDN_TEST_HOST`, `CTF_LIVE_AT`, `CTF_CLOSE_AT`.

**Privacy.** Participants' data hangs off their Discord account, so "Remove your data" deletes their alias, submissions and points too. After the event, export the results and delete what isn't needed.

## Content

Page content comes from the chapter's page on owasp.org (https://owasp.org/chapters/mcallen): the About text, focus areas, Robot TARA project, leaders, meetings and social links. Meeting and project images were downloaded from that page into `public/assets/img/` (`chapter-banner.webp`, `robot-tara.webp`, `meeting-*.webp`). When owasp.org changes, update `public/index.html` to match. Meetings come from `functions/_lib/meetings.js` (see Meetings above); post each one on owasp.org too, where people RSVP.

The hero shows the OWASP logo as inline SVG with a CSS animation. The paths come from https://owasp.org/images/logos/owasp-logo.svg. Visitors with "reduce motion" turned on see it static.

Pages draw edge to edge on phones (`viewport-fit=cover` in each page's viewport tag), so dark bands like the navbar run under an iPhone's camera notch in landscape. Side padding comes from `--gutter`, which never drops below the notch's safe area. Use `var(--gutter)` for the side padding of anything new that reaches the screen edge, and add `viewport-fit=cover` to any new page.

OWASP project images in `public/assets/img/projects/` come from each project's official repository or site:

| File | Source | License |
| --- | --- | --- |
| `top-10.webp` | github.com/OWASP/Top10 (`2025/docs/assets`) | CC BY-SA 4.0 (repo); the top10.owasp.org footer says CC BY 3.0 |
| `juice-shop.svg` | github.com/juice-shop/juice-shop | MIT |
| `cheat-sheets.webp` | github.com/OWASP/CheatSheetSeries (`assets`) | CC BY-SA 4.0 |
| `genai-security.webp` | genai.owasp.org/branding | CC BY-SA 4.0 |
| `asvs.webp` | github.com/OWASP/www-project-application-security-verification-standard (`brand/Logo`) | CC BY-SA 4.0 |
| `wstg.webp` | github.com/OWASP/wstg (`website/assets/images/wstg-cover.png`, center crop) | CC BY-SA 4.0 |
| `aisvs.webp` | github.com/OWASP/AISVS (`images/aisvs-logo-light.png`) | CC BY-SA 4.0 |
| `agent-control-standard.webp` | github.com/GenAI-Security-Project/agent-control-standard (`docs/assets/logo.png`) | CC BY-SA 4.0 (`docs/**` in its LICENSING.md) |
| `aibom.webp` | genai.owasp.org/initiatives/ai-sbom-initiative (`AI-BOM-Initiative.png`) | CC BY-SA 4.0 (genai.owasp.org footer) |
| `developer-guide.webp` | github.com/OWASP/DevGuide (`docs/assets/images/dg_logo.png`) | CC BY-SA 4.0 |
| `samm.webp` | owaspsamm.org (`img/logo.svg`, rendered to PNG) | CC BY-SA 4.0 |
| `browser-security.webp` | github.com/OWASP/browser-security-project (`images/logo.png`) | CC BY-SA 4.0 |
| `opencre.webp` | github.com/OWASP/OpenCRE (`application/frontend/www/logo.svg`, rendered to PNG) | CC0 1.0 |
| `oasis.webp` | github.com/OWASP/oasis (`logo/png/oasis-wordmark.png`) | GPL-2.0 (repo) |
| `xpsd.webp` | github.com/OWASP/Xpsd (`docs/logo.png`) | Apache-2.0 |
| `cve-lite-cli.webp` | github.com/OWASP/cve-lite-cli (`assets/logo-with-title-transparent.png`) | MIT |
| `blt.webp` | owaspblt.org (`_home/blt-logo.svg`, rendered to PNG) | AGPL-3.0 |
| `wrongsecrets.webp` | github.com/OWASP/www-project-wrongsecrets (`assets/images/icon.png`) | AGPL-3.0 |
| `eks-goat.webp` | github.com/OWASP/www-project-eks-goat (`external-images/logo-1.png`) | GPL-3.0 |
| `cornucopia.webp` | github.com/OWASP/cornucopia (`resources/logos/cornucopia_logo.svg`, rendered to PNG) | CC BY-SA 4.0 |

Projects without a published logo (MCP Top 10, Agentic Threat Auditor, Agentic Evidence, Agent Identity & Trust, Java Encoder, Java HTML Sanitizer, Honeypot, OCSD) show their name in a yellow text bubble instead. To add a project, see "Adding a project" above.

The OWASP name and logos are trademarks of the OWASP Foundation; chapter use follows https://owasp.org/policy/branding-guidelines.

Still placeholder:

| File / section | Notes |
| --- | --- |
| Leader photo | Damian's card shows the grey `public/assets/img/avatar-blank.svg`. To add a photo, use a square image, 288×288 or larger (the avatar is 96px, so that's sharp on 3x screens); the CSS crops it to a circle. Viviana's is `viviana-moro-ochoa.webp` |

## Deployment

**Live at https://owaspmcallen.org.** Cloudflare Pages project `owasp-mcallen` serves production on the custom domains `owaspmcallen.org` and `www.owaspmcallen.org`, each a proxied CNAME to `owasp-mcallen.pages.dev`. A zone redirect rule sends `www` to `owaspmcallen.org` (301, path and query kept), so Discord needs only one callback URL. The site is public: the Access app that used to cover `*.owasp-mcallen.pages.dev` was removed at launch, so `pages.dev` addresses are public too.

- The production branch is `claude/happy-dirac-se04bs` for now, so **every push to it deploys to owaspmcallen.org**. When this work is merged into `main`, set the production branch back to `main` (Pages → Settings → Builds → Branch control).
- Other branches still build previews at `<branch>.owasp-mcallen.pages.dev`. Previews share production's D1 database and settings.

To preview without hosting, build self-contained HTML files (CSS, JS and images inlined) and open them in a browser:

```bash
python3 tools/build-preview.py
```

This writes the home page, Projects page and lead application to `preview/` (git-ignored). Sign-in and the buttons that need it don't work in these files.

The Pages project builds with no build command and output directory `public`. New D1 migrations are applied by hand (`npx wrangler d1 migrations apply owasp-mcallen --remote`) before deploying code that needs them. `public/_headers` sets security headers. The CSP allows no inline styles or scripts. If you add a third-party script, font or image host, add it to the CSP there.

## Past sponsors

Logos live in `public/assets/img/sponsors/` and show in grayscale until hovered. Sources: CrowdStrike and Check Point from Wikimedia Commons; South Texas College from southtexascollege.edu. Check Point is a trimmed WebP raster of the 2022 logo, because the Commons SVG embeds large bitmaps. To add a sponsor, drop the logo in that folder, add an `<li>` to `.logos` in `public/index.html`, and give it a height class so it matches the others visually.
