// The room: scenes, zones, devices and what is on right now. The only place that decides about light;
// the API, the schedule and the lighting desk all go through these functions.
import {EventEmitter} from "node:events";
import {bindDefinition, occupied, profileKey, validateRig} from "../../public/patch-model.mjs";
import {normalizeProfile} from "../../public/profile-model.mjs";
import {normalizeFixture, normalizeLight, profileChannels} from "../../public/show-model.mjs";
import {assertSafeProfiles} from "../../public/universe-output.mjs";
import {createControl} from "./control.mjs";
import {createFader} from "./engine.mjs";
import {fail} from "./errors.mjs";
import {createLight} from "./light.mjs";
import {outputKey} from "./outputs.mjs";

export const defaultSettings = Object.freeze({
  general: {name: "Raumlicht", contact: ""},
  fades: {scene: 2, off: 4, adjust: 0.4},
  control: {heartbeatTimeout: 4, fallback: "hold", fallbackScene: null, fallbackFade: 5, afterRelease: "hold", releaseScene: null, releaseFade: 3, panelsDuringFoh: "locked", fohPriority: 110},
  start: {mode: "restore", scene: null, fade: 3},
  autoOff: {minutes: 0, warn: 5},
  output: {networkInterface: "", protected: []},
  network: {name: "licht", extraNames: [], allowedOrigins: ["https://pgbielefeld.neocities.org"]},
  time: {zone: "Europe/Berlin"},
  backup: {daily: true, keep: 14}
});
const clone = value => structuredClone(value);
const clamp = value => Math.min(100, Math.max(0, value));
export function merge(base, change) {
  const next = {...base};
  for (const [name, value] of Object.entries(change ?? {})) next[name] = value && typeof value === "object" && !Array.isArray(value) && base?.[name] && typeof base[name] === "object" && !Array.isArray(base[name]) ? merge(base[name], value) : value;
  return next;
}
const emptyState = () => ({scene: null, on: false, brightness: 100, zones: {}, offAt: null, held: false, touched: [], muted: false, changed: 0, actor: ""});

