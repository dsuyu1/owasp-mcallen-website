// /ctf/signal/: mission 05. The flag isn't on screen: it's in an HTML comment
// and in the X-Mission-Zero-Signal response header. Each signed-in member gets
// their own flag, so sharing one doesn't help anyone else.
import { signalFlag } from "../../_lib/ctf/crypto.js";
import { getUser } from "../../_lib/http.js";

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
};

const page = (body, comment) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Signal · Mission Zero · OWASP McAllen</title>
  <link rel="icon" type="image/png" href="/assets/img/owasp-mcallen-logo-dark.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Darker+Grotesque:wght@500;600;700&family=Inter:wght@300;400;500&family=Manrope:wght@200;300;400;500;600&display=swap">
  <link rel="stylesheet" href="/css/styles.css">
</head>
<body class="ctf-signal">
  <!-- ${comment} -->
  <main class="signal">
    <p class="eyebrow">Mission 05 · Hidden in plain sight</p>
    ${body}
    <p><a class="btn btn--ghost" href="/ctf/#mission-signal">Back to Mission Zero</a></p>
  </main>
</body>
</html>
`;

export async function onRequestGet({ request, env }) {
  const user = env.DB ? await getUser(request, env) : null;
  if (!user) {
    return new Response(page(
      `<h1>No signal</h1><p>Sign in on the Mission Zero page first. Every agent gets their own signal.</p>`,
      "Nothing to see yet. Sign in first."
    ), { headers: HEADERS });
  }
  const flag = await signalFlag(env, user.id);
  return new Response(page(
    `<h1>Signal acquired</h1><p>Your flag is on this page, but not where you can see it. Pages carry more than what's on screen.</p><p class="signal__hint">Try your browser's <em>View page source</em>, or the <em>Network</em> tab in its developer tools.</p>`,
    `Agent, your flag: ${flag}`
  ), { headers: { ...HEADERS, "X-Mission-Zero-Signal": flag } });
}
