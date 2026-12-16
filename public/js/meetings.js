// Meetings page: keeps "Next meeting" current, and the bell's reminders dialog
// (calendar subscription, and email once the site can send it).
(() => {
  const FEED = "owaspmcallen.org/meetings/owasp-mcallen.ics";
  const KEY = "owasp-mcallen-reminders"; // "calendar" | "email-sent" | "email"
  const DAY = 86400000;
  const TZ = "America/Chicago";

  // ---------------------------------------------------------------- next meeting
  const items = [...document.querySelectorAll(".mt-item[data-start]")].map((li) => ({
    li,
    from: new Date(li.dataset.start),
    to: new Date(li.dataset.end),
    title: li.querySelector(".mt-item__title")?.textContent || "",
    when: li.querySelector(".mt-item__when")?.textContent || "",
    where: li.querySelector(".mt-item__where")?.textContent || "",
  }));
  const next = document.querySelector("[data-next]");
  const count = next?.querySelector("[data-next-count]");

  // Calendar days between two instants, counted in McAllen.
  const dayNumber = (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric" })
      .formatToParts(t).map((x) => [x.type, x.value]));
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)) / DAY;
  };
  const clock = (t) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(t).replace(":00", "");

  function refresh() {
    const now = new Date();
    let upcoming = null;
    for (const it of items) {
      const done = now >= it.to;
      it.li.classList.toggle("is-past", done);
      if (!done && !upcoming && !it.li.classList.contains("is-cancelled")) upcoming = it;
      it.li.classList.remove("is-next");
    }
    upcoming?.li.classList.add("is-next");
    if (!next) return;
    if (!upcoming) {
      next.querySelector("[data-next-label]")?.replaceChildren("Next meeting");
      count && (count.textContent = "The next meetings are being planned.");
      return;
    }
    // The page is built ahead of time: if the meeting it shows is over, show the next one.
    const title = next.querySelector("[data-next-title]");
    if (title && title.textContent !== upcoming.title) {
      title.textContent = upcoming.title;
      title.setAttribute("href", `#${upcoming.li.id}`);
      next.querySelector("[data-next-link]")?.setAttribute("href", `#${upcoming.li.id}`);
      const meta = next.querySelector("[data-next-meta]");
      if (meta) meta.textContent = `${upcoming.when} · ${upcoming.where}`;
      next.querySelector(".mt-tag--planned")?.toggleAttribute("hidden", !upcoming.li.classList.contains("is-planned"));
    }
    if (!count) return;
    const days = dayNumber(upcoming.from) - dayNumber(now);
    if (now >= upcoming.from) count.textContent = `Happening now, until ${clock(upcoming.to)}.`;
    else if (days === 0) count.textContent = `Today, starting at ${clock(upcoming.from)}.`;
    else if (days === 1) count.textContent = `Tomorrow at ${clock(upcoming.from)}.`;
    else if (days < 14) count.textContent = `In ${days} days.`;
    else count.textContent = `In ${Math.round(days / 7)} weeks.`;
  }
  refresh();
  setInterval(refresh, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });

  // ---------------------------------------------------------------- reminders
  const dialog = document.getElementById("reminders");
  const bells = [...document.querySelectorAll("[data-bell], [data-bell-open]")];
  const bell = document.querySelector("[data-bell]");
  const bellLabel = document.querySelector("[data-bell-label]");
  const done = dialog?.querySelector("[data-remind-done]");
  const title = dialog?.querySelector("[data-remind-title]");
  if (!dialog || typeof dialog.showModal !== "function") return; // the feed link under the schedule still works

  const store = {
    get() { try { return localStorage.getItem(KEY); } catch { return null; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch {} },
  };

  function paint(justNow = false) {
    const state = store.get();
    const on = state === "calendar" || state === "email";
    bell?.classList.toggle("is-on", on || state === "email-sent");
    bell?.setAttribute("aria-label", on ? "Reminders are on. Change how you get them" : "Get meeting reminders");
    if (bellLabel) bellLabel.textContent = on ? "Reminders on" : state === "email-sent" ? "Check your email" : "Get reminders";
    let text = "";
    if (state === "calendar") text = "You’re set. Your calendar will remind you the day before each meeting, and new meetings will show up in it.";
    else if (state === "email") text = "You’re set. You’ll get an email a week before and the day before each meeting.";
    else if (state === "email-sent") text = "Almost there: open the email we just sent and confirm. Then you’ll get a reminder before each meeting.";
    if (done) {
      done.textContent = text;
      done.hidden = !text;
      done.classList.toggle("is-new", justNow);
    }
    if (title) title.textContent = on ? "Reminders are on" : "Get meeting reminders";
  }

  for (const b of bells) {
    b.hidden = false;
    b.addEventListener("click", () => {
      paint();
      dialog.showModal();
    });
  }
  // Click on the backdrop closes it.
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

  for (const a of dialog.querySelectorAll("[data-subscribe]")) {
    a.addEventListener("click", () => {
      store.set("calendar");
      // Let the calendar app open first.
      setTimeout(() => paint(true), 400);
    });
  }

  const copyStatus = dialog.querySelector("[data-copy-status]");
  dialog.querySelector("[data-copy-feed]")?.addEventListener("click", async () => {
    const url = `https://${FEED}`;
    try {
      await navigator.clipboard.writeText(url);
      copyStatus.textContent = "Copied.";
    } catch {
      copyStatus.textContent = url;
    }
  });

  // Email, once the site can send it: GET says whether it's ready.
  const emailOpt = dialog.querySelector("[data-email-opt]");
  const form = dialog.querySelector("[data-email-form]");
  const msg = dialog.querySelector("[data-email-msg]");
  const say = (text, bad = false) => {
    if (!msg) return;
    msg.textContent = text;
    msg.classList.toggle("is-error", bad);
  };
  fetch("/api/meetings/subscribe", { headers: { Accept: "application/json" }, credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (d?.email && emailOpt) emailOpt.hidden = false; })
    .catch(() => {});

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = form.elements.email;
    const email = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      say("That doesn’t look like an email address.", true);
      input.focus();
      return;
    }
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    say("Sending…");
    try {
      const r = await fetch("/api/meetings/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        store.set("email-sent");
        form.reset();
        say(`Check ${email} for a link to confirm.`);
        paint(true);
      } else if (r.status === 429) {
        say("Too many tries. Please wait a few minutes and try again.", true);
      } else if (d.error === "bad_email") {
        say("That doesn’t look like an email address.", true);
      } else {
        say("Couldn’t send the email right now. Try again later, or add the calendar above.", true);
      }
    } catch {
      say("Couldn’t reach the site. Check your connection and try again.", true);
    } finally {
      btn.disabled = false;
    }
  });

  // Back from the confirmation link (/meetings/?reminders=on).
  const params = new URLSearchParams(location.search);
  if (params.get("reminders") === "on") {
    store.set("email");
    history.replaceState(null, "", location.pathname + location.hash);
    paint(true);
    dialog.showModal();
  } else if (params.get("reminders") === "off") {
    if (store.get()?.startsWith("email")) store.set("");
    history.replaceState(null, "", location.pathname + location.hash);
  }
  paint();
})();
