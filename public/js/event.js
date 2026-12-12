// Kickoff day (Sat, Dec 12, 2026, McAllen time): the schedule, and the banner at the
// top of every page that links to /agenda/. The agenda page lists the same sessions
// in its HTML; keep the two in step.
window.OWASPEvent = (() => {
  const at = (hm, day = "2026-12-12") => new Date(`${day}T${hm}:00-06:00`); // CST
  const sessions = [
    { start: "08:00", end: "09:00", title: "Check-in, breakfast tacos, coffee, and networking", short: "Check-in and breakfast", room: "1.202" },
    { start: "09:00", end: "09:10", title: "Welcome, chapter introduction, and sponsor thanks", short: "Welcome and introductions", room: "1.202" },
    { start: "09:10", end: "09:55", title: "AI in Application Development", short: "AI in App Development", room: "1.108", talk: true },
    { start: "09:55", end: "10:05", title: "Break" },
    { start: "10:05", end: "10:50", title: "I’m a Firefox Nightly tester IAmA", short: "Firefox Nightly tester IAmA", room: "1.108", talk: true },
    { start: "10:50", end: "11:00", title: "Break" },
    { start: "11:00", end: "11:30", title: "Demo time!", room: "1.108", talk: true },
    { start: "11:40", end: "12:00", title: "Chapter next steps, group photo, and closing", short: "Next steps and group photo", room: "1.202" },
  ].map((s) => ({ ...s, from: at(s.start), to: at(s.end) }));

  const DAY_START = at("00:00");
  const START = at("08:00");
  const END = at("12:00");
  const DAY_END = at("00:00", "2026-12-13");

  // "8:00 AM" from "08:00"
  const clock = (hm) => {
    const [h, m] = hm.split(":").map(Number);
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  };

  function status(now = new Date()) {
    const current = sessions.find((s) => now >= s.from && now < s.to) || null;
    const next = sessions.find((s) => s.from > now) || null;
    const phase = now < START ? "before" : now < END ? "during" : now < DAY_END ? "after" : "over";
    return { phase, today: now >= DAY_START && now < DAY_END, current, next };
  }

  return { sessions, START, END, DAY_END, clock, status };
})();

(() => {
  const bar = document.querySelector("[data-evbar]");
  if (!bar) return;
  const parts = {
    when: bar.querySelector("[data-evbar-when]"),
    what: bar.querySelector("[data-evbar-what]"),
    where: bar.querySelector("[data-evbar-where]"),
  };
  const set = (texts) => {
    for (const k of Object.keys(parts)) {
      parts[k].textContent = texts[k] || "";
      parts[k].hidden = !texts[k];
    }
  };
  const room = (s) => (s.room ? `in Room ${s.room}` : "");
  const name = (s) => s.short || s.title;

  function render() {
    const { phase, today, current, next } = window.OWASPEvent.status();
    bar.dataset.phase = phase;
    if (phase === "over") { bar.hidden = true; return; }
    if (phase === "before") {
      set({ when: today ? "Today, 8 AM:" : "Sat, Dec 12:", what: "Chapter kickoff", where: "at STC Pecan Campus, Building V" });
    } else if (phase === "during" && current) {
      set({ when: "Now:", what: name(current), where: room(current) });
    } else if (phase === "during" && next) {
      set({ when: `${window.OWASPEvent.clock(next.start)}:`, what: name(next), where: room(next) });
    } else {
      set({ when: "Thanks for coming to the kickoff!" });
    }
  }
  render();
  setInterval(render, 30000);
})();
