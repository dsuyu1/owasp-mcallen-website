// Smooth in-page scrolling from here on (see html.is-ready in styles.css).
if (document.readyState === "complete") document.documentElement.classList.add("is-ready");
else addEventListener("load", () => document.documentElement.classList.add("is-ready"), { once: true });

// Mobile nav toggle
const nav = document.querySelector(".nav");
const toggle = document.querySelector(".nav__toggle");
function setMenuOpen(open) {
  nav?.classList.toggle("is-open", open);
  toggle?.setAttribute("aria-expanded", String(open));
  toggle?.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}
toggle?.addEventListener("click", () => setMenuOpen(!nav.classList.contains("is-open")));
document.querySelectorAll(".nav__menu a").forEach((a) => a.addEventListener("click", () => setMenuOpen(false)));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && nav?.classList.contains("is-open")) { setMenuOpen(false); toggle?.focus(); }
});

// Shadow under the sticky nav once it is stuck to the top (not while the banner above it scrolls away).
const onScroll = () => nav?.classList.toggle("is-scrolled", window.scrollY > 4 && nav.getBoundingClientRect().top <= 0);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();
