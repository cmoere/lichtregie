import {uiLocale} from "./i18n.mjs";
import {functionNames, isDangerousFunction} from "./profile-model.mjs";

const groupNames = {
  intensity: "Intensität", color: "Farbe", position: "Position", beam: "Strahl",
  gobo: "Gobos", shutter: "Shutter", effect: "Effekte", control: "Gerätefunktionen",
  environmental: "Umgebung", other: "Weitere Kanäle"
};
const palette = {
  "#ffffff": "Weiß", "#e34c45": "Rot", "#ffa235": "Bernstein", "#43af60": "Grün",
  "#4398e8": "Blau", "#a56beb": "Violett"
};
const rgbFunctions = ["red", "green", "blue"];
const continuousFunctions = new Set([...rgbFunctions, "dimmer", "white", "warm-white", "cold-white",
  "amber", "uv", "lime", "cyan", "magenta", "yellow", "indigo", "color-temperature",
  "pan", "tilt", "pan-tilt-speed", "focus", "zoom", "iris", "frost", "beam-angle",
  "beam-position", "framing-blade", "framing-rotation", "effect-speed", "speed", "fan"]);
const colorValues = hex => rgbFunctions.map((_, index) => parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16));
const hexColor = values => "#" + values.map(value => Math.round(value).toString(16).padStart(2, "0")).join("");
const identity = name => String(name || "").toLowerCase().trim().replace(/\s+/g, " ");
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function profileChannelBaseline(channel, mode) {
  const field = channel.default == null ? "home" : "default";
  const value = channel[field];
  if (value == null || !channel.fine) return value ?? null;
  const fine = mode?.channels.find(candidate => candidate.number === channel.fine);
  return value * 256 + (fine?.[field] ?? 0);
}

function item(document, type, className = "", text = "") {
  const element = document.createElement(type);
  if (className) element.className = className;
  if (text) element.textContent = text;
  if (type === "button") element.type = "button";
  return element;
}

function channelDomain(channel, range) {
  const min = Math.max(0, channel.min ?? 0, range?.min ?? 0);
  const max = Math.min(255, channel.max ?? 255, range?.max ?? 255);
  return channel.fine ? {min: min * 256, max: max * 256 + 255} : {min, max};
}

const noAction = /^(?:no (?:function|effect|strobe|movement|rotation)|keine? (?:funktion|effekt|bewegung|rotation)|aus|off|open|closed|offen|geschlossen|shutter (?:open|closed|offen|geschlossen)|(?:strobe|strobo|stroboskop) (?:off|aus))\s*[.!]?$/i;
const automaticMotion = /(?:\bauto(?:matic|matisch)?\b|\bautomati(?:sche|scher|sches|k)\b|sound.active|sound.control|music.control|musiksteuer|bewegungsmakro|movement.macro|pan.macro|tilt.macro|position.macro|motor.program|macro.movement|beweging|pan.continuous|tilt.continuous|endlosdrehung)/i;
const strobe = /strob[eo]|blitz|\bflash(?:ing)?\b/i;
const reset = /\breset\b|\b(?:werkseinstellung|zurücksetz|neustart)/i;

// A named inactive range on a combined shutter or control channel is safe to select.
function hazard(channel, range) {
  const rangeFunction = range?.function;
  const description = range?.description || "";
  const label = `${range?.name || ""} ${description} ${rangeFunction || ""}`;
  const parent = `${channel.name || ""} ${channel.function || ""}`;
  if (range && !reset.test(description) && !automaticMotion.test(description) &&
      (["no-function", "shutter-open", "shutter-closed"].includes(rangeFunction) || noAction.test(range.name))) return null;
  if (reset.test(label) || (!range && reset.test(parent))) return "reset";
  if (strobe.test(label) || (!range && strobe.test(parent)) || /^strobe(?:$|-)/.test(channel.function)) return "strobe";
  if (automaticMotion.test(label) || (!range && automaticMotion.test(parent))) return "motion";
  if (isDangerousFunction(rangeFunction)) return "command";
  if (range && rangeFunction !== channel.function && Object.hasOwn(functionNames, rangeFunction) && rangeFunction !== "custom") return null;
  if (isDangerousFunction(channel.function) || channel.group === "control" || ["effect", "shutter"].includes(channel.function)) return "command";
  return null;
}

function channelRanges(channel) {
  return (channel.ranges || []).map(range => ({...range, ...channelDomain(channel, range), risk: hazard(channel, range)}))
    .filter(range => range.min <= range.max);
}

