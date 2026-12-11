# OWASP McAllen Website

Static landing page for the OWASP McAllen chapter. Plain HTML, CSS and a small JS file: no build step.

## Run locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Structure

```
index.html          page markup
css/styles.css      all styles (desktop layout matches the 1440px Figma frame, plus tablet/mobile breakpoints)
js/main.js          mobile menu + placeholder newsletter handler
assets/img/         logo and photos
assets/icons/       UI icons (from the Figma file)
assets/vectors/     hand-drawn underlines and dashed curves (from the Figma file)
```

## Content

Page content comes from the chapter's page on owasp.org (https://owasp.org/chapters/mcallen): the About text, focus areas, Robot TARA project, leaders, meetings and social links. Meeting and project images were downloaded from that page into `assets/img/` (`chapter-banner.webp`, `robot-tara.webp`, `meeting-*.webp`). When owasp.org changes, for example a new meeting, update `index.html` to match.

Still placeholder:

| File / section | Notes |
| --- | --- |
| `assets/img/placeholder-hero-1…3.webp` | Hero collage stock portraits (transparent cut-outs work best, ~600px wide) |
| Leader photos | `assets/img/placeholder-pfp-1.webp` (Damian), `placeholder-pfp-2.webp` (Viviana). Replace with square photos (240×240 or larger); the CSS crops them to circles |
| "Our Projects" cards 2 and 3 | "Coming Soon" until the chapter starts another project |

## Deployment

**Private preview only.** Cloudflare Pages project `owasp-mcallen` builds every pushed branch as a *preview*. The production branch is set to `main`, which doesn't exist yet, and production deploys are off. Every `*.owasp-mcallen.pages.dev` address is behind the Cloudflare Access app "OWASP McAllen site preview" (one-time PIN by email; only allowlisted emails get in). `owaspmcallen.org` has no DNS records and serves nothing.

- Preview for this branch: https://claude-happy-dirac-se04bs.owasp-mcallen.pages.dev
- To let co-leaders view it, add their emails to the Access app's "Site owner" policy (Zero Trust → Access → Applications).

To preview without hosting, build a single self-contained HTML file (CSS, JS and images inlined) and open it in a browser:

```bash
python3 tools/build-preview.py
```

This writes `preview/owasp-mcallen-preview.html` (git-ignored).

When the site is ready to launch: create a Cloudflare Pages project from this repo (no build command, output directory = repo root), add `owaspmcallen.org` and `www` as custom domains, and add proxied CNAMEs to `<project>.pages.dev`. `_headers` sets security headers (CSP, HSTS, X-Frame-Options, etc.). If you add a third-party script, font or image host, add it to the CSP there.

## Past sponsors

Logos live in `assets/img/sponsors/` and show in grayscale until hovered. Sources: CrowdStrike, Check Point and Fortinet from Wikimedia Commons; South Texas College from southtexascollege.edu. Check Point is a trimmed WebP raster of the 2022 logo, because the Commons SVG embeds large bitmaps. To add a sponsor, drop the logo in that folder, add an `<li>` to `.logos` in `index.html`, and give it a height class so it matches the others visually.
