# OWASP McAllen Website

Website for the OWASP McAllen chapter, on Cloudflare Pages. The pages are plain HTML, CSS and JS with no build step. Discord sign-in for the Projects page runs on Pages Functions with a D1 database.

## Run locally

Pages only (sign-in shows as unavailable):

```bash
python3 -m http.server 8000 --directory public
```

With sign-in, see [Local development with sign-in](#local-development-with-sign-in).

## Structure

```
public/                    everything served to visitors (Pages build output)
  index.html               home page
  projects/index.html      Projects page with "I'm interested!" buttons
  css/styles.css           all styles (desktop layout matches the 1440px Figma frame, plus tablet/mobile breakpoints)
  js/main.js               mobile menu
  js/auth.js               Discord sign-in state and the nav "Sign in" chip (every page)
  js/projects.js           "I'm interested!" buttons (Projects page)
  assets/                  images, icons and the Figma underline/curve vectors
  _headers                 security headers (CSP, HSTS, ...)
  _routes.json             only /api/* and /auth/* run Functions; everything else is static
functions/                 Pages Functions (server code, not served as files)
  _lib/projects.js         the list of followable projects
  _lib/discord.js          Discord OAuth and bot API calls
  _lib/http.js             sessions, cookies, request checks
  auth/discord/login.js    GET  /auth/discord/login
  auth/discord/callback.js GET  /auth/discord/callback
  auth/logout.js           POST /auth/logout
  api/me.js                GET/DELETE /api/me
  api/projects.js          GET  /api/projects (follower counts)
  api/interests/[project].js PUT/DELETE /api/interests/<slug>
migrations/0001_init.sql   D1 schema
tools/build-preview.py     builds offline preview files
```

## Projects and Discord sign-in

The Projects page lists chapter projects and OWASP projects. Each has an **I'm interested!** button:

1. A signed-out visitor who clicks it goes to Discord to approve the `identify` and `guilds.join` scopes.
2. The callback adds them to the OWASP McAllen Discord server (if they aren't in it) and gives them the project's role, named `Project: <name>`. The bot creates each role the first time someone follows that project.
3. To ping followers, a leader @mentions the role in Discord, for example `@Project: Robot TARA`. Roles are mentionable.

Clicking the button again unfollows and removes the role. "Remove your data" at the bottom of the page removes all their project roles and deletes their row. They stay in the Discord server.

What is stored in D1: Discord user ID, username, display name, avatar hash, followed projects and session hashes. Discord access tokens are used only during sign-in and never stored. Sessions are random tokens in an `HttpOnly; Secure; SameSite=Lax` `__Host-` cookie, stored only as SHA-256, and expire after 30 days. State-changing requests must carry a same-origin `Origin` header, and the OAuth `state` is checked against a short-lived cookie.

### One-time Discord setup

1. Create an application at https://discord.com/developers/applications (name it "OWASP McAllen").
2. **OAuth2 → Redirects**: add `https://claude-happy-dirac-se04bs.owasp-mcallen.pages.dev/auth/discord/callback`. At launch, also add `https://owaspmcallen.org/auth/discord/callback`. The redirect is built from whatever host the visitor is on, so every host needs its own entry.
3. **Bot**: create the bot (keep "Public bot" off; no privileged intents are needed).
4. Invite the bot to the server with the **Manage Roles** and **Create Invite** permissions (Create Invite is needed to add members via `guilds.join`):
   `https://discord.com/oauth2/authorize?client_id=<CLIENT_ID>&scope=bot&permissions=268435457`
5. In Discord **Server Settings → Roles**, keep the bot's role above the `Project: …` roles. New roles are created at the bottom, so this holds unless someone moves them.
6. In Cloudflare **Workers & Pages → owasp-mcallen → Settings → Variables and Secrets**, add these for both Preview and Production, then redeploy:

| Name | Type | Value |
| --- | --- | --- |
| `DISCORD_CLIENT_ID` | Text | Application ID (General Information) |
| `DISCORD_CLIENT_SECRET` | Secret | OAuth2 → Client Secret |
| `DISCORD_BOT_TOKEN` | Secret | Bot → Token |
| `DISCORD_GUILD_ID` | Text | already set: `1564352185515511878` (OWASP McAllen server) |

Until all four are set, buttons say sign-in isn't set up yet and nothing is stored.

Already configured in Cloudflare: D1 database `owasp-mcallen` (`29de6568-2ddf-4ed4-967f-d731d0a7e7cc`) bound as `DB`, with the schema applied.

### Adding a project

1. Add it to `PROJECTS` in `functions/_lib/projects.js` with a new slug.
2. Add a card in `public/projects/index.html` with `id="<slug>"`, a `data-project="<slug>"` button and a `data-count="<slug>"` span (copy an existing card).

Renaming a project doesn't rename its existing Discord role; rename that in Discord. The OWASP project list (Top 10, Juice Shop, Cheat Sheet Series, GenAI Security Project, ASVS, WSTG) is a starting set; edit it to match what the chapter actually works on.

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

Put the four `DISCORD_*` values in `.dev.vars` (git-ignored), then:

```bash
npx wrangler d1 migrations apply owasp-mcallen --local
```

```bash
npx wrangler pages dev
```

## Content

Page content comes from the chapter's page on owasp.org (https://owasp.org/chapters/mcallen): the About text, focus areas, Robot TARA project, leaders, meetings and social links. Meeting and project images were downloaded from that page into `public/assets/img/` (`chapter-banner.webp`, `robot-tara.webp`, `meeting-*.webp`). When owasp.org changes, for example a new meeting, update `public/index.html` to match.

Still placeholder:

| File / section | Notes |
| --- | --- |
| `public/assets/img/placeholder-hero-1…3.webp` | Hero collage stock portraits (transparent cut-outs work best, ~600px wide) |
| Leader photos | `public/assets/img/placeholder-pfp-1.webp` (Damian), `placeholder-pfp-2.webp` (Viviana). Replace with square photos (240×240 or larger); the CSS crops them to circles |
| Home "Our Projects" cards 2 and 3 | "Coming Soon" until the chapter starts another project |

## Deployment

**Private preview only.** Cloudflare Pages project `owasp-mcallen` builds every pushed branch as a *preview*. The production branch is set to `main`, which doesn't exist yet, and production deploys are off. Every `*.owasp-mcallen.pages.dev` address is behind the Cloudflare Access app "OWASP McAllen site preview" (one-time PIN by email; only allowlisted emails get in). `owaspmcallen.org` has no DNS records and serves nothing.

- Preview for this branch: https://claude-happy-dirac-se04bs.owasp-mcallen.pages.dev
- To let co-leaders view it, add their emails to the Access app's "Site owner" policy (Zero Trust → Access → Applications).

To preview without hosting, build a single self-contained HTML file (CSS, JS and images inlined) and open it in a browser:

```bash
python3 tools/build-preview.py
```

This writes `preview/owasp-mcallen-preview.html` and `preview/owasp-mcallen-projects-preview.html` (git-ignored). Sign-in doesn't work in these files.

The Pages project builds with no build command and output directory `public`. When the site is ready to launch: set the production branch, add `owaspmcallen.org` and `www` as custom domains (with proxied CNAMEs to `owasp-mcallen.pages.dev`), add the production redirect URL in Discord, and decide whether the Access app should keep covering `pages.dev`. `public/_headers` sets security headers. If you add a third-party script, font or image host, add it to the CSP there.

## Past sponsors

Logos live in `public/assets/img/sponsors/` and show in grayscale until hovered. Sources: CrowdStrike, Check Point and Fortinet from Wikimedia Commons; South Texas College from southtexascollege.edu. Check Point is a trimmed WebP raster of the 2022 logo, because the Commons SVG embeds large bitmaps. To add a sponsor, drop the logo in that folder, add an `<li>` to `.logos` in `public/index.html`, and give it a height class so it matches the others visually.