function containingRange(channel, value) {
  const ranges = channelRanges(channel).filter(range => value >= range.min && value <= range.max);
  return ranges.find(range => range.risk) || ranges[0];
}

export function profileChannelHazard(channel, valueOrRange) {
  if (typeof valueOrRange !== "number") return hazard(channel, valueOrRange);
  const {min, max} = channelDomain(channel);
  if (!Number.isInteger(valueOrRange) || valueOrRange < min || valueOrRange > max) return "undocumented";
  if (!channel.ranges?.length) return hazard(channel);
  const range = containingRange(channel, valueOrRange);
  return range ? range.risk : "undocumented";
}

function canSet(channel, value, risk = null) {
  return Number.isInteger(value) && profileChannelHazard(channel, value) === risk;
}

function channelGroups(targets) {
  const groups = new Map();
  for (const target of targets) {
    const group = target.channel.group || "other";
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(target);
  }
  return groups;
}

function matchedTargets(targetSets) {
  const rows = targetSets.map(targets => {
    const groups = new Map();
    for (const target of targets) {
      const channel = target.channel;
      const key = !channel.function || channel.function === "custom" || channel.function === "no-function"
        ? `${channel.group || "other"}/${identity(channel.name)}` : channel.function;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(target);
    }
    return groups;
  });
  if (!rows.length) return [];
  const matched = [];
  for (const [key, first] of rows[0]) {
    const copies = rows.map(row => row.get(key) || []);
    if (copies.every(copy => copy.length === 1)) {
      matched.push(copies.map(copy => copy[0]));
      continue;
    }
    for (const target of first) {
      const name = identity(target.channel.name);
      const sameName = copies.map(copy => copy.filter(candidate => identity(candidate.channel.name) === name));
      if (sameName.every(copy => copy.length === 1)) matched.push(sameName.map(copy => copy[0]));
    }
  }
  return matched;
}

function rangeOptions(targets) {
  const rangeLists = targets.map(({channel}) => channelRanges(channel));
  const rangeKey = range => `${identity(range.name) || range.function}/${range.risk || ""}`;
  const occurrences = new Map();
  return (rangeLists[0] || []).flatMap(range => {
    const key = rangeKey(range);
    const ordinal = occurrences.get(key) || 0;
    occurrences.set(key, ordinal + 1);
    const matching = rangeLists.map(list => list.filter(candidate => rangeKey(candidate) === key)[ordinal]);
    if (matching.some(candidate => !candidate)) return [];
    if (matching.some((candidate, index) => !canSet(targets[index].channel, candidate.min, candidate.risk))) return [];
    return [{name: range.name || functionNames[range.function] || `${range.min}–${range.max}`, risk: range.risk, ranges: matching}];
  });
}

function targetsFor(entry, predicate = () => true) {
  const fineSlots = new Set(entry.mode.channels.map(channel => channel.fine).filter(Boolean));
  return entry.mode.channels.filter(channel => !fineSlots.has(channel.number) && channel.function !== "no-function" && predicate(channel))
    .map(channel => ({id: entry.fixture.id, channel}));
}

function commonValue(values) {
  return values.every(value => value === values[0]) ? values[0] ?? null : null;
}

function fraction(value, {min, max}) {
  return Number.isFinite(value) && max > min ? clamp((value - min) / (max - min), 0, 1) : 0;
}

function atFraction(position, {min, max}) {
  return clamp(Math.round(min + position * (max - min)), min, max);
}

function physicalValue(value, channel) {
  if (value === null || !Number.isFinite(channel.physicalMin) || !Number.isFinite(channel.physicalMax)) return "";
  const physical = channel.physicalMin + fraction(value, channelDomain(channel)) * (channel.physicalMax - channel.physicalMin);
  return `${physical.toLocaleString(uiLocale, {maximumFractionDigits: 2})}${channel.unit ? ` ${channel.unit}` : ""}`;
}

function directDomain(channel) {
  if (!channel.ranges?.length) return hazard(channel) ? null : channelDomain(channel);
  if (channel.ranges.length !== 1 || !continuousFunctions.has(channel.function)) return null;
  const range = channel.ranges[0];
  return range.function === channel.function && !hazard(channel, range) ? channelDomain(channel, range) : null;
}

const isContinuous = ({channel}) => {
  const domain = directDomain(channel);
  return domain && domain.min < domain.max;
};

