// Inspector sections for moving heads and aiming points in the stage plan. Everything here is
// planning: values reach the lights only when a saved position preset is used in the programmer.
import {isMovingHead, mountTypes} from "./moving-head-geometry.mjs";
import {movementAxes, rangeSources} from "./moving-head-aim.mjs";
import {localize, uiLocale} from "./i18n.mjs";

const el = (tag, className = "", text = "") => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};
const degrees = value => `${(Math.round(value * 10) / 10).toLocaleString(uiLocale)}°`;
const metres = value => `${(Math.round(value * 10) / 10).toLocaleString(uiLocale)} m`;

function reading(label, value) {
  const row = el("div", "pgb-room-field");
  const output = el("output", "", value);
  output.style.gridColumn = "2 / -1";
  row.append(el("span", "", label), output);
  return row;
}
function check(label, checked, disabled, onChange) {
  const wrap = el("label", "pgb-room-field wide pgb-room-check");
  const box = Object.assign(document.createElement("input"), {type: "checkbox", checked, disabled});
  box.addEventListener("change", () => onChange(box.checked));
  wrap.append(box, el("span", "", label));
  return wrap;
}

/** Choice of the mounting type for any fixture. */
export function mountField(fixture, {locked, onMount}) {
  const wrap = el("label", "pgb-room-field wide");
  const select = document.createElement("select");
  select.disabled = locked;
  select.append(new Option(localize("Nicht angegeben (automatisch)"), "", false, !fixture.mount?.type),
    ...Object.entries(mountTypes).map(([id, {label}]) => new Option(localize(label), id, false, fixture.mount?.type === id)));
  select.addEventListener("change", () => onMount({type: select.value || undefined}));
  wrap.append(el("span", "", "Montageart"), select);
  return wrap;
}

/** Computed head position, movement ranges and reachable aiming points of one moving head. */
export function movingHeadSection(fixture, {type, locked, head, targets, onMount, onSelect, numberField}) {
  const axes = movementAxes(fixture);
  if (!isMovingHead(type) && !(axes.pan && axes.tilt)) return [];
  const nodes = [el("h4", "", "Kopfausrichtung (berechnet)")];
  if (!axes.pan || !axes.tilt) {
    const missing = ["pan", "tilt"].filter(key => !axes[key]).map(key => key === "pan" ? "Pan" : "Tilt").join(" und ");
    return [...nodes, el("p", "lp-caption", `Kein ${missing} im gepatchten DMX-Modus. Zielpunkte sind für dieses Gerät nicht möglich.`)];
  }
  if (head) nodes.push(reading("Pan / Tilt", `${degrees(head.pan)} / ${degrees(head.tilt)}`));
  if (head?.assumed) nodes.push(el("p", "lp-caption", "Dargestellt mit angenommenen 540° / 270°, weil der Bewegungsbereich fehlt."));
  for (const [key, label, field, max] of [["pan", "Pan-Bereich", "panRange", 1080], ["tilt", "Tilt-Bereich", "tiltRange", 720]]) {
    const axis = axes[key];
    const own = fixture.mount?.[field];
    const row = numberField(label, own, {min: 1, max, step: 1, unit: "°", placeholder: axis.range ? String(axis.range) : localize("fehlt")},
      value => onMount({[field]: value ?? undefined}));
    row.title = axis.source ? localize(rangeSources[axis.source]) : localize("Nicht im Geräteprofil dokumentiert");
    nodes.push(row);
  }
  const sources = [...new Set([axes.pan.source, axes.tilt.source].filter(Boolean))].map(source => localize(rangeSources[source]));
  if (sources.length) nodes.push(el("p", "lp-caption", `Bereich ${sources.join(", ")}.`));
  nodes.push(check("Pan-Richtung umkehren", fixture.mount?.invertPan === true, locked, value => onMount({invertPan: value})),
    check("Tilt-Richtung umkehren", fixture.mount?.invertTilt === true, locked, value => onMount({invertTilt: value})),
    el("p", "lp-caption", "Pan-Mitte zeigt in die Grundausrichtung, Tilt-Mitte senkrecht von der Montagefläche weg. Prüfe das einmal an der Anlage."));
  if (targets.length) {
    const list = el("ul", "pgb-aim-list");
    for (const {target, result} of targets) {
      const item = el("li", result.ok ? "" : "is-unreachable");
      const open = el("button", "", target.name);
      open.type = "button";
      open.dataset.localized = "";
      open.addEventListener("click", () => onSelect(`t:${target.id}`));
      item.append(open, el("small", "", result.ok ? `Pan ${degrees(result.pan)}, Tilt ${degrees(result.tilt)}` : result.message));
      list.append(item);
    }
    nodes.push(el("h4", "", "Zielpunkte"), list);
  }
  return nodes;
}

/** Heads for one aiming point with their computed values and the button for the position preset. */
export function targetSection({rows, chosen, locked, onChoose, onSave}) {
  const nodes = [el("h4", "", "Moving Heads auf diesen Punkt")];
  if (!rows.length) return [...nodes, el("p", "lp-caption", "Im Projekt ist kein Moving Head gepatcht.")];
  const list = el("ul", "pgb-aim-list");
  const save = el("button", "", "Als Positionspreset speichern …");
  const refresh = () => { save.disabled = locked || !rows.some(({fixture, result}) => result.ok && chosen.has(fixture.id)); };
  for (const {fixture, result} of rows) {
    const item = el("li", result.ok ? "" : "is-unreachable");
    const label = document.createElement("label");
    const box = Object.assign(document.createElement("input"), {type: "checkbox", checked: result.ok && chosen.has(fixture.id), disabled: !result.ok || locked});
    box.addEventListener("change", () => { onChoose(fixture.id, box.checked); refresh(); });
    const name = el("span", "", fixture.name);
    name.dataset.localized = "";
    label.append(box, name);
    item.append(label, el("small", "", result.ok ? `Pan ${degrees(result.pan)}, Tilt ${degrees(result.tilt)}, Abstand ${metres(result.distance)}` : result.message));
    list.append(item);
  }
  save.type = "button";
  save.addEventListener("click", onSave);
  refresh();
  return [...nodes, list, save, el("p", "lp-caption", "Berechnete Vorschau. Es wird nichts an die Scheinwerfer gesendet.")];
}
