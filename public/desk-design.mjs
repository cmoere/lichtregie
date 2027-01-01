import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";
import {button, el, field, hex, iconButton, read, rgb, slider} from "./lightkey-ui.mjs";
import {colorRing, dialMenu, headPicture, levelBar, positionDial, rangeScale} from "./desk-dials.mjs";
import {headAngle, headPan, nearestTurn} from "./desk-geometry.mjs";
import {fanValues} from "./lightkey-effects.mjs";
import {channelTopic, rangeTile, tilePicture} from "./desk-tiles.mjs";
import {pickScreenColor} from "./eyedropper.mjs";

/* Design view: one column per property of the chosen fixtures. A blue dot marks what is set by hand;
   a click on it (or Delete) takes it back. The controls stay in place and follow the light. */

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const basics = [["Weiß", "#ffffff"], ["Warm", "#ffc890"], ["Rot", "#ff0000"], ["Orange", "#ff7a00"], ["Gelb", "#ffd400"], ["Grün", "#00ff40"], ["Cyan", "#00e5ff"], ["Blau", "#0040ff"], ["Violett", "#8a00ff"], ["Magenta", "#ff00c8"]];

/** Focus, iris or frost channel: title of its column. */
export function beamKind(channel) {
  const text = `${channel?.function ?? ""} ${channel?.name ?? ""}`;
  return /\biris\b/i.test(text) ? "Iris" : /\bfrost\b/i.test(text) ? "Frost" : /\b(?:focus|fokus)\b/i.test(text) && !/auto|fine|fein/i.test(text) ? "Fokus" : null;
}
/** Approximate colour of white light at a colour temperature in kelvin. */
export function temperature(kelvin) {
  const t = kelvin / 100, limit = value => clamp(value / 255);
  return [t <= 66 ? 1 : limit(329.7 * (t - 60) ** -.1332), limit(t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -.0755), t >= 66 ? 1 : t <= 19 ? 0 : limit(138.52 * Math.log(t - 10) - 305.04)];
}

