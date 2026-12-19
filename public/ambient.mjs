// "Folienfarben": the ambient light follows the slide colours of GottesdienstRegie (Windows) in the
// local network. Current and next element with their colours, own colours per element (also two
// colours, mixed or alternating), a quick manual colour, and soft fades on the chosen fixtures.
import {elementColors, elementKey, fixtureColors, frameColors, hexToRgb, lightColor, mixColors, normalizeAmbient, rgbToHex, validColor} from "./ambient-colors.mjs";
import {profileMode} from "./patch-model.mjs";
import {cellMaps, mapFromMode} from "./lightkey-fixtures.mjs";
import {supports} from "./show-model.mjs";
import {attachIcon} from "./icons.mjs";

const pollEvery = 1000;

export function regieStartTiming(state, now = Date.now()) {
  const timing = state?.serviceTiming;
  if (!state?.onAir || !Number.isSafeInteger(timing?.plannedAtMs)) return null;
  const started = timing.startedAtMs;
  const delta = (started ?? state.serverNowMs ?? now) - timing.plannedAtMs;
  if (started === undefined && delta < 0) return null;
  const seconds = Math.floor(Math.abs(delta)/1000);
  if (started === undefined && seconds <= 60) return {text:"Start steht an",tone:"idle"};
  if (started !== undefined && seconds <= 60) return {text:"Pünktlich gestartet",tone:"ok"};
  const difference = `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}`;
  if (started === undefined) return {text:`Start überfällig · ${difference}`,tone:"error"};
  return delta > 0 ? {text:`Verspätet gestartet · ${difference}`,tone:"error"} : {text:`Früher gestartet · ${difference}`,tone:"idle"};
}

/** DMX values that show `hex` at `level` (0–100) on a profile fixture (dimmer, RGB/RGBW, shutter, pixels). */
export function ambientValues(fixture, hex, level) {
  const mode = profileMode(fixture);
  if (!mode) return null;
  const byId = new Map(mode.channels.map(channel => [channel.id, channel]));
  const fineNumbers = new Set(mode.channels.map(channel => channel.fine).filter(number => number != null));
  const max = id => byId.get(id)?.fine != null ? 65535 : 255;
  const values = {};
  const [r0, g0, b0] = hexToRgb(hex).map(value => value / 255);
  const fill = (map, intensity) => {
    const color = map.color ?? {};
    let [r, g, b] = [r0, g0, b0];
    let white = 0;
    if (color.white) { white = Math.min(r, g, b); r -= white; g -= white; b -= white; }
    const scale = intensity == null ? level / 100 : 1;
    const parts = {red: r, green: g, blue: b, white, "warm-white": 0, "cold-white": 0, amber: 0, uv: 0, lime: 0, cyan: 0, indigo: 0};
    // Fixtures with only warm/cold white (tunable white strips): warm for warm colours, cold for blue tones.
    if (!color.red && (color["warm-white"] || color["cold-white"])) {
      const warmth = Math.max(0, Math.min(1, (r0 - b0 + 1) / 2));
      parts["warm-white"] = warmth;
      parts["cold-white"] = 1 - warmth;
    }
    for (const [key, id] of Object.entries(color)) if (id && !fineNumbers.has(byId.get(id)?.number)) values[id] = Math.round(Math.max(0, Math.min(1, (parts[key] ?? 0) * scale)) * max(id));
    if (intensity) values[intensity] = Math.round(level / 100 * max(intensity));
  };
  const map = mapFromMode(mode);
  fill(map, map.intensity);
  for (const cell of cellMaps(fixture, mode)) fill(cell, cell.intensity ?? map.intensity);
  if (map.shutter?.modes?.["1"]) {
    const [low, high] = map.shutter.modes["1"];
    values[map.shutter.channel] = Math.round((low + high) / 2);
  }
  return values;
}

