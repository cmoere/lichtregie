import {frameControls,controlRange} from "./lightkey-engine.mjs";
import {localize} from "./i18n.mjs";
import {createDmxInputs, createJoystick, dmxName} from "./desk-inputs.mjs";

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

/** Name of a key as the browser reports it. The Mac stores arrows and F keys as special characters. */
export function keyName(key) {
  const code = String(key || "").length === 1 ? key.charCodeAt(0) : 0;
  if (code >= 0xf700 && code <= 0xf703) return ["arrowup", "arrowdown", "arrowleft", "arrowright"][code - 0xf700];
  if (code >= 0xf704 && code <= 0xf717) return `f${code - 0xf703}`;
  return String(key || "").toLowerCase();
}

export function learnMidiTrigger(port, status, note) {
  const kind = status >> 4;
  return {port:port || null, channel:status & 15, note, command: (kind === 8 ? 9 : kind) << 4 | 15, onOff:false, shift:false, kind:0};
}

export function describeTrigger(binding) {
  const trigger = binding.trigger ?? {};
  if (binding.source === "key") {
    const mods = Object.entries(flags).filter(([, bit]) => (trigger.modifiers ?? 0) & bit).map(([name]) => ({shift: "⇧", ctrl: "⌃", alt: "⌥", meta: "⌘"})[name]);
    return `${localize("Taste")} ${mods.join("")}${(keyName(trigger.key) || "?").toUpperCase()}`;
  }
  if (binding.source === "midi") {
    const kind = trigger.command >> 4 === 0xb ? "CC" : trigger.command >> 4 === 0xc ? "Programm" : "Note";
    return `MIDI ${localize(kind)} ${trigger.note} · ${localize("Kanal")} ${trigger.channel + 1}${trigger.port ? ` · ${trigger.port}` : ""}`;
  }
  if (binding.source === "pad") return `${localize("Joystick-Taste")} ${trigger.button + 1}`;
  if (binding.source === "dmx" && Number.isInteger(trigger.channel)) return `${trigger.protocol ? dmxName[trigger.protocol] : "DMX"} ${trigger.universe} · ${localize("Kanal")} ${trigger.channel}`;
  return localize("DMX-Eingang (gespeichert)");
}

// CC 0–31 (MSB) and 32–63 (LSB). Never borrow a coarse value from another input.
export function controllerValue(state,trigger,port,note,byte,current=0) {
  if (trigger.mode==="14bit" && trigger.note<32) {
    const key=JSON.stringify([port,trigger.channel,trigger.note]);
    if (note===trigger.note) state.set(key,byte);
    else if (note!==trigger.note+32 || !state.has(key)) return;
    return (state.get(key)*128+(note===trigger.note ? 0 : byte))/16383;
  }
  if (note!==trigger.note) return;
  if (trigger.mode==="relative") {
    const delta=byte<64 ? byte : byte-128;
    return Math.max(0,Math.min(1,current+delta/127));
  }
  return byte/127;
}

export function feedbackMessages(bindings,engine,buttonFor,port) {
  const messages=new Map();
  for (const binding of bindings) {
    const data=midiFeedback(binding,engine,buttonFor,port);
    if (!data || binding.trigger.mode==="relative") continue;
    const [status,note]=data;
    if (binding.trigger.mode==="14bit" && note<32 && (status>>4)===11) {
      const value=/Master/i.test(binding.action.type) ? engine.master : engine.fader(buttonFor(binding.action.cue));
      const raw=Math.round(Math.max(0,Math.min(1,value))*16383);
      messages.set(status*128+note,[status,note,raw>>7]);
      messages.set(status*128+note+32,[status,note+32,raw&127]);
    } else messages.set(status*128+note,data);
  }
  return [...messages.values()];
}

