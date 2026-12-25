import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";

/* Small DOM helpers shared by the Lightkey area modules. */

export const percent = value => `${Math.round(value * 100)} %`;
export const hex = color => "#" + color.map(value => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, "0")).join("");
export const rgb = value => [1, 3, 5].map(offset => parseInt(value.slice(offset, offset + 2), 16) / 255);
export const uid = () => crypto.randomUUID().toUpperCase();

export function el(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = localize(text);
  if (className) node.className = className;
  return node;
}

/** Text the user wrote (names of presets, cues, pages …): shown as it is, never translated. */
export function named(tag, text, className = "") {
  const node = el(tag, "", className);
  node.textContent = text;
  node.dataset.localized = "";
  return node;
}

export function button(text, action, className = "", icon = null) {
  const node = el("button", text, className);
  node.type = "button";
  node.addEventListener("click", action);
  if (icon) attachIcon(node, icon);
  return node;
}

/** Icon-only button with an accessible name and tooltip. */
export function iconButton(label, icon, action, className = "lk-icon") {
  const node = button("", action, className, icon);
  node.setAttribute("aria-label", localize(label));
  node.title = localize(label);
  return node;
}

export function slider(label, value, min, max, step, onInput, format = percent) {
  const wrap = el("label", "", "lk-slider");
  const name = el("span", label);
  const input = Object.assign(document.createElement("input"), {type: "range", min, max, step, value});
  const output = el("output", format(Number(value)));
  input.addEventListener("input", () => { output.textContent = format(input.valueAsNumber); onInput(input.valueAsNumber); });
  input.setAttribute("aria-label", localize(label));
  wrap.append(name, input, output);
  return wrap;
}

/** Labelled form control; kind: "text" | "number" | "checkbox" | "color" | "select". */
export function field(label, kind, value, options = {}) {
  const wrap = el("label", "", kind === "checkbox" ? "lk-check" : "lk-field");
  const span = el("span", label);
  let input;
  if (kind === "select") {
    input = document.createElement("select");
    for (const [key, text] of options.choices ?? []) input.add(new Option(localize(text), key));
    input.value = String(value ?? "");
  } else {
    input = Object.assign(document.createElement("input"), {type: kind});
    // Limits first: a range would round its value to whole numbers otherwise.
    for (const key of ["min", "max", "step", "placeholder", "maxLength"]) if (options[key] !== undefined) input[key] = options[key];
    if (kind === "checkbox") input.checked = value === true;
    else input.value = value ?? "";
  }
  if (options.name) input.name = options.name;
  input.setAttribute("aria-label", localize(label));
  if (kind === "checkbox") wrap.append(input, span); else wrap.append(span, input);
  return {wrap, input};
}

/** Value of an input: number for number fields (NaN when empty), boolean for checkboxes. */
export function read(input) {
  if (input.type === "checkbox") return input.checked;
  if (input.type === "number") return input.value === "" ? NaN : input.valueAsNumber;
  return input.value;
}
/** Number in the notation of the shown language. */
export const decimal = value => (Math.round(value * 100) / 100).toLocaleString(document.documentElement.lang || "de");
