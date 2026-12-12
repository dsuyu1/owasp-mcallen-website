// Kickoff agenda page: what's on now and next, the campus map, and sharing.
(() => {
  const EV = window.OWASPEvent;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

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

  // ---------------------------------------------------------------- map
  const box = document.querySelector("[data-cmap]");
  const svg = box?.querySelector("svg");
  if (svg) {
    const W = Number(svg.dataset.w);
    const H = Number(svg.dataset.h);
    const [latMin, lonMin, latMax, lonMax] = svg.dataset.bounds.split(",").map(Number);
    const [tx, ty] = svg.dataset.target.split(",").map(Number);
    const KX = 111320 * Math.cos((((latMin + latMax) / 2) * Math.PI) / 180);
    const KY = 110574;
    const MIN_W = 80;
    const MAX_W = W * 1.3;
    const tip = box.querySelector("[data-cmap-tip]");
    const hint = box.querySelector("[data-cmap-hint]");
    const status = document.querySelector("[data-cmap-status]");
    const me = svg.querySelector(".cmap__me");
    const meAcc = svg.querySelector(".cmap__me-acc");
    const fullBtn = box.querySelector("[data-cmap-full]");
    const locateBtn = box.querySelector("[data-cmap-locate]");

    let view = { x: tx, y: ty, w: 400 }; // centre and width, in metres
    let anim = 0;

    const rect = () => svg.getBoundingClientRect();
    const clampView = () => {
      view.w = Math.min(MAX_W, Math.max(MIN_W, view.w));
      view.x = Math.min(W, Math.max(0, view.x));
      view.y = Math.min(H, Math.max(0, view.y));
    };
    function apply() {
      clampView();
      const r = rect();
      if (!r.width || !r.height) return;
      const h = (view.w * r.height) / r.width;
      svg.setAttribute("viewBox", `${(view.x - view.w / 2).toFixed(2)} ${(view.y - h / 2).toFixed(2)} ${view.w.toFixed(2)} ${h.toFixed(2)}`);
      // Labels and the pin keep their size on screen as you zoom.
      svg.style.setProperty("--k", String(view.w / r.width));
    }
    // Fit a box into the part of the map the buttons on the right don't cover.
    const SIDE = 70;
    function fitted(x0, y0, x1, y1) {
      const r = rect();
      const free = Math.max(120, r.width - SIDE);
      const w = Math.max(((x1 - x0) * r.width) / free, ((y1 - y0) * r.width) / r.height);
      return { x: (x0 + x1) / 2 + (SIDE / 2) * (w / r.width), y: (y0 + y1) / 2, w };
    }
    function go(to, animate = true) {
      cancelAnimationFrame(anim);
      if (!animate || reduceMotion.matches) { view = { ...to }; apply(); return; }
      const from = { ...view };
      const t0 = performance.now();
      const step = (t) => {
        const p = Math.min(1, (t - t0) / 380);
        const e = 1 - Math.pow(1 - p, 3);
        view = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w * Math.pow(to.w / from.w, e) };
        apply();
        if (p < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    }
    // The opening view: Building V with Pecan Blvd. above it; wider screens see more campus.
    const home = () => (rect().width < 600 ? fitted(tx - 120, ty - 95, tx + 120, ty + 85) : fitted(tx - 330, ty - 105, tx + 300, ty + 150));
    go(home(), false);

    // Point on screen -> map units
    function toMap(px, py) {
      const r = rect();
      const h = (view.w * r.height) / r.width;
      return { x: view.x - view.w / 2 + ((px - r.left) / r.width) * view.w, y: view.y - h / 2 + ((py - r.top) / r.height) * h };
    }
    function zoomAt(factor, px, py) {
      cancelAnimationFrame(anim);
      const before = toMap(px, py);
      view.w *= factor;
      clampView();
      const after = toMap(px, py);
      view.x += before.x - after.x;
      view.y += before.y - after.y;
      apply();
    }
    function panBy(dxPx, dyPx) {
      cancelAnimationFrame(anim);
      const k = view.w / rect().width;
      view.x -= dxPx * k;
      view.y -= dyPx * k;
      apply();
    }

    // Tap a building for its name.
    function showTip(el, px, py) {
      const name = el?.dataset?.name;
      if (!name) { tip.hidden = true; return; }
      const letter = el.dataset.letter;
      tip.replaceChildren();
      const strong = document.createElement("strong");
      strong.textContent = letter ? `${letter} · ${name}` : name;
      tip.append(strong);
      if (letter === "V") {
        const more = document.createElement("span");
        more.textContent = "The kickoff is here: Rooms 1.202 and 1.108";
        tip.append(more);
      }
      const b = box.getBoundingClientRect();
      tip.hidden = false;
      const tw = tip.offsetWidth;
      tip.style.left = `${Math.min(Math.max(8, px - b.left - tw / 2), b.width - tw - 8)}px`;
      tip.style.top = `${Math.max(8, py - b.top - tip.offsetHeight - 14)}px`;
    }

    // Drag, pinch, tap.
    const pointers = new Map();
    let gesture = null;
    svg.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      svg.setPointerCapture(e.pointerId);
      if (pointers.size === 1) gesture = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, el: e.target.closest("[data-name]") };
      else if (gesture) gesture.moved = true;
      hint?.classList.add("is-done");
    });
    svg.addEventListener("pointermove", (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const prev = [...pointers.values()].map((q) => ({ ...q }));
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointers.size === 1) {
        if (gesture && Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > 6) gesture.moved = true;
        if (gesture?.moved) { panBy(e.movementX || e.clientX - prev[0].x, e.movementY || e.clientY - prev[0].y); box.classList.add("is-dragging"); }
      } else if (pointers.size === 2) {
        const now = [...pointers.values()];
        const d0 = Math.hypot(prev[0].x - prev[1].x, prev[0].y - prev[1].y);
        const d1 = Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y);
        const c0 = { x: (prev[0].x + prev[1].x) / 2, y: (prev[0].y + prev[1].y) / 2 };
        const c1 = { x: (now[0].x + now[1].x) / 2, y: (now[0].y + now[1].y) / 2 };
        if (d0 > 0 && d1 > 0) zoomAt(d0 / d1, c1.x, c1.y);
        panBy(c1.x - c0.x, c1.y - c0.y);
      }
    });
    function lift(e) {
      if (!pointers.delete(e.pointerId)) return;
      box.classList.remove("is-dragging");
      if (pointers.size === 0 && gesture && !gesture.moved && e.type === "pointerup" && performance.now() - gesture.t < 500) {
        showTip(gesture.el, e.clientX, e.clientY);
      } else if (gesture?.moved) {
        tip.hidden = true;
      }
      if (pointers.size === 0) gesture = null;
    }
    svg.addEventListener("pointerup", lift);
    svg.addEventListener("pointercancel", lift);
    svg.addEventListener("dblclick", (e) => zoomAt(1 / 1.8, e.clientX, e.clientY));
    // The wheel scrolls the page unless you hold Ctrl (or pinch a trackpad), or the map is full screen.
    svg.addEventListener("wheel", (e) => {
      if (!e.ctrlKey && !box.classList.contains("is-full")) return;
      e.preventDefault();
      zoomAt(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.004), e.clientX, e.clientY);
    }, { passive: false });
    // Keyboard: arrows move, + and - zoom.
    svg.setAttribute("tabindex", "0");
    svg.addEventListener("keydown", (e) => {
      const r = rect();
      const step = 60;
      const keys = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
      if (keys[e.key]) { e.preventDefault(); panBy(...keys[e.key]); }
      else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomAt(1 / 1.4, r.left + r.width / 2, r.top + r.height / 2); }
      else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoomAt(1.4, r.left + r.width / 2, r.top + r.height / 2); }
    });

    box.querySelectorAll("[data-cmap-zoom]").forEach((b) => b.addEventListener("click", () => {
      const r = rect();
      const to = { ...view, w: view.w * (b.dataset.cmapZoom === "in" ? 1 / 1.6 : 1.6) };
      to.w = Math.min(MAX_W, Math.max(MIN_W, to.w));
      go(to);
    }));
    box.querySelector("[data-cmap-target]")?.addEventListener("click", () => {
      go({ x: tx, y: ty, w: Math.min(view.w, 260) });
      const r = rect();
      setTimeout(() => showTip(svg.querySelector('[data-letter="V"]'), r.left + r.width / 2, r.top + r.height / 2 - 28), reduceMotion.matches ? 0 : 400);
    });

    // Full screen (a fixed overlay, so it works on iPhones too).
    function setFull(on) {
      box.classList.toggle("is-full", on);
      document.documentElement.classList.toggle("cmap-lock", on);
      fullBtn.setAttribute("aria-pressed", String(on));
      fullBtn.setAttribute("aria-label", on ? "Close full screen map" : "Full screen map");
      requestAnimationFrame(() => apply());
    }
    fullBtn?.addEventListener("click", () => setFull(!box.classList.contains("is-full")));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && box.classList.contains("is-full")) { setFull(false); fullBtn.focus(); }
    });
    let lastSize = "";
    new ResizeObserver(() => {
      const r = rect();
      const size = `${Math.round(r.width)}x${Math.round(r.height)}`;
      if (size !== lastSize) { lastSize = size; apply(); }
    }).observe(svg);

    // You are here.
    let watch = null;
    let firstFix = true;
    const say = (text) => { if (status) status.textContent = text; };
    const COMPASS = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
    function stopWatching() {
      if (watch !== null) navigator.geolocation.clearWatch(watch);
      watch = null;
      me.classList.remove("is-on");
      locateBtn.setAttribute("aria-pressed", "false");
      say("");
    }
    locateBtn?.addEventListener("click", () => {
      if (watch !== null) return stopWatching();
      if (!("geolocation" in navigator)) return say("This browser can’t share its location. Use the Directions buttons below instead.");
      say("Finding you…");
      firstFix = true;
      locateBtn.setAttribute("aria-pressed", "true");
      watch = navigator.geolocation.watchPosition((pos) => {
        const { latitude: lat, longitude: lon, accuracy } = pos.coords;
        const x = (lon - lonMin) * KX;
        const y = (latMax - lat) * KY;
        const dist = Math.hypot(x - tx, y - ty);
        if (x < -250 || x > W + 250 || y < -250 || y > H + 250) {
          me.classList.remove("is-on");
          const km = dist / 1000;
          say(`You’re about ${km < 10 ? km.toFixed(1) : Math.round(km)} km from campus. Use Google Maps, Apple Maps or Waze below to get here.`);
          return;
        }
        me.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        meAcc.setAttribute("r", String(Math.min(150, Math.max(8, accuracy || 20))));
        me.classList.add("is-on");
        const angle = Math.atan2(ty - y, tx - x);
        const dir = COMPASS[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
        say(dist < 25 ? "You’re at Building V. Look for Rooms 1.202 and 1.108." : `You’re the blue dot. Building V is about ${Math.round(dist / 5) * 5} m ${dir} of you.`);
        if (firstFix) {
          firstFix = false;
          const pad = 60;
          go(fitted(Math.min(x, tx) - pad, Math.min(y, ty) - pad, Math.max(x, tx) + pad, Math.max(y, ty) + pad));
        }
      }, (err) => {
        stopWatching();
        say(err.code === 1 ? "Location is turned off for this site. You can allow it in your browser’s settings, or use the Directions buttons below." : "Couldn’t find your location. Try again, or use the Directions buttons below.");
      }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
    });
  }

  // ---------------------------------------------------------------- Google map
  const gmap = document.querySelector("[data-gmap]");
  gmap?.querySelector("[data-gmap-load]")?.addEventListener("click", () => {
    const frame = document.createElement("iframe");
    frame.src = "https://www.google.com/maps?q=26.217863,-98.255782&z=18&output=embed";
    frame.title = "Google map of the STEM Building (V), South Texas College Pecan Campus";
    frame.className = "gmap__frame";
    frame.setAttribute("allowfullscreen", "");
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    gmap.replaceChildren(frame);
  });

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
