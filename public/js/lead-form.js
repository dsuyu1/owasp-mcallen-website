// The chapter lead application form (/leads/apply/).
// Keeps a draft in sessionStorage so nothing is lost on the trip to Discord sign-in.
(() => {
  const { ready, signInUrl, notify } = window.OWASPAuth;
  const form = document.querySelector("[data-lead-form]");
  const gate = document.querySelector("[data-lead-gate]");
  const done = document.querySelector("[data-lead-done]");
  const closed = document.querySelector("[data-lead-closed]");
  const submit = form.querySelector('[type="submit"]');
  const DRAFT = "owasp-mcallen-lead-draft";

  // ---- Draft -----------------------------------------------------------------
  function saveDraft() {
    const data = {};
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === "radio") { if (el.checked) data[el.name] = el.value; }
      else if (el.type === "checkbox") data[el.name] = el.checked;
      else data[el.name] = el.value;
    }
    try { sessionStorage.setItem(DRAFT, JSON.stringify(data)); } catch { /* storage full or blocked */ }
  }
  function restoreDraft() {
    let data;
    try { data = JSON.parse(sessionStorage.getItem(DRAFT) || "null"); } catch { data = null; }
    if (!data) return false;
    for (const el of form.elements) {
      if (!el.name || !(el.name in data)) continue;
      if (el.type === "radio") el.checked = el.value === data[el.name];
      else if (el.type === "checkbox") el.checked = Boolean(data[el.name]);
      else el.value = data[el.name];
    }
    return true;
  }
  form.addEventListener("input", saveDraft);
  form.addEventListener("change", saveDraft);

  // ---- Character counters ------------------------------------------------------
  for (const ta of form.querySelectorAll("textarea[maxlength]")) {
    const counter = document.createElement("span");
    counter.className = "field__count";
    counter.setAttribute("aria-hidden", "true");
    const update = () => { counter.textContent = `${ta.value.length} / ${ta.maxLength}`; };
    ta.addEventListener("input", update);
    ta.closest(".field").append(counter);
    update();
  }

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
    const link = done.querySelector("[data-channel]");
    if (link) { if (channelUrl) link.href = channelUrl; else link.hidden = true; }
  }

  // ---- Submit ------------------------------------------------------------------
  let me = null;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    saveDraft();
    if (!me) return notify("The application form isn’t available in this preview.", "warn");
    if (!me.user) { location.href = signInUrl(null, "/leads/apply/"); return; }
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
      if (res.status === 401 || res.status === 409 && body.error === "not_in_server") { location.href = signInUrl(null, "/leads/apply/"); return; }
      if (res.status === 409) { showDone(me.application?.submittedAt, me.groups?.leads?.channelUrl); return; }
      if (res.status === 422) { showErrors(body.fields || {}); notify(body.message || "Check the highlighted fields.", "warn"); return; }
      if (!res.ok) { notify(body.message || "Something went wrong. Try again.", "warn"); return; }
      try { sessionStorage.removeItem(DRAFT); } catch { /* ignore */ }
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
  if (result && resultMessages[result]) notify(resultMessages[result], "warn");

  // ---- Initial state -------------------------------------------------------------
  const restored = restoreDraft();
  ready.then((m) => {
    me = m;
    if (!me) return; // offline preview: the form shows but can't be sent
    if (!me.configured || !me.groups?.leads?.available) { form.hidden = true; closed.hidden = false; return; }
    if (me.application) { showDone(me.application.submittedAt, me.groups.leads.channelUrl); return; }
    if (!me.user) {
      gate.hidden = false;
      gate.querySelector("a").href = signInUrl(null, "/leads/apply/");
      submit.textContent = "Sign in with Discord to submit";
    } else {
      const name = form.elements.name;
      if (!name.value) name.value = me.user.name;
      if (restored) notify("Welcome back! We kept your answers.", "ok");
    }
  });
})();
