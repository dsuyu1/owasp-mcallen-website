// Calls the Mission Zero autopilot every minute on kickoff day (cron in
// wrangler.jsonc, UTC): POST https://owaspmcallen.org/api/ctf/tick reviews
// pending submissions, keeps /mission-zero registered and posts the final
// standings after noon. The website decides what to do, so extra or missed
// calls are harmless. No secrets needed.
//
// When a run reviewed a full batch ("more": true), it calls once more about
// 30 seconds later (the site allows a run every 20 seconds), so a backlog
// clears twice as fast without more work in any one run.
const TARGET = "https://owaspmcallen.org/api/ctf/tick";
const AGAIN_AFTER = 30000;

async function callTick() {
  const res = await fetch(TARGET, { method: "POST", headers: { "User-Agent": "owaspmcallen-ctf-clock" }, signal: AbortSignal.timeout(90000) });
  const text = await res.text();
  console.log("tick", res.status, text.slice(0, 300));
  try { return JSON.parse(text); } catch { return null; }
}

export default {
  async scheduled(controller, env, ctx) {
    const started = Date.now();
    try {
      const first = await callTick();
      if (first?.status === "ran" && first.more === true) {
        // At least 21 s after that run ended, and before the next minute's call.
        const wait = Math.max(21000, AGAIN_AFTER - (Date.now() - started));
        if (Date.now() - started + wait < 55000) {
          await new Promise((r) => setTimeout(r, wait));
          await callTick();
        }
      }
    } catch (e) {
      console.error("tick failed", e.message);
    }
  },
};
