// Projects page logo bubbles (the "More to explore" map). Each logo is a
// <details class="pbub">: the <summary> is the bubble, the rest is a pop-up
// with the project's name, links and interest button. Clicking or tapping a
// bubble opens it natively; this script adds the rest:
// - with a mouse, pointing at a bubble opens it and moving away closes it
//   (clicking keeps it open)
// - one pop-up at a time; Escape, a click elsewhere, or tabbing out closes it
// - the pop-up is moved to stay on screen, and opens upwards near the bottom
// - /projects/#<slug> (also the return from Discord sign-in) opens that project
// Without this script the pop-up sits in the page flow under its bubble
// (styles.css keys the floating pop-up on html.pbub-js).
(() => {
  const bubbles = [...document.querySelectorAll(".pbub")];
  if (!bubbles.length) return;
  document.documentElement.classList.add("pbub-js");

  const canHover = matchMedia("(hover: hover) and (pointer: fine)");
  const EDGE = 12;
  const OPEN_DELAY = 90;
  const CLOSE_DELAY = 220;
  const state = new Map(bubbles.map((b) => [b, { by: null, timer: 0 }]));
  const popOf = (b) => b.querySelector(".pbub__pop");

  function place(b) {
    const pop = popOf(b);
    if (!pop) return;
    b.classList.remove("pbub--up");
    pop.style.setProperty("--shift", "0px");
    const btn = b.querySelector(".pbub__btn").getBoundingClientRect();
    const r = pop.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    let shift = 0;
    if (r.left < EDGE) shift = EDGE - r.left;
    else if (r.right > vw - EDGE) shift = vw - EDGE - r.right;
    // Keep the arrow on the bubble even when the box slides sideways.
    const maxShift = r.width / 2 - 24;
    shift = Math.max(-maxShift, Math.min(maxShift, shift));
    pop.style.setProperty("--shift", `${Math.round(shift)}px`);
    const below = innerHeight - btn.bottom;
    const above = btn.top - (document.querySelector(".nav")?.getBoundingClientRect().bottom || 0);
    if (r.height + 24 > below && above > below && above > r.height + 24) b.classList.add("pbub--up");
  }

  function open(b, by) {
    const s = state.get(b);
    clearTimeout(s.timer);
    if (b.open) { if (by !== "hover") s.by = by; return; }
    s.by = by;
    b.open = true; // the toggle handler below closes the others and places it
  }

  function close(b, { focus = false } = {}) {
    const s = state.get(b);
    clearTimeout(s.timer);
    s.by = null;
    if (!b.open) return;
    b.open = false;
    if (focus) b.querySelector(".pbub__btn")?.focus();
  }

  // Focus left on the summary by an earlier mouse click shouldn't keep a
  // hover-opened pop-up open; keyboard focus, or focus inside the pop-up, does.
  const keyboardHere = (b) =>
    !!popOf(b)?.contains(document.activeElement) || !!b.querySelector(".pbub__btn:focus-visible");

  for (const b of bubbles) {
    const s = state.get(b);
    const summary = b.querySelector(".pbub__btn");

    b.addEventListener("toggle", () => {
      if (!b.open) { s.by = null; return; }
      s.by ||= "click";
      for (const other of bubbles) if (other !== b && other.open) close(other);
      place(b);
      // Opened by a tap or click: bring the whole pop-up on screen. Not when
      // pointing at it (scrolling would move the bubble from under the mouse),
      // and not for a link, which reveal() scrolls once the page has settled.
      if (s.by === "click") popOf(b)?.scrollIntoView({ block: "nearest" });
    });

    // A click on a bubble that hovering already opened keeps it open
    // instead of closing it again.
    summary.addEventListener("click", (e) => {
      if (b.open && s.by === "hover") { e.preventDefault(); s.by = "click"; }
    });

    b.addEventListener("mouseenter", () => {
      if (!canHover.matches) return;
      clearTimeout(s.timer);
      if (!b.open) s.timer = setTimeout(() => open(b, "hover"), OPEN_DELAY);
    });
    b.addEventListener("mouseleave", () => {
      if (!canHover.matches) return;
      clearTimeout(s.timer);
      if (b.open && s.by === "hover" && !keyboardHere(b)) {
        s.timer = setTimeout(() => { if (s.by === "hover") close(b); }, CLOSE_DELAY);
      }
    });

    // Tabbing out of an open bubble closes it.
    b.addEventListener("focusout", (e) => {
      if (b.open && e.relatedTarget && !b.contains(e.relatedTarget)) close(b);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const b = bubbles.find((x) => x.open);
    if (b) close(b, { focus: b.contains(document.activeElement) });
  });

  document.addEventListener("pointerdown", (e) => {
    for (const b of bubbles) if (b.open && !b.contains(e.target)) close(b);
  });

  // Logos that load late, web fonts and the chart/list switch all move the
  // bubbles, so re-place an open pop-up whenever its surroundings change size.
  const replace = () => bubbles.forEach((b) => b.open && place(b));
  addEventListener("resize", replace);
  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(replace);
    for (const list of new Set(bubbles.map((b) => b.closest("ul") || b.parentElement))) ro.observe(list);
  }

  // Show a linked project: bubble in the middle of the screen, pop-up fully
  // visible. Wait for the page to finish loading first, so the browser's own
  // jump to #slug (and late logos) can't move things after we place them.
  // The bubble goes near the top (under the nav) so its pop-up has room
  // below. After a Discord sign-in the pop-up grows a moment later (the
  // interest button and avatars fill in), so keep it in view while it settles,
  // unless the reader has started scrolling.
  function reveal(b) {
    open(b, "link");
    b.scrollIntoView({ block: "start", behavior: "instant" });
    place(b);
    const pop = popOf(b);
    if (!pop) return;
    pop.scrollIntoView({ block: "nearest", behavior: "instant" });
    if (!("ResizeObserver" in window)) return;
    let moved = false;
    const stop = () => { moved = true; };
    addEventListener("wheel", stop, { once: true, passive: true });
    addEventListener("touchstart", stop, { once: true, passive: true });
    const ro = new ResizeObserver(() => {
      if (moved || !b.open) return;
      place(b);
      pop.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
    ro.observe(pop);
    setTimeout(() => {
      ro.disconnect();
      removeEventListener("wheel", stop);
      removeEventListener("touchstart", stop);
    }, 2500);
  }
  function fromHash() {
    const raw = location.hash.slice(1);
    if (!raw) return;
    let id = raw;
    try { id = decodeURIComponent(raw); } catch { /* a malformed %-escape: use it as typed */ }
    const b = bubbles.find((x) => x.id === id);
    if (!b) return;
    if (document.readyState === "complete") requestAnimationFrame(() => reveal(b));
    else addEventListener("load", () => requestAnimationFrame(() => reveal(b)), { once: true });
  }
  addEventListener("hashchange", fromHash);
  fromHash();
})();
