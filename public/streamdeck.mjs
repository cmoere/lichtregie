import {ask} from "./ask-dialog.mjs";
import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";
import {lucideIcons} from "./lucide-icons.mjs";
import {dialActions, emergencyHold, keyActions, normalizeKeyAction, normalizeStreamDeck, defaultLayout} from "./streamdeck-model.mjs";

/* Elgato Stream Deck, driven directly over USB (WebHID) without the Elgato software.
   Keys show live feedback (active scene, Lightkey cue level, master, blackout); the emergency
   key must be held. Live functions only work after "Bedienung freigeben" on this computer. */

const settingsKey = "pgb-streamdeck-v1";
const previewModels = [
  ["mk2", "Stream Deck / MK.2 (5 × 3)", 5, 3, 0],
  ["mini", "Stream Deck Mini (3 × 2)", 3, 2, 0],
  ["xl", "Stream Deck XL (8 × 4)", 8, 4, 0],
  ["plus", "Stream Deck + (4 × 2, 4 Regler)", 4, 2, 4],
  ["neo", "Stream Deck Neo (4 × 2)", 4, 2, 0]
];

function readSettings() {
  try { return {armed: false, brightness: 70, preview: "mk2", ...JSON.parse(localStorage.getItem(settingsKey) ?? "{}")}; }
  catch { return {armed: false, brightness: 70, preview: "mk2"}; }
}

function iconPath(context, name, x, y, size) {
  const shapes = lucideIcons[name];
  if (!shapes) return;
  context.save();
  context.translate(x, y);
  context.scale(size / 24, size / 24);
  context.lineWidth = 2;
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const [tag, attrs] of shapes) {
    const path = new Path2D();
    if (tag === "path") path.addPath(new Path2D(attrs.d));
    else if (tag === "circle") path.arc(+attrs.cx, +attrs.cy, +attrs.r, 0, Math.PI * 2);
    else if (tag === "ellipse") path.ellipse(+attrs.cx, +attrs.cy, +attrs.rx, +attrs.ry, 0, 0, Math.PI * 2);
    else if (tag === "line") { path.moveTo(+attrs.x1, +attrs.y1); path.lineTo(+attrs.x2, +attrs.y2); }
    else if (tag === "rect") path.roundRect(+attrs.x, +attrs.y, +attrs.width, +attrs.height, +(attrs.rx ?? 0));
    else if (tag === "polyline" || tag === "polygon") {
      const points = String(attrs.points).trim().split(/[\s,]+/).map(Number);
      for (let index = 0; index < points.length; index += 2) path[index ? "lineTo" : "moveTo"](points[index], points[index + 1]);
      if (tag === "polygon") path.closePath();
    }
    context.stroke(path);
  }
  context.restore();
}

function wrap(context, text, width, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width <= width || !line) line = candidate;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    while (context.measureText(lines[maxLines - 1] + "…").width > width && lines[maxLines - 1].length > 1) lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1);
    lines[maxLines - 1] += "…";
  }
  return lines;
}

