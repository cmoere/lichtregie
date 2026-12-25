/* Opens and closes the menu on small screens. The handbook brings its own languages, so its
   switch is placed here; on all other pages lang.js adds it. */
import {createLanguageSwitch} from "../../public/language-flags.mjs";

const menu = document.querySelector(".site-menu");
const toggle = menu.querySelector(".site-menu-button");
const set = open => {
  menu.classList.toggle("is-open", open);
  toggle.setAttribute("aria-expanded", String(open));
};
toggle.addEventListener("click", () => set(!menu.classList.contains("is-open")));
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || !menu.classList.contains("is-open")) return;
  set(false);
  toggle.focus();
});
// Also over the stage plan, which handles pointers itself.
document.addEventListener("pointerdown", event => { if (!menu.contains(event.target)) set(false); }, true);
menu.addEventListener("focusout", event => { if (event.relatedTarget && !menu.contains(event.relatedTarget)) set(false); });
menu.addEventListener("click", event => { if (event.target.closest(".site-menu-links a")) set(false); });

if (document.body.classList.contains("handbook-page")) {
  menu.querySelector(".site-menu-tools").prepend(createLanguageSwitch({current: document.documentElement.lang === "en" ? "en" : "de", onSelect: language => {
    try { localStorage.setItem("pgb-light-language", language); } catch { /* The address still carries the language. */ }
    location.href = `?lang=${language}${location.hash}`;
  }}));
}
