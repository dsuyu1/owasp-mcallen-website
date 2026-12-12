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

  const full = $("[data-mz-full]");
  if (!document.fullscreenEnabled) full.hidden = true;
  full.addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else $("[data-mz-board]").requestFullscreen?.();
  });
  document.addEventListener("fullscreenchange", () => { full.textContent = document.fullscreenElement ? "Exit full screen" : "Full screen"; });

  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tick(); });
  setScope(scope);
})();
