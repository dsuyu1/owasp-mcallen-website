// Mobile nav toggle
const nav = document.querySelector(".nav");
const toggle = document.querySelector(".nav__toggle");
toggle?.addEventListener("click", () => {
  const open = nav.classList.toggle("is-open");
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
});
document.querySelectorAll(".nav__menu a").forEach((a) =>
  a.addEventListener("click", () => {
    nav.classList.remove("is-open");
    toggle?.setAttribute("aria-expanded", "false");
  })
);

// Newsletter form: placeholder handler until a mailing-list provider is connected
const form = document.querySelector(".subscribe__form");
form?.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = form.querySelector("input");
  if (!input.checkValidity()) return input.reportValidity();
  input.value = "";
  input.placeholder = "Thanks! You're on the list.";
  form.classList.add("is-done");
});
