// Discord sign-in state, shared by every page. Shows "Sign in" or the member's
// avatar in the nav, reports how a sign-in went, and exposes window.OWASPAuth
// for the other page scripts.
(() => {
  // intent: "project:<slug>" or "group:volunteers" (runs once signed in).
  const signInUrl = (intent, next = location.pathname) => {
    const params = new URLSearchParams({ next });
    if (intent) params.set("intent", intent);
    return `/auth/discord/login?${params}`;
  };

  // Resolves to the /api/me payload, or null when the API is unreachable
  // (for example the offline preview file).
  const ready = fetch("/api/me", { credentials: "same-origin", cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);

  // Drafts the pages keep in sessionStorage (the lead application, say) belong to
  // whoever is signed in, so they go when that person signs out or leaves.
  function forgetDrafts() {
    try {
      for (const key of Object.keys(sessionStorage)) if (key.startsWith("owasp-mcallen-")) sessionStorage.removeItem(key);
    } catch { /* storage blocked */ }
  }

  async function signOut() {
    forgetDrafts();
    await fetch("/auth/logout", { method: "POST", credentials: "same-origin" });
    location.reload();
  }

  // ---- Messages ----------------------------------------------------------------
  // Results of something the visitor just did go in a toast at the bottom of the
  // screen, so the page doesn't move. Results shown when a page loads (a sign-in
  // round trip, a plain form post) go in the page's [data-notice] box if it has
  // one. Both are live regions that exist before any text is put in them, so
  // screen readers announce each message.
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  document.body.append(toast);

  let toastTimer;
  let returnFocus = null;
  const TOAST_MS = 10000;
  function clearToast() {
    clearTimeout(toastTimer);
    const hadFocus = toast.contains(document.activeElement);
    toast.replaceChildren();
    delete toast.dataset.tone;
    if (hadFocus) (returnFocus?.isConnected ? returnFocus : document.querySelector("main") || document.body).focus?.();
  }
  // A toast with a link stays until it is dismissed; others go after a while,
  // but not while the pointer or keyboard focus is on them.
  const startTimer = () => {
    clearTimeout(toastTimer);
    if (toast.childElementCount && !toast.querySelector("a")) toastTimer = setTimeout(clearToast, TOAST_MS);
  };
  toast.addEventListener("mouseenter", () => clearTimeout(toastTimer));
  toast.addEventListener("focusin", () => clearTimeout(toastTimer));
  toast.addEventListener("mouseleave", startTimer);
  toast.addEventListener("focusout", (e) => { if (!toast.contains(e.relatedTarget)) startTimer(); });

  function messageParts(text, link) {
    const msg = document.createElement("span");
    msg.textContent = text;
    const parts = [msg];
    if (link) {
      const a = document.createElement("a");
      a.href = link.href;
      a.textContent = link.label;
      a.target = "_blank";
      a.rel = "noopener";
      parts.push(" ", a);
    }
    return parts;
  }

  // notify(text, tone, link?, { page: true }?)
  function notify(text, tone = "info", link, { page = false } = {}) {
    const box = page && document.querySelector("[data-notice]");
    if (box) {
      box.replaceChildren(...messageParts(text, link));
      box.dataset.tone = tone;
      return;
    }
    if (document.activeElement && document.activeElement !== document.body && !toast.contains(document.activeElement)) {
      returnFocus = document.activeElement;
    }
    const close = document.createElement("button");
    close.type = "button";
    close.className = "toast__close";
    close.setAttribute("aria-label", "Dismiss");
    close.textContent = "×";
    close.addEventListener("click", clearToast);
    toast.replaceChildren(...messageParts(text, link), close);
    toast.dataset.tone = tone;
    startTimer();
  }
  // Text written while a page is still loading is often not announced, so
  // page-load messages wait a moment.
  const notifyLater = (...args) => setTimeout(() => notify(...args), 400);

  const projectName = (slug) =>
    document.querySelector(`[data-project="${CSS.escape(slug)}"]`)?.dataset.name || "this project";

  // ---- Result of a sign-in round trip (?auth=...) ------------------------------
  const params = new URLSearchParams(location.search);
  const auth = params.get("auth");
  if (auth) {
    const followed = params.get("followed");
    const joined = params.get("joined");
    let message;
    let tone = "warn";
    let link;
    if (auth === "ok") {
      tone = "ok";
      if (followed) message = `You’re in! You’ll be pinged on Discord when ${projectName(followed)} has news.`;
      else if (joined === "volunteers") message = "Welcome, volunteer! You now have access to #volunteers on Discord.";
      else if (params.get("unavailable") === "volunteers") { message = "You’re signed in. Volunteer sign-up isn’t set up yet, so check back soon."; tone = "warn"; }
      else if (params.get("intent_failed")) { message = "You’re signed in, but Discord didn’t accept the change. Please press the button again."; tone = "warn"; }
      else if (params.get("guild") === "banned") { message = "You’re signed in, but Discord won’t let this account join the OWASP McAllen server, so we couldn’t make that change."; tone = "warn"; }
      else if (params.get("guild") === "limit") { message = "You’re signed in, but you’re already in 100 Discord servers, the most Discord allows. Leave one and try again."; tone = "warn"; }
      else if (params.get("guild") === "failed") { message = "You’re signed in, but we couldn’t add you to the Discord server. Please try again."; tone = "warn"; }
      else message = "Signed in with Discord.";
    } else {
      message = {
        cancelled: "Discord sign-in was cancelled.",
        expired: "That sign-in link expired. Please try again.",
        failed: "We couldn’t finish signing you in with Discord. Please try again.",
        guild_limit: "You’re already in 100 Discord servers, the most Discord allows. Leave one and try again.",
        unavailable: "Discord sign-in isn’t set up yet. Check back soon!",
        removed: "Your data was removed and your roles were taken away on Discord.",
      }[auth];
    }
    if (joined === "volunteers") {
      ready.then((me) => {
        const url = me?.groups?.volunteers?.channelUrl;
        if (url) notifyLater(message, tone, { href: url, label: "Open #volunteers ↗" }, { page: true });
      });
    }
    if (message) notifyLater(message, tone, link, { page: true });

    for (const k of ["auth", "followed", "joined", "unavailable", "intent_failed", "guild"]) params.delete(k);
    const query = params.toString();
    history.replaceState(null, "", location.pathname + (query ? `?${query}` : "") + (followed ? `#${followed}` : location.hash));
    if (followed) document.getElementById(followed)?.scrollIntoView({ block: "center" });
  }

  // ---- Nav chip ---------------------------------------------------------------
  const discordIcon =
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18.2 18.2 0 0 0-5.5 0L8.6 3a19.5 19.5 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.8 19.8 0 0 0 6 3l1.3-2.1a12.8 12.8 0 0 1-2-1l.5-.4a14 14 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.7 19.7 0 0 0 6-3c.5-5.2-.8-9.7-3.6-13.7ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z"/></svg>';

  // Discord avatar links go stale when someone changes their picture, so any
  // avatar that fails to load falls back to a local placeholder.
  const FALLBACK = "/assets/img/avatar-default.svg";
  function avatar(src, alt, size) {
    const img = document.createElement("img");
    img.addEventListener("error", () => { if (!img.src.endsWith(FALLBACK)) img.src = FALLBACK; });
    img.src = src || FALLBACK;
    img.alt = alt;
    img.width = img.height = size;
    return img;
  }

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
    const img = avatar(me.user.avatar, "", 28);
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

  // ---- "Remove your data" ------------------------------------------------------
  ready.then((me) => {
    if (!me?.user) return;
    for (const wrap of document.querySelectorAll("[data-delete-wrap]")) wrap.hidden = false;
  });
  for (const btn of document.querySelectorAll("[data-delete-account]")) {
    btn.addEventListener("click", async () => {
      if (!confirm("Remove your project and group roles on Discord and delete everything this site stores about you?")) return;
      btn.disabled = true;
      try {
        const res = await fetch("/api/me", { method: "DELETE", credentials: "same-origin" });
        if (res.ok) { forgetDrafts(); location.replace(`${location.pathname}?auth=removed`); return; }
        const body = await res.json().catch(() => ({}));
        notify(body.message || "We couldn’t remove your data. Please try again.", "warn");
      } catch {
        notify("Couldn’t reach the site. Check your connection and try again.", "warn");
      } finally {
        btn.disabled = false;
      }
    });
  }

  window.OWASPAuth = { ready, signInUrl, signOut, notify, notifyLater, discordIcon, avatar };
})();
