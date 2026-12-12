// Mission Zero: the participant's page. Loads /api/ctf/state, shows the
// missions grouped by phase, and sends each mission's answers to
// /api/ctf/missions/<id>. Everything shown comes from the server; nothing here
// knows an answer or a flag.
(() => {
  const { ready, signInUrl, notify, notifyLater } = window.OWASPAuth;
  const $ = (sel, root = document) => root.querySelector(sel);
  const missionsRoot = $("[data-mz-missions]");
  const SIGN_IN = () => signInUrl("server", "/ctf/");

  let state = null;
  const cards = new Map(); // mission id -> { el, mission }
  const inFlight = new Set(); // missions being submitted: refreshes leave their cards alone
  let settingsDirty = false; // unsaved changes in the settings form survive refreshes
  let settingsShown = null; // what the settings form was filled from
  let scrolled = false; // the page jumps to #mission-… once, on the first render
  const justSent = new Set(); // missions this tab just scored: their toast is already shown

  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v === null || v === undefined) continue;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else node.setAttribute(k, v === true ? "" : v);
    }
    node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
    return node;
  };

  const STATUS = {
    done: "Verified",
    pending: "Waiting for review",
    rejected: "Needs another look",
    locked: "Locked",
    off: "Paused",
    open: "",
  };
  const PHASE_TEXT = {
    registration: "Scoring hasn’t started yet. Sign in, pick an alias and read the missions: submissions open at the start of the hunt.",
    live: "Mission Zero is live. Points you score now count for the event ranking.",
    followup: "The kickoff is over, but the hunt is still open. New points count toward full completion.",
    closed: "Mission Zero has ended. Thanks for playing!",
  };
  const accepting = () => state && (state.event.phase === "live" || state.event.phase === "followup" || state.admin);
  const beforeHunt = () => state && state.event.phase === "registration" && !state.admin;
  const OPENS = "Opens when the hunt starts.";
  // "Mission 08", "Missions 02 and 08", "Mission 08 and the bonus"
  const names = (list) => {
    const main = list.filter((m) => !m.bonus).map((m) => m.n);
    if (!main.length) return "The bonus mission";
    const bonus = list.some((m) => m.bonus);
    if (main.length > 3) return `${main.length} missions${bonus ? " and the bonus" : ""}`;
    const items = bonus ? [...main, "the bonus"] : main;
    const joined = items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0];
    return `${main.length > 1 ? "Missions" : "Mission"} ${joined}`;
  };

  // ---- Loading -----------------------------------------------------------------
  async function load() {
    const res = await fetch("/api/ctf/state", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) throw new Error(`state ${res.status}`);
    return res.json();
  }

  // `lead` is the toast for something this tab just did; news from the refresh
  // (the hunt going live, an organizer's review) is added to it.
  async function refresh(lead) {
    try {
      const next = await load();
      const prev = state;
      // Rebuild only when the missions shown change (joining, or organizer access);
      // phase changes just update each card, so typed answers stay.
      const rebuild = !state || Boolean(state.participant) !== Boolean(next.participant) || state.admin !== next.admin;
      state = next;
      renderTop();
      if (rebuild) renderMissions();
      else for (const m of state.missions) updateCard(m);
      const news = prev?.participant && next.participant ? changes(prev, next) : { text: [] };
      if (news.text.length) notify([lead?.[0], ...news.text].filter(Boolean).join(" "), news.warn && !lead ? "warn" : "ok");
    } catch {
      if (!state) $("[data-mz-phase]").textContent = "Mission Zero isn’t available in this preview.";
    }
  }

  // What changed between two loads that the participant didn't do in this tab.
  function changes(prev, next) {
    const before = new Map(prev.missions.map((m) => [m.id, m.status]));
    const moved = (from, to) => next.missions.filter((m) => before.has(m.id) && (from ? before.get(m.id) === from : before.get(m.id) !== to) && m.status === to);
    const verified = moved(null, "done").filter((m) => !justSent.has(m.id));
    for (const m of next.missions) if (m.status === "done") justSent.delete(m.id);
    const opened = moved("locked", "open");
    const turnedDown = moved("pending", "rejected");
    const out = [];
    if (prev.event.phase !== "live" && next.event.phase === "live") out.push("The hunt is on. Scoring is open.");
    if (verified.length) out.push(`${names(verified)} verified.`);
    if (opened.length) out.push(`${names(opened)} ${opened.length > 1 ? "are" : "is"} open now.`);
    if (turnedDown.length) out.push(`${names(turnedDown)} ${turnedDown.length > 1 ? "need" : "needs"} another look. The note on the card says why.`);
    if (prev.participant.done < next.count && next.participant.done >= next.count) out.push("That’s all ten missions. Congratulations, agent.");
    return { text: out, warn: turnedDown.length > 0 && out.length === 1 };
  }

  // ---- Header, join form and score --------------------------------------------
  function renderTop() {
    const { user, participant, event, configured } = state;
    $("[data-mz-phase]").textContent = PHASE_TEXT[event.phase] || "";
    $("[data-mz-phase]").dataset.phase = event.phase;
    const signin = $("[data-mz-signin]");
    signin.href = SIGN_IN();
    signin.hidden = !configured || Boolean(user);
    $("[data-mz-admin]").hidden = !state.admin;
    $("[data-mz-join]").hidden = !(user && !participant);
    $("[data-mz-dash]").hidden = !participant;
    if (!participant) return;

    $("[data-mz-alias]").textContent = participant.alias;
    $("[data-mz-rankmode]").textContent = participant.onLeaderboard
      ? "You’re on the leaderboard."
      : "You’re playing unranked: your alias isn’t on the leaderboard.";
    // Past 1,000 the bonus shows on its own: "1,000 + 50 bonus", not "1,050 / 1,000".
    const bonus = state.missions.filter((m) => m.bonus && m.status === "done").reduce((s, m) => s + m.points, 0);
    const over = participant.points > state.total && bonus > 0;
    $("[data-mz-points]").textContent = (over ? participant.points - bonus : participant.points).toLocaleString();
    $("[data-mz-points-of]").textContent = over ? ` + ${bonus.toLocaleString()} bonus` : ` / ${state.total.toLocaleString()}`;
    $("[data-mz-done]").textContent = participant.done;
    const finish = $("[data-mz-finish]");
    finish.hidden = participant.done < state.count;
    if (!finish.hidden) {
      const stc = state.missions.find((m) => m.bonus);
      finish.textContent = `You finished all ten missions. Congratulations, agent.${stc && stc.status !== "done" && stc.status !== "off" ? " The bonus mission is still open." : ""}`;
    }
    $("[data-mz-pending]").textContent = participant.pending;
    $("[data-mz-meter]").style.width = `${Math.min(100, (participant.points / state.total) * 100)}%`;

    const form = $("[data-mz-settings-form]");
    if (!settingsDirty && !form.contains(document.activeElement)) {
      form.alias.value = participant.alias;
      form.onLeaderboard.checked = participant.onLeaderboard;
      form.announce.checked = participant.announce;
      settingsShown = readSettings(form);
    }
  }

  async function saveAlias(form, created) {
    const btn = form.querySelector("button[type=submit]");
    const alias = form.alias;
    clearErrors(form);
    btn.disabled = true;
    try {
      const res = await fetch("/api/ctf/me", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alias: alias.value, onLeaderboard: form.onLeaderboard.checked, announce: form.announce.checked }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401) { location.href = SIGN_IN(); return; }
      if (!res.ok) {
        if (body.fields) showErrors(form, body.fields);
        else notify(body.message || "Something went wrong. Try again.", "warn");
        return;
      }
      if (!created) settingsDirty = false;
      await refresh();
      if (created && accepting()) {
        notify(`Welcome, ${body.alias}. Your first mission is below.`, "ok");
        document.getElementById("mission-discord")?.scrollIntoView({ block: "start" });
      } else if (created) {
        // Before the hunt the forms are grey: show the banner that says why.
        notify(beforeHunt() ? `Welcome, ${body.alias}. Scoring opens when the hunt starts. Read the missions until then.` : `Welcome, ${body.alias}.`, "ok");
        $("[data-mz-phase]").scrollIntoView({ block: "start" });
      } else {
        notify("Saved.", "ok");
      }
    } catch {
      notify("Couldn’t reach the site. Check your connection and try again.", "warn");
    } finally {
      btn.disabled = false;
    }
  }
  $("[data-mz-alias-form]").addEventListener("submit", (e) => { e.preventDefault(); saveAlias(e.currentTarget, true); });
  $("[data-mz-settings-form]").addEventListener("submit", (e) => { e.preventDefault(); saveAlias(e.currentTarget, false); });
  const readSettings = (form) => JSON.stringify([form.alias.value.trim(), form.onLeaderboard.checked, form.announce.checked]);
  // Dirty only while the form differs from what it was filled with, so undoing an edit by hand clears it.
  $("[data-mz-settings-form]").addEventListener("input", (e) => { settingsDirty = readSettings(e.currentTarget) !== settingsShown; });

  // ---- Form errors -------------------------------------------------------------
  function clearErrors(form) {
    for (const n of form.querySelectorAll(".field__error")) n.remove();
    for (const n of form.querySelectorAll("[aria-invalid]")) { n.removeAttribute("aria-invalid"); n.removeAttribute("aria-describedby"); }
  }
  function showErrors(form, fields) {
    let first = null;
    for (const [name, message] of Object.entries(fields)) {
      const input = form.elements[name];
      if (!input || !input.closest) continue;
      const id = `${input.id || name}-error`;
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", id);
      input.closest(".field").append(el("span", { class: "field__error", id, text: message }));
      first ||= input;
    }
    first?.focus();
  }

  // ---- Missions ----------------------------------------------------------------
  function renderMissions() {
    cards.clear();
    const groups = [...state.phases, { id: null, n: "B", title: "Bonus", focus: "Optional, on top of the 1,000" }];
    const out = [];
    for (const phase of groups) {
      const list = state.missions.filter((m) => m.phase === phase.id);
      if (!list.length) continue;
      const pts = list.reduce((s, m) => s + m.points, 0);
      const section = el("section", { class: "mz-phase-group", "aria-labelledby": `phase-${phase.id || "bonus"}` },
        el("header", { class: "mz-phase-group__head" },
          el("h2", { id: `phase-${phase.id || "bonus"}`, class: "mz-h2", text: phase.title }),
          el("p", { class: "mz-sub", text: phase.id ? `Phase ${phase.n} · ${pts} points · ${phase.focus}` : `${phase.focus} · +${pts} points` })));
      const grid = el("div", { class: "mz-grid" });
      for (const m of list) {
        const card = buildCard(m);
        cards.set(m.id, { el: card, mission: m });
        grid.append(card);
        updateCard(m);
      }
      section.append(grid);
      out.push(section);
    }
    missionsRoot.replaceChildren(...out);
    // Back from the lab or a sign-in: show the mission they were on.
    if (!scrolled && location.hash.startsWith("#mission-")) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" });
    scrolled = true;
  }

  const isExternal = (href) => /^https?:/.test(href);

  function buildCard(m) {
    const playing = Boolean(state.participant);
    const card = el("article", { class: "mz-mission", id: `mission-${m.id}`, "aria-labelledby": `mt-${m.id}` });
    card.append(
      el("header", { class: "mz-mission__head" },
        el("span", { class: "mz-mission__n", text: m.n }),
        el("h3", { id: `mt-${m.id}`, tabindex: "-1", text: m.title }),
        el("span", { class: "mz-pts", text: m.bonus ? `+${m.points}` : `${m.points} pts` })),
      el("p", { class: "mz-badge", "data-badge": "" }),
      el("p", { class: "mz-mission__task", text: m.task }),
      el("p", { class: "mz-mission__criteria" }, el("strong", { text: "To complete: " }), m.criteria),
    );
    if (m.links?.length) {
      card.append(el("ul", { class: "mz-links" }, ...m.links.map((l) => el("li", {},
        el("a", { href: l.href, ...(isExternal(l.href) ? { target: "_blank", rel: "noopener" } : {}), text: isExternal(l.href) ? `${l.label} ↗` : l.label })))));
    }
    if (playing && m.id === "handler") {
      card.append(el("div", { class: "mz-code" }, el("span", { text: "Your mission identifier" }), el("code", { text: state.participant.handlerCode })));
    }
    if (playing && m.id === "github") {
      card.append(el("div", { class: "mz-code" }, el("span", { text: "Your GitHub code" }), el("code", { text: state.participant.githubCode })));
    }
    card.append(el("p", { class: "mz-mission__msg", "data-msg": "", role: "status" }));
    if (playing) card.append(buildForm(m));
    else if (state.configured && !state.user) {
      card.append(el("a", { class: "btn btn--dark btn--sm mz-save", href: SIGN_IN(), text: "Sign in to play" }));
    }
    return card;
  }

  function buildForm(m) {
    const form = el("form", { class: "mz-form mz-mission__form", novalidate: true });
    const set = el("fieldset", { class: "mz-fieldset" });
    set.append(el("legend", { class: "sr-only", text: `Mission ${m.n}: ${m.title}` }));
    for (const f of m.fields || []) {
      const id = `f-${m.id}-${f.name}`;
      if (f.type === "checkbox") {
        set.append(el("div", { class: "field field--check" }, el("label", {}, el("input", { type: "checkbox", id, name: f.name }), ` ${f.label}`)));
        continue;
      }
      const input = f.multiline
        ? el("textarea", { id, name: f.name, maxlength: f.max, rows: 3, required: f.required })
        : el("input", { id, name: f.name, type: f.type === "url" ? "url" : "text", maxlength: f.max, required: f.required, placeholder: f.placeholder, autocomplete: "off", spellcheck: f.name === "flag" ? "false" : null, inputmode: f.type === "url" ? "url" : null });
      set.append(el("div", { class: "field" }, el("label", { for: id, text: f.label }), input));
    }
    (m.questions || []).forEach((q, i) => {
      set.append(el("fieldset", { class: "field mz-q" },
        el("legend", { text: `${i + 1}. ${q.q}` }),
        el("div", { class: "choices" }, ...q.choices.map((c, j) =>
          el("label", {}, el("input", { type: "radio", name: `q${i}`, value: String(j), required: true }), ` ${c}`)))));
    });
    const label = m.action || (m.kind === "quiz" ? "Check my answers" : m.kind === "flag" ? "Submit flag" : "Submit");
    set.append(el("button", { class: "btn btn--dark btn--sm mz-save", type: "submit", text: label }));
    form.append(set);
    form.addEventListener("submit", (e) => { e.preventDefault(); submit(m, form); });
    return form;
  }

  function updateCard(m) {
    const entry = cards.get(m.id);
    if (!entry || inFlight.has(m.id)) return;
    const card = entry.el;
    const status = state.participant ? m.status : (m.status === "off" ? "off" : "open");
    card.dataset.status = status;
    const badge = $("[data-badge]", card);
    let text = STATUS[status] || "";
    if (status === "locked") text = `Locked: finish mission ${state.missions.find((x) => x.id === m.requires)?.n} first`;
    badge.textContent = text;
    badge.hidden = !text;
    const msg = $("[data-msg]", card);
    if (state.participant) {
      // Before the hunt every form is grey; each card says why.
      msg.textContent = m.message || (beforeHunt() && status !== "done" ? OPENS : "");
      msg.dataset.tone = status === "done" ? "ok" : status === "rejected" ? "warn" : "";
    }
    const set = $(".mz-fieldset", card);
    if (set) {
      // Organizers can try paused missions, to test them.
      set.disabled = status === "done" || status === "locked" || (status === "off" && !state.admin) || !accepting();
      $(".mz-mission__form", card).hidden = status === "done";
      // Turned down after review: put back the flag they sent (once), so only
      // the explanation needs another try.
      const flag = $('input[name="flag"]', card);
      if (m.draft?.flag && flag && entry.drafted !== m.draft.flag && !flag.value && document.activeElement !== flag) {
        flag.value = m.draft.flag;
        entry.drafted = m.draft.flag;
      }
    }
  }

  async function submit(m, form) {
    if (!accepting()) { notify(PHASE_TEXT[state.event.phase], "warn"); return; }
    const body = {};
    for (const f of m.fields || []) {
      const input = form.elements[f.name];
      body[f.name] = f.type === "checkbox" ? input.checked : input.value;
    }
    if (m.questions) {
      body.answers = m.questions.map((_, i) => {
        const picked = form.querySelector(`input[name="q${i}"]:checked`);
        return picked ? Number(picked.value) : null;
      });
      if (body.answers.includes(null)) { notify("Answer every question first.", "warn"); return; }
    }
    clearErrors(form);
    const set = $(".mz-fieldset", form);
    const msg = $("[data-msg]", cards.get(m.id).el);
    // Disabling the form drops keyboard focus; note where it was to put it back.
    const hadFocus = form.contains(document.activeElement);
    inFlight.add(m.id);
    set.disabled = true;
    msg.textContent = "Checking…";
    msg.dataset.tone = "";
    let result = null;
    let lead = null; // the toast for this result; refresh() adds any news to it
    try {
      const res = await fetch(`/api/ctf/missions/${m.id}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 401) { location.href = SIGN_IN(); return; }
      result = await res.json().catch(() => ({}));
      if (!res.ok) {
        msg.textContent = result.message || "Something went wrong. Try again.";
        msg.dataset.tone = "warn";
        set.disabled = false; // so the first wrong field can take focus
        if (result.fields) showErrors(form, result.fields);
        return;
      }
      msg.textContent = result.message;
      msg.dataset.tone = result.status === "accepted" ? "ok" : result.status === "wrong" ? "warn" : "";
      const what = m.bonus ? "Bonus" : `Mission ${m.n}`;
      if (result.status === "accepted") {
        justSent.add(m.id);
        // Scored earlier (another tab, or an organizer): no new points.
        const already = result.already === true || result.message === "Already verified.";
        lead = [already ? `${what} was already verified.` : `${what} complete: +${m.points} points.`, "ok"];
      } else if (result.status === "pending") lead = [`${what} sent. The bot will check it shortly.`, "info"];
      if (lead) notify(...lead);
    } catch {
      msg.textContent = "Couldn’t reach the site. Check your connection and try again.";
      msg.dataset.tone = "warn";
    } finally {
      set.disabled = false;
      inFlight.delete(m.id);
    }
    // Scored or sent for review: points, locks and the badge all change.
    if (result?.status === "accepted" || result?.status === "pending") await refresh(lead);
    if (hadFocus && !form.querySelector("[aria-invalid]")) {
      // A verified mission's form is hidden: focus its heading. Otherwise back to Submit.
      if ($(".mz-mission__form", cards.get(m.id).el).hidden) $(`#mt-${m.id}`)?.focus();
      else if (!form.contains(document.activeElement)) form.querySelector("button[type=submit]")?.focus();
    }
  }

  // ---- Start -------------------------------------------------------------------
  const params = new URLSearchParams(location.search);
  const lab = params.get("lab");
  if (lab) {
    notifyLater(lab === "unavailable" ? "Pixel Vault isn’t open yet. Ask a volunteer." : "Something went wrong opening the lab. Try again.", "warn", undefined, { page: true });
    params.delete("lab");
    history.replaceState(null, "", location.pathname + (params.toString() ? `?${params}` : "") + location.hash);
  }

  ready.then(refresh);
  // Organizer reviews land while the page is open; check now and then.
  setInterval(() => { if (document.visibilityState === "visible" && state?.participant) refresh(); }, 30000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && state?.participant) refresh(); });
})();
