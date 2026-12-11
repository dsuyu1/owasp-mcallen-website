// Discord sign-in state, shared by every page. Shows "Sign in" or the member's
// avatar in the nav, and exposes window.OWASPAuth for page scripts.
(() => {
  const signInUrl = (project) => {
    const params = new URLSearchParams({ next: location.pathname });
    if (project) params.set("project", project);
    return `/auth/discord/login?${params}`;
  };

  // Resolves to { configured, user, following } or null when the API is unreachable
  // (for example the offline preview file).
  const ready = fetch("/api/me", { credentials: "same-origin", cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);

  async function signOut() {
    await fetch("/auth/logout", { method: "POST", credentials: "same-origin" });
    location.reload();
  }

  const discordIcon =
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18.2 18.2 0 0 0-5.5 0L8.6 3a19.5 19.5 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.8 19.8 0 0 0 6 3l1.3-2.1a12.8 12.8 0 0 1-2-1l.5-.4a14 14 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.7 19.7 0 0 0 6-3c.5-5.2-.8-9.7-3.6-13.7ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z"/></svg>';

  ready.then((me) => {
    const slot = document.querySelector("[data-auth]");
    if (!slot || !me || !me.configured) return;
    slot.hidden = false;
    if (!me.user) {
      const a = document.createElement("a");
      a.className = "authchip authchip--signin";
      a.href = signInUrl();
      a.innerHTML = `${discordIcon}<span>Sign in</span>`;
      slot.replaceChildren(a);
      return;
    }
    const wrap = document.createElement("div");
    wrap.className = "authchip";
    const img = document.createElement("img");
    img.src = me.user.avatar;
    img.alt = "";
    img.width = img.height = 28;
    const name = document.createElement("span");
    name.className = "authchip__name";
    name.textContent = me.user.name;
    const out = document.createElement("button");
    out.type = "button";
    out.className = "authchip__out";
    out.textContent = "Sign out";
    out.addEventListener("click", signOut);
    wrap.append(img, name, out);
    slot.replaceChildren(wrap);
  });

  // Pages without a notice area just drop the sign-in result from the URL.
  if (!document.querySelector("[data-notice]") && /[?&]auth=/.test(location.search)) {
    history.replaceState(null, "", location.pathname + location.hash);
  }

  window.OWASPAuth = { ready, signInUrl, signOut };
})();
