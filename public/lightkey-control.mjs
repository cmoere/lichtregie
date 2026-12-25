import {localize} from "./i18n.mjs";

/* External control like Lightkey: imported MIDI and keyboard bindings, learning new ones,
   and OSC with Lightkey's address set (/live/…, /palette/…, /output/…, /beat/…). */

const flags = {shift: 1 << 17, ctrl: 1 << 18, alt: 1 << 19, meta: 1 << 20};
const oscName = value => String(value ?? "").replace(/ /g, "_");

/** Lightkey OSC address pattern → RegExp (?, *, [..], [!..], {a,b}; // matches descendants). */
export function oscPattern(pattern) {
  let source = "";
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index];
    if (char === "*") source += "[^/]*";
    else if (char === "?") source += "[^/]";
    else if (char === "[") {
      const end = pattern.indexOf("]", index);
      if (end < 0) { source += "\\["; continue; }
      const body = pattern.slice(index + 1, end).replace(/\\/g, "\\\\");
      source += body.startsWith("!") ? `[^${body.slice(1)}]` : `[${body}]`;
      index = end;
    } else if (char === "{") {
      const end = pattern.indexOf("}", index);
      if (end < 0) { source += "\\{"; continue; }
      source += `(?:${pattern.slice(index + 1, end).split(",").map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`;
      index = end;
    } else if (char === "/" && pattern[index + 1] === "/") { source += "/(?:.*/)?"; index++; }
    else source += char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`);
}

export function describeTrigger(binding) {
  const trigger = binding.trigger ?? {};
  if (binding.source === "key") {
    const mods = Object.entries(flags).filter(([, bit]) => (trigger.modifiers ?? 0) & bit).map(([name]) => ({shift: "⇧", ctrl: "⌃", alt: "⌥", meta: "⌘"})[name]);
    return `${localize("Taste")} ${mods.join("")}${(trigger.key || "?").toUpperCase()}`;
  }
  if (binding.source === "midi") {
    const kind = trigger.command >> 4 === 0xb ? "CC" : trigger.command >> 4 === 0xc ? "Programm" : "Note";
    return `MIDI ${localize(kind)} ${trigger.note} · ${localize("Kanal")} ${trigger.channel + 1}${trigger.port ? ` · ${trigger.port}` : ""}`;
  }
  return localize("DMX-Eingang (gespeichert)");
}

export function createLightkeyControl({engine, getProgram, selectPage, request, save = () => {}, isLocked = () => false}) {
  let midi = null;
  let midiState = "aus";
  let learning = null;
  let osc = {port: null, network: false};
  let oscTimer = null;
  let panelNode = null;
  const log = [];

  function remember(text) {
    log.unshift(`${new Date().toLocaleTimeString()} · ${text}`);
    log.length = Math.min(log.length, 30);
    const list = panelNode?.querySelector(".lk-log");
    if (list) list.replaceChildren(...log.map(line => Object.assign(document.createElement("li"), {textContent: line})));
  }

  function setActive(kind, id, pressed, behavior, source) {
    const isOn = kind === "cue" ? engine.cueActive(id) : kind === "preset" ? engine.presetActive(id) : engine.sequenceActive(id);
    const set = on => kind === "cue" ? engine.setCue(id, on, {source}) : kind === "preset" ? engine.setPreset(id, on) : engine.setSequence(id, on);
    if (behavior === "flash") return set(pressed);
    if (!pressed) return;
    if (behavior === "activate") set(true);
    else if (behavior === "deactivate") set(false);
    else set(!isOn);
  }

  function buttonFor(cueId) {
    for (const page of getProgram().pages) for (const item of page.items) if (item.cue === cueId) return item.id;
    return null;
  }

  /** Runs a Lightkey action; `pressed` for buttons, `value` (0–1) for faders. */
  function perform(action, {pressed = true, value = null} = {}) {
    const type = String(action.type || "");
    if (isLocked()) { if (pressed) remember(localize("Gesperrt") + `: ${type}`); return; }
    if (action.cue && /Cue/i.test(type) && !/Intensity|Modifier/i.test(type)) return setActive("cue", action.cue, pressed, action.behavior, buttonFor(action.cue));
    if (action.cue && /Intensity/i.test(type) && value != null) { const source = buttonFor(action.cue); if (source) engine.setFader(source, value); return; }
    if (action.preset) return setActive("preset", action.preset, pressed, action.behavior);
    if (action.sequence) return setActive("sequence", action.sequence, pressed, action.behavior);
    if (!pressed && value == null) return;
    if (/NextCue/i.test(type) && action.frame) return engine.frameStep(action.frame, 1);
    if (/PreviousCue/i.test(type) && action.frame) return engine.frameStep(action.frame, -1);
    if (/NextCue/i.test(type) && action.cuelist) return engine.cuelistGo(action.cuelist, 1);
    if (/PreviousCue/i.test(type) && action.cuelist) return engine.cuelistGo(action.cuelist, -1);
    if (/Master/i.test(type)) return engine.setMaster(value ?? 1);
    if (/Tap/i.test(type)) return engine.tap();
    if (/HalveBeat|Halve/i.test(type)) return engine.halveBeat();
    if (/DoubleBeat|Double/i.test(type)) return engine.doubleBeat();
    if (/Blind/i.test(type)) return engine.setBlind(engine.blind ? "exit" : "enter");
    if (/Freeze/i.test(type)) return engine.setFreeze(!engine.frozen);
    if (/DeactivateAll/i.test(type)) return engine.deactivateAll();
    if (/Page/i.test(type) && action.page) return selectPage(action.page);
    remember(localize("Nicht unterstützte Aktion") + `: ${type}`);
  }

  // Keyboard
  function onKey(event, pressed) {
    // A control of the Design view that is being set by keys keeps its digits.
    if (event.target.closest?.("input,textarea,select,[contenteditable=true],.dk-prop")) return;
    const modifiers = (event.shiftKey ? flags.shift : 0) | (event.ctrlKey ? flags.ctrl : 0) | (event.altKey ? flags.alt : 0) | (event.metaKey ? flags.meta : 0);
    if (learning?.source === "key" && pressed) {
      event.preventDefault();
      finishLearning({source: "key", trigger: {key: event.key.toLowerCase(), code: -1, modifiers}});
      return;
    }
    if (event.repeat) return;
    for (const binding of getProgram().bindings) {
      if (binding.source !== "key") continue;
      const key = String(binding.trigger.key || "").toLowerCase();
      const mask = flags.ctrl | flags.alt | flags.meta;
      if (key && key === event.key.toLowerCase() && ((binding.trigger.modifiers ?? 0) & mask) === (modifiers & mask)) {
        event.preventDefault();
        perform(binding.action, {pressed});
        if (pressed) remember(`${describeTrigger(binding)} → ${label(binding.action)}`);
      }
    }
  }
  const keyDown = event => { if (document.querySelector(".lk-desk")?.offsetParent) onKey(event, true); };
  const keyUp = event => { if (document.querySelector(".lk-desk")?.offsetParent) onKey(event, false); };
  document.addEventListener("keydown", keyDown);
  document.addEventListener("keyup", keyUp);

  // MIDI
  function onMidi(event, port) {
    const [status, data1 = 0, data2 = 0] = event.data;
    const kind = status >> 4;
    const channel = status & 0xf;
    if (![0x8, 0x9, 0xb, 0xc].includes(kind)) return;
    const pressed = kind === 0x9 ? data2 > 0 : kind === 0xb ? data2 >= 64 : kind === 0xc;
    if (learning?.source === "midi" && pressed) {
      finishLearning({source: "midi", trigger: {port: null, channel, note: data1, command: (kind === 0x8 ? 0x9 : kind) << 4 | 0xf, onOff: false, shift: false, kind: 0}});
      return;
    }
    for (const binding of getProgram().bindings) {
      if (binding.source !== "midi") continue;
      const trigger = binding.trigger;
      const expected = trigger.command >> 4 || 0x9;
      const sameKind = expected === kind || (expected === 0x9 && kind === 0x8);
      if (!sameKind || trigger.channel !== channel || trigger.note !== data1) continue;
      if (trigger.port && trigger.port !== port) continue;
      if (kind === 0xb && /Intensity|Master/i.test(binding.action.type)) perform(binding.action, {value: data2 / 127});
      else if (trigger.onOff) { if (pressed || kind === 0x8 || data2 === 0) perform({...binding.action, behavior: binding.action.behavior === "flash" ? "toggle" : binding.action.behavior}, {pressed: true}); }
      else perform(binding.action, {pressed});
      if (pressed) remember(`${describeTrigger(binding)} → ${label(binding.action)}`);
    }
  }
  async function connectMidi() {
    if (!navigator.requestMIDIAccess) { midiState = "In diesem Fenster nicht verfügbar"; renderPanel(); return; }
    try {
      midi = await navigator.requestMIDIAccess({sysex: false});
      const attach = () => {
        for (const input of midi.inputs.values()) input.onmidimessage = event => onMidi(event, input.name);
        midiState = `${midi.inputs.size} ${localize(midi.inputs.size === 1 ? "Eingang" : "Eingänge")}`;
        renderPanel();
      };
      midi.onstatechange = attach;
      attach();
    } catch {
      midiState = "Zugriff verweigert";
      renderPanel();
    }
  }

  // OSC
  async function pollOsc() {
    try {
      const result = await request("/lightkey/osc", {action: "poll"});
      for (const message of result.messages ?? []) handleOsc(message.address, message.args ?? []);
    } catch { /* The next poll retries. */ }
  }
  function handleOsc(address, args) {
    const program = getProgram();
    const value = typeof args[0] === "number" ? args[0] : null;
    const fade = value;
    const match = (pattern, name) => oscPattern(pattern).test(oscName(name));
    const parts = address.split("/").filter(Boolean);
    remember(`OSC ${address}${args.length ? " " + args.join(" ") : ""}`);
    const sections = {live: parts[0] === "live", palette: parts[0] === "palette", output: parts[0] === "output", beat: parts[0] === "beat"};
    if (sections.output) {
      const command = parts[1];
      if (command === "master") engine.setMaster(value ?? 1);
      else if (["enterBlind", "exitBlind", "cancelBlind", "toggleBlind"].includes(command)) engine.setBlind(command === "enterBlind" ? "enter" : command === "exitBlind" ? "exit" : command === "cancelBlind" ? "cancel" : engine.blind ? "exit" : "enter");
      else if (["freeze", "unfreeze", "toggleFreeze"].includes(command)) engine.setFreeze(command === "freeze" ? true : command === "unfreeze" ? false : !engine.frozen);
      return;
    }
    if (sections.beat) {
      const command = parts[1];
      if (command === "tap") engine.tap();
      else if (command === "halve") engine.halveBeat();
      else if (command === "double") engine.doubleBeat();
      else if (command === "tempo" && value) engine.setBpm(value);
      else if (command === "sync" || command === "syncDownbeat") engine.syncBeat();
      return;
    }
    if (sections.palette) {
      const command = parts.at(-1);
      const path = parts.slice(1, -1);
      const walk = (nodes, trail) => nodes.forEach(node => {
        const name = node.kind === "group" ? node.name : node.kind === "preset" ? program.presets[node.id]?.name : program.sequences[node.id]?.name;
        const next = [...trail, name];
        if (node.kind === "group") return walk(node.children, next);
        if (next.length !== path.length || !path.every((segment, index) => match(segment, next[index]))) return;
        const kind = node.kind;
        const on = command === "activate" || command === "start" ? true : command === "deactivate" || command === "stop" ? false
          : !(kind === "preset" ? engine.presetActive(node.id) : engine.sequenceActive(node.id));
        if (kind === "preset") engine.setPreset(node.id, on); else engine.setSequence(node.id, on);
      });
      walk(program.palette, []);
      return;
    }
    if (!sections.live) return;
    const shortcut = parts[1];
    const lists = program.pages.flatMap(page => page.items.filter(item => item.kind === "cuelist"));
    const cuelistCommand = (list, command) => {
      if (["start", "nextCue", "resume"].includes(command)) engine.cuelistGo(list.id, 1);
      else if (command === "previousCue") engine.cuelistGo(list.id, -1);
      else if (["stop"].includes(command)) engine.cuelistStop(list.id);
      else if (command === "toggle") engine.cuelistState(list.id).running ? engine.cuelistStop(list.id) : engine.cuelistGo(list.id, 1);
    };
    if (["start", "stop", "toggle", "pause", "resume", "togglePaused", "nextCue", "previousCue"].includes(shortcut) && lists[0]) return cuelistCommand(lists[0], shortcut);
    for (const page of program.pages) {
      if (!match(parts[1] ?? "", page.name)) continue;
      if (parts[2] === "select") { selectPage(page.id); continue; }
      if (parts[2] === "cuelist") { const list = page.items.find(item => item.kind === "cuelist"); if (list) cuelistCommand(list, parts[3]); continue; }
      const frame = parts[2] === "frame" ? page.items.find(item => item.kind === "frame" && match(parts[3], item.name)) : null;
      const offset = frame ? 4 : 2;
      if (frame && ["previousCue", "nextCue"].includes(parts[4])) { engine.frameStep(frame.id, parts[4] === "nextCue" ? 1 : -1); continue; }
      if (parts[offset] !== "cue") continue;
      for (const item of page.items) {
        if (!item.cue || (frame && !frame.members.includes(item.id))) continue;
        const cue = program.cues[item.cue];
        if (!cue || !match(parts[offset + 1], cue.name)) continue;
        const command = parts[offset + 2];
        const options = {source: item.id, ...(fade != null && command !== "intensity" ? {fade} : {})};
        if (command === "activate") engine.setCue(item.cue, true, options);
        else if (command === "deactivate") engine.setCue(item.cue, false, options);
        else if (command === "toggle") engine.setCue(item.cue, !engine.cueActive(item.cue), options);
        else if (command === "intensity" && value != null) engine.setFader(item.id, value);
      }
    }
  }
  async function startOsc(port, network) {
    osc = await request("/lightkey/osc", {action: "start", port, network});
    clearInterval(oscTimer);
    oscTimer = setInterval(pollOsc, 80);
    renderPanel();
  }
  async function stopOsc() {
    clearInterval(oscTimer);
    oscTimer = null;
    osc = await request("/lightkey/osc", {action: "stop"}).catch(() => ({port: null}));
    renderPanel();
  }

  function label(action) {
    const program = getProgram();
    const name = action.cue ? program.cues[action.cue]?.name : action.preset ? program.presets[action.preset]?.name : action.sequence ? program.sequences[action.sequence]?.name : null;
    const behavior = {toggle: "Umschalten", flash: "Flash", activate: "Aktivieren", deactivate: "Deaktivieren"}[action.behavior] ?? "";
    return `${name ? `„${name}“` : action.type} · ${localize(behavior)}`;
  }

  function finishLearning(binding) {
    const target = learning;
    learning = null;
    const program = getProgram();
    program.bindings.push({...binding, action: {type: target.kind === "cue" ? "ToggleCue" : target.kind === "preset" ? "TogglePreset" : "ToggleSequence",
      behavior: target.behavior, [target.kind]: target.id}});
    save();
    renderPanel();
  }

  function renderPanel() {
    if (!panelNode) return;
    const program = getProgram();
    const node = panelNode;
    node.replaceChildren();
    const make = (tag, text, className) => { const element = document.createElement(tag); if (text) element.textContent = localize(text); if (className) element.className = className; return element; };
    const action = (text, run) => { const element = make("button", text); element.type = "button"; element.addEventListener("click", run); return element; };
    const midiRow = make("section", "", "lk-control-row");
    midiRow.append(make("h3", "MIDI"), make("p", midiState), action(midi ? "MIDI-Geräte neu suchen" : "MIDI verbinden", connectMidi));
    const oscRow = make("section", "", "lk-control-row");
    const port = Object.assign(document.createElement("input"), {type: "number", min: 1024, max: 65535, value: osc.port ?? 21600});
    port.setAttribute("aria-label", localize("UDP-Port"));
    const network = Object.assign(document.createElement("input"), {type: "checkbox", checked: osc.network});
    const networkLabel = make("label", "Aus dem Netzwerk annehmen (z. B. iPad, QLab)", "lk-check");
    networkLabel.prepend(network);
    oscRow.append(make("h3", "OSC"), make("p", osc.port ? `${localize("Empfängt auf")} ${osc.network ? localize("allen Netzwerkschnittstellen") : "127.0.0.1"}:${osc.port}` : localize("OSC-Eingang aus")),
      port, networkLabel, osc.port ? action("OSC beenden", stopOsc) : action("OSC starten", () => startOsc(port.valueAsNumber, network.checked).catch(error => { midiState = error.message; renderPanel(); })),
      make("p", "Adressen wie Lightkey: /live/Seite/cue/Name/toggle, /live/nextCue, /palette/Gruppe/Preset/activate, /output/master 0.5, /beat/tap", "lk-hint"));
    const learnRow = make("section", "", "lk-control-row");
    const target = document.createElement("select");
    for (const [cueId, cue] of Object.entries(program.cues)) target.add(new Option(`${localize("Cue")}: ${cue.name}`, `cue:${cueId}`));
    for (const [presetId, preset] of Object.entries(program.presets)) if (!preset.step) target.add(new Option(`${localize("Preset")}: ${preset.name}`, `preset:${presetId}`));
    for (const [sequenceId, sequence] of Object.entries(program.sequences)) target.add(new Option(`${localize("Sequenz")}: ${sequence.name}`, `sequence:${sequenceId}`));
    const behavior = document.createElement("select");
    for (const [value, text] of [["toggle", "Umschalten"], ["flash", "Flash"], ["activate", "Aktivieren"], ["deactivate", "Deaktivieren"]]) behavior.add(new Option(localize(text), value));
    const learn = source => () => {
      const [kind, id] = target.value.split(":");
      if (!id) return;
      learning = {source, kind, id, behavior: behavior.value};
      renderPanel();
    };
    learnRow.append(make("h3", "Neue Zuordnung"), target, behavior, action("Taste lernen", learn("key")), action("MIDI lernen", learn("midi")));
    if (learning) learnRow.append(make("p", learning.source === "key" ? "Drücke jetzt die gewünschte Taste …" : "Drücke jetzt eine Taste am MIDI-Gerät …", "lk-hint"));
    const table = make("table", "", "lk-bindings");
    const headRow = make("tr");
    for (const text of ["Auslöser", "Aktion", ""]) headRow.append(make("th", text));
    table.append(headRow);
    program.bindings.forEach((binding, index) => {
      const row = make("tr");
      row.append(make("td", describeTrigger(binding)), make("td", label(binding.action)));
      const remove = make("td");
      remove.append(action("Entfernen", () => { program.bindings.splice(index, 1); save(); renderPanel(); }));
      row.append(remove);
      table.append(row);
    });
    const logList = make("ul", "", "lk-log");
    logList.replaceChildren(...log.map(line => Object.assign(document.createElement("li"), {textContent: line})));
    node.append(midiRow, oscRow, learnRow, make("h3", "Zuordnungen"), table, make("h3", "Protokoll"), logList);
  }

  return {
    panel() {
      panelNode = document.createElement("div");
      panelNode.className = "lk-control";
      renderPanel();
      return panelNode;
    },
    reload() { renderPanel(); },
    /** Key and MIDI assignments for the shortcut overview. */
    bindingRows: () => getProgram().bindings.filter(binding => ["key", "midi"].includes(binding.source))
      .map(binding => ({source: binding.source, trigger: describeTrigger(binding), action: label(binding.action)})),
    perform,
    handleOsc,
    destroy() {
      document.removeEventListener("keydown", keyDown);
      document.removeEventListener("keyup", keyUp);
      clearInterval(oscTimer);
    }
  };
}
