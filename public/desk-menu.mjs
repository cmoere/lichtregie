import {button, el, named, slider} from "./lightkey-ui.mjs";

/* Menu that opens with a right click, and the shared sliders of a group of scenes. */

/** Live controls a group can show for its scenes: [key, label, min, max, step, neutral]. */
export const frameControls = Object.freeze([
  ["speed", "Tempo", 0, 4, .05, 1], ["fadeTime", "Überblendzeit", 0, 2, .05, 1], ["intensity", "Helligkeit", 0, 1, .01, 1],
  ["hue", "Farbton", -.5, .5, .01, 0], ["warmth", "Farbwärme", -1, 1, .02, 0], ["pan", "Pan", -1, 1, .01, 0], ["tilt", "Tilt", -1, 1, .01, 0]
]);
export const frameShows = item => Array.isArray(item.controls) ? item.controls : ["speed", "fadeTime", "intensity"];

let openedMenu = null;
/** Menu at the pointer. entries: [label, run, {icon, danger, disabled}] or null for a line. */
export function openContextMenu(host, event, entries) {
  event.preventDefault();
  event.stopPropagation();
  openedMenu?.();
  const back = document.activeElement;
  const menu = el("div", "", "lk-menu lk-context");
  menu.setAttribute("role", "menu");
  const close = () => { menu.remove(); document.removeEventListener("pointerdown", outside, true); removeEventListener("blur", close); if (openedMenu === close) openedMenu = null; };
  const outside = other => { if (!menu.contains(other.target)) close(); };
  for (const entry of entries) {
    if (!entry) { if (menu.lastChild && menu.lastChild.tagName !== "HR") menu.append(document.createElement("hr")); continue; }
    const [label, run, {icon = null, danger = false, disabled = false, own = false} = {}] = entry;
    const node = button(own ? "" : label, () => { close(); run(); }, danger ? "lk-danger" : "", icon);
    if (own) node.append(named("span", label));
    node.setAttribute("role", "menuitem");
    node.disabled = disabled;
    menu.append(node);
  }
  if (menu.lastChild?.tagName === "HR") menu.lastChild.remove();
  menu.addEventListener("keydown", key => {
    const items = [...menu.querySelectorAll("button:not(:disabled)")], at = items.indexOf(document.activeElement);
    if (key.key === "Escape") { close(); back?.focus?.(); }
    else if (key.key === "ArrowDown") items[(at + 1) % items.length]?.focus();
    else if (key.key === "ArrowUp") items[(at - 1 + items.length) % items.length]?.focus();
    else return;
    key.preventDefault();
    key.stopPropagation();
  });
  host.append(menu);
  const {width, height} = menu.getBoundingClientRect(), area = document.documentElement;
  menu.style.left = `${Math.max(4, Math.min(event.clientX, area.clientWidth - width - 8))}px`;
  menu.style.top = `${Math.max(4, Math.min(event.clientY, area.clientHeight - height - 8))}px`;
  openedMenu = close;
  document.addEventListener("pointerdown", outside, true);
  addEventListener("blur", close);
  menu.querySelector("button:not(:disabled)")?.focus({preventScroll: true});
}

/** Sliders of a frame for live operation. */
export function frameSliders(item, values, set) {
  const mods = el("div", "", "lk-modifiers");
  for (const [key, label, min, max, step, neutral] of frameControls) {
    if (!frameShows(item).includes(key)) continue;
    const signed = neutral === 0;
    mods.append(slider(label, values[key] ?? neutral, min, max, step, value => set(key, signed && Math.abs(value) < step * 1.5 ? 0 : value)));
  }
  return mods;
}
