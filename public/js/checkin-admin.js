// Organizer desk: the kickoff check-ins from /agenda/. The API refuses anyone who
// isn't an organizer (CTF_ADMIN_IDS); ctf-admin.js shows the sign-in message then.
(() => {
  const card = document.querySelector("[data-ci-admin]");
  if (!card) return;
  const rows = card.querySelector("[data-ci-rows]");
  const count = card.querySelector("[data-ci-count]");
  const summary = card.querySelector("[data-ci-summary]");
  let last = null;
  summary.tabIndex = -1; // focus lands here when the last row is removed
  let refocus = null; // after a Remove: the row id whose button should get focus

  const td = (text, cls) => {
    const cell = document.createElement("td");
    if (cls) cell.className = cls;
    cell.textContent = text;
    return cell;
  };
  const time = (t) => new Date(t * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const said = (r) => (r.rsvp === "yes" ? "Yes" : r.rsvp === "no" ? "Not yet" : "Didn’t answer");

  function render(data) {
    last = data;
    const c = data.counts;
    count.textContent = String(c.total);
    summary.textContent = c.total
      ? `${c.total} checked in · ${c.rsvpYes} said they RSVP’d · ${c.rsvpNo} hadn’t yet · ${c.unanswered} didn’t answer. Updates every 30 seconds.`
      : "No one has checked in yet. Updates every 30 seconds.";
    // Rebuilding the rows drops focus, so put it back on the same row's button
    // (or, after a Remove, the next row's), not the top of the page.
    const had = rows.contains(document.activeElement) ? document.activeElement.closest("tr")?.dataset.id : null;
    const want = refocus ?? had;
    refocus = null;
    rows.replaceChildren(...data.rows.map((r) => {
      const tr = document.createElement("tr");
      tr.dataset.id = String(r.id);
      const del = document.createElement("button");
      del.type = "button";
      del.className = "ci-del";
      del.textContent = "Remove";
      del.setAttribute("aria-label", `Remove ${r.name}`);
      del.addEventListener("click", () => remove(r, del));
      const action = document.createElement("td");
      action.append(del);
      tr.append(td(r.name), td(time(r.at)), td(said(r), r.rsvp === "no" ? "ci-no" : ""), action);
      return tr;
    }));
    if (want != null) {
      const button = rows.querySelector(`tr[data-id="${CSS.escape(String(want))}"] .ci-del`) || rows.querySelector(".ci-del");
      (button || summary).focus({ preventScroll: false });
    }
  }

  async function load() {
    let res;
    try {
      res = await fetch("/api/checkin/admin", { credentials: "same-origin", cache: "no-store" });
    } catch {
      if (last) summary.textContent = "Couldn’t refresh just now. Showing the last list; retrying…";
      return;
    }
    if (res.status === 401 || res.status === 403) {
      card.hidden = true;
      return;
    }
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) {
      summary.textContent = (body && body.message) || "Couldn’t load the check-ins just now.";
      return;
    }
    card.hidden = false;
    render(body);
  }

  async function remove(r, button) {
    if (!confirm(`Remove ${r.name} from the check-in list?`)) return;
    button.disabled = true;
    let res;
    try {
      res = await fetch(`/api/checkin/admin?id=${encodeURIComponent(r.id)}`, { method: "DELETE", credentials: "same-origin" });
    } catch {
      button.disabled = false;
      summary.textContent = "Couldn’t reach the server. Try again.";
      return;
    }
    if (!res.ok && res.status !== 404) {
      button.focus();
      button.disabled = false;
      const body = await res.json().catch(() => ({}));
      summary.textContent = body.message || "Couldn’t remove it. Try again.";
      return;
    }
    const tr = button.closest("tr");
    const next = tr.nextElementSibling || tr.previousElementSibling;
    refocus = next ? next.dataset.id : "";
    load();
  }

  const refresh = document.querySelector("[data-mz-refresh]");
  if (refresh) refresh.addEventListener("click", load);
  load();
  setInterval(() => { if (!document.hidden) load(); }, 30000);
})();