export function createDesign({engine, getProgram, selection, cellsOf, modeOf, stageItem, isLocked, persist, onNothing, prefs = {hidden: [], order: []}, savePrefs = () => {}, menu = null, addEffect = null}) {
  const node = el("div", "", "dk-design"), strip = el("div", "", "dk-strip");
  node.append(strip);
  // The wheel over free space moves the columns sideways; controls keep it for themselves.
  strip.addEventListener("wheel", event => { if (event.defaultPrevented || event.shiftKey || strip.scrollWidth <= strip.clientWidth || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return; 
    const list = event.target.closest(".dk-colors,.dk-tile-grid,.dk-fan-box,.dk-pixel-grid,.dk-stack");
    if (list && list.scrollHeight > list.clientHeight + 1) return;
    event.preventDefault(); strip.scrollLeft += event.deltaY; }, {passive: false});
  let every = [], signature = "", parts = [], active = null, cell = "all", relative = false, aim = "home", values = {};
  const uuids = () => { const known = getProgram().fixtures; return [...selection()].filter(uuid => known[uuid]); };
  const mapOf = uuid => getProgram().fixtures[uuid]?.map ?? {};
  const can = {
    Intensity: uuid => Boolean(mapOf(uuid).intensity || mapOf(uuid).dimmers?.length || Object.keys(mapOf(uuid).color ?? {}).length || cellsOf(uuid) > 1),
    Color: uuid => Boolean(mapOf(uuid).color?.red || cellsOf(uuid) > 1 && !getProgram().fixtures[uuid].mono), Zoom: uuid => Boolean(mapOf(uuid).zoom), Shutter: uuid => Boolean(mapOf(uuid).shutter), PanTilt: uuid => Boolean(mapOf(uuid).pan && mapOf(uuid).tilt)
  };
  const able = feature => uuids().filter(uuid => can[feature] ? can[feature](uuid) : mapOf(uuid).custom?.[feature]);
  const defined = feature => { const set = engine.overrides(); return uuids().some(uuid => set.get(uuid)?.data.features.includes(feature)); };
  const pixel = () => cell === "all" ? null : cell;
  /** Value of the first fixture that has it, or of the chosen pixel. */
  const now = (feature, key) => { const uuid = able(feature)[0], value = values[uuid]; return (pixel() === null ? undefined : value?.cells?.[pixel()]?.[key]) ?? value?.[key]; };
  const apply = (feature, data) => { for (const uuid of able(feature)) engine.override(uuid, feature, typeof data === "function" ? data(uuid) : data, ["Intensity", "Color"].includes(feature) && pixel() < cellsOf(uuid) ? pixel() : null); };
  /** Same change for every fixture instead of the same value, while "Relativ" is on. */
  const spread = (feature, key, next, before, low = 0, high = 1) => relative && able(feature).length > 1 && before !== null && before !== undefined
    ? apply(feature, uuid => ({[key]: clamp((values[uuid]?.[key] ?? before) + next - before, low, high)})) : apply(feature, {[key]: next});

  function column(name, title, icon, feature, className = "") {
    const box = el("section", "", `dk-prop ${className}`), head = el("header"), features = [feature].flat().filter(Boolean);
    const dot = button("", () => { for (const item of features) for (const uuid of uuids()) engine.clearOverride(uuid, item); }, "dk-dot");
    dot.title = localize("Eingestellten Wert zurücknehmen");
    dot.setAttribute("aria-label", `${localize(title)}: ${localize("Eingestellten Wert zurücknehmen")}`);
    if (!features.length) dot.hidden = true;
    const label = button(title, event => openMenu(event), "dk-prop-name");
    label.setAttribute("aria-haspopup", "menu");
    label.title = localize("Klicken: Relativ, Effekt, zurücknehmen, ausblenden");
    const openMenu = event => { if (isLocked() || !menu) return; mark(name); menu(event, propertyMenu(part)); };
    head.addEventListener("contextmenu", openMenu);
    head.append(dot, label);
    box.append(head);
    box.dataset.prop = name;
    box.addEventListener("focusin", () => mark(name));
    strip.append(box);
    const part = {name, title, box, head, dot, features, focus: () => (box.querySelector("[tabindex='0']") ?? box.querySelector("select,.dk-choices button,input"))?.focus({preventScroll: true}), tick: () => {}};
    parts.push(part);
    return part;
  }
  const kindOf = part => ({dimmer: "Intensity", color: "Color", position: "PanTilt", zoom: "Zoom"})[part.name];
  const setRelative = on => { relative = on; for (const item of strip.querySelectorAll(".dk-relative")) item.setAttribute("aria-pressed", String(relative)); };
  function propertyMenu(part) {
    const kind = kindOf(part), many = kind && able(kind).length > 1, shown = shownParts(), at = shown.indexOf(part);
    const move = by => () => { const names = shown.map(item => item.name); names.splice(at + by, 0, names.splice(at, 1)[0]); prefs.order = names; savePrefs(); refresh(true); };
    return [...(kind === "PanTilt" ? [...aimMenu(), null, ...(part.dial ? dialMenu(part.dial) : []), null] : kind ? [["Absolut: alle Geräte bekommen denselben Wert", () => setRelative(false), {icon: relative ? null : "check", gap: true}], ["Relativ: Unterschiede bleiben", () => setRelative(true), {icon: relative ? "check" : null, gap: true, disabled: !many}], null] : []),
      ...(kind && addEffect ? [["Effekt hinzufügen", () => addEffect(kind), {icon: "effect", gap: true}]] : []),
      ...(part.features.length ? [["Wert zurücknehmen", () => part.dot.click(), {icon: "undo", gap: true, disabled: !part.features.some(defined)}]] : []), null,
      ["Nach links", move(-1), {icon: "arrowLeft", gap: true, disabled: at < 1}], ["Nach rechts", move(1), {icon: "arrowRight", gap: true, disabled: at < 0 || at === shown.length - 1}],
      ["Ausblenden", () => { prefs.hidden = [...new Set([...prefs.hidden, part.name])]; savePrefs(); refresh(true); }, {icon: "eye", gap: true}]];
  }
  const shownParts = () => parts.filter(part => strip.contains(part.box));
  function mark(name) { active = name; for (const part of parts) part.box.dataset.active = String(part.name === name); }

  function build() {
    parts = [];
    strip.replaceChildren();
    const list = uuids();
    if (!list.length) { strip.append(onNothing()); return; }
    const cells = Math.max(...list.map(cellsOf));
    if (cell !== "all" && cell >= cells) cell = "all";
    if (cells > 1) pixels(cells);
    if (able("Intensity").length) dimmer();
    if (able("Color").length) color(); else wheels();
    if (able("PanTilt").length) position();
    if (able("Zoom").length) {
      const part = column("zoom", "Zoom", null, "Zoom", "dk-narrow");
      const bar = levelBar({label: "Zoom", format: value => `${Math.round(value * 100)} %`, onInput: value => spread("Zoom", "zoom", value, now("Zoom", "zoom"))});
      part.box.append(bar.node);
      part.bar = bar;
      part.tick = () => bar.set(now("Zoom", "zoom") ?? null);
    }
    if (able("Shutter").length) shutter();
    functions();
    if (list.length > 1 || cells > 1) fan(list, cells);
    // Hidden columns and the user's own order.
    every = parts.map(part => ({name: part.name, title: part.title, set: part.features.some(defined)}));
    for (const part of parts) if (prefs.hidden.includes(part.name)) part.box.remove();
    parts = shownParts();
    if (prefs.order.length) {
      const place = part => { const at = prefs.order.indexOf(part.name); return at < 0 ? 99 : at; };
      parts = parts.map((part, at) => [part, at]).sort((a, b) => place(a[0]) - place(b[0]) || a[1] - b[1]).map(([part]) => part);
      strip.append(...parts.map(part => part.box));
    }
    // Low columns share one place, so everything fits into the window for longer.
    const shut = parts.find(part => part.name === "shutter"), below = parts.find(part => part.name === "functions");
    if (shut && below && !prefs.order.length) { const stack = el("div", "", "dk-stack"); shut.box.before(stack); stack.append(shut.box, below.box); }
    mark(parts.some(part => part.name === active) ? active : null);
  }

  function pixels(cells) {
    const part = column("pixel", "Pixel", null, null, "dk-pixels"), grid = el("div", "", "dk-pixel-grid");
    const set = next => { cell = next; for (const node of grid.children) node.setAttribute("aria-pressed", String(node.dataset.cell === String(cell))); tick(values, true); };
    const all = button("Alle", () => set("all"));
    all.dataset.cell = "all";
    grid.append(all);
    for (let index = 0; index < cells; index++) { const node = button("", () => set(index)); node.dataset.cell = String(index); node.append(document.createTextNode(String(index + 1))); node.title = localize(`Pixel ${index + 1}`); grid.append(node); }
    part.box.append(grid);
    set(cell);
  }

  function dimmer() {
    const part = column("dimmer", "Dimmer", null, "Intensity", "dk-narrow");
    const bar = levelBar({label: "Dimmer", onInput: value => spread("Intensity", "intensity", value, now("Intensity", "intensity") ?? 0)});
    part.box.append(bar.node);
    if (able("Intensity").length > 1) part.head.append(relativeButton());
    part.bar = bar;
    part.tick = () => bar.set(now("Intensity", "intensity") ?? 0);
  }
  function relativeButton() {
    const node = iconButton("Relativ: Unterschiede zwischen den Geräten behalten", "faders", () => setRelative(!relative), "dk-mini dk-relative");
    node.setAttribute("aria-pressed", String(relative));
    return node;
  }

  function color() {
    const part = column("color", "Farbe", null, "Color", "dk-color"), row = el("div", "", "dk-row");
    const set = value => { ring.set(value); apply("Color", {color: value}); };
    const ring = colorRing({onInput: value => apply("Color", {color: value})});
    row.append(ring.node);
    const bars = [];
    if (able("Color").some(uuid => mapOf(uuid).color?.white)) {
      const white = levelBar({label: "Weißanteil", format: value => `${Math.round(value * 100)}`, className: "dk-slim", tone: () => "#fff", onInput: value => spread("Color", "white", value, now("Color", "white") ?? 0)});
      bars.push(["W", white, () => white.set(now("Color", "white") ?? 0)]);
    }
    const warmth = levelBar({label: "Farbtemperatur", min: 2000, max: 9000, step: 100, format: value => `${(value / 1000).toFixed(1)}`, className: "dk-slim dk-kelvin", onInput: value => set(temperature(value))});
    bars.push(["K", warmth, () => {}]);
    for (const [label, bar] of bars) { const box = el("div", "", "dk-slim-wrap"); box.append(bar.node, named_(label)); row.append(box); }
    const grid = el("div", "", "dk-colors");
    for (const [name, value] of basics) { const node = button("", () => set(rgb(value)), "lk-swatch"); node.style.background = value; node.title = localize(name); node.setAttribute("aria-label", localize(name)); grid.append(node); }
    const settings = getProgram().settings;
    const stored = (settings.colorFavorites ??= []);
    grid.append(el("hr"));
    for (let slot = 0; slot < 25; slot++) {
      const value = stored[slot];
      if (!value) continue;
      const node = button("", () => set(rgb(value)), "lk-swatch lk-fav");
      node.style.background = value;
      node.dataset.color = value;
      node.title = localize("Klicken: verwenden · Rechtsklick: entfernen");
      node.setAttribute("aria-label", `${localize("Lieblingsfarbe")} ${slot + 1}: ${value}`);
      node.addEventListener("contextmenu", event => { event.preventDefault(); if (isLocked()) return; stored[slot] = null; persist(); refresh(true); });
      grid.append(node);
    }
    const free = Array.from({length: 25}, (_, slot) => slot).find(slot => !stored[slot]);
    if (free !== undefined) {
      const add = iconButton("Aktuelle Farbe als Lieblingsfarbe speichern", "plus", () => { if (isLocked()) return; stored[free] = hex(now("Color", "color") ?? ring.color); persist(); refresh(true); }, "lk-swatch lk-fav-add");
      grid.append(add);
    }
    row.append(grid);
    part.box.append(row);
    if (typeof globalThis.EyeDropper === "function") part.head.append(iconButton("Farbe vom Bildschirm auswählen", "pipette", async () => { const picked = await pickScreenColor(); if (picked) set(rgb(picked)); }, "dk-mini"));
    const code = Object.assign(document.createElement("input"), {type: "text", maxLength: 7, spellcheck: false, className: "dk-code"});
    code.setAttribute("aria-label", localize("Farbe als Hex-Wert"));
    code.addEventListener("change", () => { const text = code.value.trim().replace(/^#?/, "#"); if (/^#[0-9a-f]{6}$/i.test(text)) set(rgb(text)); else code.value = hex(ring.color); });
    code.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Enter") code.blur(); });
    part.head.append(code);
    part.ring = ring;
    part.tick = () => { const value = now("Color", "color"); ring.set(value ?? null); if (document.activeElement !== code) { const text = value ? hex(value) : ""; if (code.value !== text) code.value = text; } for (const [, , follow] of bars) follow(); };
  }
  const named_ = text => { const node = document.createElement("small"); node.textContent = text; return node; };

  /** How one position reaches several heads, as in the menu of the column. */
  const aims = [["home", "Zur Grundstellung: gleiche Winkel für alle"], ["absolute", "Absolut: alle zeigen in dieselbe Richtung"], ["current", "Zur jetzigen Position: Unterschiede bleiben"]];
  const rangeOf = uuid => { const map = mapOf(uuid); return {pan: (map.pan?.range || 540) / 2 * Math.PI / 180, tilt: Math.max(135, (map.tilt?.range || 270) / 2) * Math.PI / 180}; };
  function sendPosition(value) {
    const list = able("PanTilt"), before = {pan: now("PanTilt", "pan") ?? 0, tilt: now("PanTilt", "tilt") ?? Math.PI / 2}, lead = stageItem(list[0]);
    const within = (uuid, pan, tilt) => { const range = rangeOf(uuid); return {pan: clamp(pan, -range.pan, range.pan), tilt: clamp(tilt, -range.tilt, range.tilt)}; };
    if (list.length < 2 || aim === "home") return apply("PanTilt", uuid => within(uuid, value.pan, value.tilt));
    if (aim === "current") return apply("PanTilt", uuid => within(uuid, (values[uuid]?.pan ?? 0) + value.pan - before.pan, (values[uuid]?.tilt ?? Math.PI / 2) + value.tilt - before.tilt));
    // The same direction in the preview, whatever the home direction and the turning sense of the head.
    const direction = headAngle(lead ?? {home: Math.PI / 2}, value.pan);
    apply("PanTilt", uuid => { const item = stageItem(uuid); return within(uuid, uuid === list[0] || !item ? value.pan : nearestTurn(headPan(item, direction), values[uuid]?.pan ?? 0, rangeOf(uuid).pan), value.tilt); });
  }

  function position() {
    const part = column("position", "Position", null, "PanTilt", "dk-position"), first = able("PanTilt")[0], info = getProgram().fixtures[first], row = el("div", "", "dk-row");
    const limit = rangeOf(first), dial = positionDial({onInput: sendPosition, limits: limit}), side = el("div", "", "dk-position-side");
    dial.node.title = localize("Ziehen: ausrichten · Umschalt: nur Pan · Alt oder Cmd: nur Tilt · Strg: ohne Rasten · Rechtsklick: umdrehen");
    dial.node.addEventListener("contextmenu", event => { if (!isLocked() && menu) menu(event, dialMenu(dial)); });
    const axis = (name, key) => {
      const wrap = el("div", "", "dk-axis"), input = Object.assign(document.createElement("input"), {type: "number", step: .5, min: Math.round(-limit[key] * 180 / Math.PI), max: Math.round(limit[key] * 180 / Math.PI)});
      const only = value => dial.put(...["pan", "tilt"].map(part_ => part_ === key ? value : dial.value[part_])), scale = rangeScale({label: name, limit: limit[key], onInput: only});
      input.setAttribute("aria-label", `${name} °`);
      input.addEventListener("change", () => { if (Number.isFinite(input.valueAsNumber)) only(input.valueAsNumber * Math.PI / 180); });
      input.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Enter") input.blur(); });
      const picture = headPicture(key);
      wrap.append(picture.node, el("small", name), scale.node, input);
      return {wrap, show(value, view) { picture.set(value, view); scale.set(value, limit[key]); const text = String(Math.round(value * 1800 / Math.PI) / 10); if (document.activeElement !== input && input.value !== text) input.value = text; }};
    };
    const pan = axis("Pan", "pan"), tilt = axis("Tilt", "tilt"), quick = el("div", "", "dk-position-quick");
    const half = button("180°", () => dial.put(dial.value.pan > 0 ? dial.value.pan - Math.PI : dial.value.pan + Math.PI, dial.value.tilt)), flip = button("Kippen", () => dial.put(dial.value.pan, -dial.value.tilt)), home = button("Mitte", () => dial.put(0, 0));
    half.title = localize("Pan um eine halbe Drehung"); flip.title = localize("Kopf auf die andere Seite kippen, gleiche Richtung wie Pan 180°"); home.title = localize("Grundstellung: Pan 0° und Tilt 0°");
    quick.append(half, flip, home);
    const mounting = field("Montage", "select", info.tiltZero < 0 ? "hanging" : "standing", {choices: [["standing", "stehend"], ["hanging", "hängend"]]});
    mounting.input.addEventListener("change", () => { for (const uuid of able("PanTilt")) getProgram().fixtures[uuid].tiltZero = mounting.input.value === "hanging" ? -Math.PI / 2 : Math.PI / 2; engine.setProgram(getProgram()); persist(); });
    const invert = field("Pan umkehren", "checkbox", info.invertPan === true);
    invert.input.addEventListener("change", () => { for (const uuid of able("PanTilt")) getProgram().fixtures[uuid].invertPan = invert.input.checked; engine.setProgram(getProgram()); persist(); });
    side.append(pan.wrap, tilt.wrap, quick, mounting.wrap, invert.wrap);
    row.append(dial.node, side);
    part.box.append(row);
    if (able("PanTilt").length > 1) {
      const node = iconButton("Wie mehrere Geräte ausgerichtet werden", "target", event => menu?.(event, aimMenu()), "dk-mini dk-aims");
      node.setAttribute("aria-haspopup", "menu");
      node.setAttribute("aria-pressed", String(aim !== "home"));
      part.head.append(node);
    }
    part.dial = dial;
    part.tick = () => {
      const value = {pan: now("PanTilt", "pan") ?? 0, tilt: now("PanTilt", "tilt") ?? Math.PI / 2}, item = stageItem(first);
      // Where the other chosen heads point, as small dots.
      const others = able("PanTilt").slice(1, 40).map(uuid => { const place = stageItem(uuid), at = values[uuid]; return {pan: at?.pan ?? 0, tilt: at?.tilt ?? Math.PI / 2, home: place?.home, flip: Boolean(place?.flip)}; });
      dial.set(value, {home: item?.home, flip: item?.flip, others});
      const view = {hanging: info.tiltZero < 0, home: item?.home, sense: item?.flip ? 1 : -1};
      pan.show(value.pan, view); tilt.show(value.tilt, view);
    };
  }
  const aimMenu = () => aims.map(([key, name]) => [name, () => { aim = key; for (const node of strip.querySelectorAll(".dk-aims")) node.setAttribute("aria-pressed", String(aim !== "home")); }, {icon: aim === key ? "check" : null, gap: true, disabled: able("PanTilt").length < 2 && key !== "home"}]);

  function shutter() {
    const modes = new Set(able("Shutter").flatMap(uuid => Object.keys(mapOf(uuid).shutter?.modes ?? {}))), offered = [["1", "Offen"], ["0", "Geschlossen"], ["2", "Strobe"]].filter(([mode]) => modes.has(mode) || mode === "1");
    if (offered.length < 2) return;
    const part = column("shutter", "Shutter und Strobe", null, "Shutter", "dk-shutter"), grid = el("div", "", "dk-choices");
    const buttons = offered.map(([mode, name]) => { const node = button(name, () => apply("Shutter", {shutter: Number(mode), ...(mode === "2" ? {strobe: now("Shutter", "strobe") || 5} : {})}), "", mode === "2" ? "power" : null); node.dataset.mode = mode; return node; });
    grid.append(...buttons);
    const speed = slider("Tempo", 5, 1, 20, .5, value => apply("Shutter", {shutter: 2, strobe: value}), value => `${value}`), warning = el("p", "Blitzlicht kann Anfälle auslösen. Kündige es vorher an.", "lk-hint");
    part.box.append(grid, speed, warning);
    part.tick = () => {
      const strobe = now("Shutter", "strobe") ?? 0, state = now("Shutter", "shutter") ?? 1, flashing = state === 2 && strobe > 0, mode = state === 2 && !flashing ? "1" : String(state);
      for (const node of buttons) node.setAttribute("aria-pressed", String(node.dataset.mode === mode));
      speed.hidden = warning.hidden = !flashing;
      const input = speed.querySelector("input");
      if (flashing && document.activeElement !== input && input.valueAsNumber !== strobe) { input.value = String(strobe); speed.querySelector("output").textContent = String(strobe); }
    };
  }

  /** Colour wheel, colour macro, gobo and prism: one picture per range, the bar below sets the value inside of it. */
  function pictures(first, key, target, channel, topic) {
    const title = {color: (channel?.ranges ?? [channel]).some(item => /wheel/.test(item?.function ?? "")) ? "Farbrad" : "Farbmakro", gobo: "Gobo", prism: "Prisma"}[topic], part = column(key, title, null, key, "dk-tiles"), grid = el("div", "", "dk-tile-grid"), nodes = [];
    part.head.title = channel?.name ?? "";
    const level = Object.assign(document.createElement("input"), {type: "range", min: 0, max: 1, step: .01, value: 0}), under = el("div", "", "dk-tile-level"), chosen = document.createElement("small");
    level.setAttribute("aria-label", `${localize(title)}: ${localize("Wert im Bereich")}`);
    const send = (index, value) => { for (const uuid of able(key)) engine.override(uuid, key, {value: [index, value]}); };
    let shown = -1;
    target.settings.forEach((range, index) => {
      const name = channel?.ranges?.find(item => item.min === range[0])?.name ?? `${range[0]}–${range[1]}`, entry = channel?.ranges?.find(item => item.min === range[0]), tile = rangeTile(topic, name, index, entry?.description);
      const node = button("", () => send(index, values[first]?.custom?.[key]?.[0] === index ? level.valueAsNumber : 0), "dk-tile");
      if (tile.colors) node.style.background = tile.colors.length === 1 ? tile.colors[0] : `linear-gradient(135deg,${tile.colors.map((color, at) => `${color} ${at / tile.colors.length * 100}% ${(at + 1) / tile.colors.length * 100}%`).join(",")})`;
      else if (tile.rainbow) node.dataset.rainbow = "true";
      else if (tile.off) node.dataset.off = "true";
      else { const picture = tilePicture(tile); if (picture) node.innerHTML = picture; else node.append(String(tile.number)); }
      if (tile.turning) node.dataset.turning = "true";
      if (tile.shaken) node.dataset.shaken = "true";
      node.title = name;
      node.setAttribute("aria-label", name);
      nodes.push(node);
      node.dataset.name = name;
      node.dataset.wide = String(range[1] - range[0] > 3);
    });
    grid.append(...nodes);
    level.addEventListener("input", () => { if (shown >= 0) send(shown, level.valueAsNumber); });
    under.append(chosen, level);
    part.box.append(grid, under);
    part.tick = () => {
      const state = values[first]?.custom?.[key], now_ = state ? state[0] : -1;
      if (now_ !== shown) { shown = now_; nodes.forEach((node, index) => node.setAttribute("aria-pressed", String(index === shown))); chosen.textContent = nodes[shown]?.dataset.name ?? "–"; level.hidden = nodes[shown]?.dataset.wide !== "true"; }
      if (state && document.activeElement !== level && Math.abs(level.valueAsNumber - (state[1] ?? 0)) > .004) level.value = String(state[1] ?? 0);
    };
    level.hidden = true;
    chosen.textContent = "–";
  }

  /** Optical controls can address different channel IDs in each selected profile. */
  function single(first, key, channel, title, targets = able(key).map(uuid => [uuid, key])) {
    const part = column(key, title, null, [...new Set(targets.map(([, id]) => id))], "dk-narrow");
    part.head.title = channel?.name ?? "";
    const bar = levelBar({label: title, format: value => `${Math.round(value * 100)} %`, onInput: value => { for (const [uuid, id] of targets) engine.override(uuid, id, {value: [0, value]}); }});
    part.box.append(bar.node);
    part.bar = bar;
    part.tick = () => bar.set(values[first]?.custom?.[key]?.[1] ?? null);
  }
  /** Every other function of the profile: its ranges and a bar inside of the range. */
  const topicOf = (first, target) => { const channel = modeOf(first)?.channels.find(item => item.id === target.channel); return {channel, topic: channelTopic(channel)}; };
  /** Lights with a colour wheel: its colours stand where others have the colour ring. */
  function wheels() {
    const first = uuids()[0];
    for (const [key, target] of Object.entries(mapOf(first).custom ?? {})) { const {channel, topic} = topicOf(first, target); if (topic === "color" && target.settings.length > 1) pictures(first, key, target, channel, topic); }
  }
  function functions() {
    const first = uuids()[0], all = Object.entries(mapOf(first).custom ?? {}), old = values[first]?.custom?.["custom--shutter"], custom = [];
    const focus = uuids().flatMap(uuid => {
      const entry = Object.entries(mapOf(uuid).custom ?? {}).find(([, target]) =>
        target.settings.length === 1 && beamKind(topicOf(uuid,target).channel) === "Fokus");
      return entry ? [{uuid, key:entry[0], channel:topicOf(uuid,entry[1]).channel}] : [];
    });
    if (focus.length) {
      const item = focus[0];
      single(item.uuid, item.key, item.channel, "Fokus", focus.map(({uuid,key}) => [uuid,key]));
    }
    for (const [key, target] of all) {
      const channel = modeOf(first)?.channels.find(item => item.id === target.channel), topic = channelTopic(channel);
      if (topic === "color" && target.settings.length > 1 && !able("Color").length) continue;
      const beam = beamKind(channel);
      if (beam === "Fokus" && focus.some(item => item.uuid === first && item.key === key)) continue;
      if (beam && target.settings.length === 1) single(first, key, channel, beam);
      else if (topic !== "list" && target.settings.length > 1) pictures(first, key, target, channel, topic); else custom.push([key, target, channel]);
    }
    if (!custom.length && !old) return;
    const keys = custom.map(([key]) => key), part = column("functions", "Funktionen", null, [...keys, ...(old ? ["custom--shutter"] : [])], "dk-functions"), box = el("div", "", "dk-function-list"), rows = [];
    box.style.setProperty("--columns", String(Math.ceil((custom.length + (old ? 1 : 0)) / 3)));
    for (const [key, target, channel] of custom) {
      const wrap = el("div", "", "dk-function"), title = channel?.name ?? localize("Funktion"), few = target.settings.length > 1 && target.settings.length < 5;
      const nameOf = range => channel?.ranges?.find(item => item.min === range[0])?.name ?? `${range[0]}–${range[1]}`;
      const level = Object.assign(document.createElement("input"), {type: "range", min: 0, max: 1, step: .01, value: 0}), select = document.createElement("select"), row = el("div", "", "dk-choices"), name = document.createElement("small");
      name.textContent = title;
      select.setAttribute("aria-label", title);
      level.setAttribute("aria-label", `${title}: ${localize("Wert")}`);
      target.settings.forEach((range, index) => select.add(new Option(nameOf(range), String(index))));
      const send = () => { for (const uuid of able(key)) engine.override(uuid, key, {value: [Number(select.value), level.valueAsNumber]}); };
      // A few ranges are buttons, many a menu; a single one only needs the bar.
      const choices = few ? target.settings.map((range, index) => { const node = button("", () => { select.value = String(index); send(); }); node.append(document.createTextNode(nameOf(range))); node.title = nameOf(range); return node; }) : [];
      row.append(...choices);
      select.addEventListener("change", send);
      level.addEventListener("input", send);
      wrap.append(name, ...(few ? [row] : target.settings.length > 1 ? [select] : []), level);
      box.append(wrap);
      rows.push(() => {
        const state = values[first]?.custom?.[key];
        wrap.dataset.set = String(Boolean(engine.overrides().get(first)?.data.features.includes(key)));
        choices.forEach((node, index) => node.setAttribute("aria-pressed", String(state ? state[0] === index : false)));
        if (!state || document.activeElement === select || document.activeElement === level) return;
        if (select.value !== String(state[0])) select.value = String(state[0]);
        if (Math.abs(level.valueAsNumber - (state[1] ?? 0)) > .004) level.value = String(state[1] ?? 0);
      });
    }
    if (old) {
      const kept = old[1], shutter = field("Shutter", "select", String(old[0]), {choices: [["0", "Offen"], ["1", "Wie in der bisherigen Szene"]]});
      shutter.input.addEventListener("change", () => { for (const uuid of uuids()) engine.override(uuid, "custom--shutter", {value: shutter.input.value === "0" ? [0, 0] : [1, kept]}); });
      box.append(shutter.wrap);
    }
    part.box.append(box);
    part.tick = () => rows.forEach(run => run());
  }

  /** Static fan: spreads dimmer, colour, pan or tilt over the ordered selection or its pixels. */
  function fan(list, cells) {
    const part = column("fan", "Auffächern", null, null, "dk-fan"), box = el("div", "", "dk-fan-box");
    const over = field("Über", "select", cells > 1 ? "pixels" : "fixtures", {choices: [["fixtures", "Geräte (Auswahlreihenfolge)"], ...(cells > 1 ? [["pixels", "Einzelne Pixel"]] : [])]});
    const shape = field("Verlauf", "select", "linear", {choices: [["linear", "Von Rand zu Rand"], ["mirror", "Von der Mitte nach außen"]]});
    const units = () => over.input.value === "pixels" ? list.flatMap(uuid => Array.from({length: cellsOf(uuid)}, (_, index) => ({uuid, cell: cellsOf(uuid) > 1 ? index : null}))) : list.map(uuid => ({uuid, cell: null}));
    const top = el("div", "", "dk-fan-top");
    top.append(over.wrap, shape.wrap);
    box.append(top);
    const row = (label, inputs, run) => { const line = el("div", "", "lk-fan-row"); line.append(el("span", label), ...inputs.map(item => item.wrap), button("Anwenden", run, "lk-mini")); box.append(line); };
    const from = field("von %", "number", 100, {min: 0, max: 100, step: 1}), to = field("bis %", "number", 0, {min: 0, max: 100, step: 1});
    row("Dimmer", [from, to], () => { const all = units(), result = fanValues(all.length, (read(from.input) || 0) / 100, (read(to.input) || 0) / 100, shape.input.value); all.forEach((unit, index) => engine.override(unit.uuid, "Intensity", {intensity: clamp(result[index])}, unit.cell)); });
    if (able("Color").length) {
      const start = field("von", "color", "#ff0000"), end = field("bis", "color", "#0040ff");
      row("Farbverlauf", [start, end], () => { const all = units().filter(unit => can.Color(unit.uuid)), result = fanValues(all.length, rgb(start.input.value), rgb(end.input.value), shape.input.value); all.forEach((unit, index) => engine.override(unit.uuid, "Color", {color: result[index]}, unit.cell)); });
    }
    const movers = able("PanTilt");
    if (movers.length > 1) for (const [key, label, low, high] of [["pan", "Pan", -45, 45], ["tilt", "Tilt", -20, 20]]) {
      const a = field("von °", "number", low, {min: -270, max: 270, step: 1}), b = field("bis °", "number", high, {min: -270, max: 270, step: 1});
      row(label, [a, b], () => {
        const result = fanValues(movers.length, read(a.input) || 0, read(b.input) || 0, shape.input.value);
        movers.forEach((uuid, index) => {
          const zero = key === "tilt" ? getProgram().fixtures[uuid]?.tiltZero ?? Math.PI / 2 : 0, value = zero + result[index] * Math.PI / 180, current = values[uuid] ?? {};
          engine.override(uuid, "PanTilt", key === "pan" ? {pan: value, tilt: current.tilt ?? Math.PI / 2} : {tilt: value, pan: current.pan ?? 0});
        });
      });
    }
    box.addEventListener("keydown", event => event.stopPropagation());
    part.box.append(box);
  }

  function refresh(force = false) {
    const next = JSON.stringify([uuids().map(uuid => [uuid, cellsOf(uuid), getProgram().fixtures[uuid].map]), isLocked(), Object.keys(getProgram().fixtures).length]);
    if (!force && next === signature) return;
    signature = next;
    const scroll = strip.scrollLeft;
    build();
    strip.scrollLeft = scroll;
    tick(values, true);
  }
  let dotsAt = 0;
  function tick(next, force = false) {
    values = next;
    if (!parts.length) return;
    for (const part of parts) part.tick();
    const time = performance.now();
    if (!force && time - dotsAt < 120) return;
    dotsAt = time;
    for (const part of parts) if (part.features.length) part.dot.dataset.on = String(part.features.some(defined));
  }

  const letterOf = part => ({dimmer: "d", color: "c", position: "p", shutter: "s", zoom: "z", functions: "o", fan: "a", pixel: "x"})[part.name] ?? ({Gobo: "g", Prisma: "m", Farbrad: "c", Farbmakro: "c", Fokus: "f", Iris: "i", Frost: "r"})[part.title];
  return {
    node, refresh, tick,
    get active() { return active; },
    /** Can one of the chosen fixtures do this (for the effect chooser)? */
    able: feature => able(feature).length > 0,
    targets: feature => able(feature),
    get names() { return parts.map(part => part.name); },
    /** Letter and title of every column, for the list of keys. */
    get keys() { const seen = new Set(); return parts.map(part => [letterOf(part)?.toUpperCase(), part.title]).filter(([letter]) => letter && !seen.has(letter) && seen.add(letter)); },
    /** All columns of the chosen fixtures with what is hidden. */
    columns: () => every.map(item => ({...item, hidden: prefs.hidden.includes(item.name)})),
    toggle(name) { prefs.hidden = prefs.hidden.includes(name) ? prefs.hidden.filter(item => item !== name) : [...prefs.hidden, name]; savePrefs(); refresh(true); },
    reset() { prefs.hidden = []; prefs.order = []; savePrefs(); refresh(true); },
    get changed() { return prefs.hidden.length > 0 || prefs.order.length > 0; },
    /** Wheel over the preview. */
    /** Gives a colour to the chosen fixtures that can mix colours; returns how many. */
    setColor(color) { const count = able("Color").length; if (count) apply("Color", {color}); return count; },
    scroll(kind, delta) {
      const part = parts.find(item => item.name === (kind === "hue" ? "color" : "dimmer"));
      if (kind === "hue") part?.ring.nudge({hue: Math.sign(delta) / 90}); else part?.bar.put((part.bar.value ?? 0) + clamp(delta / 400, -.1, .1));
    },
    /** Keys while fixtures are chosen; true when the key was used. */
    key(event) {
      if (!parts.length || event.ctrlKey || event.metaKey) return false;
      // The same letter again goes on to the next column with this letter.
      const same = parts.filter(item => letterOf(item) === event.key.toLowerCase()), part = same[(same.findIndex(item => item.name === active) + 1) % same.length];
      if (part && !event.altKey) { part.focus(); part.box.scrollIntoView({block: "nearest", inline: "nearest"}); mark(part.name); return true; }
      const current = parts.find(item => item.box.contains(document.activeElement)) ?? parts.find(item => item.name === active);
      // A number goes to the bar that is chosen, otherwise to the dimmer; the bar itself reads the rest.
      const bar = (current?.bar ? current : parts.find(item => item.name === "dimmer"))?.bar;
      if (/^[0-9]$/.test(event.key) && !event.altKey && bar) {
        bar.node.focus({preventScroll: true});
        bar.node.dispatchEvent(new KeyboardEvent("keydown", {key: event.key, bubbles: false, cancelable: true}));
        return true;
      }
      if (!current) return false;
      if ((event.key === "Delete" || event.key === "Backspace") && current.features.length) { for (const feature of current.features) for (const uuid of uuids()) engine.clearOverride(uuid, feature); return true; }
      if (event.key === "Escape") { active = null; mark(null); document.activeElement?.blur?.(); return true; }
      return false;
    }
  };
}
export {attachIcon};
