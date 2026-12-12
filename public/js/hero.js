// The circle of the hero logo is on a rubber band: drag it and it follows less
// the further you pull, then springs back when you let go. Hovering does nothing.
(() => {
  const svg = document.querySelector(".hero-logo");
  const mark = svg?.querySelector(".hl-mark");
  const grab = svg?.querySelector(".hl-grab");
  if (!mark || !grab || !window.PointerEvent) return;

  // Distances are in logo units: the logo is 133 units wide and the circle 40.
  const REACH = 16;             // how far the circle can get, pulling as hard as you like
  const TOWARD_WORDMARK = 0.35; // share of REACH when pulling right, so it stays off the wordmark
  const GIVE = 0.8;             // how readily the band stretches
  const STIFFNESS = 260;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let pos = { x: 0, y: 0 };
  let vel = { x: 0, y: 0 };
  let drag = null;
  let frame = 0;
  let last = 0;

  const reachFor = (ux) => REACH * (1 - (1 - TOWARD_WORDMARK) * Math.max(0, ux));
  // Distance pulled -> distance moved, and back again.
  const stretch = (pull, reach) => reach * (1 - 1 / ((pull * GIVE) / reach + 1));
  const unstretch = (moved, reach) => (reach / GIVE) * (1 / (1 - Math.min(moved / reach, 0.99)) - 1);

  function place() {
    if (!drag && Math.hypot(pos.x, pos.y) < 0.005) mark.removeAttribute("transform");
    else mark.setAttribute("transform", `translate(${pos.x.toFixed(3)} ${pos.y.toFixed(3)})`);
  }

  function follow(pullX, pullY) {
    const pull = Math.hypot(pullX, pullY);
    if (!pull) pos = { x: 0, y: 0 };
    else {
      const ux = pullX / pull;
      const moved = stretch(pull, reachFor(ux));
      pos = { x: ux * moved, y: (pullY / pull) * moved };
    }
    place();
  }

  // Damped spring back to the middle. Without reduced motion it overshoots a little.
  function settle(now) {
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    const damping = reduceMotion.matches ? 2 * Math.sqrt(STIFFNESS) : 14;
    for (const axis of ["x", "y"]) {
      vel[axis] += (-STIFFNESS * pos[axis] - damping * vel[axis]) * dt;
      pos[axis] += vel[axis] * dt;
    }
    if (Math.hypot(pos.x, pos.y) < 0.005 && Math.hypot(vel.x, vel.y) < 0.05) {
      pos = { x: 0, y: 0 };
      vel = { x: 0, y: 0 };
      place();
      return;
    }
    place();
    frame = requestAnimationFrame(settle);
  }

  grab.addEventListener("pointerdown", (e) => {
    if (drag || e.button !== 0) return;
    e.preventDefault();
    cancelAnimationFrame(frame);
    // Grabbing it mid-spring picks it up where it is, without a jump.
    const moved = Math.hypot(pos.x, pos.y);
    let pullX = 0;
    let pullY = 0;
    if (moved) {
      const pull = unstretch(moved, reachFor(pos.x / moved));
      pullX = (pos.x / moved) * pull;
      pullY = (pos.y / moved) * pull;
    }
    const unitsPerPx = svg.viewBox.baseVal.width / svg.getBoundingClientRect().width;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pullX, pullY, unitsPerPx };
    svg.setPointerCapture(e.pointerId);
    svg.classList.add("is-pulled");
  });

  svg.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    follow(drag.pullX + (e.clientX - drag.x) * drag.unitsPerPx, drag.pullY + (e.clientY - drag.y) * drag.unitsPerPx);
  });

  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    svg.classList.remove("is-pulled");
    vel = { x: 0, y: 0 };
    last = 0;
    frame = requestAnimationFrame(settle);
  }
  svg.addEventListener("pointerup", release);
  svg.addEventListener("pointercancel", release);
  svg.addEventListener("lostpointercapture", release);

  // A finger on the circle pulls it instead of scrolling the page (Safari ignores
  // touch-action on SVG shapes, so this stops the scroll there).
  grab.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
})();
