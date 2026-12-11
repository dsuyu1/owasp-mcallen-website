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

## Placeholders to replace

Every placeholder file starts with `placeholder-`. Keep the file name when you swap one, or update the `src` in `index.html`.

| File | Where it appears | Suggested size |
| --- | --- | --- |
| `assets/img/placeholder-hero-1.webp` | Hero collage, left card (cut-out portrait, transparent PNG works best) | ~600px wide |
| `assets/img/placeholder-hero-2.webp` | Hero collage, bottom card (head pops out above the card) | ~600px wide |
| `assets/img/placeholder-hero-3.webp` | Hero collage, top card | ~600px wide |
| `assets/img/placeholder-video.webp` | "Welcome" video thumbnail (link it to a real video in `index.html`) | 1800×1200 |
| `assets/img/placeholder-member-1…4.webp` | "Meet the leaders" cards (also change names, roles and cities) | portrait or landscape |
| `assets/img/placeholder-trip.webp` | Workshop cards | 1100×733 |
| `assets/img/placeholder-event-1.webp`, `placeholder-event-2.webp` | Event cards | ~650px tall |

Text that also needs real content:

- Leader names, roles and cities (`.members__row`)
- Workshop titles, dates and prices (`.trips__grid`)
- Event names, venues and dates (`.events__grid`)
- Second event card (the first card is the real Dec 12, 2026 kickoff, 8 AM – 12 PM CST)
- Newsletter form: `js/main.js` only shows a thank-you message. Point the form `action` at your mailing-list provider (Mailchimp, Buttondown, Google Form, etc.).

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
