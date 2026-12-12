// Mission Zero organizer desk. Organizers are listed in CTF_ADMIN_IDS; the API
// refuses everyone else, so this page only decides what to draw.
(() => {
  const { ready, signInUrl, notify } = window.OWASPAuth;
  const $ = (sel, root = document) => root.querySelector(sel);
  const gate = $("[data-mz-gate]");
  const main = $("[data-mz-admin]");
  let data = null;
  let scope = "event";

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
  const missionName = (id) => {
    const m = data?.missions.find((x) => x.id === id);
    return m ? `${m.n} ${m.title}` : id;
  };

  async function api(path, { method = "GET", body } = {}) {
    const res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const out = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, body: out };
  }

  // ---- Loading -----------------------------------------------------------------
  async function load() {
    const { ok, status, body } = await api("/api/ctf/admin/overview").catch(() => ({ ok: false, status: 0, body: {} }));
    if (!ok) {
      main.hidden = true;
      gate.hidden = false;
      gate.replaceChildren();
      if (status === 401) gate.append("Sign in with Discord first. ", el("a", { href: signInUrl(null, "/ctf/admin/"), text: "Sign in" }));
      else if (status === 403) gate.textContent = "This page is for Mission Zero organizers. Ask Damian to add your Discord id to CTF_ADMIN_IDS.";
      else gate.textContent = body.message || "The organizer desk isn’t available right now.";
      return;
    }
    data = body;
    gate.hidden = true;
    main.hidden = false;
    renderEvent();
    renderQueue();
    renderStandings();
    renderAudit();
    const c = data.counts;
    $("[data-mz-counts]").textContent = `${c.participants} agents · ${c.completions} missions verified · ${c.pending} waiting · ${c.submissions} submissions in all`;
  }

  // ---- Event settings ------------------------------------------------------------
  let eventDirty = false; // unsaved changes in the event form survive refreshes
  $("[data-mz-event-form]").addEventListener("input", () => { eventDirty = true; });
  function renderEvent() {
    const form = $("[data-mz-event-form]");
    if (eventDirty || form.contains(document.activeElement)) return;
    for (const r of form.querySelectorAll("input[name=phase]")) r.checked = r.value === data.event.phase;
    $("[data-mz-disabled]").replaceChildren(...data.missions.map((m) =>
      el("label", {}, el("input", { type: "checkbox", name: "disabled", value: m.id, checked: data.event.disabled.includes(m.id) }), ` ${m.n} ${m.title}`)));
    const pr = form.prSince;
    if (data.event.prSince) {
      const d = new Date(data.event.prSince * 1000);
      pr.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    } else pr.value = "";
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

  $("[data-mz-event-form]").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const phase = form.querySelector("input[name=phase]:checked")?.value;
    const disabled = [...form.querySelectorAll("input[name=disabled]:checked")].map((i) => i.value);
    const prSince = form.prSince.value ? Math.floor(new Date(form.prSince.value).getTime() / 1000) : null;
    if (phase !== data.event.phase && !confirm(`Switch Mission Zero to “${phase}”?`)) return;
    const { ok, body } = await api("/api/ctf/admin/event", { method: "PUT", body: { phase, disabled, prSince } });
    notify(ok ? "Event settings saved." : body.message || "Couldn’t save.", ok ? "ok" : "warn");
    if (ok) eventDirty = false;
    document.activeElement?.blur();
    load();
  });

  // ---- Handler codes ---------------------------------------------------------------
  const codeForm = $("[data-mz-code-form]");
  const codeResult = $("[data-mz-code-result]");
  const STATUS = { done: "already approved", pending: "pressed “I sent it”", not_sent: "hasn’t pressed “I sent it” yet" };
  async function code(method) {
    const value = codeForm.code.value.trim();
    if (!value) return;
    const { ok, body } = method === "GET"
      ? await api(`/api/ctf/admin/handler?code=${encodeURIComponent(value)}`)
      : await api("/api/ctf/admin/handler", { method: "POST", body: { code: value } });
    if (!ok) { codeResult.textContent = body.message || "Couldn’t check that code."; return; }
    codeResult.textContent = method === "GET"
      ? `${body.code}: ${body.alias} · ${body.discord} · ${STATUS[body.status]}`
      : `Approved ${body.code} for ${body.alias}. Mission 09 is open for them.`;
    if (method === "POST") { codeForm.code.value = ""; load(); }
  }
  $("[data-mz-code-lookup]").addEventListener("click", () => code("GET"));
  codeForm.addEventListener("submit", (e) => { e.preventDefault(); code("POST"); });

  // ---- Review queue ---------------------------------------------------------------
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

  function renderQueue() {
    const root = $("[data-mz-queue]");
    $("[data-mz-queue-count]").textContent = data.queue.length ? `(${data.queue.length})` : "";
    if (root.contains(document.activeElement)) return; // don't wipe a note being typed
    if (!data.queue.length) { root.replaceChildren(el("p", { class: "mz-sub", text: "Nothing waiting. 🎉" })); return; }
    root.replaceChildren(...data.queue.map((s) => {
      const note = el("input", { type: "text", maxlength: 300, placeholder: "Note to the agent (optional)", "aria-label": `Note for ${s.alias}` });
      const card = el("article", { class: "mz-review" },
        el("header", {},
          el("strong", { text: `${missionName(s.mission)}` }),
          el("span", { text: ` · ${s.alias} · ${s.discord}${s.mission === "handler" ? ` · ${s.handlerCode}` : ""}${s.githubLogin ? ` · GitHub @${s.githubLogin}` : ""}` }),
          el("span", { class: "mz-small", text: ` · sent ${when(s.submittedAt)}${s.duringEvent ? "" : " (not live)"}` })),
        s.note ? el("p", { class: "mz-small", text: s.note }) : null,
        evidenceList(s.evidence),
        el("div", { class: "mz-review__actions" }, note,
          el("button", { type: "button", class: "btn btn--dark btn--sm mz-save", "data-decide": "accept", text: "Accept" }),
          el("button", { type: "button", class: "btn btn--outline mz-btn mz-btn--sm", "data-decide": "reject", text: "Reject" })));
      for (const b of card.querySelectorAll("[data-decide]")) {
        b.addEventListener("click", async () => {
          if (b.dataset.decide === "reject" && !note.value.trim() && !confirm("Reject without a note? The agent will see a generic message.")) return;
          for (const x of card.querySelectorAll("button")) x.disabled = true;
          const { ok, body } = await api("/api/ctf/admin/review", { method: "POST", body: { id: s.id, decision: b.dataset.decide, note: note.value } });
          notify(ok ? `${b.dataset.decide === "accept" ? "Accepted" : "Rejected"}: ${s.alias}, ${missionName(s.mission)}.` : body.message || "Couldn’t save.", ok ? "ok" : "warn");
          document.activeElement?.blur();
          load();
        });
      }
      return card;
    }));
  }

  // ---- Standings and one participant ----------------------------------------------
  function renderStandings() {
    const list = data.standings[scope];
    $("[data-mz-admin-rows]").replaceChildren(...list.map((r) => {
      const btn = el("button", { type: "button", class: "linklike", text: "History" });
      btn.addEventListener("click", () => person(r.userId));
      return el("tr", { class: r.hidden ? "is-hidden" : "" },
        el("td", { text: String(r.rank) }),
        el("td", { text: r.hidden ? `${r.alias} (not on board)` : r.alias }),
        el("td", { text: String(r.points) }),
        el("td", { text: `${r.done}/${r.of}${r.bonus ? " + bonus" : ""}` }),
        el("td", { text: String(r.pending || "") }),
        el("td", {}, btn));
    }));
  }
  for (const b of document.querySelectorAll("[data-admin-scope]")) {
    b.addEventListener("click", () => {
      scope = b.dataset.adminScope;
      for (const x of document.querySelectorAll("[data-admin-scope]")) x.setAttribute("aria-pressed", String(x === b));
      renderStandings();
    });
  }

  async function person(userId) {
    const box = $("[data-mz-person]");
    const { ok, body } = await api(`/api/ctf/admin/participant?id=${encodeURIComponent(userId)}`);
    if (!ok) { notify(body.message || "Couldn’t load that agent.", "warn"); return; }
    const p = body.participant;
    const done = body.completions.map((c) => {
      const revoke = el("button", { type: "button", class: "linklike", text: "take back" });
      revoke.addEventListener("click", async () => {
        const why = prompt(`Take back ${missionName(c.mission)} from ${p.alias}? Tell them why (optional):`);
        if (why === null) return;
        const res = await api("/api/ctf/admin/revoke", { method: "POST", body: { userId, mission: c.mission, note: why } });
        notify(res.ok ? "Points taken back." : res.body.message || "Couldn’t do that.", res.ok ? "ok" : "warn");
        await load();
        person(userId);
      });
      return el("li", {}, `${missionName(c.mission)}: ${c.points} pts, sent ${when(c.submitted_at)}${c.during_event ? "" : " (not live)"} · `, revoke);
    });
    const subs = body.submissions.map((s) => el("li", {},
      el("strong", { text: `${missionName(s.mission)} · ${s.status}` }), ` · ${when(s.submitted_at)}${s.note ? ` · ${s.note}` : ""}`));
    const close = el("button", { type: "button", class: "linklike", text: "Close" });
    close.addEventListener("click", () => { box.hidden = true; });
    box.replaceChildren(
      el("h3", { class: "mz-h3", text: `${p.alias} · ${p.discord}` }),
      el("p", { class: "mz-small", text: `Handler code ${p.handlerCode}${p.githubLogin ? ` · GitHub @${p.githubLogin}` : ""} · ${p.onLeaderboard ? "on the leaderboard" : "unranked"} · ${p.announce ? "announcements OK" : "no announcements"}` }),
      el("h4", { text: "Verified" }), done.length ? el("ul", { class: "mz-list" }, ...done) : el("p", { class: "mz-small", text: "Nothing yet." }),
      el("h4", { text: "Submissions" }), subs.length ? el("ol", { class: "mz-list" }, ...subs) : el("p", { class: "mz-small", text: "None." }),
      close);
    box.hidden = false;
    box.scrollIntoView({ block: "nearest" });
  }

  // ---- Audit log, Discord posts ---------------------------------------------------
  function renderAudit() {
    $("[data-mz-audit]").replaceChildren(...data.audit.map((a) =>
      el("li", { text: `${when(a.at)} · ${a.admin || "?"} · ${a.action}${a.target ? ` · ${a.target}` : ""}${a.detail ? ` · ${JSON.stringify(a.detail)}` : ""}` })));
  }

  for (const b of document.querySelectorAll("[data-mz-post]")) {
    b.addEventListener("click", async () => {
      b.disabled = true;
      const { ok, body } = await api("/api/ctf/admin/announce", { method: "POST", body: { scope: b.dataset.mzPost } });
      notify(ok ? "Posted to #ctf-leaderboard." : body.message || "Couldn’t post.", ok ? "ok" : "warn");
      b.disabled = false;
      load();
    });
  }

  $("[data-mz-refresh]").addEventListener("click", load);
  ready.then(load);
  setInterval(() => { if (document.visibilityState === "visible") load(); }, 20000);
})();