async function decodeColors(dataUrl) {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const width = 96;
  const height = Math.max(8, Math.round(width * image.naturalHeight / Math.max(1, image.naturalWidth)));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", {willReadFrequently: true});
  context.drawImage(image, 0, 0, width, height);
  return frameColors(context.getImageData(0, 0, width, height).data, width);
}

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(label, onClick, className = "") {
  const node = element("button", label, className);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}
function swatches(colors, mix) {
  const wrap = element("span", "", "pgb-ambient-swatches");
  if (!colors.length) { wrap.append(element("span", "–", "pgb-ambient-none")); return wrap; }
  for (const color of colors) {
    const dot = element("span", "", "pgb-ambient-swatch");
    dot.style.setProperty("background", color);
    dot.title = color;
    wrap.append(dot);
  }
  if (colors.length === 2) {
    wrap.append(element("span", mix === "split" ? "abwechselnd" : "gemischt →", "pgb-ambient-mixlabel"));
    if (mix !== "split") {
      const dot = element("span", "", "pgb-ambient-swatch is-mixed");
      dot.style.setProperty("background", mixColors(colors[0], colors[1]));
      wrap.append(dot);
    }
  }
  return wrap;
}
const sourceLabel = {manual: "eigene Farbe", slide: "aus der Folie", memory: "vom letzten Mal", off: "kein Ambiente", unknown: "noch unbekannt", now: "Sofort-Farbe"};

// Stored on this computer (not in the project): the colours of songs etc. apply to every project,
// and also to write-protected projects. Fixture ids are unique, so one list serves all projects.
const storageKey = "pgb-light-ambient";
let stored = null;
function loadSettings() {
  if (stored) return stored;
  try { stored = normalizeAmbient(JSON.parse(globalThis.localStorage?.getItem(storageKey) ?? "{}")); }
  catch { stored = normalizeAmbient({}); }
  return stored;
}
function saveSettings() {
  try { globalThis.localStorage?.setItem(storageKey, JSON.stringify(stored)); } catch { /* full or blocked: stays in memory */ }
}