export function mountProfileControls(container, {onChange, onDangerous, onPixelEffect} = {}) {
  const document = container.ownerDocument;
  let entries = new Map();
  let options = {};
  let structure = [];
  let sync = [];
  const pixelSelections = new Map();
  container.classList.add("lp-profile-controls");

  const button = (label, action, className) => {
    const control = item(document, "button", className, label);
    control.addEventListener("click", action);
    return control;
  };
  const text = (value, className = "lpc-muted") => item(document, "span", className, value);
  const labeled = (label, control) => {
    const field = item(document, "label", "lpc-input-label");
    field.append(text(label), control);
    return field;
  };
  const getBaseline = ({id, channel}) => profileChannelBaseline(channel, entries.get(id)?.mode);
  const read = target => entries.get(target.id)?.values?.[target.channel.id] ?? getBaseline(target);

  function write(assignments, warning = null) {
    if (!onChange || options.disabled || !assignments.length) return false;
    const updatesById = new Map();
    for (const {target, value, risk = null} of assignments) {
      const entry = entries.get(target.id);
      if (!entry || (value !== null && !canSet(target.channel, value, risk))) return false;
      if (!updatesById.has(target.id)) updatesById.set(target.id, {id: target.id, values: {}});
      const update = updatesById.get(target.id);
      update.values = {...update.values, [target.channel.id]: value};
    }
    const updates = [...updatesById.values()];
    if (warning) {
      const detail = {...warning, updates};
      const confirmed = onDangerous ? onDangerous(detail) : document.defaultView?.confirm(detail.message);
      if (confirmed !== true) return false;
    }
    if (onChange(updates) === false) return false;
    for (const {id, values} of updates) {
      const entry = entries.get(id);
      if (entry) entries.set(id, {...entry, values: {...entry.values, ...values}});
    }
    sync.forEach(refresh => refresh());
    return true;
  }

  function slider(targets, getDomains, label, refreshes) {
    const row = item(document, "div", "lpc-adjust");
    const scale = item(document, "input");
    const raw = item(document, "input");
    const status = text("", "lpc-readout");
    scale.type = "range";
    scale.min = 0;
    scale.max = 1000;
    scale.setAttribute("aria-label", label + " einstellen");
    raw.type = "number";
    raw.step = 1;
    raw.inputMode = "numeric";
    raw.setAttribute("aria-label", label + " DMX-Wert");
    scale.disabled = raw.disabled = Boolean(options.disabled);
    row.append(scale, raw, status);
    const refresh = () => {
      const domains = getDomains();
      row.hidden = !domains;
      if (!domains) return;
      const values = targets.map(read);
      const rawValue = commonValue(values);
      const firstDomain = domains[0];
      const identicalDomains = domains.every(({min, max}) => min === firstDomain.min && max === firstDomain.max);
      const positions = values.map((value, index) => value === null ? null : Math.round(fraction(value, domains[index]) * 1000));
      const min = Math.max(...domains.map(domain => domain.min));
      const max = Math.min(...domains.map(domain => domain.max));
      raw.min = min;
      raw.max = max;
      raw.disabled = options.disabled || min > max;
      raw.value = rawValue === null ? "" : rawValue;
      raw.placeholder = rawValue === null && values.some(value => value !== null) ? "Gemischt" : "—";
      const physical = targets.length === 1 ? physicalValue(rawValue, targets[0].channel) : "";
      const display = values.some(value => value !== values[0]) ? "Gemischte Werte" : rawValue === null ? "Kein Vorgabewert" : physical;
      status.hidden = !display;
      status.textContent = display;
      scale.disabled = options.disabled || domains.every(({min, max}) => min === max);
      if (identicalDomains) {
        scale.min = firstDomain.min;
        scale.max = firstDomain.max;
        scale.value = rawValue ?? values.find(value => value !== null) ?? firstDomain.min;
      } else {
        scale.min = 0;
        scale.max = 1000;
        scale.value = commonValue(positions) ?? positions.find(value => value !== null) ?? 0;
      }
      scale.dataset.rawScale = String(identicalDomains);
      scale.setAttribute("aria-valuetext", rawValue === null ? raw.placeholder : physical || String(rawValue));
    };
    const fromScale = () => {
      const domains = getDomains();
      if (!domains) return;
      const value = Number(scale.value);
      if (!write(targets.map((target, index) => ({target, value: scale.dataset.rawScale === "true" ? value : atFraction(value / 1000, domains[index])})))) refresh();
    };
    scale.addEventListener("input", fromScale);
    raw.addEventListener("change", () => {
      if (!raw.validity.valid || raw.value === "" || !write(targets.map(target => ({target, value: raw.valueAsNumber})))) refresh();
    });
    refreshes.push(refresh);
    return row;
  }

  function channelControl(targets, refreshes) {
    const first = targets[0].channel;
    const label = targets.every(({channel}) => channel.name === first.name) ? first.name : functionNames[first.function] || first.name;
    const control = item(document, "section", "lpc-channel");
    const heading = item(document, "div", "lpc-channel-heading");
    const title = item(document, "h4", "", label || first.function);
    const address = targets.length === 1 ? `Kanal ${first.number}${first.fine ? ` + ${first.fine}` : ""}` : `${targets.length} Kanäle`;
    heading.append(title, text(address));
    control.append(heading);
    const knownBaselines = targets.filter(target => getBaseline(target) !== null);
    const resetTargets = knownBaselines.filter(target => !options.test || canSet(target.channel, getBaseline(target)));
    if (resetTargets.length) {
      const clear = button("Vorgabe", () => write(resetTargets.map(target => ({target, value: null})), {
        kind: "baseline", message: `${label} für ${resetTargets.length === 1 ? "diesen Kanal" : `${resetTargets.length} Kanäle`} auf den Profil-Vorgabewert zurücksetzen?`
      }), "lpc-small");
      clear.title = "Auf den dokumentierten Profil-Vorgabewert zurücksetzen";
      clear.setAttribute("aria-label", `${label} auf Profil-Vorgabe zurücksetzen`);
      refreshes.push(() => {
        clear.disabled = Boolean(options.disabled || resetTargets.every(target => read(target) === getBaseline(target)));
      });
      heading.append(clear);
    }

    const domains = targets.map(({channel}) => directDomain(channel));
    if (domains.every(Boolean)) {
      control.append(slider(targets, () => domains, label, refreshes));
      return control;
    }

    const choices = rangeOptions(targets);
    const regular = choices.filter(choice => !choice.risk);
    if (regular.length) {
      const select = item(document, "select");
      select.setAttribute("aria-label", label + " Bereich");
      select.disabled = Boolean(options.disabled);
      const none = item(document, "option", "", "Bereich wählen …");
      none.value = "";
      select.append(none);
      for (const [index, choice] of regular.entries()) {
        const option = item(document, "option", "", `${choice.name}${targets.length === 1 ? ` · ${choice.ranges[0].min}–${choice.ranges[0].max}` : ""}`);
        option.value = String(index);
        if (choice.ranges[0].description) option.title = choice.ranges[0].description;
        select.append(option);
      }
      const currentChoice = () => regular.find(choice => choice.ranges.every((range, index) => {
        const value = read(targets[index]);
        return value !== null && value >= range.min && value <= range.max && canSet(targets[index].channel, value);
      }));
      const description = text("", "lpc-readout");
      const refreshSelect = () => {
        const choice = currentChoice();
        select.value = choice ? String(regular.indexOf(choice)) : "";
        description.textContent = choice?.ranges[0].description || "";
        description.hidden = !description.textContent;
      };
      select.addEventListener("change", () => {
        const choice = select.value === "" ? null : regular[Number(select.value)];
        if (!choice || !write(targets.map((target, index) => ({target, value: choice.ranges[index].min})))) refreshSelect();
      });
      refreshes.push(refreshSelect);
      control.append(select, description, slider(targets, () => {
        const ranges = currentChoice()?.ranges;
        return ranges?.some(range => range.min !== range.max) ? ranges : null;
      }, label, refreshes));
    } else {
      const readout = text("", "lpc-readout");
      refreshes.push(() => {
        const values = targets.map(read);
        readout.textContent = commonValue(values) ?? (values.every(value => value === null) ? "Kein Vorgabewert" : "Gemischte Werte");
      });
      control.append(readout);
    }

    const actions = choices.filter(choice => choice.risk);
    if (actions.length && !options.test) {
      const commands = item(document, "details", "lpc-actions");
      commands.append(item(document, "summary", "", "Bestätigungspflichtige Funktionen"));
      for (const choice of actions) {
        const action = button(choice.name, () => write(targets.map((target, index) => ({
          target, value: choice.ranges[index].min, risk: choice.risk
        })), {
          kind: choice.risk,
          message: `„${choice.name}“ für ${targets.length === 1 ? "dieses Gerät" : `${targets.length} Kanäle`} auslösen? Prüfe den Bereich um die Geräte.`
        }));
        action.disabled = Boolean(options.disabled);
        if (choice.ranges[0].description) action.title = choice.ranges[0].description;
        commands.append(action);
      }
      control.append(commands);
    } else if (!regular.length) {
      const message = options.test && actions.length ? "Im Gerätetest gesperrt." :
        targets.length === 1 ? "Keine freigegebenen Bereiche im Profil." : "Keine gemeinsamen freigegebenen Bereiche.";
      control.append(text(message));
    }
    return control;
  }

  function colorControl(rgb, refreshes, label = "RGB-Farbe") {
    const control = item(document, "div", "lpc-color");
    const picker = item(document, "input");
    picker.type = "color";
    picker.disabled = Boolean(options.disabled);
    const look = item(document, "div", "lpc-swatches");
    const apply = color => write(rgb.flatMap((targets, component) => targets.map(target => ({
      target, value: atFraction(color[component] / 255, directDomain(target.channel))
    }))));
    picker.addEventListener("input", () => apply(colorValues(picker.value)));
    const swatches = Object.entries(palette).map(([hex, name]) => {
      const swatch = button("", () => apply(colorValues(hex)));
      swatch.style.setProperty("--lpc-swatch", hex);
      swatch.title = name;
      swatch.setAttribute("aria-label", `${label} ${name}`);
      swatch.disabled = Boolean(options.disabled);
      look.append(swatch);
      return [hex, swatch];
    });
    refreshes.push(() => {
      const components = rgb.map(targets => commonValue(targets.map(target => {
        const value = read(target);
        return value === null ? null : Math.round(fraction(value, directDomain(target.channel)) * 255);
      })));
      const active = components.every(value => value !== null) ? hexColor(components) : null;
      picker.value = active || "#000000";
      picker.title = active ? label : `${label}, gemischte oder unbekannte Werte`;
      for (const [hex, swatch] of swatches) swatch.setAttribute("aria-pressed", String(hex === active));
    });
    control.append(labeled(label, picker), look);
    return control;
  }

  function positionControl(pan, tilt, refreshes) {
    const field = item(document, "div", "lpc-xy");
    const point = item(document, "span", "lpc-xy-point");
    field.setAttribute("role", "group");
    field.setAttribute("aria-roledescription", "XY-Feld");
    field.title = "Pan und Tilt mit Zeiger oder Pfeiltasten einstellen";
    field.tabIndex = options.disabled ? -1 : 0;
    field.append(point);
    const axes = [pan, tilt];
    const position = () => axes.map(targets => commonValue(targets.map(target => {
      const value = read(target);
      return value === null ? null : Math.round(fraction(value, directDomain(target.channel)) * 1000) / 1000;
    })));
    const apply = (x, y) => write(axes.flatMap((targets, axis) => targets.map(target => ({
      target, value: atFraction(axis ? y : x, directDomain(target.channel))
    }))));
    const fromPointer = event => {
      const bounds = field.getBoundingClientRect();
      apply(clamp((event.clientX - bounds.left) / bounds.width, 0, 1), clamp(1 - (event.clientY - bounds.top) / bounds.height, 0, 1));
    };
    field.addEventListener("pointerdown", event => {
      if (options.disabled || event.button !== 0) return;
      field.focus();
      field.setPointerCapture(event.pointerId);
      fromPointer(event);
    });
    field.addEventListener("pointermove", event => {
      if (field.hasPointerCapture(event.pointerId)) fromPointer(event);
    });
    field.addEventListener("keydown", event => {
      const step = event.shiftKey ? 0.1 : 0.01;
      const directions = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowDown: [0, -step], ArrowUp: [0, step]};
      const direction = directions[event.key];
      if (!direction || options.disabled) return;
      event.preventDefault();
      const [x, y] = position();
      apply(clamp((x ?? 0.5) + direction[0], 0, 1), clamp((y ?? 0.5) + direction[1], 0, 1));
    });
    refreshes.push(() => {
      const [x, y] = position();
      point.hidden = x === null || y === null;
      point.style.left = `${x * 100}%`;
      point.style.top = `${(1 - y) * 100}%`;
      field.setAttribute("aria-label", point.hidden ? "Pan und Tilt, gemischte oder unbekannte Position" : `Pan ${Math.round(x * 100)} %, Tilt ${Math.round(y * 100)} %`);
    });
    return field;
  }

  function controlsFor(parent, targetSets, refreshes, emptyText = "") {
    const rows = matchedTargets(targetSets);
    const byFunction = name => rows.find(targets => targets.every(target => target.channel.function === name && isContinuous(target)));
    const rgb = rgbFunctions.map(byFunction);
    if (rgb.every(Boolean)) parent.append(colorControl(rgb, refreshes));
    const pan = byFunction("pan");
    const tilt = byFunction("tilt");
    if (pan && tilt) parent.append(positionControl(pan, tilt, refreshes));
    for (const [group, members] of channelGroups(rows.map(row => row[0]))) {
      const section = item(document, "div", "lpc-group");
      section.append(item(document, "h3", "", groupNames[group] || group));
      for (const first of members) section.append(channelControl(rows.find(row => row[0] === first), refreshes));
      parent.append(section);
    }
    if (!rows.length && emptyText) parent.append(text(emptyText));
  }

  function pixelEditor(entry, refreshes) {
    const byPixel = new Map();
    for (const target of targetsFor(entry, channel => Boolean(channel.pixel))) {
      const id = target.channel.pixel;
      if (!byPixel.has(id)) byPixel.set(id, []);
      byPixel.get(id).push(target);
    }
    if (!byPixel.size) return null;
    const known = (entry.pixels || []).filter(pixel => byPixel.has(pixel.id));
    const knownIds = new Set(known.map(pixel => pixel.id));
    const other = [...byPixel.keys()].filter(id => !knownIds.has(id)).map(id => ({id, name: String(id)}));
    const pixels = [...known, ...other].map(pixel => ({...pixel, targets: byPixel.get(pixel.id)}));
    const layout = item(document, "div", "lpc-pixel-layout");
    const grid = item(document, "div", "lpc-pixel-grid");
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "Pixel auswählen");
    const hasCoordinates = pixels.every(pixel => Number.isFinite(pixel.x) && Number.isFinite(pixel.y)) &&
      new Set(pixels.map(pixel => `${pixel.x}/${pixel.y}`)).size === pixels.length;
    const coordinates = axis => [...new Set(pixels.map(pixel => pixel[axis]))].sort((a, b) => a - b);
    const columns = hasCoordinates ? coordinates("x") : [];
    const rows = hasCoordinates ? coordinates("y") : [];
    if (hasCoordinates) grid.style.gridTemplateColumns = `repeat(${columns.length}, minmax(2.5rem, 1fr))`;
    layout.append(grid);

    const key = `${entry.fixture.id}/${entry.mode.id ?? ""}`;
    const selected = new Set((pixelSelections.get(key) || [pixels[0].id]).filter(id => byPixel.has(id)));
    const selection = item(document, "div", "lpc-pixel-fields");
    const tools = item(document, "div", "lpc-pixel-tools");
    const count = text("");
    const all = button("Alle", () => {
      for (const pixel of pixels) selected.add(pixel.id);
      renderSelected();
    }, "lpc-small");
    const none = button("Keine", () => {
      selected.clear();
      renderSelected();
    }, "lpc-small");
    tools.append(count, all, none);
    const pixelControls = item(document, "section", "lpc-pixels");
    pixelControls.append(item(document, "h3", "", "Pixel"), layout, tools, selection);
    const buttons = new Map();
    for (const [index, pixel] of pixels.entries()) {
      const pixelButton = button(pixel.name || `Pixel ${index + 1}`, () => {
        if (selected.has(pixel.id)) selected.delete(pixel.id);
        else selected.add(pixel.id);
        renderSelected();
      }, "lpc-pixel");
      pixelButton.title = pixel.name || `Pixel ${index + 1}`;
      pixelButton.disabled = Boolean(options.disabled);
      if (hasCoordinates) {
        pixelButton.style.gridColumn = columns.indexOf(pixel.x) + 1;
        pixelButton.style.gridRow = rows.indexOf(pixel.y) + 1;
      }
      buttons.set(pixel.id, pixelButton);
      grid.append(pixelButton);
    }
    refreshes.push(() => {
      for (const pixel of pixels) {
        const component = name => pixel.targets.find(target => target.channel.function === name && isContinuous(target));
        const value = target => {
          const raw = target && read(target);
          return Number.isFinite(raw) ? fraction(raw, directDomain(target.channel)) : null;
        };
        const rgb = rgbFunctions.map(name => value(component(name)));
        const white = value(component("white"));
        const level = value(component("dimmer"));
        const light = rgb.some(value => value !== null) || white !== null
          ? rgb.map(value => Math.min(1, (value ?? 0) + (white ?? 0)) * (level ?? 1) * 255) :
          level !== null ? [level, level, level].map(value => value * 255) : null;
        const control = buttons.get(pixel.id);
        if (light) control.style.setProperty("--lpc-pixel", hexColor(light));
        else control.style.removeProperty("--lpc-pixel");
      }
    });
    let selectionRefreshes = [];
    refreshes.push(() => selectionRefreshes.forEach(refresh => refresh()));

    function renderSelected() {
      const chosen = pixels.filter(pixel => selected.has(pixel.id));
      pixelSelections.set(key, [...selected]);
      for (const [id, control] of buttons) control.setAttribute("aria-pressed", String(selected.has(id)));
      all.disabled = options.disabled || selected.size === pixels.length;
      none.disabled = options.disabled || !selected.size;
      count.textContent = `${chosen.length} von ${pixels.length} ausgewählt`;
      selectionRefreshes = [];
      selection.replaceChildren();
      if (!chosen.length) return;
      controlsFor(selection, chosen.map(pixel => pixel.targets), selectionRefreshes, "Wähle ein einzelnes Pixel, um seine Kanäle einzustellen.");
      const uniqueTarget = (pixel, name) => {
        const targets = pixel.targets.filter(target => target.channel.function === name && isContinuous(target));
        return targets.length === 1 ? targets[0] : null;
      };
      const rgb = chosen.map(pixel => rgbFunctions.map(name => uniqueTarget(pixel, name)));
      if (chosen.length > 1 && rgb.every(components => components.every(Boolean))) selection.append(gradientControl(chosen, rgb, hasCoordinates));
      const ordered = hasCoordinates ? [...chosen].sort((a, b) => a.y - b.y || a.x - b.x) : chosen;
      const steps = ordered.map(pixel => {
        const dimmer = uniqueTarget(pixel, "dimmer");
        return dimmer ? [dimmer.channel.id] : pixel.targets
          .filter(target => [...rgbFunctions, "white", "warm-white", "cold-white", "amber", "uv"].includes(target.channel.function) && isContinuous(target))
          .map(target => target.channel.id);
      });
      const supportsChase = onPixelEffect && !options.test;
      const hasChannels = steps.length > 1 && steps.every(step => step.length > 0);
      if (supportsChase && hasChannels) selection.append(chaseControl(entry.fixture.id, steps, selectionRefreshes));
      else if (supportsChase) {
        const stop = button("Lauflicht stoppen", () => onPixelEffect({kind: "off", entries: [{id: entry.fixture.id}]}));
        stop.disabled = Boolean(options.disabled);
        selection.append(stop);
        selectionRefreshes.push(() => {
          stop.hidden = !options.pixelEffects?.some(part => part.id === entry.fixture.id);
        });
      }
      selectionRefreshes.forEach(refresh => refresh());
    }
    renderSelected();
    return pixelControls;
  }

  function gradientControl(pixels, rgb, hasCoordinates) {
    const gradient = item(document, "details", "lpc-pixel-effect");
    gradient.append(item(document, "summary", "", "RGB-Verlauf"));
    const fields = item(document, "div", "lpc-effect-fields");
    const start = item(document, "input");
    const end = item(document, "input");
    start.type = end.type = "color";
    start.value = "#e34c45";
    end.value = "#4398e8";
    start.disabled = end.disabled = Boolean(options.disabled);
    fields.append(labeled("Startfarbe", start), labeled("Endfarbe", end));
    const directions = [
      ["x", "Links nach rechts"], ["-x", "Rechts nach links"],
      ["y", "Oben nach unten"], ["-y", "Unten nach oben"]
    ].filter(([axis]) => hasCoordinates && new Set(pixels.map(pixel => pixel[axis.at(-1)])).size > 1);
    directions.push(["index", "Pixelreihenfolge"], ["-index", "Umgekehrte Pixelreihenfolge"]);
    const direction = item(document, "select");
    direction.disabled = Boolean(options.disabled);
    for (const [value, label] of directions) {
      const option = item(document, "option", "", label);
      option.value = value;
      direction.append(option);
    }
    fields.append(labeled("Richtung", direction));
    const apply = button("Verlauf anwenden", () => {
      const axis = direction.value.replace("-", "");
      const reverse = direction.value.startsWith("-");
      const coordinates = pixels.map((pixel, index) => axis === "index" ? index : pixel[axis]);
      const low = Math.min(...coordinates);
      const high = Math.max(...coordinates);
      const first = colorValues(start.value);
      const last = colorValues(end.value);
      write(rgb.flatMap((components, index) => components.map((target, component) => {
        const position = fraction(coordinates[index], {min: low, max: high});
        const stop = reverse ? 1 - position : position;
        const value = first[component] + (last[component] - first[component]) * stop;
        return {target, value: atFraction(value / 255, directDomain(target.channel))};
      })));
    });
    apply.disabled = Boolean(options.disabled);
    fields.append(apply);
    gradient.append(fields);
    return gradient;
  }

  function chaseControl(id, steps, refreshes) {
    const chase = item(document, "details", "lpc-pixel-effect");
    chase.append(item(document, "summary", "", "Lauflicht"));
    const fields = item(document, "div", "lpc-effect-fields");
    const bpm = item(document, "input");
    const amount = item(document, "input");
    const reverse = item(document, "input");
    reverse.type = "checkbox";
    reverse.disabled = Boolean(options.disabled);
    for (const [input, min, max, initial] of [[bpm, 20, 180, 90], [amount, 0, 100, 100]]) {
      input.type = "number";
      input.min = min;
      input.max = max;
      input.step = 1;
      input.value = initial;
      input.disabled = Boolean(options.disabled);
    }
    const active = text("");
    active.setAttribute("role", "status");
    const apply = button("Lauflicht anwenden", () => {
      if (!bpm.validity.valid || bpm.value === "" || !amount.validity.valid || amount.value === "") return;
      onPixelEffect({kind: "chase", entries: [{id, steps: reverse.checked ? [...steps].reverse() : steps}],
        bpm: bpm.valueAsNumber, amount: amount.valueAsNumber});
    });
    const stop = button("Lauflicht stoppen", () => onPixelEffect({kind: "off", entries: [{id}]}));
    apply.disabled = stop.disabled = Boolean(options.disabled);
    let current = null;
    refreshes.push(() => {
      const effect = options.pixelEffects?.find(effect => effect.id === id);
      stop.hidden = !effect;
      active.hidden = !effect;
      active.textContent = effect ? `Aktiv auf ${effect.steps.length} Pixeln` : "";
      const forward = JSON.stringify(steps);
      const backward = JSON.stringify([...steps].reverse());
      const activeSteps = effect && JSON.stringify(effect.steps);
      if (JSON.stringify(current) !== JSON.stringify(effect) && [forward, backward].includes(activeSteps)) {
        bpm.value = effect.bpm;
        amount.value = effect.amount;
        reverse.checked = activeSteps === backward;
      }
      current = effect;
    });
    fields.append(labeled("Tempo (BPM)", bpm), labeled("Tiefe (%)", amount), labeled("Umgekehrte Reihenfolge", reverse),
      text("Das Lauflicht verwendet die eingestellte Helligkeit oder Farbe der Pixel."), apply, stop, active);
    chase.append(fields);
    return chase;
  }

  function appendIndividual(parent, entry, refreshes) {
    controlsFor(parent, [targetsFor(entry, channel => !channel.pixel)], refreshes);
    const pixels = pixelEditor(entry, refreshes);
    if (pixels) parent.append(pixels);
  }

  return {render(nextEntries = [], nextOptions = {}) {
    entries = new Map(nextEntries.filter(entry => Array.isArray(entry.mode?.channels)).map(entry => [entry.fixture.id, entry]));
    options = nextOptions;
    const list = [...entries.values()];
    const preceding = structure;
    structure = [Boolean(options.test), Boolean(options.disabled), ...list.flatMap(({fixture, mode, pixels}) => [fixture.id, fixture.name, mode, pixels])];
    if (structure.length !== preceding.length || structure.some((value, index) => value !== preceding[index])) {
      sync = [];
      container.replaceChildren();
      if (list.length === 1) appendIndividual(container, list[0], sync);
      if (list.length > 1) {
        container.append(item(document, "h3", "", "Gemeinsame Steuerung"));
        controlsFor(container, list.map(entry => targetsFor(entry, channel => !channel.pixel)), sync,
          "Die ausgewählten Profile haben keine gemeinsamen Kanäle.");
        for (const entry of list) {
          const individual = item(document, "details", "lpc-device");
          individual.append(item(document, "summary", "", entry.fixture.name));
          let loaded = false;
          individual.addEventListener("toggle", () => {
            if (!individual.open || loaded) return;
            const previousCount = sync.length;
            appendIndividual(individual, entry, sync);
            sync.slice(previousCount).forEach(refresh => refresh());
            loaded = true;
          });
          container.append(individual);
        }
      }
    }
    sync.forEach(refresh => refresh());
  }};
}
