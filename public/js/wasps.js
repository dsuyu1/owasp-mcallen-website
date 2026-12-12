// Home page, "Our Projects": wasps draw the dotted flight line.
// One wasp flies the long line from the left edge of the screen to the right
// edge, laying the dashes behind it. A second one loops in and lands beside the
// heading. They fly once, when the section comes into view. With reduced motion
// the lines are simply there and the second wasp is already resting.
// Without this script the static curve image (.trips__curve) shows instead.
(() => {
  const section = document.querySelector(".trips");
  const grid = section?.querySelector(".trips__grid");
  const word = section?.querySelector(".hl--trips");
  // The chapter wasp, borrowed from the hero logo (40 x 40 units). It faces up and to the right.
  const WASP = document.querySelector(".hero-logo .hl-wasp")?.getAttribute("d");
  if (!section || !grid || !word || !WASP || !window.requestAnimationFrame) return;

  const NS = "http://www.w3.org/2000/svg";
  let started = false;
  let frame = 0;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = matchMedia("(max-width: 1100px)");

  // The designed curve, in pixels from the top-left corner of the project
  // cards when the cards are 1200px wide. Extensions to the screen edges and
  // the loops are added around it to fit the window.
  const CURVE = [[-129,323],[-73,322],[-19,297],[22,252],[45,196],[53,135],[54,74],[64,14],[103,-31],[157,-57],[215,-63],[271,-44],[317,-8],[361,31],[405,71],[456,101],[512,122],[570,134],[629,141],[688,144],[748,144],[807,139],[865,126],[922,108],[977,86],[1030,59],[1081,30],[1131,-3],[1180,-37],[1226,-74],[1271,-113],[1315,-154],[1359,-200]];
  const DOTS = [[-88,324],[201,-65],[1290,-130]];

  const WASP_CENTER = [18.9, 20.9]; // middle of its outline
  const WASP_HEADING = -60;        // degrees: where it looks, unrotated
  const LEAD = 15;                 // px the wasp flies ahead of the end of its line
  const SPEED = 330;               // px per second
  const DASH = "10 10";

  const el = (name, attrs = {}, parent) => {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (parent) parent.appendChild(node);
    return node;
  };

  // Smooth line through the points (Catmull-Rom as cubic Béziers).
  function smooth(points) {
    const p = points;
    let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
      const c1 = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6];
      const c2 = [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6];
      d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
    }
    return d;
  }

  // A loop the way a bee flies one: arriving heading `dir` (1 = right, -1 = left),
  // it climbs, turns back over itself and comes out where it went in.
  function loop(cx, cy, r, dir) {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI / 2 - dir * (i / 8) * Math.PI * 2; // start at the bottom of the circle
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts.slice(0, 8);
  }

  // ---- The drawing --------------------------------------------------------
  const lineSvg = el("svg", { class: "trips__flight", "aria-hidden": "true", focusable: "false" });
  const waspSvg = el("svg", { class: "trips__wasps", "aria-hidden": "true", focusable: "false" });
  const waspDefs = el("defs", {}, waspSvg);
  el("path", { id: "trips-wasp", d: WASP }, waspDefs);
  const lineDefs = el("defs", {}, lineSvg);

  function makeFlight(key) {
    const mask = el("mask", { id: `trips-mask-${key}`, maskUnits: "userSpaceOnUse" }, lineDefs);
    const reveal = el("path", { fill: "none", stroke: "#fff", "stroke-width": "7", "stroke-linecap": "round" }, mask);
    const line = el("path", { class: "trips__trail", fill: "none", "stroke-dasharray": DASH, mask: `url(#trips-mask-${key})` }, lineSvg);
    const wasp = el("g", { class: "trips__wasp" }, waspSvg);
    const bob = el("g", { class: "trips__wasp-bob" }, wasp);
    el("use", { href: "#trips-wasp" }, bob);
    return { key, mask, reveal, line, wasp, dots: [], length: 0, progress: 0, angle: null, mirrored: false, on: true };
  }

  const main = makeFlight("main");
  const perch = makeFlight("perch");
  const flights = [main, perch];

  section.classList.add("has-flight");
  section.insertBefore(lineSvg, section.firstChild);
  section.appendChild(waspSvg);

  // Section-relative box of an element.
  function box(node) {
    const s = section.getBoundingClientRect();
    const r = node.getBoundingClientRect();
    return { left: r.left - s.left, top: r.top - s.top, right: r.right - s.left, bottom: r.bottom - s.top, width: r.width, height: r.height };
  }

  function layout() {
    const W = section.clientWidth;
    const H = section.clientHeight;
    for (const svg of [lineSvg, waspSvg]) {
      svg.setAttribute("width", W);
      svg.setAttribute("height", H);
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    }
    // The cards, not the grid box: the grid spans the page and centres its columns.
    const cards = [...grid.children].map(box);
    if (!cards.length) return;
    const top = Math.min(...cards.map((c) => c.top));
    const left = Math.min(...cards.map((c) => c.left));
    const right = Math.max(...cards.filter((c) => c.top - top < 10).map((c) => c.right));
    const g = { left, top, width: right - left };
    const t = box(word);

    // Main line: the designed curve, stretched to the cards' width, and carried
    // on to both edges of the screen, with a loop wherever there's room.
    main.on = !narrow.matches;
    let mainPts = [];
    if (main.on) {
      const sx = g.width / 1200;
      const at = ([x, y]) => [g.left + x * sx, g.top + y];
      const core = CURVE.map(at);
      const first = core[0];
      const last = core[core.length - 1];
      const before = [];
      const room = first[0];
      if (room > 230) {
        // Come in low from the left edge, loop, and join the curve.
        const cx = room * 0.5, cy = first[1] - 46;
        before.push([-60, first[1] + 30], [cx - 120, first[1] + 22], [cx - 50, first[1] + 8]);
        before.push(...loop(cx, cy, 40, 1).slice(1));
        before.push([cx + 46, first[1] + 4]);
        if (first[0] - (cx + 46) > 70) before.push([(cx + 46 + first[0]) / 2, first[1] + 2]);
      } else if (room > -40) {
        before.push([-60, first[1] + 2]);
      }
      const after = [];
      const space = W - last[0];
      if (space > 230) {
        // Leave the top right with a loop, then fly off the right edge.
        const r = 38;
        const e = [last[0] + 45, last[1] - 45];
        const cx = e[0] - 0.707 * r, cy = e[1] - 0.707 * r;
        after.push(...loop(cx, cy, r, 1).slice(1));
        after.push([cx + r, cy + r + 12], [cx + r + 120, cy + r + 2], [W + 80, cy + r - 14]);
      } else if (space > -40) {
        after.push([last[0] + 50, last[1] - 40], [Math.max(W + 80, last[0] + 120), last[1] - 70]);
      }
      mainPts = [...before, ...core, ...after];
      main.dotsAt = DOTS.map(at);
    }

    // Second wasp: drops in from above on the right, loops, and lands beside
    // the heading, facing it.
    let rest = narrow.matches ? [t.right + 18, t.top + 2] : [t.right + 30, t.top + 4];
    if (rest[0] > W - 26) rest = [t.right - 12, t.top - 20]; // no room beside it: above the end of the word
    const span = narrow.matches ? Math.max(40, Math.min(W - rest[0] - 4, 120)) : 300;
    const r = narrow.matches ? 22 : 34;
    const lx = rest[0] + span * 0.55, ly = rest[1] - (narrow.matches ? 70 : 92);
    const perchPts = [
      [rest[0] + span + 90, ly - 150],
      [lx + r + 40, ly + 10],
      ...loop(lx, ly, r, -1).slice(0, 7),
      [lx - r * 0.6, ly + r + 18],
      [rest[0] + 16, rest[1] + 22],
      rest,
    ];
    perch.dotsAt = [];

    for (const [f, pts] of [[main, mainPts], [perch, perchPts]]) {
      f.line.classList.toggle("is-off", !f.on);
      f.wasp.classList.toggle("is-off", !f.on);
      if (!f.on) continue;
      f.wasp.firstChild.firstChild.setAttribute("transform",
        `scale(${narrow.matches ? 1.2 : 1.5}) translate(${-WASP_CENTER[0]} ${-WASP_CENTER[1]})`);
      const d = smooth(pts);
      f.line.setAttribute("d", d);
      f.reveal.setAttribute("d", d);
      f.mask.setAttribute("x", -400);
      f.mask.setAttribute("y", -600);
      f.mask.setAttribute("width", W + 800);
      f.mask.setAttribute("height", H + 1200);
      f.length = f.line.getTotalLength();
      f.reveal.setAttribute("stroke-dasharray", `${f.length} ${f.length + 20}`);
      // Dots sit on the line where it passes nearest the designed spots.
      f.dots.forEach((c) => c.remove());
      f.dots = (f.dotsAt || []).map(([x, y]) => {
        let best = 0, bestD = Infinity;
        for (let s = 0; s <= f.length; s += 4) {
          const p = f.line.getPointAtLength(s);
          const dd = (p.x - x) ** 2 + (p.y - y) ** 2;
          if (dd < bestD) { bestD = dd; best = s; }
        }
        const p = f.line.getPointAtLength(best);
        const c = el("circle", { class: "trips__dot", cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: "5.5" }, lineSvg);
        c.at = best;
        return c;
      });
      f.angle = null;
      draw(f);
    }
  }

  // Put the line and the wasp where `progress` (0 to 1) says.
  function draw(f) {
    if (!f.on) return;
    const travel = f.length - LEAD;
    const s = Math.max(0, f.progress * travel);
    f.reveal.setAttribute("stroke-dashoffset", (f.length - s).toFixed(1));
    for (const c of f.dots) c.classList.toggle("is-on", s >= c.at);

    const w = Math.min(f.length, s + LEAD);
    const p = f.line.getPointAtLength(w);
    const q = f.line.getPointAtLength(Math.min(f.length, w + 3));
    const o = f.line.getPointAtLength(Math.max(0, w - 3));
    const heading = Math.atan2(q.y - o.y, q.x - o.x) * 180 / Math.PI;
    // Turn the wasp round instead of flying it upside down.
    const cos = Math.cos(heading * Math.PI / 180);
    if (!f.mirrored && cos < -0.3) f.mirrored = true;
    else if (f.mirrored && cos > 0.3) f.mirrored = false;
    const target = f.mirrored ? heading - (180 - WASP_HEADING) : heading - WASP_HEADING;
    if (f.angle === null) f.angle = target;
    else {
      const diff = ((target - f.angle + 540) % 360) - 180;
      f.angle += diff * 0.3;
    }
    f.wasp.setAttribute("transform",
      `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${f.angle.toFixed(1)}) scale(${f.mirrored ? -1 : 1} 1)`);
    f.wasp.classList.toggle("is-waiting", !started || f.progress <= 0);
    f.wasp.classList.toggle("is-gone", f === main && f.progress >= 1);
  }

  // ---- Flying ---------------------------------------------------------------
  const easeOut = (x) => 1 - (1 - x) ** 3;

  function finish() {
    for (const f of flights) { f.progress = 1; f.angle = null; draw(f); }
    section.classList.add("is-flown");
  }

  function fly() {
    if (started) return;
    started = true;
    if (reduceMotion.matches) return finish();
    section.classList.add("is-flying");
    const t0 = performance.now();
    const plan = [
      { f: main, delay: 0, ease: (x) => x },
      { f: perch, delay: 900, ease: easeOut },
    ];
    const tick = (now) => {
      let busy = false;
      for (const { f, delay, ease } of plan) {
        if (!f.on) continue;
        const dur = Math.max(1600, Math.min(9000, (f.length / SPEED) * 1000));
        const x = Math.min(1, Math.max(0, (now - t0 - delay) / dur));
        f.progress = ease(x);
        if (x < 1) busy = true;
        draw(f);
      }
      if (busy) frame = requestAnimationFrame(tick);
      else { section.classList.remove("is-flying"); section.classList.add("is-flown"); }
    };
    frame = requestAnimationFrame(tick);
  }

  layout();
  for (const f of flights) { f.progress = 0; draw(f); }

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); fly(); }
    }, { rootMargin: "0px 0px -30% 0px" });
    io.observe(section);
  } else fly();

  let pending = 0;
  const relayout = () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      layout();
      if (started && !section.classList.contains("is-flying")) finish();
    });
  };
  addEventListener("resize", relayout);
  narrow.addEventListener?.("change", relayout);
  document.fonts?.ready.then(relayout);
  reduceMotion.addEventListener?.("change", () => { if (reduceMotion.matches && started) { cancelAnimationFrame(frame); finish(); } });
})();
