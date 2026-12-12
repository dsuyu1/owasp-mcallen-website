// Asks the website to post the "check-in is open" ping in #announcements at
// 8 AM on kickoff day (cron in wrangler.jsonc, UTC). The website decides whether
// to post: only once, only between 8 AM and noon, so the retries at 8:03 and
// 8:10 do nothing once the first one worked. No secrets needed.
const TARGETS = ["https://owaspmcallen.org/api/checkin/announce", "https://owasp-mcallen.pages.dev/api/checkin/announce"];

export default {
  async scheduled(controller, env, ctx) {
    for (const url of TARGETS) {
      try {
        const res = await fetch(url, { method: "POST", headers: { "User-Agent": "owaspmcallen-checkin-ping" } });
        const body = await res.text();
        console.log("announce", url, res.status, body.slice(0, 200));
        if (res.status < 500) return; // posted, already posted, or not time yet
      } catch (e) {
        console.error("announce failed", url, e.message);
      }
    }
  },
};