/** Draws one key face: dark tile, colour tint, icon, label, status line, lock or hold ring. */
export function drawKey(canvas, face) {
  const size = canvas.width;
  const context = canvas.getContext("2d");
  const unit = size / 72;
  const tint = face.color || "#5a6670";
  context.clearRect(0, 0, size, size);
  context.fillStyle = "#0b0b0d";
  context.fillRect(0, 0, size, size);
  if (face.empty) return;
  if (face.active) {
    context.fillStyle = tint;
    context.fillRect(0, 0, size, size);
    context.fillStyle = "#00000033";
    context.fillRect(0, 0, size, size);
  } else {
    const gradient = context.createLinearGradient(0, 0, 0, size);
    gradient.addColorStop(0, tint + "66");
    gradient.addColorStop(1, tint + "22");
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  if (face.level > 0 && !face.active) {
    context.fillStyle = tint + "aa";
    context.fillRect(0, size * (1 - face.level), size, size * face.level);
  }
  if (face.danger) {
    context.fillStyle = face.active ? "#e5484d" : "#5c1a1c";
    context.fillRect(0, 0, size, size);
  }
  context.strokeStyle = face.active ? "#ffffff" : "#ffffff26";
  context.lineWidth = (face.active ? 4 : 1.5) * unit;
  context.strokeRect(context.lineWidth / 2, context.lineWidth / 2, size - context.lineWidth, size - context.lineWidth);
  context.strokeStyle = "#ffffff";
  context.fillStyle = "#ffffff";
  if (face.icon) iconPath(context, face.icon, size / 2 - 11 * unit, 8 * unit, 22 * unit);
  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  context.font = `600 ${11.5 * unit}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  const lines = wrap(context, face.label || "", size - 8 * unit, face.sub ? 2 : 3);
  const lineHeight = 12.5 * unit;
  const baseline = size - (face.sub ? 17 : 7) * unit - (lines.length - 1) * lineHeight;
  context.shadowColor = "#000c";
  context.shadowBlur = 3 * unit;
  lines.forEach((line, index) => context.fillText(line, size / 2, baseline + index * lineHeight));
  if (face.sub) {
    context.font = `500 ${9.5 * unit}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    context.fillStyle = "#ffffffcc";
    context.fillText(face.sub, size / 2, size - 6 * unit);
  }
  context.shadowBlur = 0;
  if (face.locked) {
    context.fillStyle = "#000000aa";
    context.fillRect(0, 0, size, size);
    context.strokeStyle = "#ffffffaa";
    iconPath(context, "lock", size - 20 * unit, 5 * unit, 14 * unit);
  }
  if (face.progress > 0) {
    context.strokeStyle = "#ffffff";
    context.lineWidth = 5 * unit;
    context.beginPath();
    context.arc(size / 2, size / 2, size / 2 - 6 * unit, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, face.progress));
    context.stroke();
  }
}