// Generic MIDI feedback uses the learned channel and note/CC number.
export function midiFeedback(binding,engine,buttonFor,port) {
  const {trigger:t,action:a}=binding;
  if (binding.source!=="midi" || !t || !a || t.port && t.port!==port ||
    !Number.isInteger(t.channel) || t.channel<0 || t.channel>15 || !Number.isInteger(t.note) || t.note<0 || t.note>127) return;
  const kind=t.command>>4 || 9;
  if (kind!==9 && kind!==11) return;
  let value;
  if (/Intensity|Master/i.test(a.type)) {
    if (kind!==11) return;
    if (/Master/i.test(a.type)) value=engine.master;
    else {
      const id=buttonFor(a.cue);
      if (!id) return;
      value=engine.fader(id);
    }
  } else if (a.cue) value=Number(engine.cueActive(a.cue));
  else if (a.preset) value=Number(engine.presetActive(a.preset));
  else if (a.sequence) value=Number(engine.sequenceActive(a.sequence));
  else if (/Freeze/i.test(a.type)) value=Number(engine.frozen);
  else if (/Blind/i.test(a.type)) value=Number(engine.blind);
  if (!Number.isFinite(value)) return;
  return [(kind<<4)|t.channel,t.note,Math.round(Math.max(0,Math.min(1,value))*127)];
}

