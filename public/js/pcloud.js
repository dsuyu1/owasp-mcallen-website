// Projects page logo clouds. Each logo is a <details class="pbub">: the
// <summary> is the bubble, the rest is a pop-up with the project's name, links
// and interest button. Clicking or tapping a bubble opens it natively; this
// script adds the rest:
// - with a mouse, pointing at a bubble opens it and moving away closes it
//   (clicking keeps it open)
// - one pop-up at a time; Escape, a click elsewhere, or tabbing out closes it
// - the pop-up is moved to stay on screen, and opens upwards near the bottom
// - /projects/#<slug> (also the return from Discord sign-in) opens that project
(() => {
  const bubbles = [...document.querySelectorAll(".pbub")];
  if (!bubbles.length) return;

  const canHover = matchMedia("(hover: hover) and (pointer: fine)");
  const EDGE = 12;
  const OPEN_DELAY = 90;
  const CLOSE_DELAY = 220;
  const state = new Map(bubbles.map((b) => [b, { by: null, timer: 0 }]));

  function place(b) {
    const pop = b.querySelector(".pbub__pop");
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

  for (const b of bubbles) {
    const s = state.get(b);
    const summary = b.querySelector(".pbub__btn");

    b.addEventListener("toggle", () => {
      if (!b.open) { s.by = null; return; }
      s.by ||= "click";
      for (const other of bubbles) if (other !== b && other.open) close(other);
      place(b);
      // Opened by a tap, click or link: bring the whole pop-up on screen.
      // (Not when pointing at it: scrolling would move the bubble from under the mouse.)
      if (s.by !== "hover") b.querySelector(".pbub__pop")?.scrollIntoView({ block: "nearest" });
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
      if (b.open && s.by === "hover" && !b.contains(document.activeElement)) {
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

  addEventListener("resize", () => bubbles.forEach((b) => b.open && place(b)));

  function fromHash() {
    const id = decodeURIComponent(location.hash.slice(1));
    const b = id && bubbles.find((x) => x.id === id);
    if (!b) return;
    open(b, "link");
    b.scrollIntoView({ block: "center" });
  }
  addEventListener("hashchange", fromHash);
  fromHash();
})();
