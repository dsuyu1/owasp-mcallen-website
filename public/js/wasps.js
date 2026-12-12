// "Our Projects": wasps draw the dotted flight line, on the home page around the
// project cards and on the projects page around the three steps.
// One wasp flies the long line from the left edge of the screen to the right
// edge, laying the dashes behind it. A second one loops in and lands beside the
// heading. They fly once, when the section comes into view. With reduced motion
// the lines are simply there and the second wasp is already resting.
// Without this script the home page shows the static curve image (.trips__curve)
// and the projects page shows no line.
(() => {
  // The chapter wasp from the logo (40 x 40 units). It faces up and to the right.
  const WASP = "M27.1058 7.7949C27.1058 7.88282 27.2524 8.26377 27.4135 8.61542C27.6919 9.17219 27.7066 9.33337 27.5601 9.83153C27.3989 10.3883 27.3696 10.403 27.0619 10.1832C26.5051 9.78758 26.0802 9.90479 25.3183 10.7107C24.615 11.4286 24.5857 11.4726 24.6443 12.2052L24.6883 12.9671H23.941C23.2524 12.9817 23.1791 12.9524 22.8568 12.4542C22.5637 12.0147 22.5198 11.7803 22.5491 10.8718C22.5784 9.84619 22.4026 9.43593 22.2121 10.1539C21.963 11.1649 21.9483 12.1172 22.1828 12.5715C22.3146 12.8352 22.3586 13.0403 22.2853 13.0403C21.9483 13.0403 21.5381 12.4396 21.245 11.5312C20.9373 10.5641 20.6443 10.2418 20.6736 10.8718C20.6736 11.0623 20.7908 11.6484 20.9227 12.1759C21.2304 13.348 21.1132 13.3627 20.0582 12.2638C19.2524 11.4286 18.9593 11.4286 19.5308 12.2638C20.1315 13.1575 20.571 13.5531 21.3036 13.8315C22.3879 14.2418 22.0949 14.3297 20.5857 14.0513C16.1315 13.1868 14.1388 12.9817 10.0069 12.9817C6.53442 12.9671 5.99229 12.9964 5.78716 13.2015C5.56738 13.4213 5.59669 13.4799 6.16812 13.9634C6.84211 14.5495 8.19009 15.3846 9.64064 16.1026C10.8128 16.6887 12.7762 17.1575 14.1388 17.1722C15.0912 17.1868 15.2963 17.1282 15.941 16.7326C16.8934 16.1466 17.4355 16.0147 19.5015 15.8242C21.8751 15.6191 21.9044 15.6191 22.0949 16.044C22.2707 16.4103 22.256 16.4249 21.7725 16.337C21.4209 16.2638 21.0692 16.3224 20.5857 16.5422C19.0326 17.2308 16.3952 19.7803 14.93 22.022C13.9923 23.4286 11.7505 27.7803 11.8824 27.9121C12.0289 28.0586 16.3806 25.7876 17.8897 24.7766C18.9593 24.0733 19.8971 23.2674 21.0253 22.0953C22.8421 20.2345 23.4868 19.1942 23.4721 18.2271C23.4721 17.6118 23.4721 17.6118 23.8238 17.7583C24.0143 17.8462 24.1754 17.9927 24.1754 18.0806C24.1754 18.1685 24.0729 19.2674 23.941 20.5129C23.7359 22.6374 23.6919 22.8425 23.2231 23.6191C22.5784 24.718 22.4905 25.4066 22.7835 27.1795C22.974 28.3663 23.1645 28.9524 23.7945 30.2564C24.615 31.9268 25.8165 33.7729 26.2707 34.0513C26.637 34.2857 26.7689 33.9927 26.9007 32.674C27.1645 29.8755 26.7395 24.6447 25.8751 19.7803C25.6846 18.696 25.5381 17.7876 25.5674 17.7583C25.582 17.7436 25.7872 18.0953 26.0216 18.5641C26.3146 19.1356 26.7102 19.6191 27.2524 20.0586C28.2487 20.8645 28.4831 20.5861 27.5161 19.707C26.4319 18.7253 26.4905 18.6081 27.9264 18.9451C29.7286 19.37 29.8458 19.0183 28.0875 18.4909C27.4868 18.3151 27.1352 18.1099 26.93 17.8315C26.593 17.3773 26.6077 17.3627 27.2963 17.6557C27.7359 17.8315 28.0143 17.8462 28.9373 17.7143C29.5381 17.6264 30.0363 17.4945 30.0363 17.4213C30.0363 17.348 29.5381 17.2894 28.9373 17.2894C28.0436 17.2894 27.7359 17.2308 27.3403 16.9671C26.8714 16.6594 26.8421 16.5861 26.8421 15.8828L26.8568 15.1209L27.3403 15.1942C28.1022 15.3114 28.5564 15.1356 29.245 14.403C29.9483 13.6704 30.0509 13.2015 29.6113 12.7619C29.333 12.4835 29.333 12.4689 29.7725 12.3224C30.4172 12.0879 30.6956 12.1172 31.3842 12.4689C31.7505 12.6594 32.0289 12.718 32.1168 12.6301C32.278 12.4689 30.8861 11.7216 30.4465 11.7216C30.3 11.7216 29.9337 11.8242 29.6113 11.9561L29.0253 12.1905L27.604 10.7693L27.8678 10.1832C28.2047 9.40663 28.2047 9.27476 27.7505 8.38099C27.3989 7.66304 27.1058 7.3993 27.1058 7.7949Z";

  // Where to fly. `cards` holds the row of cards the line weaves behind, `sy`
  // squeezes the designed curve to fit shorter cards, and `rise` is how far above
  // its resting spot the second wasp loops (wide screens, narrow screens): less
  // on the projects page, where the heading sits right under the navigation bar.
  const PLACES = [
    { section: ".trips", cards: ".trips__grid", word: ".hl--trips", sy: 1, rise: [92, 70] },
    { section: ".phead", cards: ".steps", word: ".hl--trips", sy: 0.6, rise: [38, 12] },
  ];
  if (!window.requestAnimationFrame) return;
  for (const place of PLACES) {
    const section = document.querySelector(place.section);
    const grid = section?.querySelector(place.cards);
    const word = section?.querySelector(place.word);
    if (section && grid && word) setup(section, grid, word, place);
  }

  function setup(section, grid, word, { sy, rise }) {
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
      // The screen's edges in section coordinates: the line flies in from the
      // left edge of the screen and out of the right one, wherever the section is.
      const sLeft = section.getBoundingClientRect().left;
      const L = -sLeft;
      const R = document.documentElement.clientWidth - sLeft;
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
        const at = ([x, y]) => [g.left + x * sx, g.top + y * sy];
        const core = CURVE.map(at);
        const first = core[0];
        const last = core[core.length - 1];
        const before = [];
        const room = first[0] - L;
        if (room > 230) {
          // Come in low from the left edge, loop, and join the curve.
          const cx = L + room * 0.5, cy = first[1] - 46;
          before.push([L - 60, first[1] + 30], [cx - 120, first[1] + 22], [cx - 50, first[1] + 8]);
          before.push(...loop(cx, cy, 40, 1).slice(1));
          before.push([cx + 46, first[1] + 4]);
          if (first[0] - (cx + 46) > 70) before.push([(cx + 46 + first[0]) / 2, first[1] + 2]);
        } else if (room > -40) {
          before.push([L - 60, first[1] + 2]);
        }
        const after = [];
        const space = R - last[0];
        if (space > 230) {
          // Leave the top right with a loop, then fly off the right edge.
          const r = 38;
          const e = [last[0] + 45, last[1] - 45];
          const cx = e[0] - 0.707 * r, cy = e[1] - 0.707 * r;
          after.push(...loop(cx, cy, r, 1).slice(1));
          after.push([cx + r, cy + r + 12], [cx + r + 120, cy + r + 2], [R + 80, cy + r - 14]);
        } else if (space > -40) {
          after.push([last[0] + 50, last[1] - 40], [Math.max(R + 80, last[0] + 120), last[1] - 70]);
        }
        mainPts = [...before, ...core, ...after];
        main.dotsAt = DOTS.map(at);
      }

      // Second wasp: drops in from above on the right, loops, and lands beside
      // the heading, facing it.
      let rest = narrow.matches ? [t.right + 18, t.top + 2] : [t.right + 30, t.top + 4];
      if (rest[0] > R - 26) rest = [t.right - 12, t.top - 20]; // no room beside it: above the end of the word
      const span = narrow.matches ? Math.max(40, Math.min(R - rest[0] - 4, 120)) : 300;
      const r = narrow.matches ? 22 : 34;
      const lx = rest[0] + span * 0.55, ly = rest[1] - (narrow.matches ? rise[1] : rise[0]);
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
        if (!f.on) {
          // Its dots go too, or they'd float on with no line (after a resize below 1100px).
          f.dots.forEach((c) => c.remove());
          f.dots = [];
          continue;
        }
        f.wasp.firstChild.firstChild.setAttribute("transform",
          `scale(${narrow.matches ? 1.2 : 1.5}) translate(${-WASP_CENTER[0]} ${-WASP_CENTER[1]})`);
        const d = smooth(pts);
        f.line.setAttribute("d", d);
        f.reveal.setAttribute("d", d);
        f.mask.setAttribute("x", L - 400);
        f.mask.setAttribute("y", -600);
        f.mask.setAttribute("width", R - L + 800);
        f.mask.setAttribute("height", H + 1200);
        f.length = f.line.getTotalLength();
        f.reveal.setAttribute("stroke-dasharray", `${f.length} ${f.length + 20}`);
        // Dots sit on the line where it passes nearest the designed spots.
        // The line is sampled once for all the dots: getPointAtLength is slow.
        f.dots.forEach((c) => c.remove());
        let samples = null;
        f.dots = (f.dotsAt || []).map(([x, y]) => {
          if (!samples) {
            samples = [];
            for (let s = 0; s <= f.length; s += 4) {
              const p = f.line.getPointAtLength(s);
              samples.push([s, p.x, p.y]);
            }
          }
          let best = 0, bestD = Infinity;
          for (const [s, px, py] of samples) {
            const dd = (px - x) ** 2 + (py - y) ** 2;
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

    const watch = () => {
      if ("IntersectionObserver" in window) {
        const io = new IntersectionObserver((entries) => {
          if (entries.some((e) => e.isIntersecting)) { io.disconnect(); fly(); }
        }, { rootMargin: "0px 0px -30% 0px" });
        io.observe(section);
      } else fly();
    };
    // A link to a spot further down (/projects/#more-owasp), a reload or Back
    // scrolls the page around the time it finishes loading, sometimes after it
    // and sometimes smoothly, over many frames. Until it gets there the top of the
    // page looks visible, and the wasps would fly out of sight. So once the page
    // has loaded, wait until it has stopped scrolling for a moment.
    const nav = performance.getEntriesByType?.("navigation")?.[0]?.type;
    if (location.hash || nav === "reload" || nav === "back_forward") {
      let loaded = document.readyState === "complete";
      let timer = 0;
      const settled = () => {
        removeEventListener("scroll", wait);
        requestAnimationFrame(watch);
      };
      const wait = () => {
        clearTimeout(timer);
        if (loaded) timer = setTimeout(settled, 300);
      };
      addEventListener("scroll", wait, { passive: true });
      if (loaded) wait();
      else addEventListener("load", () => { loaded = true; wait(); }, { once: true });
    } else watch();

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
  }
})();
