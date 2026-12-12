// Kickoff check-in on /agenda/: type a name, then say whether you already
// RSVP'd on Eventbrite (if not, the Eventbrite link shows). The server keeps the
// list (/api/checkin); this device's own check-ins come back from it on reload.
(() => {
  const root = document.querySelector("[data-checkin]");
  if (!root) return;
  const $ = (sel) => root.querySelector(sel);
  const form = $("[data-checkin-form]");
  const input = form.querySelector('input[name="name"]');
  const submit = $("[data-checkin-submit]");
  const msg = $("[data-checkin-msg]");
  const lead = $("[data-checkin-lead]");
  const done = $("[data-checkin-done]");
  const ok = $("[data-checkin-ok]");
  const yes = $("[data-rsvp-yes]");
  const no = $("[data-rsvp-no]");
  const list = $("[data-checkin-list]");
  const another = $("[data-checkin-another]");
  const note = $("[data-rsvp-note]");
  const rsvpLink = $("[data-rsvp-link]");
  const answers = [...root.querySelectorAll("[data-rsvp]")];
  const EVENT = "kickoff-2026";
  const FLAG = "owasp-checkin"; // js/event.js reads it so the banner stops asking

  // The script checks the name itself, so its message shows instead of the
  // browser's bubble (required/minlength still apply without JavaScript).
  form.noValidate = true;

  let mine = []; // this device's check-ins, oldest first
  let current = null;
  let acted = false; // checked someone in since the page loaded

  const MESSAGES = {
    invalid_name: "Type your name, at least 2 characters.",
    not_open: "Check-in opens on Saturday, Dec 12.",
    closed: "Check-in for the kickoff has closed. Thanks for coming!",
    too_many: "Too many check-ins just now. Try again in a few minutes, or ask a volunteer at the door.",
    full: "Check-in is full. Ask a volunteer at the door.",
    bad_origin: "That came from another site, so it was refused. Try again on this page.",
    unavailable: "Check-in isn’t available right now. Ask a volunteer at the door.",
  };

  async function api(path, { method = "GET", body } = {}) {
    try {
      const res = await fetch(path, {
        method,
        credentials: "same-origin",
        cache: "no-store",
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
      return { ok: res.ok, status: res.status, body: await res.json().catch(() => ({})) };
    } catch {
      return { ok: false, status: 0, body: { message: "Couldn’t reach the server. Check your connection and try again." } };
    }
  }

  function say(text, isError = false) {
    msg.textContent = text;
    msg.classList.toggle("is-error", isError);
    if (isError) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }

  function setAnswer(rsvp) {
    note.textContent = "";
    for (const b of answers) b.setAttribute("aria-pressed", String(b.dataset.rsvp === rsvp));
    yes.hidden = rsvp !== "yes";
    no.hidden = rsvp !== "no";
  }

  function showDone(c, focus = false) {
    current = c;
    form.hidden = true;
    done.hidden = false;
    const who = document.createElement("strong");
    who.textContent = c.name;
    ok.replaceChildren("You’re checked in, ", who, ". Welcome!");
    setAnswer(c.rsvp);
    const others = mine.filter((m) => m.id !== c.id).map((m) => m.name);
    list.textContent = others.length ? `Also checked in on this device: ${others.join(", ")}. ` : "";
    if (focus) ok.focus();
  }

  function showForm(focus = false) {
    current = null;
    done.hidden = true;
    form.hidden = false;
    say("");
    if (focus) input.focus();
  }

  // Before Saturday or after 6 PM: say so and turn the form off.
  function setOpen(open, closed) {
    input.disabled = submit.disabled = !open;
    if (open) return;
    lead.textContent = closed ? MESSAGES.closed : MESSAGES.not_open;
  }

  function remember() {
    try { localStorage.setItem(FLAG, EVENT); } catch { /* private mode: the banner just keeps asking */ }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (name.length < 2) {
      say(MESSAGES.invalid_name, true);
      input.focus();
      return;
    }
    submit.disabled = true;
    submit.textContent = "Checking in…";
    say("");
    const { ok: good, body } = await api("/api/checkin", { method: "POST", body: { name } });
    submit.disabled = false;
    submit.textContent = "Check in";
    if (!good || !body.checkin) {
      say(body.message || "Couldn’t check you in. Try again.", true);
      input.focus();
      return;
    }
    acted = true;
    mine = mine.filter((m) => m.id !== body.checkin.id).concat(body.checkin);
    remember();
    input.value = "";
    showDone(body.checkin, true);
  });

  input.addEventListener("input", () => { if (input.hasAttribute("aria-invalid")) say(""); });

  for (const b of answers) {
    b.addEventListener("click", async () => {
      if (!current) return;
      const c = current;
      const rsvp = b.dataset.rsvp;
      c.rsvp = rsvp;
      setAnswer(rsvp);
      // On a small phone the Eventbrite button can land under the dock.
      if (rsvp === "no") rsvpLink.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      // The Eventbrite link shows either way. Saving the answer is for the
      // organizers' list, so try once more if the network blips. A newer tap
      // wins: a retry of an older answer stops.
      for (let i = 0; i < 2; i++) {
        if (c.rsvp !== rsvp) return;
        const { ok: saved, status } = await api("/api/checkin/rsvp", { method: "POST", body: { id: c.id, rsvp } });
        if (saved || (status >= 400 && status < 500)) return;
        if (i === 0) await new Promise((r) => setTimeout(r, 1500));
      }
      if (c.rsvp === rsvp && current === c) note.textContent = "Couldn’t save your answer. Tap it again when you’re back online.";
    });
  }

  another.addEventListener("click", () => showForm(true));

  // A form post without JavaScript comes back with ?checkin=<code> on a problem.
  const code = new URLSearchParams(location.search).get("checkin");
  if (code && MESSAGES[code]) say(MESSAGES[code], true);

  (async () => {
    const t = Date.now() / 1000;
    const { ok: good, body } = await api("/api/checkin");
    if (!good) return; // leave the form as it is; submitting reports any problem
    const listed = Array.isArray(body.checkins) ? body.checkins : [];
    // Someone already checked in on this load (the answer came back slowly):
    // keep their confirmation, and just add the earlier names to the list.
    if (acted) {
      mine = [...listed.filter((c) => !mine.some((m) => m.id === c.id)), ...mine];
      if (current) showDone(current);
      return;
    }
    setOpen(body.open, t >= body.closesAt);
    mine = listed;
    if (mine.length) {
      remember();
      showDone(mine[mine.length - 1]);
    }
  })();
})();
