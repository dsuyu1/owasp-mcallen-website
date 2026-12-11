// "I'm interested!" buttons on the Projects page.
(() => {
  const notice = document.querySelector("[data-notice]");
  const buttons = [...document.querySelectorAll(".interest__btn")];
  const counts = {};
  let me = null;

  const projectName = (slug) => document.getElementById(slug)?.querySelector("h3")?.textContent.trim() || "this project";

  function say(text, tone = "info") {
    notice.textContent = text;
    notice.dataset.tone = tone;
    notice.hidden = false;
  }

  function renderCount(slug) {
    const el = document.querySelector(`[data-count="${slug}"]`);
    const n = counts[slug];
    if (!el || n === undefined) return;
    el.textContent = n === 0 ? "Be the first to join" : `${n} interested`;
  }

  function renderButton(btn) {
    const on = Boolean(me?.following?.includes(btn.dataset.project));
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "✓ Interested" : "I’m interested!";
    btn.title = on ? "Click to stop following this project" : "";
  }

  async function toggle(btn) {
    const slug = btn.dataset.project;
    if (!me) return say("Project sign-up isn’t available in this preview.", "warn");
    if (!me.configured) return say("Discord sign-in isn’t set up yet. Check back soon!", "warn");
    if (!me.user) { location.href = OWASPAuth.signInUrl(slug); return; }

    const following = me.following.includes(slug);
    btn.disabled = true;
    try {
      const res = await fetch(`/api/interests/${encodeURIComponent(slug)}`, {
        method: following ? "DELETE" : "PUT",
        credentials: "same-origin",
      });
      if (res.status === 401 || res.status === 409) { location.href = OWASPAuth.signInUrl(slug); return; }
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return say(body.message || "Something went wrong. Try again.", "warn");
      me.following = following ? me.following.filter((p) => p !== slug) : [...me.following, slug];
      if (counts[slug] !== undefined) counts[slug] = Math.max(0, counts[slug] + (following ? -1 : 1));
      renderButton(btn);
      renderCount(slug);
      say(following
        ? `You won’t be pinged about ${projectName(slug)} anymore.`
        : `You’re in! You now have the ${projectName(slug)} role on Discord and will be pinged when it has news.`,
        "ok");
    } finally {
      btn.disabled = false;
    }
  }

  // Messages after returning from Discord sign-in.
  const params = new URLSearchParams(location.search);
  const auth = params.get("auth");
  const followed = params.get("followed");
  const messages = {
    ok: followed
      ? `You’re in! You now have the ${projectName(followed)} role on Discord and will be pinged when it has news.`
      : "Signed in with Discord.",
    cancelled: "Discord sign-in was cancelled.",
    expired: "That sign-in link expired. Please try again.",
    failed: "We couldn’t finish signing you in with Discord. Please try again.",
    unavailable: "Discord sign-in isn’t set up yet. Check back soon!",
  };
  if (auth && messages[auth]) {
    say(messages[auth], auth === "ok" ? "ok" : "warn");
    history.replaceState(null, "", location.pathname + (followed ? `#${followed}` : location.hash));
    if (followed) document.getElementById(followed)?.scrollIntoView({ block: "center" });
  }

  buttons.forEach((btn) => btn.addEventListener("click", () => toggle(btn)));

  OWASPAuth.ready.then((data) => {
    me = data;
    buttons.forEach(renderButton);
    const del = document.querySelector("[data-delete-wrap]");
    if (me?.user && del) del.hidden = false;
  });

  fetch("/api/projects", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data) return;
      Object.assign(counts, data.counts);
      Object.keys(counts).forEach(renderCount);
    })
    .catch(() => {});

  document.querySelector("[data-delete-account]")?.addEventListener("click", async () => {
    if (!confirm("Remove your project roles on Discord and delete everything this site stores about you?")) return;
    const res = await fetch("/api/me", { method: "DELETE", credentials: "same-origin" });
    if (res.ok) location.replace(location.pathname + "?auth=removed");
    else say("We couldn’t remove your data. Please try again.", "warn");
  });
  if (auth === "removed") {
    say("Your data was removed and your project roles were taken away on Discord.", "ok");
    history.replaceState(null, "", location.pathname);
  }
})();
