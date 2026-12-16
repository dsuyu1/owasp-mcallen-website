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
    // The page is built ahead of time: if the meeting the card shows is over, show
    // the next one, or "To be announced" once the schedule has run out.
    if (!next?.dataset.nextId) return;
    const title = next.querySelector("[data-next-title]");
    const meta = next.querySelector("[data-next-meta]");
    const planned = next.querySelector(".mt-tag--planned");
    if (!upcoming) {
      delete next.dataset.nextId;
      if (title) { title.textContent = "To be announced"; title.removeAttribute("href"); }
      if (meta) meta.textContent = "Get reminders and you’ll hear as soon as it’s set.";
      planned?.setAttribute("hidden", "");
      next.querySelector("[data-next-acts]")?.setAttribute("hidden", "");
      count?.setAttribute("hidden", "");
      return;
    }
    if (next.dataset.nextId !== upcoming.li.id) {
      next.dataset.nextId = upcoming.li.id;
      // The registration link was for the meeting the page was built with.
      next.querySelector("[data-next-reg]")?.remove();
      next.querySelector("[data-next-banner]")?.remove();
      next.classList.remove("mt-next--art");
      if (title) { title.textContent = upcoming.title; title.setAttribute("href", `#${upcoming.li.id}`); }
      next.querySelector("[data-next-link]")?.setAttribute("href", `#${upcoming.li.id}`);
      if (meta) meta.textContent = `${upcoming.when} · ${upcoming.where}`;
      planned?.toggleAttribute("hidden", !upcoming.li.classList.contains("is-planned"));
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
  const pending = dialog?.querySelector("[data-cal-pending]");
  const title = dialog?.querySelector("[data-remind-title]");
  if (!dialog || typeof dialog.showModal !== "function") return; // the feed link under the schedule still works

  const store = {
    get() { try { return localStorage.getItem(KEY); } catch { return null; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch {} },
  };

  // After a calendar button, until they say they added it: not stored.
  let waiting = false;

  function paint(justNow = false) {
    const state = store.get();
    const on = state === "calendar" || state === "email";
    bell?.classList.toggle("is-on", on || state === "email-sent");
    // The visible label is the button's name.
    if (bellLabel) bellLabel.textContent = state === "calendar" ? "In your calendar" : state === "email" ? "Reminders on" : state === "email-sent" ? "Check your email" : "Get reminders";
    let text = "";
    if (state === "calendar") text = "You’re set. New meetings and changes show up in your calendar on their own.";
    else if (state === "email") text = "You’re set. You’ll get an email a week before and the day before each meeting.";
    else if (state === "email-sent") text = "Almost there: open the email we just sent and confirm. Then you’ll get a reminder before each meeting.";
    if (pending) {
      pending.hidden = !waiting;
      pending.classList.toggle("is-new", waiting && justNow);
    }
    if (done) {
      done.textContent = text;
      done.hidden = !text || waiting;
      done.classList.toggle("is-new", justNow && !waiting);
    }
    if (title) title.textContent = state === "email" ? "Reminders are on" : "Get meeting reminders";
  }

  for (const b of bells) {
    b.hidden = false;
    b.addEventListener("click", () => {
      paint();
      checkEmail();
      dialog.showModal();
    });
  }
  // A click on the backdrop closes it. Clicks on the dialog's own padding also
  // land on the dialog element, so check where the click was.
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });

  // A calendar button can't tell whether the app added the feed, so ask.
  for (const a of dialog.querySelectorAll("[data-subscribe]")) {
    a.addEventListener("click", () => {
      // Let the calendar app open first.
      setTimeout(() => { waiting = true; paint(true); }, 400);
    });
  }
  dialog.querySelector("[data-cal-confirm]")?.addEventListener("click", () => {
    waiting = false;
    store.set("calendar");
    paint(true);
    done?.focus();
  });
  dialog.addEventListener("close", () => { waiting = false; });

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
  // Asked once, the first time the dialog opens.
  let asked = false;
  function checkEmail() {
    if (asked || !emailOpt) return;
    asked = true;
    fetch("/api/meetings/subscribe", { headers: { Accept: "application/json" }, credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.email) emailOpt.hidden = false; })
      .catch(() => {});
  }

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
    checkEmail();
    dialog.showModal();
  } else {
    if (params.get("reminders") === "off") {
      if (store.get()?.startsWith("email")) store.set("");
      history.replaceState(null, "", location.pathname + location.hash);
    }
    paint();
  }
})();
