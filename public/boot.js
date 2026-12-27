// Loading screen while PGB Light starts. Runs before the program itself, so that it is there with the first
// picture; the program calls pgbBoot.done() as soon as it can be used.
(() => {
  const box = document.getElementById("pgb-boot");
  let english = false;
  try { english = localStorage.getItem("pgb-light-language") === "en"; } catch { /* German. */ }
  const text = box.querySelector("[data-boot-text]"), again = box.querySelector("[data-boot-reload]");
  text.textContent = english ? "Loading …" : "Wird geladen …";
  again.textContent = english ? "Load again" : "Neu laden";
  again.addEventListener("click", () => location.reload());
  const late = setTimeout(() => {
    text.textContent = english ? "This is taking longer than usual." : "Das dauert länger als gewohnt.";
    again.hidden = false;
  }, 20000);
  // Short enough not to be in the way, long enough not to flicker.
  const shortest = 1100;
  let ended = false;
  window.pgbBoot = {
    done() {
      if (ended) return;
      ended = true;
      clearTimeout(late);
      setTimeout(() => {
        box.classList.add("is-done");
        setTimeout(() => box.remove(), 420);
      }, Math.max(0, shortest - performance.now()));
    }
  };
})();
