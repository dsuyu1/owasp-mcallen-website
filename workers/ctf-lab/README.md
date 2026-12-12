# Pixel Vault: the Mission Zero lab

Pixel Vault is mission 06 of Mission Zero ("Access denied?"). It's a small photo-sharing site with made-up users and photos, and one bug on purpose: `GET /api/photos/<id>` returns any photo without checking who owns it. That's broken access control, A01 in the OWASP Top 10:2025. A participant who opens the curator's private photo 1004 finds their flag in its caption.

The Worker stores nothing and calls nothing. It runs on its own `workers.dev` address, so it's a different site from owaspmcallen.org and can't reach the real site's cookies. Participants should only ever test this lab.

## How it knows who's playing

The portal never tells the lab who someone is. `/api/ctf/lab` on the site sends a signed-in participant to `/start?t=<token>`. The token is a pseudonymous subject, an expiry time and an HMAC, all made with `LAB_SECRET`. The lab checks the token, sets a `lab` cookie for up to 12 hours and drops the token from the address. Each subject gets its own flag:

```
subject = hmacHex(LAB_SECRET, "subject:" + discordUserId).slice(0, 16)   (worked out by the site)
token   = subject + "." + exp + "." + hmacHex(LAB_SECRET, subject + "." + exp)
flag    = "MZ{gallery-" + hmacHex(LAB_SECRET, "flag:" + subject).slice(0, 12) + "}"
```

Without a token (`/practice`), the lab runs in practice mode and shows `MZ{practice-run-not-scored}`, which the site refuses.

## Deploy

```bash
cd workers/ctf-lab
npx wrangler deploy
openssl rand -hex 32          # a new secret
npx wrangler secret put LAB_SECRET
```

Then give the Pages project the same `LAB_SECRET` (a secret) and `LAB_URL`, the lab's `https://owaspmcallen-ctf-lab.<subdomain>.workers.dev` address. Set both for Preview and Production. Without them, the lab link on the site says the lab isn't open yet.

`PORTAL_URL` in `wrangler.jsonc` is where the lab's links point back to.

## Test

```bash
node test.mjs
```

It runs the Worker in-process: tokens, expiry, the practice flag, the owner checks that should hold and the one that shouldn't.
