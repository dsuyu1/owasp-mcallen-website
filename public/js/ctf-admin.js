// Mission Zero organizer desk. Organizers are listed in CTF_ADMIN_IDS; the API
// refuses everyone else, so this page only decides what to draw.
(() => {
  const { ready, signInUrl, notify } = window.OWASPAuth;
  const $ = (sel, root = document) => root.querySelector(sel);
  const root = $("[data-mz-admin-root]");
  const gate = $("[data-mz-gate]");
  const main = $("[data-mz-admin]");
  const tools = $("[data-mz-tools]");
  const deskNav = $("[data-mz-desknav]");
  const statusLine = $("[data-mz-status]");
  let data = null;
  let scope = "event";

  // The check-ins card (js/checkin-admin.js) gets an id for the jump links.
  $("[data-ci-admin]")?.setAttribute("id", "mz-checkins");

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
  const when = (t) => (t ? new Date(t * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
  // Event settings are shown in McAllen time, whatever the device is set to.
  const CT_DAY = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const CT_TIME = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" });
  const ctWhen = (t) => `${CT_DAY.format(new Date(t * 1000))} McAllen time`;
  const ago = (t) => {
    const min = Math.max(0, Math.floor((Date.now() / 1000 - t) / 60));
    if (min < 1) return "just now";
    return min < 60 ? `${min} min ago` : `${Math.floor(min / 60)} h ${min % 60} min ago`;
  };
  const missionName = (id) => {
    const m = data?.missions.find((x) => x.id === id);
    return m ? `${m.n} ${m.title}` : id;
  };
  const missionN = (id) => data?.missions.find((x) => x.id === id)?.n || id;
  const missionOrder = (id) => { const i = data.missions.findIndex((x) => x.id === id); return i < 0 ? 99 : i; };
  // For the search box: accents and case don't matter.
  const fold = (s) => String(s || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const PHASES = { registration: "Registration", live: "Live", followup: "Follow-up", closed: "Closed" };

  async function api(path, { method = "GET", body } = {}) {
    let res;
    try {
      res = await fetch(path, {
        method,
        credentials: "same-origin",
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      return { ok: false, status: 0, body: { message: "Couldn’t reach the server. Check your connection and try again." } };
    }
    const out = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, body: out };
  }

  // ---- Keep the screen still -------------------------------------------------------
  // Refreshes change things above what the organizer is reading (new check-ins,
  // longer lists). iOS Safari doesn't hold the page in place by itself, so this
  // remembers the card in the middle of the screen and puts it back where it was
  // whenever something on the page changes size. One behaviour in every browser.
  document.documentElement.style.overflowAnchor = "none";
  let anchor = null;
  let anchorTop = 0;
  function noteAnchor(preferred) {
    anchor = null;
    if (main.hidden || window.scrollY < 1) return;
    anchor = preferred || document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest(".mz-review, .mz-person, .mz-card") || null;
    if (anchor) anchorTop = anchor.getBoundingClientRect().top;
  }
  function holdAnchor() {
    // A card that was just hidden or removed (History closed, Mentoring emptied)
    // has no place on screen any more, so there is nothing to hold: pick a new one.
    if (anchor?.isConnected && anchor.getClientRects().length) {
      const moved = anchor.getBoundingClientRect().top - anchorTop;
      if (Math.abs(moved) >= 1) {
        const html = document.documentElement;
        const was = html.style.scrollBehavior;
        html.style.scrollBehavior = "auto"; // the site scrolls smoothly; this must not
        window.scrollBy(0, moved);
        html.style.scrollBehavior = was;
      }
    }
    noteAnchor();
  }
  let noting = false;
  addEventListener("scroll", () => {
    if (noting) return;
    noting = true;
    requestAnimationFrame(() => { noting = false; noteAnchor(); });
  }, { passive: true });
  const watchSize = new ResizeObserver(holdAnchor);
  for (const node of [root, main, ...document.querySelectorAll(".mz-admin .mz-card")]) watchSize.observe(node);

  // ---- Loading -----------------------------------------------------------------
  let loads = 0;
  async function load() {
    const mine = ++loads;
    const { ok, status, body } = await api("/api/ctf/admin/overview");
    if (mine !== loads) return; // a newer refresh is on its way
    // Offline or a server error for a moment: keep showing the last data (and any
    // note being typed). Only "sign in" and "not an organizer" hide the desk.
    if (!ok && data && status !== 401 && status !== 403) {
      $("[data-mz-counts]").textContent = "Couldn’t refresh just now. Showing the last data; retrying…";
      return;
    }
    if (!ok) {
      for (const node of [main, tools, deskNav, statusLine]) node.hidden = true;
      gate.hidden = false;
      if (status === 401) {
        gate.replaceChildren(
          el("p", { class: "mz-sub", text: "Sign in with Discord to open the organizer desk." }),
          el("a", { class: "btn btn--discord mz-gate__btn", href: signInUrl(null, "/ctf/admin/"), text: "Sign in with Discord" }));
      } else {
        gate.replaceChildren(el("p", { class: "mz-sub", text: status === 403
          ? "This page is for Mission Zero organizers. Ask Damian to add your Discord id to CTF_ADMIN_IDS."
          : body.message || "The organizer desk isn’t available right now." }));
      }
      return;
    }
    data = body;
    gate.hidden = true;
    for (const node of [main, tools, deskNav, statusLine]) node.hidden = false;
    renderStatus();
    renderEvent();
    renderHandlerWait();
    renderQueue();
    renderMentoring();
    renderStandings();
    renderAudit();
    const c = data.counts;
    $("[data-mz-counts]").textContent = `${c.participants} agents · ${c.completions} missions verified · ${c.pending} waiting · ${c.submissions} submissions in all`;
  }

  // ---- Status line -----------------------------------------------------------------
  // What the server has stored, independent of the Event form.
  function renderStatus() {
    const e = data.event;
    const bits = [`${(PHASES[e.phase] || e.phase).toUpperCase()}${e.phase === "live" && e.liveSince ? ` since ${CT_TIME.format(new Date(e.liveSince * 1000))}` : ""}`];
    bits.push(e.disabled.length ? `${e.disabled.length} paused (${e.disabled.map(missionN).join(", ")})` : "0 paused");
    if (e.prSince) bits.push(`PRs count from ${ctWhen(e.prSince)}`);
    statusLine.textContent = bits.join(" · ");
    statusLine.dataset.phase = e.phase;
    const pill = $("[data-mz-nav-phase]");
    pill.textContent = (PHASES[e.phase] || e.phase).toUpperCase();
    pill.dataset.phase = e.phase;
  }

  // ---- Event settings ------------------------------------------------------------
  // The settings the form was filled from, so saving sends only what changed.
  // While the form differs from them (unsaved edits), refreshes leave it alone.
  const eventForm = $("[data-mz-event-form]");
  let shownEvent = null;
  let eventDirty = false;
  const MINUTE = (t) => (t ? Math.floor(t / 60) : null);
  function readEventForm(form) {
    return {
      phase: form.querySelector("input[name=phase]:checked")?.value,
      disabled: [...form.querySelectorAll("input[name=disabled]:checked")].map((i) => i.value).sort(),
      prSince: form.prSince.value ? Math.floor(new Date(form.prSince.value).getTime() / 1000) : null,
    };
  }
  function eventChanges(form) {
    const now = readEventForm(form), was = shownEvent || { disabled: [] };
    const change = {};
    if (now.phase && now.phase !== was.phase) change.phase = now.phase;
    // Only this organizer's ticks go to the server, which applies them to the
    // stored list, so another organizer's pauses stay.
    const pause = now.disabled.filter((x) => !was.disabled.includes(x));
    const resume = was.disabled.filter((x) => !now.disabled.includes(x));
    if (pause.length) change.pause = pause;
    if (resume.length) change.resume = resume;
    if (MINUTE(now.prSince) !== MINUTE(was.prSince)) change.prSince = now.prSince;
    return change;
  }
  // Every change, for the confirm before saving.
  function describeChanges(change) {
    const was = shownEvent || {};
    const lines = [];
    if (change.phase) lines.push(`Phase: ${PHASES[was.phase] || was.phase || "?"} → ${PHASES[change.phase]}`);
    if (change.pause) lines.push(`Pause: ${change.pause.map(missionName).join(", ")}`);
    if (change.resume) lines.push(`Resume: ${change.resume.map(missionName).join(", ")}`);
    if ("prSince" in change) lines.push(`Pull requests count if opened after: ${change.prSince ? ctWhen(change.prSince) : "midnight on Dec 12 (the default)"}`);
    return `Save these changes to Mission Zero?\n\n${lines.map((l) => `• ${l}`).join("\n")}`;
  }
  eventForm.addEventListener("input", (e) => {
    eventDirty = Object.keys(eventChanges(e.currentTarget)).length > 0;
  });
  function renderEvent(force = false) {
    renderConfig();
    if (!force && (eventDirty || eventForm.contains(document.activeElement))) return;
    shownEvent = { phase: data.event.phase, disabled: [...data.event.disabled].sort(), prSince: data.event.prSince ?? null };
    for (const r of eventForm.querySelectorAll("input[name=phase]")) r.checked = r.value === data.event.phase;
    $("[data-mz-disabled]").replaceChildren(...data.missions.map((m) =>
      el("label", {}, el("input", { type: "checkbox", name: "disabled", value: m.id, checked: data.event.disabled.includes(m.id) }), ` ${m.n} ${m.title}`)));
    const pr = eventForm.prSince;
    if (data.event.prSince) {
      const d = new Date(data.event.prSince * 1000);
      pr.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    } else pr.value = "";
  }
  function renderConfig() {
    const cfg = data.config;
    const item = (ok, label) => `${ok ? "✓" : "✗"} ${label}`;
    $("[data-mz-config]").textContent = [
      item(cfg.bot, "Discord bot (mission 01 checks itself)"),
      item(cfg.lab, "Pixel Vault lab"),
      item(cfg.githubToken, "GitHub token"),
      item(cfg.liveWebhook, "#ctf-live webhook"),
      item(cfg.leaderboardWebhook, "#ctf-leaderboard webhook"),
    ].join(" · ");
  }

  eventForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    // Send only what changed here, so another organizer's change isn't undone.
    const change = eventChanges(form);
    if (!Object.keys(change).length) { notify("Nothing changed.", "ok"); eventDirty = false; document.activeElement?.blur(); load(); return; }
    if (!confirm(describeChanges(change))) {
      // Back to what is stored, so the form never shows settings the event doesn't have.
      eventDirty = false;
      document.activeElement?.blur();
      renderEvent(true);
      notify("Nothing saved. The form shows the current settings again.", "info");
      return;
    }
    const { ok, body } = await api("/api/ctf/admin/event", { method: "PUT", body: change });
    notify(ok ? "Event settings saved." : body.message || "Couldn’t save.", ok ? "ok" : "warn");
    document.activeElement?.blur();
    if (ok) {
      // Redraw from what the server stored now, even if the refresh below fails.
      eventDirty = false;
      data.event = body.event;
      renderEvent(true);
      renderStatus();
    }
    load();
  });

  // ---- Handler codes ---------------------------------------------------------------
  const codeForm = $("[data-mz-code-form]");
  const codeResult = $("[data-mz-code-result]");
  const STATUS = { done: "already approved", pending: "pressed “I sent it”", not_sent: "hasn’t pressed “I sent it” yet" };
  async function code(method, confirmed = false) {
    const value = codeForm.code.value.trim();
    if (!value) return;
    const { ok, body } = method === "GET"
      ? await api(`/api/ctf/admin/handler?code=${encodeURIComponent(value)}`)
      : await api("/api/ctf/admin/handler", { method: "POST", body: { code: value, confirm: confirmed } });
    if (!ok && body.error === "confirm" && !confirmed) {
      if (confirm(body.message)) return code(method, true);
      codeResult.textContent = `Not approved: ${body.alias} can press “I sent it” first.`;
      return;
    }
    if (!ok) { codeResult.textContent = body.message || "Couldn’t check that code."; return; }
    codeResult.textContent = method === "GET"
      ? `${body.code}: ${body.alias} · ${body.discord} · ${STATUS[body.status]}`
      : `Approved ${body.code} for ${body.alias}. Mission 09 is open for them.`;
    if (method === "POST") { codeForm.code.value = ""; load(); }
  }
  $("[data-mz-code-lookup]").addEventListener("click", () => code("GET"));
  codeForm.addEventListener("submit", (e) => { e.preventDefault(); code("POST"); });

  // Mission 08 "I sent it" presses. No Accept here: the handler checks the Slack
  // message and approves by code, so a volunteer working the queue can't.
  function renderHandlerWait() {
    const list = data.queue.filter((s) => s.mission === "handler");
    $("[data-mz-handler-wait]").hidden = !list.length;
    $("[data-mz-handler-count]").textContent = `(${list.length})`;
    $("[data-mz-handler-list]").replaceChildren(...list.map((s) =>
      el("li", {}, el("strong", { text: s.alias }), ` · ${s.discord} · ${ago(s.submittedAt)}`)));
  }

  // ---- Review queue ---------------------------------------------------------------
  // Cards are kept by submission id between refreshes, so they never move under a
  // thumb and a typed note stays. A card that left the queue some other way turns
  // into a grey stub of the same height until Refresh; new cards go at the end.
  const safeUrl = (v) => typeof v === "string" && /^https:\/\//i.test(v);
  function evidenceList(evidence) {
    const dl = el("dl", { class: "mz-evidence" });
    for (const [k, v] of Object.entries(evidence || {})) {
      if (k === "_checks") continue;
      const value = typeof v === "object" ? JSON.stringify(v) : String(v);
      dl.append(el("dt", { text: k }), el("dd", {}, safeUrl(v) ? el("a", { href: v, target: "_blank", rel: "noopener noreferrer", text: v }) : value));
    }
    if (evidence?._checks) {
      dl.append(el("dt", { text: "automatic checks" }), el("dd", { text: Object.entries(evidence._checks).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ") }));
    }
    return dl;
  }

  const queueRoot = $("[data-mz-queue]");
  const cards = new Map(); // submission id -> { card, s }
  let queueEmpty = null;
  const isStub = (card) => card.classList.contains("is-stub");
  // The button keeps its space while it's off, so showing it moves nothing.
  const tidyBtn = $("[data-mz-tidy]");
  const setTidy = (on) => { tidyBtn.classList.toggle("is-off", !on); tidyBtn.disabled = !on; tidyBtn.setAttribute("aria-hidden", String(!on)); };
  function stub(card, text) {
    const h = card.getBoundingClientRect().height;
    card.classList.add("is-stub");
    if (h) card.style.minHeight = `${Math.round(h)}px`;
    card.replaceChildren(el("p", { class: "mz-review__gone", text }), el("p", { class: "mz-review__gone", text: "Done. Refresh clears this card." }));
    setTidy(true);
  }

  function reviewCard(s) {
    // Mission 10 without a link: the agent asked for a mentor. Nothing to accept yet.
    const mentor = s.mission === "pr" && !s.evidence?.url;
    const note = el("input", { type: "text", maxlength: 300, placeholder: "Note to the agent (optional)", "aria-label": `Note for ${s.alias}` });
    const actions = mentor
      ? [el("button", { type: "button", class: "btn btn--dark btn--sm mz-save", "data-decide": "mentor", text: "Mentor contacted" })]
      : [el("button", { type: "button", class: "btn btn--dark btn--sm mz-save", "data-decide": "accept", text: "Accept" }),
        el("button", { type: "button", class: "btn btn--outline mz-btn mz-btn--sm", "data-decide": "reject", text: "Reject" })];
    const card = el("article", { class: "mz-review", "data-id": String(s.id) },
      el("header", {},
        el("strong", { text: mentor ? `${missionName(s.mission)}: mentor request` : `${missionName(s.mission)}` }),
        el("span", { text: ` · ${s.alias} · ${s.discord}${s.githubLogin ? ` · GitHub @${s.githubLogin}` : ""}` }),
        el("span", { class: "mz-small", text: ` · sent ${when(s.submittedAt)}${s.duringEvent ? "" : " (not live)"}` })),
      s.note ? el("p", { class: "mz-small", text: s.note }) : null,
      evidenceList(s.evidence),
      mentor ? el("p", { class: "mz-small", text: "Find a mentor for them, then press “Mentor contacted”. They send their pull request link later." }) : null,
      el("div", { class: "mz-review__actions" }, note, ...actions));
    for (const b of card.querySelectorAll("[data-decide]")) {
      b.addEventListener("click", async () => {
        const decision = b.dataset.decide;
        if (decision === "reject" && !note.value.trim() && !confirm("Reject without a note? The agent will see a generic message.")) return;
        for (const x of card.querySelectorAll("button")) x.disabled = true;
        const { ok, body } = await api("/api/ctf/admin/review", { method: "POST", body: { id: s.id, decision, note: note.value } });
        const done = { accept: "Accepted", reject: "Rejected", mentor: "Marked mentor contacted" }[decision];
        notify(ok ? `${done}: ${s.alias}, ${missionName(s.mission)}.` : body.message || "Couldn’t save.", ok ? "ok" : "warn");
        document.activeElement?.blur();
        // Done: the card stays as a stub, so the next card doesn't slide under the
        // finger that just tapped. If someone else reviewed it first, the refresh
        // below greys it out the same way.
        if (ok) stub(card, `${done}: ${s.alias}, ${missionName(s.mission)}.`);
        else for (const x of card.querySelectorAll("button")) x.disabled = false;
        load();
      });
    }
    return card;
  }

  function renderQueue() {
    const list = data.queue.filter((s) => s.mission !== "handler");
    const n = list.length ? `(${list.length})` : "";
    $("[data-mz-queue-count]").textContent = n;
    $("[data-mz-nav-queue]").textContent = n;
    const waiting = new Set(list.map((s) => s.id));
    for (const [id, { card, s }] of cards) {
      if (waiting.has(id) || isStub(card)) continue;
      // Someone is typing a note in it: leave it. Their Accept or Reject will
      // say it was already reviewed, or the next refresh greys it out.
      if (card.contains(document.activeElement)) continue;
      const newer = list.some((x) => x.userId === s.userId && x.mission === s.mission);
      stub(card, newer
        ? `${s.alias} sent a newer ${missionName(s.mission)}. It’s at the end of the queue.`
        : `Reviewed by another organizer: ${s.alias}, ${missionName(s.mission)}.`);
    }
    queueEmpty?.remove();
    queueEmpty = null;
    for (const s of list) {
      if (cards.has(s.id)) continue;
      const card = reviewCard(s);
      cards.set(s.id, { card, s });
      queueRoot.append(card);
    }
    if (!list.length) queueRoot.append(queueEmpty = el("p", { class: "mz-sub", text: cards.size ? "Nothing else waiting." : "Nothing waiting." }));
    setTidy([...cards.values()].some(({ card }) => isStub(card)));
  }

  // Refresh by hand: the stubs go. The first card still waiting that is on
  // screen stays where it is.
  function tidyQueue() {
    const keep = [...cards.values()].map(({ card }) => card).find((c) => !isStub(c) && c.getBoundingClientRect().bottom > 0);
    noteAnchor(keep && keep.getBoundingClientRect().top < innerHeight ? keep : undefined);
    for (const [id, { card }] of cards) {
      if (isStub(card)) { card.remove(); cards.delete(id); }
    }
    setTidy(false);
    if (!cards.size && data && !queueEmpty) queueRoot.append(queueEmpty = el("p", { class: "mz-sub", text: "Nothing waiting." }));
  }
  tidyBtn.addEventListener("click", () => { tidyQueue(); load(); });

  // ---- Mentoring (mission 10) ------------------------------------------------------
  function renderMentoring() {
    const list = data.mentoring || [];
    $("[data-mz-mentoring-card]").hidden = !list.length;
    $("[data-mz-mentoring-count]").textContent = list.length ? `(${list.length})` : "";
    $("[data-mz-mentoring]").replaceChildren(...list.map((m) => {
      const who = el("button", { type: "button", class: "linklike", text: m.alias });
      who.addEventListener("click", () => person(m.userId));
      return el("li", {}, who, ` · ${m.discord} · mentor contacted ${ago(m.contactedAt || m.submittedAt)}`,
        m.note ? el("span", { class: "mz-waiting__note", text: m.note }) : null);
    }));
  }

  // ---- Standings, search and one participant ---------------------------------------
  function whoButton(r) {
    const sub = [r.discord, r.hidden ? "not on the board" : ""].filter(Boolean).join(" · ");
    const b = el("button", { type: "button", class: "mz-who" },
      el("span", { class: "mz-who__alias", text: r.alias }),
      sub ? el("span", { class: "mz-who__sub", text: sub }) : null,
      el("span", { class: "sr-only", text: " (history)" }));
    b.addEventListener("click", () => person(r.userId));
    return b;
  }
  function renderStandings() {
    const list = data.standings[scope];
    const rows = $("[data-mz-admin-rows]");
    if (!list.length) { rows.replaceChildren(el("tr", {}, el("td", { colspan: "5", class: "mz-empty", text: "No agents yet." }))); return; }
    rows.replaceChildren(...list.map((r) => el("tr", { class: r.hidden ? "is-hidden" : "" },
      el("td", { class: "mz-num", text: String(r.rank) }),
      el("td", { class: "mz-who-cell" }, whoButton(r)),
      el("td", { class: "mz-num", text: String(r.points) }),
      el("td", { class: "mz-num" }, `${r.done}/${r.of}`, r.bonus ? el("span", { class: "mz-who__sub", text: "+ bonus" }) : null),
      el("td", { class: "mz-num mz-col-pending", text: String(r.pending || "") }))));
  }
  for (const b of document.querySelectorAll("[data-admin-scope]")) {
    b.addEventListener("click", () => {
      scope = b.dataset.adminScope;
      for (const x of document.querySelectorAll("[data-admin-scope]")) x.setAttribute("aria-pressed", String(x === b));
      renderStandings();
    });
  }

  // Find an agent by alias or Discord name, then open their history.
  const findForm = $("[data-mz-find-form]");
  const findInput = $("[data-mz-find]");
  const findResults = $("[data-mz-find-results]");
  function findMatches() {
    const q = fold(findInput.value.trim());
    if (!q || !data) return [];
    return data.standings.all.filter((r) => fold(r.alias).includes(q) || fold(r.discord).includes(q)).slice(0, 8);
  }
  function openFound(r) {
    findInput.value = "";
    findResults.replaceChildren();
    findInput.blur();
    person(r.userId);
  }
  findInput.addEventListener("input", () => {
    const q = findInput.value.trim();
    const found = findMatches();
    findResults.replaceChildren(...found.map((r) => {
      const b = el("button", { type: "button", class: "mz-find__hit" }, el("strong", { text: r.alias }), ` · ${r.discord}`);
      b.addEventListener("click", () => openFound(r));
      return el("li", {}, b);
    }));
    if (q && !found.length) findResults.append(el("li", { class: "mz-small", text: "No agent matches that." }));
  });
  findForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const [first] = findMatches();
    if (first) openFound(first);
  });

  // Missions a mission unlocks, directly or not (08 -> 09 -> 10): taking it back takes these too.
  const unlockedBy = (id) => data.missions.filter((m) => m.requires === id).flatMap((m) => [m, ...unlockedBy(m.id)]);
  // What the agent sent, as plain text (flag, links, answers…).
  const typed = (evidence) => Object.entries(evidence || {}).filter(([k, v]) => k !== "_checks" && v !== "" && v !== null && v !== undefined)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v && typeof v === "object" ? JSON.stringify(v) : String(v)}`).join(" · ");
  const SUB_STATUS = { accepted: "accepted", pending: "waiting for review", rejected: "rejected", wrong: "wrong", mentored: "mentor contacted", superseded: "replaced by a newer one" };

  const box = $("[data-mz-person]");
  async function person(userId, { scroll = true } = {}) {
    const { ok, body } = await api(`/api/ctf/admin/participant?id=${encodeURIComponent(userId)}`);
    if (!ok) { notify(body.message || "Couldn’t load that agent.", "warn"); return; }
    const p = body.participant;
    const refresh = async () => { await load(); person(userId, { scroll: false }); };
    const completions = [...body.completions].sort((a, b) => missionOrder(a.mission) - missionOrder(b.mission));
    const done = completions.map((c) => {
      const revoke = el("button", { type: "button", class: "mz-mini", text: "Take back" });
      revoke.addEventListener("click", async () => {
        const has = new Set(completions.map((x) => x.mission));
        const after = unlockedBy(c.mission).filter((m) => has.has(m.id)).map((m) => `${m.n} ${m.title}`);
        const also = after.length ? ` This also takes back ${after.join(" and ")}, which it unlocked.` : "";
        const why = prompt(`Take back ${missionName(c.mission)} from ${p.alias}?${also} Tell them why (optional):`);
        if (why === null) return;
        const res = await api("/api/ctf/admin/revoke", { method: "POST", body: { userId, mission: c.mission, note: why } });
        notify(res.ok ? `Points taken back${res.body.alsoRevoked?.length ? ` (with ${res.body.alsoRevoked.length} later mission${res.body.alsoRevoked.length > 1 ? "s" : ""})` : ""}.` : res.body.message || "Couldn’t do that.", res.ok ? "ok" : "warn");
        refresh();
      });
      return el("li", {}, el("span", { text: `${missionName(c.mission)}: ${c.points} pts, sent ${when(c.submitted_at)}${c.during_event ? "" : " (not live)"}` }), " ", revoke);
    });
    const subs = body.submissions.map((s) => {
      const sent = typed(s.evidence);
      return el("li", {},
        el("strong", { text: `${missionName(s.mission)} · ${SUB_STATUS[s.status] || s.status}` }), ` · ${when(s.submitted_at)}`,
        sent ? el("span", { class: "mz-typed", text: `Sent: ${sent}` }) : null,
        s.note ? el("span", { class: "mz-typed", text: `Note: ${s.note}` }) : null);
    });

    // Moderation: a new alias, or a neutral one. Both show on the board at its next update.
    const rename = el("button", { type: "button", class: "btn btn--outline mz-btn mz-btn--sm", text: "Rename" });
    rename.addEventListener("click", async () => {
      const alias = prompt(`New alias for ${p.alias}. The leaderboard shows it within a few seconds.`, p.alias);
      if (alias === null || alias.trim() === p.alias) return;
      const res = await api("/api/ctf/admin/participant", { method: "PUT", body: { userId, alias } });
      notify(res.ok ? `Renamed ${p.alias} to ${res.body.alias}.` : res.body.message || "Couldn’t rename them.", res.ok ? "ok" : "warn");
      if (res.ok) refresh();
    });
    const reset = el("button", { type: "button", class: "btn btn--outline mz-btn mz-btn--sm", text: "Reset alias" });
    reset.addEventListener("click", async () => {
      if (!confirm(`Replace “${p.alias}” with a neutral alias like agent-7k2m? The leaderboard shows it within a few seconds.`)) return;
      const res = await api("/api/ctf/admin/participant", { method: "PUT", body: { userId, reset: true } });
      notify(res.ok ? `${p.alias} is now ${res.body.alias}.` : res.body.message || "Couldn’t reset the alias.", res.ok ? "ok" : "warn");
      if (res.ok) refresh();
    });
    const close = el("button", { type: "button", class: "mz-mini", text: "Close" });
    close.addEventListener("click", () => { box.hidden = true; });

    box.replaceChildren(
      el("div", { class: "mz-person__head" }, el("h3", { class: "mz-h3", text: p.alias }), close),
      el("p", { class: "mz-small", text: `${p.discord} · Handler code ${p.handlerCode}${p.githubLogin ? ` · GitHub @${p.githubLogin}` : ""} · ${p.onLeaderboard ? "on the leaderboard" : "unranked"} · ${p.announce ? "announcements OK" : "no announcements"}` }),
      el("div", { class: "mz-inline__btns mz-mt-sm" }, rename, reset),
      el("h4", { text: "Verified" }), done.length ? el("ul", { class: "mz-list" }, ...done) : el("p", { class: "mz-small", text: "Nothing yet." }),
      el("h4", { text: "Submissions, newest first" }), subs.length ? el("ol", { class: "mz-list" }, ...subs) : el("p", { class: "mz-small", text: "None." }));
    box.dataset.user = userId;
    box.hidden = false;
    if (scroll) box.scrollIntoView({ block: "start" });
  }

  // ---- Audit log, Discord posts ---------------------------------------------------
  const DECISION = { accept: "accepted", reject: "rejected", mentor: "mentor contacted" };
  function auditText(a) {
    const d = a.detail && typeof a.detail === "object" ? a.detail : {};
    const who = a.alias || (a.target?.startsWith("deleted:") ? "a removed agent" : a.target || "");
    const mission = a.mission ? missionName(a.mission) : "";
    const note = d.note ? ` · note: “${d.note}”` : "";
    switch (a.action) {
      case "phase": return `phase · ${a.target}${d.from ? ` (was ${d.from})` : ""}`;
      case "missions_off": return `paused missions · ${Array.isArray(a.detail) && a.detail.length ? a.detail.map(missionName).join(", ") : "none"}`;
      case "pr_since": return `PR start · ${a.target ? ctWhen(Number(a.target)) : "back to the default (midnight on Dec 12)"}`;
      case "accept": case "reject": case "mentor":
        return `${DECISION[a.action]} · ${who} · ${mission}${d.code ? ` · code ${d.code}` : ""}${note}`;
      case "revoke": return `took back · ${who} · ${mission}${Array.isArray(d.with) && d.with.length ? ` (with ${d.with.map(missionName).join(", ")})` : ""}${note}`;
      case "rename": return d.from ? `${d.reset ? "reset the alias" : "renamed"} · ${d.from} → ${d.to}` : `renamed · ${who}`;
      case "export": return `exported the CSV${typeof d.rows === "number" ? ` · ${d.rows} agents` : ""}`;
      case "post_standings": return `posted the ${a.target === "all" ? "all-time" : "event"} top 10 to Discord`;
      default: return [a.action, who, mission, a.detail ? Object.entries(d).map(([k, v]) => `${k}: ${v}`).join(", ") : ""].filter(Boolean).join(" · ");
    }
  }
  // Older pages, once someone asks for them. Entries never change, except that
  // "Remove your data" blanks some; the newest page always comes fresh.
  // Once older pages are open, every entry seen is kept, so the ones that slide
  // out of the newest page as new actions come in stay listed. Fresh copies
  // replace kept ones, so a blanked entry shows blanked.
  const olderAudit = new Map();
  let olderMore = false;
  const auditMoreBtn = $("[data-mz-audit-more]");
  function renderAudit() {
    let rows = data.audit;
    if (olderAudit.size) {
      for (const a of data.audit) olderAudit.set(a.id, a);
      rows = [...olderAudit.values()].sort((a, b) => b.id - a.id);
    }
    $("[data-mz-audit]").replaceChildren(...rows.map((a) =>
      el("li", { text: `${when(a.at)} · ${a.admin || "?"} · ${auditText(a)}` })));
    auditMoreBtn.hidden = !(olderAudit.size ? olderMore : data.auditMore);
  }
  auditMoreBtn.addEventListener("click", async () => {
    const shown = [...data.audit, ...olderAudit.values()];
    if (!shown.length) return;
    auditMoreBtn.disabled = true;
    const { ok, body } = await api(`/api/ctf/admin/audit?before=${Math.min(...shown.map((a) => a.id))}`);
    auditMoreBtn.disabled = false;
    if (!ok) { notify(body.message || "Couldn’t load older entries.", "warn"); return; }
    // What was on screen when the button was pressed stays, even if a refresh
    // moved the newest page on while this page was loading.
    for (const a of [...shown, ...body.audit]) if (!olderAudit.has(a.id)) olderAudit.set(a.id, a);
    olderMore = body.more;
    if (!body.audit.length) olderMore = false;
    renderAudit();
  });

  for (const b of document.querySelectorAll("[data-mz-post]")) {
    b.addEventListener("click", async () => {
      b.disabled = true;
      const { ok, body } = await api("/api/ctf/admin/announce", { method: "POST", body: { scope: b.dataset.mzPost } });
      notify(ok ? "Posted to #ctf-leaderboard." : body.message || "Couldn’t post.", ok ? "ok" : "warn");
      b.disabled = false;
      load();
    });
  }

  $("[data-mz-refresh]").addEventListener("click", () => { tidyQueue(); load(); });
  ready.then(load);
  setInterval(() => { if (document.visibilityState === "visible") load(); }, 20000);
})();