export function createAmbient({host, request, getState, status = () => {}, record = () => {}, onTiming = null}) {
  const settings = loadSettings;
  const persist = saveSettings;
  const live = {link: null, state: null, error: "", currentSlide: "", currentAuto: null, nextAuto: null, nextKey: "", revision: null,
    nowColors: null, lastTarget: null, lastAt: 0};
  const faders = new Map(); // fixture id → {from, to, start, duration}
  let timer = null;
  let stopped = false;
  let busy = false;
  let editing = null; // element key being edited
  let rendered = "";
  let timing;
  let timingBadge;

  function updateTiming(state) {
    timing = regieStartTiming(state);
    renderTiming();
    onTiming?.(timing);
  }
  function renderTiming() {
    if (!timingBadge) return;
    timingBadge.hidden = !timing;
    timingBadge.textContent = timing?.text ?? "";
    timingBadge.dataset.state = timing?.tone ?? "";
  }

  async function refreshLink() {
    try { live.link = await request("/regie-link", {action: "status"}); }
    catch (error) { live.link = null; live.error = error.message; }
  }

  function currentTitle() {
    return live.state?.currentItem?.title || live.state?.current?.title || "";
  }
  function nextInfo() {
    const state = live.state;
    if (!state) return {title: "", index: -1};
    const current = elementKey(currentTitle());
    const index = state.upcoming.findIndex(packet => packet.itemTitle && elementKey(packet.itemTitle) !== current);
    if (state.nextItem) return {title: state.nextItem.title, index: index >= 0 && elementKey(state.upcoming[index].itemTitle) === elementKey(state.nextItem.title) ? index : -1};
    return {title: index >= 0 ? state.upcoming[index].itemTitle : "", index};
  }

  async function poll() {
    if (busy || !live.link?.connected) return;
    busy = true;
    let confirmed = false;
    try {
      const state = await request("/regie-link", {action: "state"});
      live.state = state;
      live.error = "";
      confirmed = true;
      updateTiming(state);
      if (!settings().enabled && host.closest("[hidden]")) return;
      const slide = state.current?.id ?? "";
      if (state.onAir && slide && slide !== live.currentSlide) {
        live.currentSlide = slide;
        const frame = await request("/regie-link", {action: "frame", index: -1});
        live.currentAuto = frame.frame ? await decodeColors(frame.frame) : live.currentAuto;
        const key = elementKey(currentTitle());
        if (key && live.currentAuto?.length && state.lightingColorsAllowed) {
          const ambient = settings();
          if (JSON.stringify(ambient.memory[key]) !== JSON.stringify(live.currentAuto)) {
            ambient.memory[key] = live.currentAuto;
            persist();
          }
        }
      }
      if (!state.onAir) { live.currentSlide = ""; live.currentAuto = null; }
      const next = nextInfo();
      const nextKey = `${next.title}|${next.index}|${state.revision}`;
      if (next.index >= 0 && nextKey !== live.nextKey) {
        live.nextKey = nextKey;
        const frame = await request("/regie-link", {action: "frame", index: next.index, revision: state.revision});
        live.nextAuto = frame.frame ? await decodeColors(frame.frame) : null;
      } else if (next.index < 0) { live.nextAuto = null; live.nextKey = ""; }
    } catch (error) {
      live.error = error.message;
      if (!confirmed) updateTiming(null);
    } finally {
      busy = false;
      render();
    }
  }

  function start() {
    clearInterval(timer);
    if (stopped) return;
    timer = setInterval(() => { if (settings().enabled || !host.closest("[hidden]") || onTiming) void poll(); }, pollEvery);
  }

  /** What the ambient fixtures should show now: {colors, mix} or null (leave them alone) / [] (off). */
  function target() {
    const ambient = settings();
    if (!ambient.enabled || !live.link?.connected || !live.state) return live.lastTarget;
    if (live.nowColors) return live.lastTarget = {colors: live.nowColors.colors, mix: live.nowColors.mix};
    const state = live.state;
    if (!state.onAir || !state.lightingColorsAllowed || state.currentItem?.lightingColorsAllowed === false) {
      return live.lastTarget = ambient.outside === "off" ? {colors: [], mix: "blend", off: true} : live.lastTarget;
    }
    const chosen = elementColors({title: currentTitle(), auto: live.currentAuto, overrides: ambient.overrides, memory: ambient.memory});
    if (chosen.source === "off") return live.lastTarget = {colors: [], mix: "blend", off: true};
    if (!chosen.colors.length) {
      if (ambient.neutral === "warm") return live.lastTarget = {colors: ["#ffffff"], mix: "blend"};
      if (ambient.neutral === "off") return live.lastTarget = {colors: [], mix: "blend", off: true};
      return live.lastTarget;
    }
    return live.lastTarget = {colors: chosen.colors, mix: chosen.mix};
  }

  /** Changes the lights of the ambient fixtures (soft fades). Returns null when the ambient is not active. */
  function apply(lights, fixtures, now = performance.now()) {
    const ambient = settings();
    if (!ambient.enabled || !ambient.fixtures.length) { faders.clear(); return null; }
    const goal = target();
    if (!goal) return null;
    const chosen = fixtures.map((fixture, index) => ({fixture, index})).filter(({fixture}) => ambient.fixtures.includes(fixture.id));
    if (!chosen.length) return null;
    const colors = fixtureColors(chosen.length, goal.colors, goal.mix);
    const out = lights.map(light => light);
    chosen.forEach(({fixture, index}, position) => {
      const raw = colors[position];
      const look = raw ? lightColor(raw, ambient) : {color: "#000000", factor: 0};
      const level = goal.off || !raw ? 0 : ambient.level * look.factor;
      const want = {rgb: hexToRgb(look.color), level};
      let fade = faders.get(fixture.id);
      const same = fade && fade.to.level === want.level && fade.to.rgb.every((value, channel) => value === want.rgb[channel]);
      if (!fade) fade = {from: want, to: want, start: now, duration: 0};
      else if (!same) {
        const progress = fade.duration ? Math.min(1, (now - fade.start) / fade.duration) : 1;
        const at = {rgb: fade.from.rgb.map((value, channel) => value + (fade.to.rgb[channel] - value) * progress), level: fade.from.level + (fade.to.level - fade.from.level) * progress};
        fade = {from: at, to: want, start: now, duration: ambient.fade * 1000};
      }
      faders.set(fixture.id, fade);
      const progress = fade.duration ? Math.min(1, (now - fade.start) / fade.duration) : 1;
      const eased = progress < .5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
      const rgb = fade.from.rgb.map((value, channel) => value + (fade.to.rgb[channel] - value) * eased);
      const lvl = fade.from.level + (fade.to.level - fade.from.level) * eased;
      const color = rgbToHex(rgb);
      const light = lights[index] ?? {};
      if (fixture.profileRef) {
        const values = ambientValues(fixture, color, lvl);
        if (values) out[index] = {...light, effect: null, pixelEffect: undefined, values: {...(light.values ?? {}), ...values}};
      } else if (supports(fixture, "color") || supports(fixture, "level")) {
        out[index] = {...light, effect: null, level: Math.round(lvl), color, values: undefined};
      }
    });
    return out;
  }

  /* ---------- Page ---------- */

  function editor(title, onDone) {
    const ambient = settings();
    const key = elementKey(title);
    const current = ambient.overrides[key] ?? {mode: "auto", colors: [], mix: "blend"};
    const form = element("div", "", "pgb-ambient-editor");
    const mode = element("select");
    mode.append(new Option("Automatisch aus der Folie", "auto"), new Option("Eigene Farbe", "manual"), new Option("Kein Ambiente bei diesem Element", "off"));
    mode.value = current.mode;
    const first = Object.assign(element("input"), {type: "color", value: current.colors[0] ?? "#2673e8"});
    const useSecond = Object.assign(element("input"), {type: "checkbox", checked: Boolean(current.colors[1])});
    const second = Object.assign(element("input"), {type: "color", value: current.colors[1] ?? "#934ddb"});
    const mix = element("select");
    mix.append(new Option("Mischen (alle zeigen die Mischfarbe)", "blend"), new Option("Abwechselnd verteilen (Farbe 1, 2, 1, 2 …)", "split"));
    mix.value = current.mix;
    const preview = element("span");
    const label = (text, control) => { const wrap = element("label", "", "pgb-ambient-field"); wrap.append(element("span", text), control); return wrap; };
    const secondWrap = label("Zweite Farbe", second);
    const mixWrap = label("Zwei Farben", mix);
    const check = element("label", "", "pgb-ambient-check");
    check.append(useSecond, element("span", "Zweite Farbe dazu"));
    const sync = () => {
      const manual = mode.value === "manual";
      for (const node of [first.closest("label"), check, secondWrap, mixWrap]) if (node) node.hidden = !manual;
      secondWrap.hidden = !manual || !useSecond.checked;
      mixWrap.hidden = !manual || !useSecond.checked;
      preview.replaceChildren(manual ? swatches(useSecond.checked ? [first.value, second.value] : [first.value], mix.value) : element("span", mode.value === "off" ? "Kein Ambiente" : "Farbe kommt aus der Folie"));
    };
    for (const control of [mode, first, second, useSecond, mix]) control.addEventListener("input", sync);
    const save = button("Speichern", () => {
      if (mode.value === "auto" && current.mix === "blend") delete ambient.overrides[key];
      else ambient.overrides[key] = {mode: mode.value, colors: mode.value === "manual" ? (useSecond.checked ? [first.value, second.value] : [first.value]) : [], mix: mix.value, title};
      persist();
      record(`Folienfarbe für „${title}“: ${mode.value === "manual" ? "eigene Farbe" : mode.value === "off" ? "kein Ambiente" : "automatisch"}`);
      onDone();
    }, "primary");
    form.append(element("strong", `Farbe für „${title}“`), label("Farbe", mode), label("Farbe 1", first), check, secondWrap, mixWrap,
      element("p", "Gilt immer für dieses Element, auch in späteren Gottesdiensten (z. B. für ein Lied).", "lp-caption"), preview,
      Object.assign(element("div", "", "pgb-overview-actions"), {}));
    form.lastChild.append(save, button("Abbrechen", onDone));
    sync();
    return form;
  }

  function card(label, title, colors, extra = null) {
    const node = element("article", "", "pgb-ambient-card");
    node.append(element("small", label), element("h3", title || "–"));
    node.append(swatches(colors.colors, colors.mix), element("p", sourceLabel[colors.source] ?? "", "lp-caption"));
    if (title) {
      if (editing === elementKey(title)) node.append(editor(title, () => { editing = null; rendered = ""; render(true); }));
      else node.append(button("Farbe anpassen", () => { editing = elementKey(title); rendered = ""; render(true); }));
    }
    if (extra) node.append(extra);
    return node;
  }

  function render(force = false) {
    if (!host || host.closest("[hidden]")) return;
    const ambient = settings();
    const state = live.state;
    const {serverNowMs, ...displayState} = state ?? {};
    const signature = JSON.stringify([live.link, live.error, displayState, live.currentAuto, live.nextAuto, ambient, live.nowColors, editing]);
    if (signature === rendered) return;
    rendered = signature;
    const focused = document.activeElement && host.contains(document.activeElement);
    if (focused && editing && !force) return; // do not rebuild while typing in the editor (polling)

    const head = element("div", "", "pgb-ambient-head");
    const toggle = element("label", "", "pgb-ambient-toggle");
    const box = Object.assign(element("input"), {type: "checkbox", checked: ambient.enabled});
    box.addEventListener("change", () => {
      ambient.enabled = box.checked;
      persist();
      status(box.checked ? "Ambiente folgt jetzt den Folien von GottesdienstRegie." : "Ambiente folgt den Folien nicht mehr.");
      record(box.checked ? "Folienfarben eingeschaltet" : "Folienfarben ausgeschaltet");
      rendered = "";
      render(true);
    });
    toggle.append(box, element("span", "Ambiente folgt den Folien"));
    const chip = element("span", "", "pgb-ambient-chip");
    const connected = live.link?.connected;
    chip.dataset.state = !connected ? "off" : live.error ? "error" : state?.onAir ? "ok" : "idle";
    chip.textContent = !connected ? "Nicht verbunden" : live.error ? "Keine Verbindung" : state?.onAir ? "GottesdienstRegie ist ON AIR" : "GottesdienstRegie verbunden · nicht ON AIR";
    head.append(toggle, chip);

    timingBadge ??= element("p","","pgb-ambient-chip");
    renderTiming();
    const parts = [head,timingBadge];
    if (live.error) parts.push(element("p", live.error, "pgb-ambient-error"));
    if (!connected) {
      const connect = element("section", "", "pgb-ambient-connect");
      const input = Object.assign(element("input"), {value: "regie.local", placeholder: "regie.local"});
      input.setAttribute("aria-label", "Adresse von GottesdienstRegie");
      connect.append(element("h3", "Mit GottesdienstRegie verbinden"),
        element("ol", "", "pgb-ambient-steps"));
      for (const step of ["Beide Computer im selben WLAN/Netzwerk.",
        "In GottesdienstRegie: Einstellungen → Anzeige & Web-Steuerung → „+ Lichtoperator“ (einmalig).",
        "Hier „Verbinden“ drücken. Die Adresse regie.local findet GottesdienstRegie automatisch."]) connect.lastChild.append(element("li", step));
      const row = element("div", "", "pgb-overview-actions");
      row.append(input, button("Verbinden", async () => {
        try {
          live.link = await request("/regie-link", {action: "connect", address: input.value});
          live.error = "";
          record("Mit GottesdienstRegie verbunden");
          status(`Mit GottesdienstRegie verbunden. Zertifikat: ${live.link.fingerprint.slice(0, 23)} …`);
          void poll();
        } catch (error) { live.error = error.message; }
        rendered = "";
        render(true);
      }, "primary"));
      connect.append(row);
      parts.push(connect);
    } else {
      const next = nextInfo();
      const nowEl = live.nowColors ? {colors: live.nowColors.colors, mix: live.nowColors.mix, source: "now"}
        : elementColors({title: currentTitle(), auto: live.currentAuto, overrides: ambient.overrides, memory: ambient.memory});
      const nextEl = elementColors({title: next.title, auto: live.nextAuto, overrides: ambient.overrides, memory: ambient.memory});
      const cards = element("div", "", "pgb-ambient-cards");
      cards.append(card("Jetzt", state?.onAir ? currentTitle() : "", nowEl), card("Als Nächstes", state?.onAir ? next.title : "", nextEl));
      parts.push(cards);
      if (state?.onAir && state.itemsSupported === false) parts.push(element("p", "Hinweis: Mit einer neueren GottesdienstRegie zeigt PGB Light hier auch das nächste Element, selbst wenn es noch viele Folien entfernt ist.", "lp-caption"));

      // Quick colour: overrides everything until released.
      const quick = element("section", "", "pgb-ambient-quick");
      const a = Object.assign(element("input"), {type: "color", value: live.nowColors?.colors[0] ?? "#ff8c1a"});
      const b = Object.assign(element("input"), {type: "color", value: live.nowColors?.colors[1] ?? "#2673e8"});
      const two = Object.assign(element("input"), {type: "checkbox", checked: (live.nowColors?.colors.length ?? 1) > 1});
      const mix = element("select");
      mix.append(new Option("Mischen", "blend"), new Option("Abwechselnd", "split"));
      mix.value = live.nowColors?.mix ?? "blend";
      const twoLabel = element("label", "", "pgb-ambient-check");
      twoLabel.append(two, element("span", "2. Farbe"));
      const row = element("div", "", "pgb-overview-actions");
      row.append(a, twoLabel, b, mix, button("Sofort zeigen", () => {
        live.nowColors = {colors: two.checked ? [a.value, b.value] : [a.value], mix: mix.value};
        record("Sofort-Farbe gesetzt");
        rendered = "";
        render(true);
      }, "primary"));
      if (live.nowColors) row.append(button("Zurück zu den Folien", () => { live.nowColors = null; rendered = ""; render(true); }));
      quick.append(element("h3", "Sofort-Farbe"), element("p", "Überschreibt die Folienfarben, bis du „Zurück zu den Folien“ drückst.", "lp-caption"), row);
      parts.push(quick);
    }

    // Settings
    const options = element("details", "", "pgb-ambient-settings");
    options.open = !ambient.fixtures.length;
    options.append(element("summary", "Einstellungen: welche Scheinwerfer, Überblendung, Helligkeit"));
    const fixtures = element("div", "", "pgb-ambient-fixtures");
    const capable = getState().fixtures.filter(fixture => supports(fixture, "color"));
    if (!capable.length) fixtures.append(element("p", "Es gibt noch keine farbigen Scheinwerfer im Projekt.", "lp-caption"));
    for (const fixture of capable) {
      const label = element("label", "", "pgb-ambient-check");
      const box2 = Object.assign(element("input"), {type: "checkbox", checked: ambient.fixtures.includes(fixture.id)});
      box2.addEventListener("change", () => {
        ambient.fixtures = box2.checked ? [...new Set([...ambient.fixtures, fixture.id])] : ambient.fixtures.filter(id => id !== fixture.id);
        persist();
      });
      label.append(box2, element("span", fixture.name));
      fixtures.append(label);
    }
    const number = (text, key, min, max, step, unit) => {
      const wrap = element("label", "", "pgb-ambient-field");
      const input = Object.assign(element("input"), {type: "number", min, max, step, value: ambient[key]});
      input.addEventListener("change", () => { const value = Number(input.value); if (Number.isFinite(value)) { ambient[key] = Math.min(max, Math.max(min, value)); persist(); } });
      wrap.append(element("span", text), input, element("small", unit));
      return wrap;
    };
    const choice = (text, key, list) => {
      const wrap = element("label", "", "pgb-ambient-field");
      const select = element("select");
      for (const [value, name] of list) select.append(new Option(name, value));
      select.value = ambient[key];
      select.addEventListener("change", () => { ambient[key] = select.value; persist(); });
      wrap.append(element("span", text), select);
      return wrap;
    };
    const flag = (text, key) => {
      const wrap = element("label", "", "pgb-ambient-check");
      const input = Object.assign(element("input"), {type: "checkbox", checked: ambient[key]});
      input.addEventListener("change", () => { ambient[key] = input.checked; persist(); });
      wrap.append(input, element("span", text));
      return wrap;
    };
    options.append(element("h4", "Scheinwerfer für das Ambiente"), fixtures,
      number("Überblendzeit", "fade", 0, 30, 0.5, "Sekunden"), number("Höchste Helligkeit", "level", 5, 100, 5, "%"),
      flag("Weiß als warmes Weiß zeigen", "warmWhite"), flag("Blasse Farben kräftiger machen", "boost"),
      choice("Folien ohne Farbe (schwarz, weiß, Text)", "neutral", [["hold", "letzte Farbe halten"], ["warm", "warmweiß"], ["off", "Ambiente aus"]]),
      choice("Vor- und Nachprogramm", "outside", [["hold", "letzte Farbe halten"], ["off", "Ambiente aus"]]));
    parts.push(options);

    const saved = Object.entries(ambient.overrides);
    if (saved.length) {
      const list = element("details", "", "pgb-ambient-overrides");
      list.append(element("summary", `Eigene Farben für Elemente (${saved.length})`));
      for (const [key, entry] of saved) {
        const row = element("div", "", "pgb-ambient-row");
        row.append(element("span", entry.title || key), swatches(entry.mode === "manual" ? entry.colors : [], entry.mix),
          element("small", entry.mode === "off" ? "kein Ambiente" : entry.mode === "manual" ? "" : "automatisch"),
          button("Entfernen", () => { delete ambient.overrides[key]; persist(); rendered = ""; render(true); }));
        list.append(row);
      }
      parts.push(list);
    }
    if (connected) {
      const footer = element("p", "", "lp-caption pgb-ambient-footer");
      footer.append(`Verbunden mit ${live.link.origin} · Zertifikat ${live.link.fingerprint.slice(0, 23)} … (muss mit GottesdienstRegie übereinstimmen) `);
      footer.append(button("Trennen", async () => {
        live.link = await request("/regie-link", {action: "disconnect"});
        live.state = null;
        updateTiming(null);
        record("Verbindung zu GottesdienstRegie getrennt");
        rendered = "";
        render(true);
      }));
      parts.push(footer);
    }
    host.replaceChildren(...parts);
  }

  void refreshLink().then(() => { start(); render(); void poll(); });
  return {
    apply,
    render: () => { rendered = ""; render(true); },
    get active() { return settings().enabled; },
    toggle(on = !settings().enabled) { settings().enabled = on; persist(); rendered = ""; render(true); },
    stop() { stopped = true; clearInterval(timer); }
  };
}
