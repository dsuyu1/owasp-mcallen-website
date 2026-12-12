// "Volunteer with us" buttons and "Apply to be a chapter lead" links.
//   <button class="volunteer__btn" data-group="volunteers">…</button>
//   <span data-group-status="volunteers"></span>   (optional: shows the channel link)
//   <a data-lead-cta href="/leads/apply/">…</a>     (says "Application sent" once applied)
(() => {
  const { ready, signInUrl, notify } = window.OWASPAuth;
  const buttons = [...document.querySelectorAll(".volunteer__btn")];
  const leadLinks = [...document.querySelectorAll("[data-lead-cta]")];
  let me = null;

  const LABEL_OFF = "Volunteer with us";
  const LABEL_ON = "✓ You’re a volunteer";

  function render() {
    const g = me?.groups?.volunteers;
    for (const btn of buttons) {
      const on = Boolean(g?.member);
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", String(on));
      btn.textContent = on ? LABEL_ON : LABEL_OFF;
      btn.title = on ? "Click to leave the volunteers" : "";
    }
    for (const status of document.querySelectorAll('[data-group-status="volunteers"]')) {
      if (g?.member && g.channelUrl) {
        const a = document.createElement("a");
        a.href = g.channelUrl;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = "Open #volunteers on Discord ↗";
        status.replaceChildren(a);
      } else {
        status.textContent = g && !g.available && me?.configured ? "Volunteer sign-up opens soon." : "";
      }
    }
    if (me?.application) {
      for (const a of leadLinks) a.textContent = "✓ Lead application sent";
    }
  }

  async function toggle(btn) {
    me = await ready; // a click can come before the page has finished loading
    const g = me?.groups?.volunteers;
    if (!me) return notify("Volunteer sign-up isn’t available in this preview.", "warn");
    if (!me.configured || !g?.available) return notify("Volunteer sign-up opens soon. Until then, say hi to a chapter lead on Discord!", "warn");
    if (!me.user) { location.href = signInUrl("group:volunteers"); return; }
    if (g.member && !confirm("Leave the volunteers? You’ll lose access to #volunteers on Discord.")) return;

    btn.disabled = true;
    try {
      const res = await fetch("/api/groups/volunteers", { method: g.member ? "DELETE" : "PUT", credentials: "same-origin" });
      if (res.status === 401 || res.status === 409) { location.href = signInUrl("group:volunteers"); return; }
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return notify(body.message || "Something went wrong. Try again.", "warn");
      g.member = body.member;
      render();
      if (g.member) notify("Welcome, volunteer! You now have access to #volunteers on Discord.", "ok",
        g.channelUrl ? { href: g.channelUrl, label: "Open #volunteers ↗" } : undefined);
      else notify("You’ve left the volunteers. Thanks for your help!", "ok");
    } catch {
      notify("Couldn’t reach the site. Check your connection and try again.", "warn");
    } finally {
      btn.disabled = false;
    }
  }

  buttons.forEach((btn) => btn.addEventListener("click", () => toggle(btn)));
  ready.then((m) => { me = m; render(); });
})();
