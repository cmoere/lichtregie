// "Farbe vom Bildschirm auswählen": a small pipette button next to every colour field.
// Uses the EyeDropper interface of Chromium/Electron; where it is missing no button is shown.
import {attachIcon} from "./icons.mjs";

const marker = "pgbEyedropper";

export function eyedropperSupported(view = globalThis) {
  return typeof view?.EyeDropper === "function";
}

export async function pickScreenColor(view = globalThis) {
  if (!eyedropperSupported(view)) return null;
  try {
    const result = await new view.EyeDropper().open();
    return /^#[0-9a-f]{6}$/i.test(result?.sRGBHex ?? "") ? result.sRGBHex.toLowerCase() : rgbToHex(result?.sRGBHex);
  } catch {
    return null; // Esc or cancelled
  }
}

function rgbToHex(value) {
  const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(String(value ?? ""));
  if (!match) return null;
  return "#" + match.slice(1, 4).map(part => Number(part).toString(16).padStart(2, "0")).join("");
}

export function addEyedropper(input, {label = "Farbe vom Bildschirm auswählen"} = {}) {
  if (!input || input.dataset[marker] || input.dataset.noEyedropper != null) return null;
  const view = input.ownerDocument.defaultView;
  if (!eyedropperSupported(view)) return null;
  input.dataset[marker] = "1";
  const button = input.ownerDocument.createElement("button");
  button.type = "button";
  button.className = "pgb-eyedropper";
  button.title = label;
  button.setAttribute("aria-label", label);
  attachIcon(button, "pipette");
  button.addEventListener("click", async event => {
    event.preventDefault();
    event.stopPropagation();
    const color = await pickScreenColor(view);
    if (!color || input.disabled) return;
    input.value = color;
    input.dispatchEvent(new Event("input", {bubbles: true}));
    input.dispatchEvent(new Event("change", {bubbles: true}));
    input.focus();
  });
  const sync = () => { button.disabled = input.disabled; button.hidden = input.hidden; };
  sync();
  new view.MutationObserver(sync).observe(input, {attributes: true, attributeFilter: ["disabled", "hidden"]});
  input.after(button);
  return button;
}

// Watches the whole page, so colour fields created later (dialogs, inspectors) get the button too.
export function installEyedroppers(root = globalThis.document) {
  if (!root || !eyedropperSupported(root.defaultView ?? root.ownerDocument?.defaultView)) return () => {};
  const scan = node => {
    if (node.nodeType !== 1) return;
    if (node.matches?.("input[type=color]")) addEyedropper(node);
    for (const input of node.querySelectorAll?.("input[type=color]") ?? []) addEyedropper(input);
  };
  scan(root.documentElement ?? root);
  const view = root.defaultView ?? root.ownerDocument.defaultView;
  const observer = new view.MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) scan(node);
  });
  observer.observe(root.documentElement ?? root, {childList: true, subtree: true});
  return () => observer.disconnect();
}
