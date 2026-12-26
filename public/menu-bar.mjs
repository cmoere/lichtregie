import {el} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {openContextMenu, closeContextMenu} from "./desk-inspector.mjs";
import {acceleratorOf, pressedCombo, sameCombo} from "./menu-keys.mjs";

/* Menu bar: one description for the bar in the window (Windows, browser) and for the bar of macOS. menus() returns
   [[title, entries]] in the form of openContextMenu; it is asked again every time, so checks and grey entries are right. */

const usable = entries => (typeof entries === "function" ? entries() : entries).filter(entry => entry !== false && entry !== undefined);
/** All entries that can be chosen, with their place in the bar: {path, label, run, options}. */
function* flatEntries(menus, before = []) {
  for (const [title, entries] of menus) for (const entry of usable(entries)) {
    if (!entry) continue;
    const [label, run, options = {}] = entry, path = [...before, title, label];
    if (options.sub) yield* flatEntries([[label, options.sub]], [...before, title]); else yield {path, label, run, options};
  }
}
/** The menus as plain data for the menu bar of the operating system. */
export function describeMenus(menus, before = []) {
  return menus.map(([title, entries]) => ({label: localize(title), items: usable(entries).map(entry => {
    if (!entry) return {type: "separator"};
    const [label, , {disabled = false, checked, combo = "", own = false, sub = null, role = null} = {}] = entry, text = own ? label : localize(label), path = [...before, title];
    if (sub) return {label: text, enabled: !disabled, items: describeMenus([[label, sub]], path)[0].items};
    return {label: text, id: JSON.stringify([...path, label]), enabled: !disabled, ...(typeof checked === "boolean" ? {checked} : {}), ...(combo && acceleratorOf(combo) ? {accelerator: acceleratorOf(combo)} : {}), ...(role ? {role} : {})};
  })}));
}

export function createMenuBar({host, root, menus, mac = false, blocked = () => false, native = null, onError = () => {}}) {
  let open = -1, sent = "", timer = 0, origin = null;
  const attempt = run => { try { const result = run(); if (result?.catch) result.catch(onError); } catch (error) { onError(error); } };
  const titles = () => [...host.querySelectorAll("[data-menu-title]")];
  function draw() {
    host.setAttribute("role", "menubar");
    host.setAttribute("aria-label", localize("Menüleiste"));
    host.replaceChildren(...menus().map(([title], index) => {
      const node = el("button", title);
      node.type = "button";
      node.dataset.menuTitle = title;
      node.setAttribute("role", "menuitem");
      node.setAttribute("aria-haspopup", "menu");
      node.setAttribute("aria-expanded", "false");
      node.tabIndex = index ? -1 : 0;
      node.addEventListener("pointerdown", event => { if (event.button) return; event.preventDefault(); if (open === index) closeContextMenu(); else show(index); });
      node.addEventListener("click", event => { if (event.detail === 0) show(index); });
      node.addEventListener("pointerenter", () => { if (open >= 0 && open !== index) show(index); });
      node.addEventListener("keydown", event => {
        const by = {ArrowLeft: -1, ArrowRight: 1}[event.key], all = titles();
        if (by) { event.preventDefault(); all[(index + by + all.length) % all.length].focus(); } else if (event.key === "ArrowDown") { event.preventDefault(); show(index); }
      });
      return node;
    }));
  }
  // An entry works on what had the focus before the menu, for example a text field.
  const withFocus = entry => { if (!entry) return entry; const [label, run, options = {}] = entry, sub = options.sub; return [label, () => { if (origin?.isConnected) origin.focus({preventScroll: true}); attempt(run); }, sub ? {...options, sub: () => usable(sub).map(withFocus)} : options]; };
  function show(index) {
    const list = menus(), at = (index + list.length) % list.length, node = titles()[at];
    if (!node || blocked()) return;
    const box = node.getBoundingClientRect(), entries = usable(list[at][1]);
    if (open < 0 && !host.contains(document.activeElement)) origin = document.activeElement;
    openContextMenu(root, {clientX: box.left - 1, clientY: box.bottom + 2, preventDefault() {}, stopPropagation() {}}, entries.map(withFocus), {onSide: by => show(at + by), onClose: () => { if (open === at) open = -1; node.setAttribute("aria-expanded", "false"); }});
    open = at;
    node.setAttribute("aria-expanded", "true");
  }
  // Every shortcut that is written in a menu works, also where no other part of the window listens to it.
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.repeat || blocked()) return;
    if (event.key === "F10" && !event.shiftKey && host.offsetParent) { event.preventDefault(); titles()[0]?.focus(); return; }
    const pressed = pressedCombo(event, mac), typing = event.target.closest?.("input,textarea,select,[contenteditable=true]");
    if (!pressed || !/Primary|^F\d/.test(pressed) || typing && /^Primary\+(?:Shift\+)?(?:[ACVXZ]|Backspace|Enter|Arrow\w+)$/.test(pressed)) return;
    for (const {run, options} of flatEntries(menus())) if (!options.disabled && !options.role && sameCombo(options.combo, pressed)) { event.preventDefault(); attempt(run); return; }
  });
  return {
    draw,
    /** The state of the window changed: the bar of the operating system follows a moment later. */
    changed() {
      if (!native) return;
      timer ||= setTimeout(() => { timer = 0; const next = describeMenus(menus()), key = JSON.stringify(next); if (key !== sent) { sent = key; native(next); } }, 250);
    },
    /** Runs an entry that was chosen in the bar of the operating system. */
    run(id) {
      if (blocked()) return;
      let path; try { path = JSON.stringify(JSON.parse(id)); } catch { return; }
      for (const entry of flatEntries(menus())) if (JSON.stringify(entry.path) === path) { if (!entry.options.disabled) attempt(entry.run); return; }
    }
  };
}
