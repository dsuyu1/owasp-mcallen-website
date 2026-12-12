// The chapter lead application form (/leads/apply/).
// Keeps a draft in sessionStorage so nothing is lost on the trip to Discord sign-in.
// The draft records who wrote it, and is only put back for that person (or for
// a draft started before signing in), so on a shared computer nobody sees the
// previous applicant's answers. Signing out and "Remove your data" delete it.
(() => {
  const { ready, signInUrl, notify, notifyLater } = window.OWASPAuth;
  const form = document.querySelector("[data-lead-form]");
  const gate = document.querySelector("[data-lead-gate]");
  const done = document.querySelector("[data-lead-done]");
  const closed = document.querySelector("[data-lead-closed]");
  const submit = form.querySelector('[type="submit"]');
  const DRAFT = "owasp-mcallen-lead-draft";
  const SIGN_IN = () => signInUrl("server", "/leads/apply/"); // joins the server, then comes back
  let me = null;

  // ---- Draft -----------------------------------------------------------------
  function saveDraft() {
    const data = {};
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === "radio") { if (el.checked) data[el.name] = el.value; }
      else if (el.type === "checkbox") data[el.name] = el.checked;
      else data[el.name] = el.value;
    }
    try { sessionStorage.setItem(DRAFT, JSON.stringify({ owner: me?.user?.id ?? null, data })); } catch { /* storage full or blocked */ }
  }
  const dropDraft = () => { try { sessionStorage.removeItem(DRAFT); } catch { /* ignore */ } };
  // Puts the draft back if it belongs to whoever is signed in now.
  function restoreDraft() {
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(DRAFT) || "null"); } catch { saved = null; }
    if (!saved?.data) return false;
    if (saved.owner && saved.owner !== me?.user?.id) { dropDraft(); return false; }
    const { data } = saved;
    for (const el of form.elements) {
      if (!el.name || !(el.name in data)) continue;
      if (el.type === "radio") el.checked = el.value === data[el.name];
      else if (el.type === "checkbox") el.checked = Boolean(data[el.name]);
      else el.value = data[el.name];
    }
    updateCounters();
    return true;
  }
  form.addEventListener("input", saveDraft);
  form.addEventListener("change", saveDraft);

  // ---- Character counters ------------------------------------------------------
  const counters = [];
  for (const ta of form.querySelectorAll("textarea[maxlength]")) {
    const counter = document.createElement("span");
    counter.className = "field__count";
    counter.setAttribute("aria-hidden", "true");
    const update = () => { counter.textContent = `${ta.value.length} / ${ta.maxLength}`; };
    ta.addEventListener("input", update);
    ta.closest(".field").append(counter);
    counters.push(update);
    update();
  }
  function updateCounters() { counters.forEach((update) => update()); }

  // ---- Errors ------------------------------------------------------------------
  function clearErrors() {
    for (const el of form.querySelectorAll(".field__error")) el.remove();
    for (const el of form.querySelectorAll("[aria-invalid]")) el.removeAttribute("aria-invalid");
  }
  function showErrors(fields) {
    let first;
    for (const [name, message] of Object.entries(fields)) {
      const input = form.elements[name];
      const el = input instanceof RadioNodeList ? input[0] : input;
      if (!el) continue;
      const field = el.closest(".field");
      const err = document.createElement("p");
      err.className = "field__error";
      err.id = `err-${name}`;
      err.textContent = message;
      field.append(err);
      for (const target of input instanceof RadioNodeList ? input : [input]) {
        target.setAttribute("aria-invalid", "true");
        target.setAttribute("aria-describedby", err.id);
      }
      first ||= el;
    }
    first?.focus();
  }

  function showDone(submittedAt, channelUrl) {
    form.hidden = true;
    gate.hidden = true;
    done.hidden = false;
    const when = done.querySelector("[data-when]");
    if (when && submittedAt) when.textContent = new Date(submittedAt * 1000).toLocaleDateString(undefined, { dateStyle: "long" });
    const whenLine = done.querySelector(".apply__when");
    if (whenLine) whenLine.hidden = !submittedAt;
    const link = done.querySelector("[data-channel]");
    if (link) { if (channelUrl) link.href = channelUrl; else link.hidden = true; }
  }

  // ---- Submit ------------------------------------------------------------------
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    me = await ready;
    saveDraft();
    if (!me) return notify("The application form isn’t available in this preview.", "warn");
    if (!me.user) { location.href = SIGN_IN(); return; }
    clearErrors();
    const data = Object.fromEntries(new FormData(form).entries());
    data.coc = form.elements.coc.checked;
    submit.disabled = true;
    submit.textContent = "Sending…";
    try {
      const res = await fetch("/api/lead-application", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 409 && body.error === "not_in_server") { location.href = SIGN_IN(); return; }
      if (res.status === 409) { dropDraft(); showDone(body.submittedAt, me.groups?.leads?.channelUrl); return; }
      if (res.status === 422) { showErrors(body.fields || {}); notify(body.message || "Check the highlighted fields.", "warn"); return; }
      if (!res.ok) { notify(body.message || "Something went wrong. Try again.", "warn"); return; }
      dropDraft();
      showDone(body.submittedAt, body.channelUrl);
      notify("Application sent! You’ve been added to the leads channel on Discord.", "ok");
    } catch {
      notify("Couldn’t reach the site. Check your connection and try again.", "warn");
    } finally {
      submit.disabled = false;
      submit.textContent = me?.user ? "Submit application" : "Sign in with Discord to submit";
    }
  });

  // Plain form posts (no JavaScript) come back with ?result=...
  const result = new URLSearchParams(location.search).get("result");
  const resultMessages = {
    signed_out: "Sign in with Discord first, then submit the form.",
    unavailable: "Lead applications open soon.",
    invalid: "Some answers were missing or too long. Please check the form.",
    already: "You already applied. Thanks!",
    error: "Your application didn’t go through. Try again in a minute.",
  };
  if (result && resultMessages[result]) notifyLater(resultMessages[result], "warn", undefined, { page: true });

  // ---- Initial state -------------------------------------------------------------
  ready.then((m) => {
    me = m;
    const restored = restoreDraft();
    if (!me) return; // offline preview: the form shows but can't be sent
    if (!me.configured || !me.groups?.leads?.available) { form.hidden = true; closed.hidden = false; return; }
    if (me.application) { showDone(me.application.submittedAt, me.groups.leads.channelUrl); return; }
    if (!me.user) {
      gate.hidden = false;
      gate.querySelector("a").href = SIGN_IN();
      submit.textContent = "Sign in with Discord to submit";
    } else {
      const name = form.elements.name;
      if (!name.value) name.value = me.user.name;
      if (restored) notifyLater("Welcome back! We kept your answers.", "ok", undefined, { page: true });
    }
  });
})();