export function createLightkeyControl({engine, getProgram, selectPage, request, save = () => {}, isLocked = () => false, turnHeads = () => {}, canTurn = () => false}) {
  let midi = null;
  let midiState = "Nicht verbunden";
  let learning = null;
  let osc = {port: null, network: false};
  let oscTimer = null;
  let panelNode = null;
  let chosenTarget = "";
  const log = [];

  const dmx = createDmxInputs({request, changed: () => renderPanel(), onChannel({protocol, universe, channel, value, pressed, edge}) {
    if(monitor)trace("DMX ← "+protocol+" U"+universe+"."+channel+" · "+value);
    if (learning?.source === "dmx") { if (value >= 100) finishLearning({source: "dmx", trigger: {protocol, universe, channel}}); return; }
    for (const binding of getProgram().bindings) {
      const trigger = binding.trigger;
      if (binding.source !== "dmx" || trigger.channel !== channel || trigger.universe !== universe || (trigger.protocol && trigger.protocol !== protocol)) continue;
      if (isFader(binding.action)) perform(binding.action, {value: value / 255});
      else if (edge) { perform(binding.action, {pressed}); if (pressed) remember(`${describeTrigger(binding)} → ${label(binding.action)}`); }
    }
  }});
  const joystick = createJoystick({turn: turnHeads, active: () => canTurn() && !isLocked(), changed: () => renderPanel(), onButton(button, pressed) {
    if (learning?.source === "pad") { if (pressed) finishLearning({source: "pad", trigger: {button}}); return; }
    for (const binding of getProgram().bindings) if (binding.source === "pad" && binding.trigger.button === button && !isFader(binding.action)) {
      perform(binding.action, {pressed});
      if (pressed) remember(`${describeTrigger(binding)} → ${label(binding.action)}`);
    }
  }});
  const isFader = action => /Intensity|SetMaster/i.test(action.type);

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
    if (action.cue && /Intensity/i.test(type) && value != null) { const source = buttonFor(action.cue); if (source) { engine.setFader(source, value); if (action.start && (value > 0) !== engine.cueActive(action.cue)) engine.setCue(action.cue, value > 0, {source, fade: 0}); } return; }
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
      const key = keyName(binding.trigger.key);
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

  // Feedback is opt-in for this session. Send only changes at most 25 times/s.
  let feedbackTimer=null, monitor=false;
  const outputs=new Set(), sent=new Map(), coarse=new Map();
  let nextLog=0;
  function trace(line) {
    if (!monitor || performance.now()<nextLog) return;
    nextLog=performance.now()+80;
    remember(line);
  }
  function feedback() {
    if (!outputs.size || feedbackTimer!=null) return;
    feedbackTimer=setTimeout(()=>{
      feedbackTimer=null;
      for (const id of outputs) {
        const out=midi?.outputs?.get(id);
        if (!out || out.state==="disconnected") continue;
        const cache=sent.get(id) ?? new Map();
        sent.set(id,cache);
        const keys=new Set();
        for (const data of feedbackMessages(getProgram().bindings,engine,buttonFor,out.name || id)) {
          const key=data[0]*128+data[1];
          keys.add(key);
          if (cache.get(key)?.value===data[2]) continue;
          cache.set(key,{value:data[2],time:performance.now()});
          try {out.send(data);trace("MIDI → "+out.name+" · "+data.join(" "));}
          catch {
            outputs.delete(id);sent.delete(id);midiState="MIDI-Rückmeldung unterbrochen";renderPanel();break;
          }
        }
        for(const key of cache.keys()) if(!keys.has(key)) cache.delete(key);
      }
    },40);
  }
  const unsubscribe=engine.subscribe?.(feedback);
  function detachMidi() {
    if (midi) {
      midi.onstatechange=null;
      for (const input of midi.inputs.values()) input.onmidimessage=null;
    }
    clearTimeout(feedbackTimer);feedbackTimer=null;sent.clear();outputs.clear();coarse.clear();
  }
  function onMidi(event, port) {
    const [status, data1 = 0, data2 = 0] = event.data;
    for (const [id,cache] of sent) {
      const echo=cache.get(status*128+data1);
      if (echo && echo.value===data2 && performance.now()-echo.time<100 && (midi?.outputs?.get(id)?.name || id)===port) return;
    }
    trace("MIDI ← "+port+" · "+[status,data1,data2].join(" "));
    const kind = status >> 4;
    const channel = status & 0xf;
    if (![0x8, 0x9, 0xb, 0xc].includes(kind)) return;
    const pressed = kind === 0x9 ? data2 > 0 : kind === 0xb ? data2 >= 64 : kind === 0xc;
    if (learning?.source === "midi" && (pressed || kind === 0xb && learning.behavior === "fader")) {
      finishLearning({source: "midi", trigger: learnMidiTrigger(port, status, data1)});
      return;
    }
    for (const binding of getProgram().bindings) {
      if (binding.source !== "midi") continue;
      const trigger = binding.trigger;
      const expected = trigger.command >> 4 || 0x9;
      const sameKind = expected === kind || (expected === 0x9 && kind === 0x8);
      if (!sameKind || trigger.channel !== channel) continue;
      if (trigger.port && trigger.port !== port) continue;
      if (kind === 0xb && (isFader(binding.action) || /Master/i.test(binding.action.type))) {
        const current=/Master/i.test(binding.action.type) ? engine.master : engine.fader(buttonFor(binding.action.cue));
        const value=controllerValue(coarse,trigger,port,data1,data2,current);
        if (value!==undefined) perform(binding.action,{value});
        continue;
      }
      if (trigger.note!==data1) continue;
      else if (trigger.onOff) { if (pressed || kind === 0x8 || data2 === 0) perform({...binding.action, behavior: binding.action.behavior === "flash" ? "toggle" : binding.action.behavior}, {pressed: true}); }
      else perform(binding.action, {pressed});
      if (pressed) remember(`${describeTrigger(binding)} → ${label(binding.action)}`);
    }
  }
  async function connectMidi() {
    if (!navigator.requestMIDIAccess) { midiState = "In diesem Fenster nicht verfügbar"; renderPanel(); return; }
    try {
      const access=await navigator.requestMIDIAccess({sysex:false});
      detachMidi();
      midi=access;
      const attach = () => {
        coarse.clear();
        for (const id of outputs) if(midi.outputs?.get(id)?.state!=="connected"){outputs.delete(id);sent.delete(id);}
        for (const input of midi.inputs.values()) input.onmidimessage = event => onMidi(event, input.name || input.id);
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
    if (isLocked()) return;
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
      if (["pause","resume","togglePaused"].includes(command)) {
        const paused = command === "togglePaused" ? !engine.cuelistState(list.id).paused : command === "pause";
        engine.cuelistPause(list.id, paused);
      } else if (["start", "nextCue"].includes(command)) engine.cuelistGo(list.id, 1);
      else if (command === "previousCue") engine.cuelistGo(list.id, -1);
      else if (["stop"].includes(command)) engine.cuelistStop(list.id);
      else if (command === "toggle") engine.cuelistState(list.id).running ? engine.cuelistStop(list.id) : engine.cuelistGo(list.id, 1);
    };
    if (["start", "stop", "toggle", "pause", "resume", "togglePaused", "nextCue", "previousCue"].includes(shortcut) && lists[0]) return cuelistCommand(lists[0], shortcut);
    for (const page of program.pages) {
      if (!match(parts[1] ?? "", page.name)) continue;
      if (parts[2] === "select") { selectPage(page.id); continue; }
      if (parts[2] === "cuelist") {
        const candidates = page.items.filter(item => item.kind === "cuelist");
        const selected = parts.length === 4 ? candidates.slice(0,1)
          : candidates.filter(item => item.id === parts[3] || oscName(item.name || "") === parts[3]);
        if (selected.length!==1) continue;
        if (parts.length===6 && parts[4]==="modifier" && Number.isFinite(value)) {
          const entry=frameControls.find(([key])=>key===parts[5]);
          if (entry) {
            const [lo,hi]=controlRange(selected[0],entry);
            engine.setFrameModifier(selected[0].id,entry[0],lo+(hi-lo)*Math.max(0,Math.min(1,value)));
          }
        } else if (parts.length===4 || parts.length===5) cuelistCommand(selected[0], parts.at(-1));
        continue;
      }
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
    const behavior = {toggle: "Umschalten", flash: "Flash", activate: "Aktivieren", deactivate: "Deaktivieren", fader: "Fader"}[action.behavior] ?? "";
    const own = !name && Object.values(actions).find(item => item.action.type === action.type);
    if (own) return `${localize(own.name)}${action.cuelist ? ` „${program.pages.flatMap(page => page.items).find(item => item.id === action.cuelist)?.name ?? "?"}“` : ""}`;
    if (!name && action.type === "Unbekannt") return localize("Ohne Aktion");
    return `${name ? `„${name}“` : action.type} · ${localize(behavior)}`;
  }

  /** Commands for the whole desk that a key, a console or a joystick can run. */
  const actions = {
    master: {name: "Cue-Master (Regler)", action: {type: "SetMaster"}}, tap: {name: "Tempo klopfen", action: {type: "TapBeat"}}, off: {name: "Alle Cues aus", action: {type: "DeactivateAll"}},
    freeze: {name: "Freeze an/aus", action: {type: "ToggleFreeze"}}, next: {name: "Cueliste: GO", action: {type: "NextCue"}, list: true}, back: {name: "Cueliste: zurück", action: {type: "PreviousCue"}, list: true}
  };
  function finishLearning(binding) {
    const target = learning;
    learning = null;
    const program = getProgram();
    if (target.kind === "do") program.bindings.push({...binding, action: {...actions[target.id].action, behavior: "activate", ...(target.list ? {cuelist: target.list} : {})}});
    else if (target.behavior === "fader") program.bindings.push({...binding, action: {type: "CueIntensity", behavior: "fader", start: true, cue: target.id}});
    else program.bindings.push({...binding, action: {type: target.kind === "cue" ? "ToggleCue" : target.kind === "preset" ? "TogglePreset" : "ToggleSequence",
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
    if (midi?.outputs?.size) {
      const destination=make("div");
      for (const out of midi.outputs.values()) if (out.state!=="disconnected") {
        const label=make("label"),box=Object.assign(make("input"),{type:"checkbox",checked:outputs.has(out.id)});
        box.addEventListener("change",()=>{
          if (box.checked) outputs.add(out.id); else outputs.delete(out.id);
          sent.delete(out.id); feedback();
        });
        label.append(box,document.createTextNode(out.name || out.id));destination.append(label);
      }
      midiRow.append(make("span","MIDI-Rückmeldung"),destination,make("small","LEDs und Motorfader über Note und CC. Beim Einschalten können sich Fader bewegen.","lk-hint"));
      feedback();
    }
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
    for (const [key, item] of Object.entries(actions)) {
      if (!item.list) target.add(new Option(localize(item.name), `do:${key}`));
      else for (const list of program.pages.flatMap(page => page.items.filter(entry => entry.kind === "cuelist"))) target.add(new Option(`${localize(item.name)} „${list.name}“`, `do:${key}:${list.id}`));
    }
    if (chosenTarget && [...target.options].some(option => option.value === chosenTarget)) target.value = chosenTarget;
    target.setAttribute("aria-label", localize("Aktion"));
    target.addEventListener("change", () => { chosenTarget = target.value; });
    const behavior = document.createElement("select");
    behavior.setAttribute("aria-label", localize("Verhalten"));
    for (const [value, text] of [["toggle", "Umschalten"], ["flash", "Flash"], ["activate", "Aktivieren"], ["deactivate", "Deaktivieren"], ["fader", "Helligkeit (Fader)"]]) behavior.add(new Option(localize(text), value));
    const learn = source => () => {
      const [kind, id, list] = target.value.split(":");
      if (!id) return;
      if (behavior.value === "fader" && kind !== "cue" && kind !== "do") { remember(localize("Als Fader lassen sich nur Cues lernen.")); return; }
      if (behavior.value === "fader" && ["key", "pad"].includes(source)) { remember(localize("Eine Taste kann kein Fader sein. Nimm MIDI oder DMX.")); return; }
      learning = {source, kind, id, list, behavior: behavior.value};
      renderPanel();
    };
    learnRow.append(make("h3", "Neue Zuordnung"), target, behavior, action("Taste lernen", learn("key")), action("MIDI lernen", learn("midi")), action("DMX lernen", learn("dmx")), action("Joystick lernen", learn("pad")));
    if (learning) learnRow.append(action("Abbrechen", () => { learning = null; renderPanel(); }));
    if (learning) learnRow.append(make("p", {key: "Drücke jetzt die gewünschte Taste …", midi: "Drücke jetzt eine Taste am MIDI-Gerät …", dmx: dmx.on ? "Schiebe jetzt den gewünschten Regler am Pult ganz hoch …" : "Starte zuerst den DMX-Eingang.", pad: "Drücke jetzt eine Taste am Joystick …"}[learning.source], "lk-hint"));
    const table = make("table", "", "lk-bindings");
    const headRow = make("tr");
    for (const text of ["Auslöser", "Aktion", ""]) headRow.append(make("th", text));
    table.append(headRow);
    program.bindings.forEach((binding, index) => {
      const row = make("tr");
      row.append(make("td", describeTrigger(binding)), make("td", label(binding.action)));
      const remove = make("td");
      if (binding.source==="midi" && binding.trigger.command>>4===11 && isFader(binding.action)) {
        const mode=make("select");
        mode.setAttribute("aria-label",localize("Reglertyp"));
        mode.add(new Option("CC · 7 bit","cc"));
        if (binding.trigger.note<32) mode.add(new Option("CC · 14 bit (+"+32+")","14bit"));
        mode.add(new Option(localize("Relativ · Zweierkomplement"),"relative"));
        mode.value=binding.trigger.mode ?? "cc";
        mode.onchange=()=>{binding.trigger.mode=mode.value;coarse.clear();sent.clear();save();feedback();};
        remove.append(mode);
      }
      remove.append(action("Entfernen", () => { program.bindings.splice(index, 1); save(); renderPanel(); }));
      row.append(remove);
      table.append(row);
    });
    const logList = make("ul", "", "lk-log");
    logList.replaceChildren(...log.map(line => Object.assign(document.createElement("li"), {textContent: line})));
    node.append(dmx.panel(), midiRow, joystick.panel(), oscRow, learnRow, make("h3", "Zuordnungen"), table, make("h3", "Protokoll"), action(monitor ? "Monitor stoppen" : "MIDI und DMX mitlesen",()=>{monitor=!monitor;renderPanel();}), logList);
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
    bindingRows: () => getProgram().bindings.filter(binding => ["key", "midi", "dmx", "pad"].includes(binding.source))
      .map(binding => ({source: binding.source, trigger: describeTrigger(binding), action: label(binding.action)})),
    perform,
    handleOsc,
    destroy() {
      document.removeEventListener("keydown", keyDown);
      document.removeEventListener("keyup", keyUp);
      clearInterval(oscTimer);
      unsubscribe?.();detachMidi();
      dmx.destroy();
      joystick.destroy();
    }
  };
}
