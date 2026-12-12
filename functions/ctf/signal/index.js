// /ctf/signal/: mission 05. The flag isn't on screen: it's in an HTML comment
// and in the X-Mission-Zero-Signal response header. Each signed-in member gets
// their own flag, so sharing one doesn't help anyone else.
// /ctf/signal/?view=source sends the same page as plain text, for phones with
// no View source (every iPhone browser): the student still reads the page's
// source to find the flag.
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
  // Cloudflare Web Analytics adds its beacon to HTML pages, as in public/_headers.
  "Content-Security-Policy": "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://cloudflareinsights.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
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
    ${body}
    <p><a class="btn btn--ghost" href="/ctf/#mission-signal">Back to Mission Zero</a></p>
  </main>
</body>
</html>
`;

export async function onRequestGet({ request, env }) {
  // Same page, same cookie rules; only the type changes, so the browser shows the source.
  const asSource = new URL(request.url).searchParams.get("view") === "source";
  const respond = (html, extra = {}) => new Response(html, {
    headers: { ...HEADERS, ...(asSource ? { "Content-Type": "text/plain; charset=utf-8" } : {}), ...extra },
  });
  const user = env.DB ? await getUser(request, env) : null;
  if (!user) {
    return respond(page(
      `<h1>No signal</h1><p>Sign in on the Mission Zero page first. Every agent gets their own signal.</p>`,
      "Nothing to see yet. Sign in first."
    ));
  }
  const flag = await signalFlag(env, user.id);
  return respond(page(
    `<h1>Signal acquired</h1><p>Your flag is on this page, but not where you can see it. Pages carry more than what's on screen.</p>
    <p class="signal__hint">On a laptop, use <em>View page source</em> or the <em>Network</em> tab in the developer tools. On Android Chrome, type <code>view-source:</code> before the address. On an iPhone, use the link below.</p>
    <p class="signal__hint">No View source on your phone? <a href="/ctf/signal/?view=source">Open this page's source</a></p>`,
    `Agent, your flag: ${flag}`
  ), { "X-Mission-Zero-Signal": flag });
}
