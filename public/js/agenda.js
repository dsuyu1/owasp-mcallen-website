// Kickoff agenda page: what's on now and next, and sharing. The map is js/campus-map.js.
(() => {
  const EV = window.OWASPEvent;

  // ---------------------------------------------------------------- schedule
  const items = [...document.querySelectorAll("[data-session]")];
  const title = document.querySelector("[data-now-title]");
  const meta = document.querySelector("[data-now-meta]");
  const nowBox = document.querySelector("[data-now]");

  const roomText = (s) => (s.room ? `Room ${s.room}` : "");
  function inText(ms) {
    const min = Math.max(1, Math.ceil(ms / 60000));
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }

  function renderSchedule() {
    if (!EV) return;
    const now = new Date();
    const { phase, today, current, next } = EV.status(now);
    for (const li of items) {
      const s = EV.sessions[Number(li.dataset.session)];
      if (!s) continue;
      const isNow = s === current;
      li.classList.toggle("is-past", now >= s.to);
      li.classList.toggle("is-now", isNow);
      li.classList.toggle("is-next", !isNow && s === next && phase === "during");
      if (isNow) li.style.setProperty("--done", String((now - s.from) / (s.to - s.from)));
      li.toggleAttribute("aria-current", isNow);
    }
    if (!nowBox) return;
    nowBox.dataset.phase = phase;
    if (phase === "before") {
      title.textContent = "Doors open at 8:00 AM in Room 1.202";
      meta.textContent = today
        ? `Starts in ${inText(EV.START - now)}. Breakfast tacos and coffee while you meet everyone.`
        : "Saturday, December 12. Breakfast tacos and coffee while you meet everyone.";
    } else if (phase === "during" && current) {
      title.textContent = current.title;
      const after = next ? `Next at ${EV.clock(next.start)}: ${next.title}${next.room ? ` (Room ${next.room})` : ""}` : "";
      meta.textContent = [`Now until ${EV.clock(current.end)}`, roomText(current), after].filter(Boolean).join(" · ");
    } else if (phase === "during" && next) {
      title.textContent = next.title;
      meta.textContent = [`Next at ${EV.clock(next.start)}, in ${inText(next.from - now)}`, roomText(next)].filter(Boolean).join(" · ");
    } else {
      title.textContent = "Thanks for coming to the kickoff!";
      meta.textContent = "Follow a project or volunteer at owaspmcallen.org/projects.";
    }
  }
  renderSchedule();
  setInterval(renderSchedule, 15000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) renderSchedule(); });

  // ---------------------------------------------------------------- share
  const URL_TO_SHARE = "https://owaspmcallen.org/agenda/";
  const shareStatus = document.querySelector("[data-share-status]");
  const note = (t) => { if (shareStatus) shareStatus.textContent = t; };
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(URL_TO_SHARE);
      note("Link copied. Paste it anywhere.");
    } catch {
      note(`Copy this link: ${URL_TO_SHARE}`);
    }
  }
  document.querySelector("[data-copy]")?.addEventListener("click", copyLink);
  document.querySelector("[data-share]")?.addEventListener("click", async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "OWASP McAllen kickoff", text: "Agenda and map for the OWASP McAllen kickoff, Sat Dec 12, 8 AM to noon at STC Pecan Campus.", url: URL_TO_SHARE });
        note("");
      } catch (e) {
        if (e?.name !== "AbortError") copyLink();
      }
    } else copyLink();
  });

  // ---------------------------------------------------------------- phone tabs
  // Highlight the tab for the section on screen. A tapped tab stays lit while the
  // page scrolls to it, so the highlight doesn't flicker through the sections between.
  const dock = document.querySelector(".ag-dock");
  if (dock) {
    const tabs = [...dock.querySelectorAll('a[href^="#"]')]
      .map((a) => ({ a, section: document.getElementById(a.getAttribute("href").slice(1)) }))
      .filter((t) => t.section);
    let held = null;
    let holdTimer = 0;
    let queued = false;
    const light = (on) => tabs.forEach((t) => (t === on ? t.a.setAttribute("aria-current", "location") : t.a.removeAttribute("aria-current")));
    function spy() {
      queued = false;
      if (held) return;
      // Just below the nav on tall screens, so a short section like Check in can be current.
      const line = Math.min(innerHeight * 0.4, 260);
      let on = null;
      for (const t of tabs) if (t.section.getBoundingClientRect().top <= line) on = t;
      // At the very bottom the last section may never reach the line.
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && tabs.length) on = tabs[tabs.length - 1];
      light(on);
    }
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(spy); } };
    const release = () => { held = null; clearTimeout(holdTimer); queue(); };
    for (const t of tabs) {
      t.a.addEventListener("click", () => {
        held = t;
        light(t);
        clearTimeout(holdTimer);
        holdTimer = setTimeout(release, 1200);
      });
    }
    addEventListener("scroll", queue, { passive: true });
    addEventListener("scrollend", () => { if (held) release(); });
    addEventListener("resize", queue);
    spy();
  }
})();
