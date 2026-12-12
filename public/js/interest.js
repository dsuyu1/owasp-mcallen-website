// "I'm interested!" buttons and the avatars of interested members, on any page
// with .interest__btn buttons. Markup per project:
//   <button class="interest__btn" data-project="<slug>" data-name="<name>">…</button>
//   <div class="interest__who" data-who="<slug>"></div>
(() => {
  const buttons = [...document.querySelectorAll(".interest__btn")];
  if (!buttons.length) return;
  const { ready, signInUrl, notify, avatar } = window.OWASPAuth;
  const SHOW = 5; // avatars drawn per project
  const data = {}; // slug -> { count, people: [{ name, avatar, self? }] }
  let me = null;

  const nameOf = (slug) => buttons.find((b) => b.dataset.project === slug)?.dataset.name || "this project";

  function renderWho(slug) {
    const d = data[slug];
    if (!d) return;
    for (const box of document.querySelectorAll(`[data-who="${CSS.escape(slug)}"]`)) {
      const parts = [];
      if (d.people.length) {
        const stack = document.createElement("span");
        stack.className = "avatars";
        for (const p of d.people.slice(0, SHOW)) {
          const img = avatar(p.avatar, p.name, 32);
          img.title = p.name;
          stack.append(img);
        }
        if (d.count > SHOW) {
          const more = document.createElement("span");
          more.className = "avatars__more";
          more.textContent = `+${d.count - SHOW}`;
          more.setAttribute("aria-hidden", "true");
          stack.append(more);
        }
        parts.push(stack);
      }
      const text = document.createElement("span");
      text.className = "interest__count";
      text.textContent = d.count === 0 ? "Be the first to show interest."
        : d.count === 1 ? "1 user is interested in this project."
        : `${d.count} users are interested in this project.`;
      parts.push(text);
      box.replaceChildren(...parts);
    }
  }

  function renderButton(btn) {
    const on = Boolean(me?.following?.includes(btn.dataset.project));
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "✓ Interested" : "I’m interested!";
    btn.title = on ? "Click to stop following this project" : "";
  }

  // Updates the local copy after a change so the page reflects it at once.
  function applyLocal(slug, following) {
    const d = (data[slug] ||= { count: 0, people: [] });
    d.count = Math.max(0, d.count + (following ? 1 : -1));
    if (me?.user) {
      d.people = d.people.filter((p) => !p.self);
      if (following) d.people.unshift({ name: me.user.name, avatar: me.user.avatar, self: true });
    }
    renderWho(slug);
  }

  async function toggle(btn) {
    const slug = btn.dataset.project;
    me = await ready; // a click can come before the page has finished loading
    if (!me) return notify("Project sign-up isn’t available in this preview.", "warn");
    if (!me.configured) return notify("Discord sign-in isn’t set up yet. Check back soon!", "warn");
    if (!me.user) { location.href = signInUrl(`project:${slug}`); return; }

    const following = me.following.includes(slug);
    btn.disabled = true;
    try {
      const res = await fetch(`/api/interests/${encodeURIComponent(slug)}`, {
        method: following ? "DELETE" : "PUT",
        credentials: "same-origin",
      });
      if (res.status === 401 || res.status === 409) { location.href = signInUrl(`project:${slug}`); return; }
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return notify(body.message || "Something went wrong. Try again.", "warn");
      me.following = following ? me.following.filter((p) => p !== slug) : [...me.following, slug];
      for (const b of buttons) if (b.dataset.project === slug) renderButton(b);
      applyLocal(slug, !following);
      notify(following
        ? `You won’t be pinged about ${nameOf(slug)} anymore.`
        : `You’re in! You’ll be pinged on Discord when ${nameOf(slug)} has news.`, "ok");
    } catch {
      notify("Couldn’t reach the site. Check your connection and try again.", "warn");
    } finally {
      btn.disabled = false;
    }
  }

  buttons.forEach((btn) => btn.addEventListener("click", () => toggle(btn)));

  ready.then((m) => { me = m; buttons.forEach(renderButton); });

  fetch("/api/projects", { credentials: "same-origin", cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((res) => {
      if (!res) return;
      Object.assign(data, res.projects);
      Object.keys(data).forEach(renderWho);
    })
    .catch(() => {});
})();
