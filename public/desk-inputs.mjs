import {el, field, button} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";

/* Inputs of the lighting desk beside keyboard, MIDI and OSC: DMX from a console over the network and a USB
   joystick or gamepad that turns the chosen moving heads. */

const inputKey = "pgb-dmx-input-v1", stickKey = "pgb-joystick-v1";
const load = key => { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Not remembered. */ } };
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export const dmxName = {artnet: "Art-Net", sacn: "sACN"};
/** Pressed state of a DMX channel with some distance, so a fader in the middle does not flicker. Pure, for tests. */
export const dmxPressed = (value, before) => before ? value >= 100 : value >= 128;
/** Turn of a head per second for a stick at x, y (-1..1): nothing near the middle, fine at first, fast at the edge. Pure, for tests. */
export function stickTurn(x, y, {speed = .5, dead = .14, invertPan = false, invertTilt = false} = {}) {
  const length = Math.min(1, Math.hypot(x, y));
  if (length <= dead) return {pan: 0, tilt: 0};
  const power = ((length - dead) / (1 - dead)) ** 2 * speed * Math.PI, way = Math.hypot(x, y);
  return {pan: x / way * power * (invertPan ? -1 : 1), tilt: -y / way * power * (invertTilt ? -1 : 1)};
}

export function createDmxInputs({request, onChannel, changed}) {
  let state = {on: false, universes: []}, message = "", timer = null, revision = 0, busy = false;
  const levels = new Map(), known = new Set();
  const saved = {protocols: ["artnet", "sacn"], sacn: [1], on: false, ...load(inputKey)};
  async function poll() {
    if (busy) return;
    busy = true;
    try {
      const result = await request("/dmx-input", {action: "poll", since: revision}), key = JSON.stringify([result.on, result.universes]);
      revision = result.revision;
      for (const [protocol, universe, channel, value] of result.changes) {
        const id = `${protocol}:${universe}:${channel}`, before = levels.get(id) ?? {value: 0, pressed: false}, pressed = dmxPressed(value, before.pressed);
        levels.set(id, {value, pressed});
        // What a console already sends when the input opens only sets the starting point. It must not switch cues.
        if (known.has(`${protocol}:${universe}`)) onChannel({protocol, universe, channel, value, pressed, edge: pressed !== before.pressed});
      }
      for (const item of result.universes) known.add(`${item.protocol}:${item.universe}`);
      if (key !== state.key) { state = {...result, key}; changed(); }
    } catch { /* The next poll retries. */ }
    busy = false;
  }
  async function start(settings) {
    clearInterval(timer);
    try {
      state = await request("/dmx-input", {action: "start", ...settings});
      Object.assign(saved, settings, {on: true}); message = ""; revision = 0; known.clear(); levels.clear();
      timer = setInterval(poll, 40);
      store(inputKey, saved);
    } catch (error) { message = error.message; state = {on: false, universes: []}; }
    changed();
  }
  async function stop() {
    clearInterval(timer); timer = null;
    saved.on = false; store(inputKey, saved);
    state = await request("/dmx-input", {action: "stop"}).catch(() => ({on: false, universes: []}));
    changed();
  }
  if (saved.on && window.lichtregie) void start({protocols: saved.protocols, sacn: saved.sacn});
  return {
    get on() { return state.on; },
    panel() {
      const box = el("section", "", "lk-control-row");
      const art = field("Art-Net", "checkbox", saved.protocols.includes("artnet")), acn = field("sACN", "checkbox", saved.protocols.includes("sacn")), list = field("sACN-Universen", "text", saved.sacn.join(", "), {maxLength: 80});
      for (const item of [art, acn, list]) item.input.disabled = state.on;
      const seen = state.universes.length ? state.universes.map(item => `${dmxName[item.protocol]} ${item.universe} (${item.address}${item.active ? "" : `, ${localize("still")}`})`).join(" · ") : localize("Es kommt noch kein DMX an.");
      const text = el("p"); text.textContent = message ? localize(message) : state.on ? seen : localize("DMX-Eingang aus");
      box.append(el("h3", "DMX-Pult"), text, art.wrap, acn.wrap, list.wrap, state.on ? button("DMX-Eingang beenden", () => void stop()) : button("DMX-Eingang starten", () => {
        const protocols = [["artnet", art], ["sacn", acn]].filter(([, item]) => item.input.checked).map(([name]) => name);
        void start({protocols, sacn: list.input.value.split(/[\s,;]+/).filter(Boolean).map(Number)});
      }), el("p", "Ein Lichtpult im selben Netzwerk löst damit Cues aus. PGB Light liest nur mit und sendet hier nichts.", "lk-hint"));
      return box;
    },
    destroy() { clearInterval(timer); }
  };
}

/** turn({pan, tilt} in radians) moves the chosen heads, onButton(index, pressed) runs what a button has learned. */
export function createJoystick({turn, onButton, active, changed}) {
  const settings = {on: true, speed: .4, invertPan: false, invertTilt: false, ...load(stickKey)};
  let frame = 0, last = 0, names = "", buttons = new Map();
  const pads = () => [...(navigator.getGamepads?.() ?? [])].filter(Boolean);
  const save = () => store(stickKey, settings);
  function run(now) {
    const list = pads();
    if (!list.length) { frame = 0; return; }
    frame = requestAnimationFrame(run);
    const seconds = Math.min(.1, (now - last) / 1000);
    last = now;
    if (!settings.on || document.querySelector("dialog[open]")) return;
    for (const pad of list) {
      pad.buttons.forEach((item, index) => {
        const id = `${pad.index}:${index}`, before = buttons.get(id) === true;
        if (item.pressed === before) return;
        buttons.set(id, item.pressed);
        onButton(index, item.pressed);
      });
      const way = stickTurn(pad.axes[0] ?? 0, pad.axes[1] ?? 0, settings);
      if ((way.pan || way.tilt) && active()) turn({pan: way.pan * seconds, tilt: way.tilt * seconds});
    }
  }
  const look = () => { const next = pads().map(pad => pad.id).join(" · "); if (next !== names) { names = next; changed(); } if (next && !frame) { last = performance.now(); frame = requestAnimationFrame(run); } };
  addEventListener("gamepadconnected", look);
  addEventListener("gamepaddisconnected", look);
  return {
    panel() {
      const box = el("section", "", "lk-control-row"), text = el("p");
      text.textContent = names || localize("Kein Joystick erkannt. Stecke ihn ein und drücke eine Taste daran.");
      const use = field("Joystick verwenden", "checkbox", settings.on), speed = field("Tempo", "range", settings.speed, {min: .05, max: 1, step: .05}), pan = field("Pan umkehren", "checkbox", settings.invertPan), tilt = field("Tilt umkehren", "checkbox", settings.invertTilt);
      for (const [item, key] of [[use, "on"], [pan, "invertPan"], [tilt, "invertTilt"]]) item.input.addEventListener("change", () => { settings[key] = item.input.checked; save(); });
      speed.input.addEventListener("input", () => { settings.speed = clamp(Number(speed.input.value) || .4, .05, 1); save(); });
      box.append(el("h3", "Joystick"), text, use.wrap, speed.wrap, pan.wrap, tilt.wrap, el("p", "Der Stick dreht die in Design gewählten Moving Heads. Seine Tasten kannst du unten für Cues lernen.", "lk-hint"));
      return box;
    },
    destroy() { cancelAnimationFrame(frame); removeEventListener("gamepadconnected", look); removeEventListener("gamepaddisconnected", look); }
  };
}