export function createRoom({store, outputs, now = Date.now, clock = () => performance.now(), notify = () => {}}) {
  const events = new EventEmitter(), fader = createFader({now: clock});
  let light = null, state = merge(emptyState(), store.setting("state") ?? {}), base = null, locks = store.setting("locks") ?? {all: null}, lastWish = new Map();
  let lastSend = 0, shown = 0, dirty = false, framesDirty = false, saveTimer = null, suspended = null, problems = [], closed = false;
  const settings = () => merge(defaultSettings, store.setting("settings") ?? {});
  let cached = settings();
  const log = (entry, topic = "log") => { const saved = store.log(entry); events.emit(topic, saved); return saved; };
  const changed = (...topics) => events.emit("changed", topics);
  const publish = () => events.emit("state");

  // ---- Devices -------------------------------------------------------------------------------------------------------
  const universes = () => store.list("universe");
  const enabled = () => universes().filter(item => item.enabled !== false);
  function boundFixtures(list = store.list("fixture")) {
    const profiles = new Map(store.list("profile").map(item => [item.id, item.profile]));
    return list.map(item => { const {id, ...rest} = item; const fixture = normalizeFixture({...rest, id}); if (fixture?.profileRef) bindDefinition(fixture, profiles.get(profileKey(fixture.profileRef.id, fixture.profileRef.revision))); return fixture; }).filter(Boolean);
  }
  /** Reads devices, zones and outputs again after a change. */
  function rebuild() {
    cached = settings();
    const list = enabled().map(item => ({...item, id: Number(item.id)}));
    light = createLight({fixtures: boundFixtures(), universes: list.map(item => ({id: item.id}))});
    problems = light.problems;
    outputs.configure(list);
    for (const id of fader.ids()) if (!list.some(item => item.id === id)) fader.remove(id);
    lastWish = new Map([...lastWish].filter(([id]) => light.fixtures.some(fixture => fixture.id === id)));
  }
  const zoneFixtures = zone => {
    const ids = new Set(zone.fixtures ?? []);
    for (const id of zone.groups ?? []) for (const fixture of store.get("group", id)?.fixtures ?? []) ids.add(fixture);
    return ids;
  };
  function members() {
    const map = new Map();
    for (const zone of store.list("zone")) for (const id of zoneFixtures(zone)) map.set(id, [...map.get(id) ?? [], zone.id]);
    return map;
  }

  // ---- From the wish to DMX values ----------------------------------------------------------------------------------
  function targetFrames() {
    const scene = state.scene ? store.get("scene", state.scene) : null, places = members();
    const wanted = fixture => {
      const zones = (places.get(fixture.id) ?? []).map(id => state.zones[id]).filter(Boolean), look = scene?.looks?.[fixture.id];
      const zone = zones.reduce((best, item) => !best || item.level > best.level ? item : best, null);
      let level = !state.on ? 0 : zone ? zone.level : look && !places.has(fixture.id) ? 100 : 0;
      if (look && zone && zone.color) level = level * look.level / 100;
      const wish = {level, color: zone?.color ?? null, white: zone?.white ?? null, look: look ?? null};
      // While something goes dark it keeps its colour and position; only the brightness disappears.
      if (level <= 0) return {...lastWish.get(fixture.id) ?? wish, level: 0};
      lastWish.set(fixture.id, wish);
      return wish;
    };
    return new Map(Object.entries(light.frames(wanted, state.on ? state.brightness : 0)).map(([id, levels]) => [Number(id), levels]));
  }
  function wished() {
    const frames = targetFrames();
    if (!state.held || !base) return frames;
    // The picture left by the lighting desk stays; only zones that somebody changed since then follow the room control.
    const touched = new Set(state.touched.flatMap(id => { const zone = store.get("zone", id); return zone ? [...zoneFixtures(zone)] : []; }));
    const mixed = new Map([...frames.keys()].map(id => [id, [...base.get(id) ?? frames.get(id)]]));
    for (const fixture of light.fixtures) if (touched.has(fixture.id)) for (const address of occupied(fixture)) { const target = mixed.get(fixture.universe); if (target) target[address - 1] = frames.get(fixture.universe)[address - 1]; }
    return mixed;
  }
  function apply(fade) {
    if (closed) return;
    for (const [id, levels] of wished()) if (control.sends(id)) fader.to(id, levels, fade, light.fades.get(id) ?? null);
    framesDirty = true;
  }
  function persist() {
    dirty = true;
    saveTimer ??= setTimeout(save, 400);
    saveTimer.unref?.();
  }
  function save() {
    clearTimeout(saveTimer); saveTimer = null;
    if (dirty) { dirty = false; store.save("state", state); }
    if (framesDirty && !fader.moving()) { framesDirty = false; saveFrames(); }
  }
  const pack = frames => Object.fromEntries([...frames].map(([id, levels]) => [id, Buffer.from(levels).toString("base64")]));
  const unpack = data => new Map(Object.entries(data ?? {}).map(([id, text]) => [Number(id), [...Buffer.from(text, "base64")]]).filter(([, levels]) => levels.length === 512));
  function saveFrames() { store.save("frames", {current: pack(fader.frames()), base: base ? pack(base) : null}); }

  // ---- Who owns the light -------------------------------------------------------------------------------------------
  const control = createControl({now, settings: () => cached.control, load: () => store.setting("lease"), save: value => store.save("lease", value), onChange: ownerChanged});
  const messages = {offered: "Lichtpult möchte die Steuerung übernehmen", returned: "Lichtpult ist wieder da", taken: "Lichtpult steuert das Licht", released: "Lichtpult hat die Steuerung zurückgegeben",
    lost: "Verbindung zum Lichtpult verloren", "offer-expired": "Übernahme durch das Lichtpult abgebrochen", revoked: "Steuerung vom Lichtpult zurückgeholt"};
  function ownerChanged({reason, lease, gone, actor = ""}) {
    const who = (lease ?? gone)?.name ?? "";
    log({level: reason === "lost" ? "error" : ["offer-expired", "revoked"].includes(reason) ? "warning" : "info", area: "control", message: messages[reason] ?? reason, actor: actor || who}, "log");
    if (reason === "taken") {
      // The desk already sends the same picture. Now this source says goodbye, so that only one is left.
      void outputs.end(fader.frames(), lease.universes);
    } else if (reason === "released" || reason === "revoked") resume(cached.control.afterRelease, cached.control.releaseScene, cached.control.releaseFade);
    else if (reason === "lost") {
      const {fallback, fallbackScene, fallbackFade} = cached.control;
      resume(fallback, fallbackScene, fallbackFade);
    } else if (reason === "offer-expired") apply(cached.fades.adjust);
    changed("control"); publish();
  }
  /** The room server sends again, starting from the last picture of the desk. */
  function resume(mode, sceneId, fade) {
    state.muted = false;
    if (mode === "silent") { state.muted = true; }
    else if (mode === "scene" && store.get("scene", sceneId ?? "")) { base = null; start(store.get("scene", sceneId), {fade, actor: "Automatik"}); return; }
    // Was the light off before the desk took over? Then switching back to it would be a sudden blackout: the picture stays.
    else if (mode === "previous" && !state.held && state.on) { restartTimer(); apply(fade); }
    else { base = fader.frames(); state.held = true; state.touched = []; state.scene = null; state.on = true; state.offAt = null; framesDirty = true; saveFrames(); }
    persist();
  }
  const covered = keys => enabled().filter(item => keys.some(key => key.protocol === item.protocol && key.address === item.address && (item.mode === "multicast" || key.host === item.host)));

  // ---- Permission for one operation ---------------------------------------------------------------------------------
  const panelOf = actor => actor?.kind === "panel" ? store.get("panel", actor.id) : null;
  function guard(actor, what, zoneId = null) {
    const panel = panelOf(actor), foh = control.state() === "foh";
    if (panel) {
      if (panel.locked) fail("locked", "Dieses iPad ist gesperrt.");
      if (locks.all) fail("locked", locks.all.reason || "Die Bedienung ist gesperrt.");
      if (what && !panel.functions[what]) fail("forbidden");
      if (zoneId && !zoneVisible(panel, store.get("zone", zoneId))) fail("not_found");
    }
    if (!foh) return panel;
    // Partly locked: zones on outputs the desk does not use stay available, if a technician allowed it.
    const zone = zoneId && store.get("zone", zoneId);
    if (zone?.duringFoh && (!panel || cached.control.panelsDuringFoh === "partial") && zoneFree(zone)) return panel;
    fail("foh_active");
  }
  const zoneFree = zone => { const ids = zoneFixtures(zone); const own = light.fixtures.filter(fixture => ids.has(fixture.id)); return own.length > 0 && own.every(fixture => control.sends(fixture.universe)); };
  const zoneVisible = (panel, zone) => Boolean(zone) && zone.visible !== false && (!panel || !panel.zones.length || panel.zones.includes(zone.id));
  const sceneVisible = (panel, scene) => Boolean(scene) && !(scene.hidden && panel) && (!panel || ((!panel.scenes.length || panel.scenes.includes(scene.id)) && (!scene.panels.length || scene.panels.includes(panel.id))));
  const name = actor => actor?.name ?? "Automatik";
  function touched(actor) { state.changed = now(); state.actor = name(actor); state.muted = false; persist(); publish(); }
  function restartTimer() {
    const scene = state.scene && store.get("scene", state.scene), minutes = scene?.autoOff ?? cached.autoOff.minutes;
    state.offAt = state.on && minutes > 0 ? now() + minutes * 60000 : null;
  }

  // ---- Operations ----------------------------------------------------------------------------------------------------
  function start(scene, {fade, brightness, actor = "Automatik", max = 100} = {}) {
    if (scene.kind === "off") { switchOff({fade: fade ?? scene.fade ?? cached.fades.off, actor}); state.scene = scene.id; persist(); publish(); return; }
    const looks = new Set(Object.keys(scene.looks ?? {}));
    state = {...state, scene: scene.id, on: true, brightness: Math.min(max, clamp(brightness ?? scene.brightness ?? 100)), held: false, touched: [], muted: false,
      zones: Object.fromEntries(store.list("zone").map(zone => {
        const own = scene.levels?.[zone.id];
        return [zone.id, {level: Math.min(max, own?.level ?? ([...zoneFixtures(zone)].some(id => looks.has(id)) ? 100 : 0)), color: own?.color ?? null, white: own?.white ?? null}];
      }))};
    base = null;
    restartTimer();
    apply(fade ?? scene.fade ?? cached.fades.scene);
    state.changed = now(); state.actor = typeof actor === "string" ? actor : name(actor);
    persist(); publish();
  }
  /** How bright an area really is in the present picture, for example while the desk controls it. */
  function measured(zone) {
    const full = light.frames(() => ({level: 100}), 100), dark = light.frames(() => ({level: 0}), 0), frames = fader.frames(), ids = zoneFixtures(zone);
    let level = 0;
    for (const fixture of light.fixtures) {
      if (!ids.has(fixture.id)) continue;
      const now = frames.get(fixture.universe);
      for (const address of now ? occupied(fixture) : []) { const top = full[fixture.universe][address - 1], low = dark[fixture.universe][address - 1]; if (Math.abs(top - low) > 100) level = Math.max(level, (now[address - 1] - low) / (top - low)); }
    }
    return {level: Math.round(clamp(level * 100)), color: null, white: null};
  }
  const foreign = zone => (state.held && !state.touched.includes(zone.id)) || (control.state() === "foh" && !zoneFree(zone));
  /** The desk's picture at zero brightness: colours, positions and gobos stay where they are until it is dark. */
  function darkened(frames) {
    const full = light.frames(() => ({level: 100}), 100), dark = light.frames(() => ({level: 0}), 0);
    return new Map([...frames].map(([id, levels]) => [id, levels.map((value, slot) => !full[id] || full[id][slot] === dark[id][slot] ? value : dark[id][slot])]));
  }
  function switchOff({fade, actor = "Automatik"} = {}) {
    const left = state.held && base ? darkened(fader.frames()) : null;
    state.on = false; state.held = false; base = null; state.offAt = null; state.touched = []; state.muted = false;
    state.changed = now(); state.actor = typeof actor === "string" ? actor : name(actor);
    if (left) { for (const [id, levels] of left) if (control.sends(id)) fader.to(id, levels, fade ?? cached.fades.off, light.fades.get(id) ?? null); framesDirty = true; }
    else apply(fade ?? cached.fades.off);
    persist(); publish();
  }
  const room = {
    events, fader, control, settings: () => cached,
    get state() { return state; }, get locks() { return locks; }, get problems() { return problems; },
    rebuild, log, changed, save,
    zoneVisible, sceneVisible, zoneFixtures,

    activate(id, {fade, brightness} = {}, actor) {
      const panel = guard(actor, "scenes"), scene = store.get("scene", id);
      if (!sceneVisible(panel, scene)) fail("not_found", "Diese Szene gibt es nicht (mehr).");
      if (scene.kind === "off" && panel && !panel.functions.off) fail("forbidden");
      start(scene, {fade, brightness, actor, max: panel?.maxBrightness ?? 100});
      log({area: "operation", message: `Szene „${scene.name}“ eingeschaltet`, actor: name(actor)});
    },
    brightness(value, {fade} = {}, actor) {
      const panel = guard(actor, "brightness");
      if (state.held) fail("conflict", "Das Licht steht noch so, wie es die Veranstaltungstechnik hinterlassen hat. Wähle zuerst eine Szene.");
      if (!state.on) { if (value > 0) { room.on({fade}, actor); state.brightness = Math.min(panel?.maxBrightness ?? 100, clamp(value)); apply(fade ?? cached.fades.scene); touched(actor); } return; }
      state.brightness = Math.min(panel?.maxBrightness ?? 100, clamp(value));
      apply(fade ?? cached.fades.adjust); touched(actor);
      settled(`brightness:${actor?.id}`, () => log({area: "operation", message: `Helligkeit ${Math.round(state.brightness)} %`, actor: name(actor)}));
    },
    zone(id, {level, color, white, fade, on} = {}, actor) {
      const panel = guard(actor, "zones", id), zone = store.get("zone", id);
      if (!zone) fail("not_found", "Diesen Bereich gibt es nicht (mehr).");
      if ((color !== undefined || white !== undefined) && (panel && !panel.functions.color || !zone.colorable)) fail("forbidden", "Die Farbe dieses Bereichs ist nicht freigegeben.");
      const previous = (foreign(zone) ? measured(zone) : state.zones[id]) ?? {level: 0, color: null, white: null}, max = Math.min(zone.maxLevel ?? 100, panel?.maxBrightness ?? 100);
      if (!state.on) { state.on = true; state.scene = null; state.brightness = 100; state.zones = {}; }
      const next = on === undefined ? level : on ? previous.level || 100 : 0;
      state.zones = {...state.zones, [id]: {level: Math.min(max, clamp(next ?? previous.level)), color: color === undefined ? previous.color : color, white: white === undefined ? previous.white : white}};
      if (state.held && !state.touched.includes(id)) state.touched = [...state.touched, id];
      if (!state.offAt) restartTimer();
      apply(fade ?? cached.fades.adjust); touched(actor);
      settled(`zone:${id}:${actor?.id}`, () => log({area: "operation", message: `Bereich „${zone.name}“ auf ${Math.round(state.zones[id]?.level ?? 0)} %`, actor: name(actor)}));
    },
    off({fade} = {}, actor) { guard(actor, "off"); switchOff({fade, actor}); log({area: "operation", message: "Alles ausgeschaltet", actor: name(actor)}); },
    on({fade} = {}, actor) {
      const panel = guard(actor, "scenes");
      if (state.on) return;
      const previous = state.scene && store.get("scene", state.scene), scene = previous && previous.kind !== "off" ? previous : store.get("scene", cached.start.scene ?? "") ?? store.list("scene").find(item => item.kind !== "off" && sceneVisible(panel, item));
      if (!scene) fail("conflict", "Lege zuerst eine Szene an.");
      start(scene, {fade, actor, max: panel?.maxBrightness ?? 100});
      log({area: "operation", message: `Licht eingeschaltet („${scene.name}“)`, actor: name(actor)});
    },
    autoOff({minutes}, actor) {
      guard(actor, "autoOff");
      if (!state.on) fail("conflict", "Das Licht ist aus.");
      state.offAt = minutes === null || minutes === 0 ? null : now() + minutes * 60000;
      touched(actor);
      log({area: "operation", message: state.offAt ? `Automatisch aus in ${minutes} Minuten` : "Automatisches Ausschalten aufgehoben", actor: name(actor)});
    },
    lock({reason = ""} = {}, actor) { locks = {all: {reason, by: name(actor), since: now()}}; store.save("locks", locks); log({area: "control", message: "iPad-Bedienung gesperrt", actor: name(actor)}); publish(); changed("panels"); },
    unlock(actor) { locks = {all: null}; store.save("locks", locks); log({area: "control", message: "iPad-Bedienung freigegeben", actor: name(actor)}); publish(); changed("panels"); },

    // ---- Lighting desk ----
    offer({outputs: keys, force}, actor) {
      const list = covered(keys);
      if (!list.length) fail("conflict", "Keiner der DMX-Ausgänge des Lichtpults gehört zur Raumsteuerung.", {outputs: enabled().map(outputKey)});
      if (force && !actor.scopes.includes("foh")) fail("forbidden");
      const ids = list.map(item => Number(item.id)), lease = control.offer({device: actor.id, name: actor.name, universes: ids, force});
      const frames = fader.frames();
      // A running fade stops here, so that the desk can start with exactly this picture.
      if (!lease.confirmed) for (const id of ids) fader.jump(id, frames.get(id) ?? Array(512).fill(0));
      return {lease: lease.id, heartbeat: cached.control.heartbeatTimeout, priority: cached.control.fohPriority, frames: Object.fromEntries(list.map(item => [deskKey(item, keys), frames.get(Number(item.id)) ?? Array(512).fill(0)]))};
    },
    confirm(lease) { control.confirm(lease); },
    /** For a desk that does not know this server (another program): a person hands over by hand, without signs of life. */
    takeover(actor) {
      if (control.state() !== "room") fail("conflict", "Ein Lichtpult steuert das Licht schon.");
      const lease = control.offer({device: `manual:${actor.id}`, name: `${name(actor)} (von Hand)`, universes: enabled().map(item => Number(item.id)), manual: true});
      control.confirm(lease.id);
    },
    beat(lease, frames) { const current = control.beat(lease); if (current.confirmed && frames) { mirror(current, frames); if (now() - shown > 900) { shown = now(); publish(); } } },
    release(lease, frames) { const current = control.lease; if (current?.id === lease && current.confirmed && frames) mirror(current, frames); control.release(lease); },
    revoke(actor) { if (control.state() === "room") fail("conflict", "Die Raumsteuerung hat das Licht schon."); control.revoke("revoked"); log({level: "warning", area: "control", message: "Steuerung von Hand zurückgeholt", actor: name(actor)}); },

    // ---- Every moment ----
    /** Sends the picture; often while something changes, otherwise ten times a second. */
    async send() {
      const moving = fader.step(), at = clock();
      if (state.muted || !moving && at - lastSend < 95) return false;
      lastSend = at;
      await outputs.send(fader.frames(), id => control.sends(id));
      return true;
    },
    /** Once a second: lost desks and automatic switch-off. */
    tick() {
      control.watch();
      if (control.state() === "foh") return;
      if (state.offAt && state.on) {
        const left = state.offAt - now();
        if (left <= 0) { switchOff({actor: "Automatik"}); log({area: "operation", message: "Automatisch ausgeschaltet", actor: "Automatik"}); }
        else if (left <= cached.autoOff.warn * 60000 && suspended !== state.offAt) { suspended = state.offAt; events.emit("warning", {kind: "auto-off", at: state.offAt}); }
      }
      if (framesDirty && !fader.moving()) save();
    },
    /** First picture after the start of the program, for example after a power cut. */
    boot() {
      rebuild();
      const saved = store.setting("frames");
      for (const [id, levels] of unpack(saved?.current)) if (enabled().some(item => Number(item.id) === id)) fader.jump(id, levels);
      if (state.held) base = unpack(saved?.base);
      if (state.held && !base?.size) state.held = false;
      if (control.state() !== "room") { log({level: "warning", area: "control", message: "Neustart, während ein Lichtpult steuert. Es bekommt Zeit, sich wieder zu melden.", actor: "System"}); return; }
      const {mode, scene, fade} = cached.start;
      if (mode === "off") switchOff({fade, actor: "Neustart"});
      else if (mode === "scene" && store.get("scene", scene ?? "")) start(store.get("scene", scene), {fade, actor: "Neustart"});
      else { if (state.offAt && state.offAt < now()) state.on = false; apply(fade); }
      publish();
    },
    refresh(fade = 0.4) { rebuild(); if (state.scene && !store.get("scene", state.scene)) state.scene = null; state.zones = Object.fromEntries(Object.entries(state.zones).filter(([id]) => store.get("zone", id))); apply(fade); persist(); publish(); },
    /** A scene was edited while it is on: show the change. */
    sceneChanged(id) { if (state.scene === id && state.on && control.state() !== "foh") start(store.get("scene", id), {brightness: state.brightness, actor: state.actor || "Automatik"}); },
    close() { closed = true; dirty = true; framesDirty = true; clearTimeout(saveTimer); dirty = false; store.save("state", state); saveFrames(); },

    view(actor) {
      const panel = panelOf(actor), ownState = control.publicState(), scene = state.scene && store.get("scene", state.scene);
      const locked = panel ? Boolean(panel.locked || locks.all) : Boolean(locks.all);
      return {
        time: now(), on: state.on, scene: scene && sceneVisible(panel, scene) ? {id: scene.id, name: scene.name} : scene ? {id: null, name: scene.name} : null,
        owner: ownState.owner, locked, active: state.on && scene && sceneVisible(panel, scene) && ownState.owner === "room" ? scene.id : null, activeSceneId: state.on && scene && sceneVisible(panel, scene) && ownState.owner === "room" ? scene.id : null, deadline: state.offAt,
        brightness: state.on ? Math.round(state.brightness) : 0, held: state.held, muted: state.muted, offAt: state.offAt, changed: state.changed, actor: state.actor,
        zones: Object.fromEntries(store.list("zone").filter(zone => !panel || zoneVisible(panel, zone)).map(zone => [zone.id, {level: 0, color: null, white: null, ...(foreign(zone) ? measured(zone) : state.on ? state.zones[zone.id] : {...state.zones[zone.id], level: 0}), available: ownState.owner === "room" || (zone.duringFoh && zoneFree(zone) && (!panel || cached.control.panelsDuringFoh === "partial")) || false}])),
        control: panel ? {owner: ownState.owner, state: ownState.state} : ownState,
        lock: {locked, all: Boolean(locks.all), reason: locked ? panel?.locked ? "Dieses iPad ist gesperrt." : locks.all.reason || "Die Bedienung ist gesperrt." : locks.all?.reason ?? "", ...(panel ? {} : {by: locks.all?.by ?? "", since: locks.all?.since ?? null})}
      };
    },
    /** Values of one device while it is being set up: shows it alone for a moment. */
    identify(id, actor) {
      if (control.state() === "foh") fail("foh_active");
      const fixture = light.fixtures.find(item => item.id === id);
      if (!fixture) fail("not_found");
      const frames = new Map(Object.entries(light.frames(item => ({level: item.id === id ? 100 : 0}), 100)).map(([key, levels]) => [Number(key), levels])), current = wished();
      const levels = [...current.get(fixture.universe)];
      for (const address of occupied(fixture)) levels[address - 1] = frames.get(fixture.universe)[address - 1];
      fader.to(fixture.universe, levels, 0.2, light.fades.get(fixture.universe));
      setTimeout(() => { if (!closed && control.sends(fixture.universe)) apply(0.4); }, 1500).unref?.();
      log({area: "config", message: `Gerät „${fixture.name}“ gezeigt`, actor: name(actor)});
    },

    // ---- Patch ----
    checkUniverse(item) {
      const own = {...item, id: Number(item.id)};
      if (own.protocol === "artnet" && own.mode === "multicast") fail("invalid_request", "Art-Net braucht eine feste IP-Adresse.");
      if (own.mode !== "multicast" && !/^(?:(?:1?\d?\d|2[0-4]\d|25[0-5])\.){3}(?:1?\d?\d|2[0-4]\d|25[0-5])$/.test(own.host ?? "")) fail("invalid_request", "Trage die IP-Adresse des DMX-Gateways ein.");
      const first = Number((own.host ?? "").split(".")[0]);
      if (own.mode !== "multicast" && (first < 1 || first > 223)) fail("invalid_request", "Trage die IP-Adresse des DMX-Gateways ein.");
      if (own.address > (own.protocol === "artnet" ? 32767 : 63999) || own.address < (own.protocol === "sacn" ? 1 : 0)) fail("invalid_request", "Diese Universumsnummer gibt es bei diesem Protokoll nicht.");
      if (cached.output.protected.some(entry => entry.protocol === own.protocol && entry.address === own.address && (own.mode === "multicast" || !entry.host || entry.host === own.host))) fail("protected_output");
      if (universes().some(other => Number(other.id) !== own.id && outputKey(other) === outputKey(own))) fail("conflict", "Dieser DMX-Ausgang ist schon einem anderen Universum zugeordnet.");
      return own;
    },
    /** Checks a device and returns it in the form that is stored. */
    checkFixture(input, others = store.list("fixture").filter(item => item.id !== input.id)) {
      const raw = {x: 50, y: 36, channels: Array(9).fill(null), profileRef: null, ...input};
      if (!raw.profileRef && input.profile !== "custom" && input.profile !== "moving") { try { raw.channels = profileChannels(raw.profile, raw.start); } catch (error) { fail("invalid_request", error.message); } raw.start = null; }
      const fixture = normalizeFixture(raw);
      if (!fixture) fail("invalid_request", "Das Gerät enthält ungültige Angaben.");
      if (fixture.profileRef) {
        const stored = store.get("profile", profileKey(fixture.profileRef.id, fixture.profileRef.revision));
        if (!stored) fail("invalid_request", "Das Geräteprofil fehlt.");
        if (!stored.profile.modes.some(mode => mode.id === fixture.profileRef.modeId)) fail("invalid_request", "Diesen Modus gibt es bei dem Gerät nicht.");
        if (!fixture.start) fail("invalid_request", "Trage die DMX-Adresse ein.");
        bindDefinition(fixture, stored.profile);
      }
      try { assertSafeProfiles([fixture]); } catch (error) { fail("unsafe_fixture", error.message); }
      try { validateRig([...boundFixtures(others), fixture], universes().map(item => ({id: Number(item.id)}))); } catch (error) { fail("conflict", error.message); }
      return fixture;
    },
    saveProfile(input) {
      let profile;
      try { profile = normalizeProfile(input); } catch (error) { fail("invalid_request", `Das Geräteprofil ist ungültig: ${String(error.message).split("\n")[0]}`); }
      const id = profileKey(profile.id, profile.revision);
      store.put("profile", {id, profile});
      return {id, profile};
    },
    /** Devices and scenes of a PGB Light project. Known ones are updated; names, order and releases set here stay. */
    importDesk(data, actor) {
      const result = {fixtures: {added: 0, updated: 0, skipped: []}, scenes: {added: 0, updated: 0}, universes: 0};
      store.transaction(() => {
        for (const profile of data.profiles) room.saveProfile(profile);
        for (const item of data.universes ?? []) {
          const same = universes().find(other => outputKey(other) === outputKey(item));
          if (same || store.get("universe", item.id)) continue;
          store.put("universe", {name: `Universum ${item.id}`, priority: 100, enabled: true, mode: "unicast", ...room.checkUniverse(item), id: String(item.id)});
          result.universes += 1;
        }
        const incoming = new Set(data.fixtures.map(item => item.id));
        for (const item of data.fixtures) {
          const known = store.get("fixture", item.id);
          try {
            const others = store.list("fixture").filter(other => other.id !== item.id && !(incoming.has(other.id) && !result.fixtures[other.id]));
            const raw = {...item, ...(known ? {name: known.name} : {})}, fixture = normalizeFixture(raw);
            if (!fixture) fail("invalid_request", "ungültige Angaben");
            const checked = fixture.profileRef ? room.checkFixture(fixture, others) : checkManual(fixture, others);
            store.put("fixture", {...checked, profileRef: checked.profileRef});
            result.fixtures[known ? "updated" : "added"] += 1;
          } catch (error) { result.fixtures.skipped.push({name: item.name, reason: error.message}); }
        }
        const usable = new Set(store.list("fixture").map(item => item.id));
        for (const scene of data.scenes) {
          const known = store.list("scene").find(item => item.source?.project === data.project && item.source.key === scene.key);
          const looks = Object.fromEntries(Object.entries(scene.looks).filter(([id]) => usable.has(id)).flatMap(([id, value]) => { const clean = normalizeLight(value); return clean ? [[id, {...clean, effect: null, pixelEffect: undefined}]] : []; }));
          if (known) { store.put("scene", {...known, looks}); result.scenes.updated += 1; }
          else { store.add("scene", {...sceneDefaults, name: scene.name, symbol: scene.symbol ?? "light", color: scene.color ?? null, fade: scene.fade ?? null, looks, source: {project: data.project, key: scene.key}}); result.scenes.added += 1; }
        }
      });
      room.refresh(); if (state.scene) room.sceneChanged(state.scene);
      log({area: "config", message: `Aus PGB Light übernommen: ${result.fixtures.added + result.fixtures.updated} Geräte, ${result.scenes.added + result.scenes.updated} Szenen`, actor: name(actor), details: result});
      changed("scenes", "devices");
      return result;
    }
  };
  function checkManual(fixture, others) {
    try { assertSafeProfiles([fixture]); } catch (error) { fail("unsafe_fixture", error.message); }
    try { validateRig([...boundFixtures(others), fixture], universes().map(item => ({id: Number(item.id)}))); } catch (error) { fail("conflict", error.message); }
    return fixture;
  }
  const deskKey = (item, keys) => { const key = keys.find(entry => entry.protocol === item.protocol && entry.address === item.address && (item.mode === "multicast" || entry.host === item.host)); return `${key.protocol}:${key.host}:${key.address}`; };
  function mirror(lease, frames) {
    for (const [key, levels] of Object.entries(frames)) {
      const [protocol, host, address] = key.split(":"), item = enabled().find(entry => entry.protocol === protocol && entry.address === Number(address) && (entry.mode === "multicast" || entry.host === host));
      if (item && lease.universes.includes(Number(item.id))) { fader.jump(Number(item.id), levels); framesDirty = true; }
    }
  }
  // A slider sends many values; the history gets one line when it has come to rest.
  const settling = new Map();
  function settled(key, work) { clearTimeout(settling.get(key)); const timer = setTimeout(() => { settling.delete(key); if (!closed) work(); }, 1200); timer.unref?.(); settling.set(key, timer); }
  return room;
}

export const sceneDefaults = Object.freeze({kind: "scene", name: "Neue Szene", symbol: "light", color: null, description: "", nameEn: "", descriptionEn: "", fade: null, brightness: 100, levels: {}, looks: {}, autoOff: null, panels: [], confirm: false, hidden: false, source: null});
export const panelDefaults = Object.freeze({kind: "panel", name: "iPad", room: "", scenes: [], zones: [], functions: {scenes: true, brightness: true, zones: true, color: true, off: true, autoOff: true}, maxBrightness: 100, locked: false, appearance: "auto", tileSize: "large", display: null, token: null, lastSeen: null});
