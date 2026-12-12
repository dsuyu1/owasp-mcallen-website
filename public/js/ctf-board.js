// Mission Zero leaderboard: polls /api/ctf/leaderboard every 12 seconds while
// the page is visible. Aliases and points only.
(() => {
  const $ = (sel) => document.querySelector(sel);
  const rows = $("[data-mz-rows]");
  const note = $("[data-mz-scope-note]");
  const updated = $("[data-mz-updated]");
  const NOTES = {
    event: "Points sent while the event is live. Verified missions only; anything waiting for review shows as pending.",
    all: "Every verified point, including missions finished after the kickoff.",
  };
  let scope = new URLSearchParams(location.search).get("scope") === "all" ? "all" : "event";
  let timer;

  const cell = (text, cls) => {
    const td = document.createElement("td");
    if (cls) td.className = cls;
    td.textContent = text;
    return td;
  };

  function render(data) {
    if (!data.rows.length) {
      const tr = document.createElement("tr");
      const td = cell(data.phase === "registration" ? "Scores appear here once Mission Zero starts." : "No verified points yet.", "mz-empty");
      td.colSpan = 5;
      tr.append(td);
      rows.replaceChildren(tr);
    } else {
      rows.replaceChildren(...data.rows.map((r) => {
        const tr = document.createElement("tr");
        if (r.rank <= 3) tr.dataset.top = String(r.rank);
        const who = document.createElement("td");
        who.className = "mz-alias";
        who.textContent = r.alias;
        if (r.bonus) {
          const b = document.createElement("span");
          b.className = "mz-tag";
          b.textContent = "bonus";
          who.append(" ", b);
        }
        // Phones hide the Missions and pending columns and show this line under the alias instead.
        const meta = document.createElement("span");
        meta.className = "mz-meta-inline";
        meta.textContent = `${r.done}/${r.of}\u00a0missions${r.pending ? ` · ${r.pending}\u00a0pending` : ""}`;
        who.append(meta);
        tr.append(cell(String(r.rank), "mz-rank"), who, cell(r.points.toLocaleString(), "mz-num"), cell(`${r.done}/${r.of}`, "mz-num"),
          cell(r.pending ? `${r.pending} pending` : "", "mz-pending"));
        return tr;
      }));
    }
    updated.textContent = `Updated ${new Date(data.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}`;
  }

  let seq = 0; // only the newest request draws, so a slow answer for the other tab is dropped
  async function tick() {
    clearTimeout(timer);
    const mine = ++seq;
    try {
      const res = await fetch(`/api/ctf/leaderboard?scope=${scope}`, { credentials: "same-origin" });
      const data = res.ok ? await res.json() : null;
      if (mine !== seq) return;
      if (data) render(data);
      else updated.textContent = "Couldn’t update the standings. Retrying…";
    } catch {
      if (mine !== seq) return;
      updated.textContent = "Offline. Retrying…";
    }
    if (document.visibilityState === "visible") timer = setTimeout(tick, 12000);
  }

  function setScope(next) {
    scope = next;
    for (const b of document.querySelectorAll("[data-scope]")) b.setAttribute("aria-pressed", String(b.dataset.scope === scope));
    note.textContent = NOTES[scope];
    const url = new URL(location.href);
    if (scope === "all") url.searchParams.set("scope", "all"); else url.searchParams.delete("scope");
    history.replaceState(null, "", url);
    tick();
  }
  for (const b of document.querySelectorAll("[data-scope]")) b.addEventListener("click", () => setScope(b.dataset.scope));

  // Full screen on the projector: the standings scroll slowly down, wait at the
  // bottom, and start again from the top, so every agent sees their row. With
  // reduced motion they turn one page at a time instead.
  const box = $(".mz-board__table");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const SPEED = 40; // pixels a second
  const PAUSE_TOP = 6000, PAUSE_END = 4000, PAGE_MS = 10000;
  let raf = 0, pager = 0;
  function stopScroll() {
    cancelAnimationFrame(raf);
    clearInterval(pager);
    raf = pager = 0;
    box.scrollTop = 0;
  }
  function startScroll() {
    stopScroll();
    if (reduce.matches) {
      pager = setInterval(() => {
        const max = box.scrollHeight - box.clientHeight;
        const head = box.querySelector("thead")?.offsetHeight || 0;
        box.scrollTop = box.scrollTop >= max - 1 ? 0 : Math.min(max, box.scrollTop + box.clientHeight - head);
      }, PAGE_MS);
      return;
    }
    let pos = 0, last = 0, wait = performance.now() + PAUSE_TOP;
    const step = (t) => {
      raf = requestAnimationFrame(step);
      const dt = last ? Math.min(t - last, 100) : 0;
      last = t;
      const max = box.scrollHeight - box.clientHeight;
      if (max <= 0) { pos = 0; box.scrollTop = 0; return; }
      if (t < wait) return;
      if (pos >= max) { pos = 0; box.scrollTop = 0; wait = t + PAUSE_TOP; return; }
      pos = Math.min(max, pos + (SPEED * dt) / 1000);
      box.scrollTop = pos;
      if (pos >= max) wait = t + PAUSE_END;
    };
    raf = requestAnimationFrame(step);
  }

  const full = $("[data-mz-full]");
  if (!document.fullscreenEnabled) full.hidden = true;
  full.addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else $("[data-mz-board]").requestFullscreen?.();
  });
  document.addEventListener("fullscreenchange", () => {
    full.textContent = document.fullscreenElement ? "Exit full screen" : "Full screen";
    if (document.fullscreenElement) startScroll(); else stopScroll();
  });
  reduce.addEventListener?.("change", () => { if (document.fullscreenElement) startScroll(); });

  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tick(); });
  setScope(scope);
})();
