// Inspector sections for moving heads and aiming points in the stage plan. Everything here is
// planning: values reach the lights only when a saved position preset is used in the programmer.
import {isMovingHead, mountTypes} from "./moving-head-geometry.mjs";
import {movementAxes, rangeSources} from "./moving-head-aim.mjs";
import {localize, uiLocale} from "./i18n.mjs";
import {fanLimit, groupAimModes} from "./group-aim.mjs";
import {opticSources} from "./fixture-optics.mjs";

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
export function movingHeadSection(fixture, {type, locked, head, targets, onMount, onSelect, numberField, onCheck}) {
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
  if (onCheck) {
    const start = el("button", "", "Pan und Tilt an der Anlage prüfen …");
    start.type = "button";
    start.disabled = locked;
    start.addEventListener("click", onCheck);
    nodes.push(start);
  }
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

/** Aiming several selected heads together. choice: {mode, target, side, spread, crossed}. */
export function groupAimSection({rows, targets, choice, locked, onChange, onSave, onAddTarget, numberField}) {
  const nodes = [el("h4", "", "Moving Heads gemeinsam ausrichten")];
  if (!targets.length) {
    const add = el("button", "", "Zielpunkt hinzufügen");
    add.type = "button";
    add.disabled = locked;
    add.addEventListener("click", onAddTarget);
    return [...nodes, el("p", "lp-caption", "Lege zuerst einen Zielpunkt an, zum Beispiel das Rednerpult."), add];
  }
  const choose = (label, options, value, change) => {
    const wrap = el("label", "pgb-room-field wide");
    const select = document.createElement("select");
    select.append(...options.map(([id, text]) => new Option(text, id, false, id === value)));
    select.dataset.localized = "";
    select.disabled = locked;
    select.addEventListener("change", () => change(select.value));
    wrap.append(el("span", "", label), select);
    return wrap;
  };
  nodes.push(choose("Art", Object.entries(groupAimModes).map(([id, label]) => [id, localize(label)]), choice.mode, mode => onChange({mode})),
    choose("Zielpunkt", targets.map(target => [target.id, target.name]), choice.target, target => onChange({target})));
  if (choice.mode === "mirror") {
    nodes.push(choose("Seite auf dem Zielpunkt", [["left", localize("Linke Seite")], ["right", localize("Rechte Seite")]], choice.side, side => onChange({side})),
      el("p", "lp-caption", "Die andere Seite leuchtet spiegelbildlich zur Mitte der Auswahl. Ein Gerät in der Mitte leuchtet auf die Mitte."));
  }
  if (choice.mode === "fan") {
    nodes.push(numberField("Breite des Fächers", choice.spread, {min: 0, max: fanLimit, step: 0.5}, value => onChange({spread: value === null ? 4 : Math.min(fanLimit, Math.max(0, value))})),
      check("Strahlen kreuzen", choice.crossed, locked, crossed => onChange({crossed})));
  }
  const list = el("ul", "pgb-aim-list");
  for (const {fixture, result} of rows) {
    const item = el("li", result.ok ? "" : "is-unreachable");
    const name = el("strong", "", fixture.name);
    name.dataset.localized = "";
    item.append(name, el("small", "", result.ok ? `Pan ${degrees(result.pan)}, Tilt ${degrees(result.tilt)}` : result.message));
    list.append(item);
  }
  const reachable = rows.filter(({result}) => result.ok).length;
  const save = el("button", "", "Als Positionspreset speichern …");
  save.type = "button";
  save.disabled = locked || !reachable;
  save.addEventListener("click", onSave);
  nodes.push(list);
  if (reachable && reachable < rows.length) nodes.push(el("p", "lp-caption", `Gespeichert werden nur die ${reachable} erreichbaren Geräte.`));
  return [...nodes, save, el("p", "lp-caption", "Berechnete Vorschau. Es wird nichts an die Scheinwerfer gesendet.")];
}

/** Beam angle and, for bars, the length. optics: fixtureOptics(). */
export function opticsFields(fixture, optics, {drawnAngle, numberField, onMount}) {
  const source = key => localize(opticSources[key]);
  const angle = numberField("Abstrahlwinkel", fixture.mount?.beam, {min: 1, max: 170, step: 1, unit: "°", placeholder: String(optics.angle ?? drawnAngle)}, value => onMount({beam: value ?? undefined}));
  const nodes = [angle];
  const notes = [optics.zoom ? `Abstrahlwinkel ${degrees(optics.zoom[0])} bis ${degrees(optics.zoom[1])} ${source(optics.angleSource)}.` : `Abstrahlwinkel ${source(optics.angleSource)}.`];
  if (optics.length) {
    nodes.push(numberField("Länge", fixture.mount?.length, {min: 0.1, max: 10, step: 0.05, placeholder: optics.length.toLocaleString(uiLocale)}, value => onMount({length: value ?? undefined})));
    notes.push(`Länge ${source(optics.lengthSource)}.`, optics.segments ? `${optics.segments} einzeln steuerbare Segmente im DMX-Modus.` : "Der DMX-Modus steuert die Leiste nur als Ganzes.");
  }
  return [...nodes, el("p", "lp-caption", notes.map(note => localize(note)).join(" "))];
}
