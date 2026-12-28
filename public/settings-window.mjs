// The settings as a window of their own above the current page: areas on the left, their entries on the
// right. Everything applies at once; there is nothing to confirm. The entries themselves belong to app.js.
import {attachIcon} from "./icons.mjs";
import {localize} from "./i18n.mjs";

const lastKey = "pgb-light-settings-pane";
const plain = text => String(text ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim();

/** Buttons with a small picture for the entries of a hidden select; the select stays the one that counts. */
export function choiceButtons(select, host, className) {
  const buttons = [...select.options].map(option => {
    const button = document.createElement("button"), face = document.createElement("i"), name = document.createElement("span");
    button.type = "button";
    button.className = className;
    button.dataset.value = option.value;
    button.setAttribute("role", "radio");
    face.setAttribute("aria-hidden", "true");
    name.textContent = localize(option.textContent.trim());
    button.append(face, name);
    button.addEventListener("click", () => {
      if (select.value === option.value) return;
      select.value = option.value;
      select.dispatchEvent(new Event("change", {bubbles: true}));
      sync();
    });
    return button;
  });
  function sync() {
    for (const button of buttons) {
      const on = button.dataset.value === select.value;
      button.setAttribute("aria-checked", String(on));
      button.tabIndex = on ? 0 : -1;
    }
  }
  host.addEventListener("keydown", event => {
    const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[event.key], at = buttons.indexOf(event.target);
    if (!step || at < 0) return;
    event.preventDefault();
    const next = buttons[(at + step + buttons.length) % buttons.length];
    next.click();
    next.focus();
  });
  host.replaceChildren(...buttons);
  sync();
  return sync;
}

/**
 * dialog: the prepared <dialog>. blocked(): the settings must not open now; needsProject(): areas that
 * act on the open project are hidden; onOpen(): refresh what comes from the computer; busy(): keys belong
 * to something else at the moment (a shortcut is being recorded).
 */
export function mountSettings(dialog, {blocked = () => false, projectClosed = () => false, onOpen = () => {}, busy = () => false} = {}) {
  const find = name => dialog.querySelector(`[data-settings-${name}]`);
  const nav = find("nav"), title = find("title"), body = find("body"), search = find("search"), none = find("none"), close = find("close");
  const panes = [...body.querySelectorAll(":scope > [data-pane]")];
  let current = "", back = null;
  try { current = localStorage.getItem(lastKey) || ""; } catch { /* Starts with the first area. */ }
  const buttons = new Map(panes.map(pane => {
    const button = document.createElement("button"), text = document.createElement("span");
    button.type = "button";
    button.dataset.settingsPane = pane.dataset.pane;
    text.textContent = localize(pane.dataset.title);
    button.append(text);
    attachIcon(button, pane.dataset.icon);
    button.addEventListener("click", () => show(pane.dataset.pane));
    return [pane.dataset.pane, button];
  }));
  nav.append(...buttons.values());
  attachIcon(close, "close");
  const sync = [["appearance", "look-choice", "pgb-look"], ["accent", "accent-choice", "pgb-accent-dot"], ["size", "size-choice", "pgb-size"]]
    .map(([select, host, className]) => choiceButtons(dialog.querySelector(`[data-${select}]`), dialog.querySelector(`[data-${host}]`), className));

  /** An area without anything for this computer (e.g. in the browser) is left out. */
  const available = pane => !(pane.hasAttribute("data-needs-project") && projectClosed()) && (!pane.children.length || [...pane.children].some(node => !node.hidden));
  function refresh() {
    const words = plain(search.value).split(" ").filter(Boolean);
    let first = "";
    for (const pane of panes) {
      const text = plain(`${localize(pane.dataset.title)} ${pane.textContent} ${[...pane.querySelectorAll("option")].map(option => option.textContent).join(" ")}`);
      const shown = available(pane) && words.every(word => text.includes(word));
      buttons.get(pane.dataset.pane).hidden = !shown;
      if (shown) first ||= pane.dataset.pane;
    }
    none.hidden = Boolean(first);
    if (!first) return;
    if (buttons.get(current)?.hidden !== false) show(first);
    else show(current);
  }
  function show(id) {
    const changed = current !== id;
    current = id;
    for (const pane of panes) pane.hidden = pane.dataset.pane !== id;
    for (const [name, button] of buttons) { if (name === id) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current"); }
    title.textContent = localize(panes.find(pane => pane.dataset.pane === id).dataset.title);
    if (changed) { body.scrollTop = 0; try { localStorage.setItem(lastKey, id); } catch { /* Only for this window. */ } }
  }
  /** Opens the window, with id at a certain area; false when it must stay closed. */
  function open(id = "") {
    if (blocked()) return false;
    if (id && buttons.has(id)) { search.value = ""; current = id; }
    refresh();
    for (const run of sync) run();
    if (!dialog.open) {
      back = document.activeElement;
      dialog.showModal();
      (buttons.get(current) ?? close).focus({preventScroll: true});
    }
    onOpen();
    return true;
  }
  function shut() {
    if (!dialog.open) return;
    // A name that is still being typed counts.
    if (dialog.contains(document.activeElement)) document.activeElement.blur();
    dialog.close();
    if (back?.isConnected) back.focus?.({preventScroll: true});
    back = null;
  }
  search.addEventListener("input", refresh);
  search.addEventListener("keydown", event => { if (event.key === "Escape" && search.value) { event.preventDefault(); event.stopPropagation(); search.value = ""; refresh(); } });
  nav.addEventListener("keydown", event => {
    if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    const list = [...buttons.values()].filter(button => !button.hidden), next = list[(list.indexOf(event.target) + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length];
    next?.click();
    next?.focus();
  });
  close.addEventListener("click", shut);
  dialog.addEventListener("cancel", event => { if (event.target !== dialog) return; event.preventDefault(); if (!busy()) shut(); });
  // A click beside the window closes it; dragging out of a field does not.
  dialog.addEventListener("pointerdown", event => { if (event.target === dialog) shut(); });
  return {open, close: shut, refresh, sync() { for (const run of sync) run(); }, get opened() { return dialog.open; }, get pane() { return current; }};
}