export function mountStreamDeck(host, {getLayout, saveLayout, catalog, feedback, run, dial, dialFeedback, status, loadDriver, openHelp}) {
  let settings = readSettings();
  let deck = null;
  let model = null; // {name, columns, rows, buttons:[{index,row,column,size,feedback}], encoders, lcd}
  let page = 0;
  let selected = null;
  let timer = 0;
  const faces = new Map();
  const holds = new Map();
  const saveSettings = () => { try { localStorage.setItem(settingsKey, JSON.stringify(settings)); } catch {} };
  const layout = () => normalizeStreamDeck(getLayout());
  const el = (tag, text = "", className = "") => {
    const node = document.createElement(tag);
    if (text) node.textContent = localize(text);
    if (className) node.className = className;
    return node;
  };
  const button = (text, action, icon, className = "") => {
    const node = el("button", text, className);
    node.type = "button";
    node.addEventListener("click", action);
    if (icon) attachIcon(node, icon);
    return node;
  };

  function geometry() {
    if (model) return model;
    const [, name, columns, rows, encoders] = previewModels.find(([key]) => key === settings.preview) ?? previewModels[0];
    return {name, columns, rows, preview: true, encoders, buttons: Array.from({length: columns * rows}, (_, index) => ({index, row: Math.floor(index / columns), column: index % columns}))};
  }

  // Faces
  function faceFor(action, index) {
    if (!action) return {empty: true};
    const info = keyActions[action.type] ?? keyActions.none;
    const state = feedback(action) ?? {};
    const hold = holds.get(index);
    const live = !["page-next", "page-prev", "emergency"].includes(action.type);
    return {icon: info.icon, color: action.color || state.color, label: action.label || state.label || localize(info.short ?? info.label),
      sub: hold ? localize("Halten …") : state.sub, active: Boolean(state.active), level: state.level ?? 0, danger: action.type === "emergency",
      locked: (live && !settings.armed) || state.ready === false, progress: hold ? Math.min(1, (performance.now() - hold.started) / emergencyHold) : 0};
  }

  function pageKeys() {
    const current = layout();
    if (page >= current.pages.length) page = 0;
    return current.pages[page].keys;
  }

  // Device
  async function connect(request) {
    if (!navigator.hid) { status("Dieses Fenster unterstützt keinen USB-Zugriff auf das Stream Deck.", "warning"); return; }
    try {
      const driver = await loadDriver();
      const decks = request ? await driver.requestStreamDecks() : await driver.getStreamDecks();
      if (!decks.length) { if (request) status("Kein Stream Deck gefunden. Schließe die Elgato-Software und stecke das Gerät neu ein.", "warning"); return; }
      await attach(decks[0]);
      for (const extra of decks.slice(1)) extra.close().catch(() => {});
    } catch (error) {
      status(localize("Stream Deck konnte nicht geöffnet werden. Läuft noch die Elgato-Software? Bitte schließen und erneut verbinden.") + ` (${error.message})`, "error");
    }
  }

  async function attach(next) {
    await detach();
    deck = next;
    const controls = deck.CONTROLS ?? deck.modelInfo?.controls ?? [];
    const buttons = controls.filter(control => control.type === "button").map(control => ({index: control.index, row: control.row, column: control.column,
      size: control.pixelSize?.width ?? 72, feedback: control.feedbackType}));
    const encoders = controls.filter(control => control.type === "encoder").length;
    const lcd = controls.find(control => control.type === "lcd-segment") ?? null;
    model = {name: deck.PRODUCT_NAME, columns: Math.max(1, ...buttons.map(item => item.column + 1)), rows: Math.max(1, ...buttons.map(item => item.row + 1)), buttons, encoders, lcd};
    faces.clear();
    deck.on("down", control => control.type === "button" ? press(control.index) : dialPress(control.index));
    deck.on("up", control => { if (control.type === "button") release(control.index); });
    deck.on("rotate", (control, amount) => turn(control.index, amount));
    deck.on("error", error => { status(localize("Verbindung zum Stream Deck verloren.") + ` (${error?.message ?? error})`, "warning"); detach(); render(); });
    await deck.setBrightness(settings.brightness).catch(() => {});
    await deck.clearPanel().catch(() => {});
    status(`${deck.PRODUCT_NAME} ${localize("verbunden")}`);
    render();
  }

  async function detach() {
    const old = deck;
    deck = null;
    model = null;
    faces.clear();
    holds.clear();
    if (old) { old.removeAllListeners?.(); await old.resetToLogo().catch(() => {}); await old.close().catch(() => {}); }
  }

  function press(index) {
    const action = pageKeys()[index];
    if (!action) return;
    if (action.type === "page-next" || action.type === "page-prev") {
      const count = layout().pages.length;
      page = (page + (action.type === "page-next" ? 1 : count - 1)) % count;
      faces.clear();
      render();
      return;
    }
    if (action.type === "emergency") { holds.set(index, {started: performance.now(), done: false}); return; }
    if (!settings.armed) { status("Stream-Deck-Bedienung ist nicht freigegeben. In PGB Light unter „Stream Deck“ freigeben.", "warning"); return; }
    const result = run(action);
    if (typeof result === "string") status(result, "warning");
  }

  function release(index) {
    const hold = holds.get(index);
    if (!hold) return;
    holds.delete(index);
    if (!hold.done) status(localize("Notfallmodus: Taste 2 Sekunden gedrückt halten."), "warning");
  }

  function dialPress(index) {
    const action = layout().dials[index];
    if (action?.type === "lightkey-bpm" && settings.armed) run({type: "lightkey-tap"});
  }

  function turn(index, amount) {
    const action = layout().dials[index];
    if (!action) return;
    if (!settings.armed) { status("Stream-Deck-Bedienung ist nicht freigegeben.", "warning"); return; }
    dial(action.type, amount);
  }

  // Drawing on the device and in the editor
  const canvases = new Map();
  function canvasFor(size) {
    if (!canvases.has(size)) canvases.set(size, Object.assign(document.createElement("canvas"), {width: size, height: size}));
    return canvases.get(size);
  }

  function tick() {
    const keys = pageKeys();
    for (const [index, hold] of holds) {
      if (!hold.done && performance.now() - hold.started >= emergencyHold) {
        hold.done = true;
        const result = run({type: "emergency"});
        if (typeof result === "string") status(result, "warning");
      }
    }
    if (deck && model) {
      for (const control of model.buttons) {
        const face = faceFor(keys[control.index], control.index);
        const signature = JSON.stringify(face);
        if (faces.get(control.index) === signature) continue;
        faces.set(control.index, signature);
        if (control.feedback === "lcd") {
          // A fresh canvas per write: the driver may read it after the next key was drawn.
          const canvas = Object.assign(document.createElement("canvas"), {width: control.size, height: control.size});
          drawKey(canvas, face);
          deck.fillKeyCanvas(control.index, canvas).catch(() => {});
        } else if (control.feedback === "rgb") {
          const [r, g, b] = face.empty ? [0, 0, 0] : [1, 3, 5].map(offset => parseInt((face.active ? face.color || "#ffffff" : "#202024").slice(offset, offset + 2), 16));
          deck.fillKeyColor(control.index, r, g, b).catch(() => {});
        }
      }
      if (model.lcd) drawStrip();
    }
    if (host.offsetParent) for (const node of host.querySelectorAll("img[data-key]")) {
      const index = Number(node.dataset.key);
      const signature = JSON.stringify(faceFor(keys[index], index));
      if (node.dataset.signature === signature) continue;
      node.dataset.signature = signature;
      // Drawn off-screen: the desk itself contains no canvas elements.
      const canvas = canvasFor(144);
      drawKey(canvas, JSON.parse(signature));
      node.src = canvas.toDataURL();
    }
    const strip = host.querySelector("[data-dials]");
    if (strip) for (const [index, cell] of [...strip.children].entries()) {
      const action = layout().dials[index];
      const info = action ? dialFeedback(action.type) : null;
      cell.querySelector("output").textContent = info?.text ?? "–";
    }
  }

  let stripSignature = "";
  function drawStrip() {
    const {width, height} = model.lcd.pixelSize;
    const values = layout().dials.map(action => action ? {label: localize(dialActions[action.type].label), ...dialFeedback(action.type)} : null);
    const signature = JSON.stringify(values) + settings.armed;
    if (signature === stripSignature) return;
    stripSignature = signature;
    const canvas = Object.assign(document.createElement("canvas"), {width, height});
    const context = canvas.getContext("2d");
    context.fillStyle = "#0b0b0d";
    context.fillRect(0, 0, width, height);
    const segment = width / 4;
    values.forEach((value, index) => {
      const x = index * segment;
      if (index) { context.fillStyle = "#2c2c31"; context.fillRect(x, 8, 1, height - 16); }
      if (!value) return;
      context.fillStyle = "#a1a1a8";
      context.font = "600 15px system-ui, sans-serif";
      context.textAlign = "center";
      context.fillText(value.label, x + segment / 2, 26);
      context.fillStyle = settings.armed ? "#ffffff" : "#77777d";
      context.font = "700 28px system-ui, sans-serif";
      context.fillText(value.text ?? "–", x + segment / 2, 62);
      context.fillStyle = "#2c2c31";
      context.fillRect(x + 16, height - 18, segment - 32, 6);
      context.fillStyle = "#608f9a";
      context.fillRect(x + 16, height - 18, (segment - 32) * Math.max(0, Math.min(1, value.level ?? 0)), 6);
    });
    const data = context.getImageData(0, 0, width, height).data;
    deck.fillLcd(0, data, {format: "rgba"}).catch(() => {});
  }

  // Editor
  function render() {
    const shape = geometry();
    const current = layout();
    if (page >= current.pages.length) page = 0;
    const wrapNode = el("div", "", "sd-desk");

    const head = el("section", "", "sd-head");
    const state = el("div", "", "sd-state");
    const dot = el("span", "", "sd-dot");
    dot.dataset.on = String(Boolean(deck));
    state.append(dot, el("b", deck ? model.name : "Kein Stream Deck verbunden"));
    if (deck) state.append(el("small", `${model.buttons.length} ${localize("Tasten")}${model.encoders ? ` · ${model.encoders} ${localize("Regler")}` : ""}`));
    head.append(state);
    const tools = el("div", "", "sd-tools");
    tools.append(deck ? button("Trennen", async () => { await detach(); render(); }, "close") : button("Stream Deck verbinden", () => connect(true), "plug", "sd-primary"));
    const arm = el("label", "", "sd-arm");
    const armInput = Object.assign(document.createElement("input"), {type: "checkbox", checked: settings.armed});
    armInput.addEventListener("change", () => { settings.armed = armInput.checked; saveSettings(); faces.clear(); stripSignature = ""; render(); });
    arm.append(armInput, el("span", "Bedienung am Stream Deck freigeben"));
    arm.dataset.on = String(settings.armed);
    const brightness = el("label", "", "sd-brightness");
    const range = Object.assign(document.createElement("input"), {type: "range", min: 10, max: 100, step: 5, value: settings.brightness});
    range.setAttribute("aria-label", localize("Helligkeit"));
    range.addEventListener("input", () => { settings.brightness = range.valueAsNumber; deck?.setBrightness(settings.brightness).catch(() => {}); });
    range.addEventListener("change", saveSettings);
    brightness.append(el("span", "Helligkeit"), range);
    tools.append(arm, brightness);
    if (openHelp) tools.append(button("Hilfe: Schritt für Schritt", () => openHelp("streamdeck-connect"), "book"));
    head.append(tools);
    wrapNode.append(head);
    if (!settings.armed) wrapNode.append(el("p", "Szenen, Master und Licht aus reagieren erst nach der Freigabe. Die Notfalltaste funktioniert immer – sie muss 2 Sekunden gehalten werden.", "sd-note"));

    const pagesBar = el("div", "", "sd-pages");
    current.pages.forEach((item, index) => {
      const chip = button(item.name, () => { page = index; selected = null; faces.clear(); render(); });
      chip.setAttribute("aria-pressed", String(index === page));
      pagesBar.append(chip);
    });
    pagesBar.append(button("Seite hinzufügen", () => {
      const next = layout();
      next.pages.push({name: `${localize("Seite")} ${next.pages.length + 1}`, keys: {}});
      saveLayout(next);
      page = next.pages.length - 1;
      render();
    }, "plus"), button("Umbenennen", () => {
      const next = layout();
      const name = window.prompt(localize("Name der Stream-Deck-Seite"), next.pages[page].name);
      if (!name?.trim()) return;
      next.pages[page].name = name.trim().slice(0, 30);
      saveLayout(next);
      render();
    }, "edit"));
    if (current.pages.length > 1) pagesBar.append(button("Seite löschen", async () => {
      if (!await ask(localize(`Stream-Deck-Seite „${current.pages[page].name}“ löschen?`))) return;
      const next = layout();
      next.pages.splice(page, 1);
      saveLayout(next);
      page = 0;
      render();
    }, "trash"));
    pagesBar.append(el("span", "", "sd-spacer"), button("Vorschlag laden", async () => {
      if (current.pages.some(item => Object.keys(item.keys).length) && !await ask(localize("Die aktuelle Belegung durch einen Vorschlag ersetzen?"))) return;
      const data = catalog();
      saveLayout(defaultLayout({columns: shape.columns, rows: shape.rows, cues: data.lightkeyCues.map(([id]) => id)}));
      page = 0;
      selected = null;
      faces.clear();
      render();
    }, "spark"));
    if (!deck) {
      const preview = document.createElement("select");
      preview.setAttribute("aria-label", localize("Vorschau für Modell"));
      for (const [key, name] of previewModels) preview.add(new Option(localize(name), key));
      preview.value = settings.preview;
      preview.addEventListener("change", () => { settings.preview = preview.value; saveSettings(); render(); });
      pagesBar.append(preview);
    }
    wrapNode.append(pagesBar);

    const body = el("div", "", "sd-body");
    const grid = el("div", "", "sd-grid");
    grid.style.gridTemplateColumns = `repeat(${shape.columns}, minmax(0, 1fr))`;
    const keys = current.pages[page].keys;
    for (const control of [...shape.buttons].sort((a, b) => a.row - b.row || a.column - b.column)) {
      const cell = button("", () => { selected = control.index; render(); }, null, "sd-key");
      cell.style.gridRow = String(control.row + 1);
      cell.style.gridColumn = String(control.column + 1);
      const image = Object.assign(document.createElement("img"), {alt: "", width: 144, height: 144});
      image.dataset.key = String(control.index);
      cell.append(image);
      const action = keys[control.index];
      cell.setAttribute("aria-label", `${localize("Taste")} ${control.index + 1}: ${action ? localize(keyActions[action.type].label) : localize("Leer")}`);
      if (selected === control.index) cell.dataset.selected = "true";
      grid.append(cell);
    }
    body.append(grid);
    body.append(selected === null ? el("p", "Taste anklicken, um sie zu belegen.", "sd-hint") : keyEditor(selected, keys[selected]));
    wrapNode.append(body);

    if (shape.encoders) {
      const dials = el("div", "", "sd-dials");
      dials.dataset.dials = "true";
      current.dials.forEach((action, index) => {
        const cell = el("label", "", "sd-dial");
        const select = document.createElement("select");
        for (const [key, info] of Object.entries(dialActions)) select.add(new Option(localize(info.label), key));
        select.value = action?.type ?? "none";
        select.setAttribute("aria-label", `${localize("Regler")} ${index + 1}`);
        select.addEventListener("change", () => {
          const next = layout();
          next.dials[index] = select.value === "none" ? null : {type: select.value};
          saveLayout(next);
          stripSignature = "";
        });
        cell.append(el("span", `${localize("Regler")} ${index + 1}`), select, el("output", "–"));
        dials.append(cell);
      });
      wrapNode.append(el("h3", "Drehregler"), dials, el("p", "Drehen ändert den Wert, Drücken auf dem Tempo-Regler tippt den Beat.", "sd-hint"));
    }
    wrapNode.append(el("p", "PGB Light steuert das Stream Deck direkt über USB. Die Elgato-Software darf dabei nicht laufen, sonst ist das Gerät belegt.", "sd-hint"));
    host.replaceChildren(wrapNode);
    tick();
  }

  function keyEditor(index, action) {
    const box = el("section", "", "sd-editor");
    box.append(el("h3", `${localize("Taste")} ${index + 1}`));
    const type = document.createElement("select");
    type.setAttribute("aria-label", localize("Aktion"));
    const groups = new Map();
    for (const [key, info] of Object.entries(keyActions)) {
      // Assigned in the time of the former scene page: stays usable, is no longer offered.
      if (info.former && action?.type !== key) continue;
      const group = info.group || "";
      if (!groups.has(group)) {
        const node = group ? Object.assign(document.createElement("optgroup"), {label: localize(group)}) : type;
        groups.set(group, node);
        if (group) type.append(node);
      }
      groups.get(group).append(new Option(localize(info.label), key));
    }
    type.value = action?.type ?? "none";
    const field = (label, control) => { const wrap = el("label", "", "sd-field"); wrap.append(el("span", label), control); return wrap; };
    box.append(field("Aktion", type));
    const info = keyActions[type.value];
    const data = catalog();
    let target = null;
    if (info.target) {
      target = document.createElement("select");
      const options = {lightkeyCue: data.lightkeyCues, lightkeyPreset: data.lightkeyPresets, lightkeyPage: data.lightkeyPages}[info.target] ?? [];
      if (info.former) target.add(new Option(feedback(action)?.label ?? localize("Szene"), action.target));
      else if (!options.length) target.add(new Option(localize("Nichts vorhanden"), ""));
      for (const [id, name] of options) target.add(new Option(name, id));
      target.value = action?.target ?? options[0]?.[0] ?? "";
      box.append(field("Ziel", target));
    }
    const label = Object.assign(document.createElement("input"), {type: "text", maxLength: 24, value: action?.label ?? "", placeholder: localize("automatisch")});
    const color = Object.assign(document.createElement("input"), {type: "color", value: action?.color ?? "#5a6670"});
    const useColor = Object.assign(document.createElement("input"), {type: "checkbox", checked: Boolean(action?.color)});
    const colorRow = el("label", "", "sd-check");
    colorRow.append(useColor, color, el("span", "Eigene Farbe"));
    if (type.value !== "none") box.append(field("Beschriftung", label), colorRow);
    const save = () => {
      const next = layout();
      const clean = normalizeKeyAction({type: type.value, target: target?.value, label: label.value, color: useColor.checked ? color.value : null});
      if (clean) next.pages[page].keys[index] = clean; else delete next.pages[page].keys[index];
      saveLayout(next);
      faces.delete(index);
    };
    type.addEventListener("change", () => { save(); render(); });
    for (const control of [target, label, color, useColor]) control?.addEventListener("change", save);
    color.addEventListener("input", () => { useColor.checked = true; });
    const actions = el("div", "", "sd-actions");
    actions.append(button("Taste leeren", () => {
      const next = layout();
      delete next.pages[page].keys[index];
      saveLayout(next);
      selected = null;
      render();
    }, "trash"), button("Fertig", () => { selected = null; render(); }, "check"));
    box.append(actions);
    if (type.value === "emergency") box.append(el("p", "Hält das aktuelle DMX-Signal und sperrt die Live-Bedienung. Ist ein geprüfter Notfallplan hinterlegt, wird dieser aktiviert. Beenden nur in PGB Light mit Bestätigung.", "sd-hint"));
    return box;
  }

  timer = setInterval(tick, 100);
  navigator.hid?.addEventListener("connect", () => { if (!deck) connect(false); });
  navigator.hid?.addEventListener("disconnect", event => {
    if (!deck || event.device?.vendorId !== 0x0fd9) return;
    status("Stream Deck getrennt.", "warning");
    detach().then(render);
  });
  addEventListener("beforeunload", () => { deck?.resetToLogo().catch(() => {}); });
  render();
  connect(false);

  return {
    refresh: render,
    get connected() { return Boolean(deck); },
    get armed() { return settings.armed; },
    destroy() { clearInterval(timer); detach(); }
  };
}
