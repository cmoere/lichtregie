// Shortcuts of the menus as text such as "Primary+Shift+D": read from the keyboard, shown to people and handed to Electron.
import {localize} from "./i18n.mjs";

const order = ["Primary", "Ctrl", "Alt", "Shift"];
const macSigns = {Primary: "⌘", Ctrl: "⌃", Alt: "⌥", Shift: "⇧"}, names = {Primary: "Strg", Ctrl: "Strg", Alt: "Alt", Shift: "Umschalt"};
const keySigns = {ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Backspace: "⌫", Enter: "⏎"};
const parts = combo => { const list = combo.split(/\+(?=.)/); return [list.slice(0, -1).sort((a, b) => order.indexOf(a) - order.indexOf(b)), list.at(-1)]; };

/** Shortcut of a key press, or null for a modifier alone. */
export function pressedCombo(event, mac = false) {
  if (event.isComposing || event.getModifierState?.("AltGraph") || ["Control", "Meta", "Alt", "Shift", "Dead"].includes(event.key) && !(event.key === "Dead" && event.altKey)) return null;
  // With Alt macOS writes other characters (⌥A is å), so the key itself counts.
  const letter = /^[a-z]$/i.test(event.key) ? event.key.toUpperCase() : event.altKey && /^Key[A-Z]$/.test(event.code ?? "") ? event.code.slice(3) : null;
  const key = letter ?? (event.key === " " ? "Space" : event.key === "Delete" && mac ? "Backspace" : event.key);
  const held = [mac ? event.metaKey && "Primary" : event.ctrlKey && "Primary", mac && event.ctrlKey && "Ctrl", event.altKey && "Alt", event.shiftKey && "Shift"].filter(Boolean);
  return [...held, key].join("+");
}
export const sameCombo = (a, b) => { if (!a || !b) return false; const [am, ak] = parts(a), [bm, bk] = parts(b); return ak === bk && am.join() === bm.join(); };
/** As people know it: ⇧⌘D on a Mac, Strg+Umschalt+D elsewhere. */
export function shortcutText(combo, mac = false) {
  const [held, key] = parts(combo), sign = keySigns[key] ?? (key === "Space" ? localize("Leertaste") : key);
  if (mac) return ["Ctrl", "Alt", "Shift", "Primary"].filter(name => held.includes(name)).map(name => macSigns[name]).join("") + sign;
  return [...held.map(name => localize(names[name])), sign].join("+");
}
/** For the menu bar of the operating system; null if it cannot show the key. */
export function acceleratorOf(combo) {
  const [held, key] = parts(combo), known = {ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", Enter: "Return", "+": "Plus"}[key] ?? key;
  if (!/^(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|Up|Down|Left|Right|Return|Plus|Space|Backspace|[-,.?=])$/.test(known)) return null;
  return [...held.map(name => name === "Primary" ? "CmdOrCtrl" : name), known].join("+");
}
