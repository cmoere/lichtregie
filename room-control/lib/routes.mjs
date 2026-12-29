// All functions of the API in one table. The server reads it to check and answer requests, the documentation is made from it.
import {fail} from "./errors.mjs";
import {roles, scopes} from "./auth.mjs";
import {validate} from "./schema.mjs";
import {eventOut, isFlat, panelIn, panelOut, sceneIn, sceneOut, settingsIn, settingsOut, zoneIn, zoneOut, zoneSetup} from "./contract.mjs";
import {defaultSettings, panelDefaults, sceneDefaults, merge} from "./room.mjs";

const text = (max = 80, extra = {}) => ({type: "string", maxLength: max, ...extra}), needed = (max = 80) => text(max, {minLength: 1});
const id = text(128, {minLength: 1, pattern: "^[A-Za-z0-9][A-Za-z0-9_.:-]*$"}), idOrNull = {...id, type: ["string", "null"]};
const percent = {type: "number", minimum: 0, maximum: 100}, seconds = {type: "number", minimum: 0, maximum: 600}, bool = {type: "boolean"};
const color = {type: ["string", "null"], pattern: "^#[0-9a-fA-F]{6}$"}, white = {type: ["number", "null"], minimum: 0, maximum: 1};
const minutes = {type: ["integer", "null"], minimum: 0, maximum: 1440};
const object = (properties, required = []) => ({type: "object", additionalProperties: false, properties, ...(required.length ? {required} : {})});
const list = (items, maxItems = 500) => ({type: "array", items, maxItems}), ids = {...list(id), uniqueItems: true};
const any = {type: "object", additionalProperties: true, maxProperties: 5000};
const levels = {type: "array", items: {type: "integer", minimum: 0, maximum: 255}, minItems: 512, maxItems: 512};
const frames = {type: "object", additionalProperties: levels, maxProperties: 64, description: "Schlüssel „Protokoll:Adresse:Universum“, Wert: 512 DMX-Werte"};
const zoneLight = object({level: percent, color, white});
const light = object({level: percent, color: text(7), pan: percent, tilt: percent, zoom: percent, gobo: {type: "integer", minimum: 0, maximum: 255}, shutter: {type: "integer", minimum: 0, maximum: 255},
  values: {type: "object", additionalProperties: {type: "integer", minimum: 0, maximum: 65535}, maxProperties: 512}, effect: {type: ["object", "null"], additionalProperties: true}, pixelEffect: {type: ["object", "null"], additionalProperties: true}}, ["level", "color"]);
const scene = {name: needed(60), nameEn: text(60), symbol: text(40), color, description: text(200), descriptionEn: text(200), kind: {type: "string", enum: ["scene", "off"]}, fade: {...seconds, type: ["number", "null"]}, brightness: percent, levels: {type: "object", additionalProperties: zoneLight, maxProperties: 200, description: "Licht je Bereich"},
  looks: {type: "object", additionalProperties: light, maxProperties: 512}, autoOff: minutes, panels: {...ids, description: "Leer: auf allen iPads"}, confirm: bool, hidden: bool,
  id, icon: text(40), visible: bool, zones: {...ids, description: "Kurzform von levels: diese Bereiche sind an"}};
const zone = {name: needed(60), nameEn: text(60), roomId: idOrNull, room: {...text(60), description: "Name des Raums (statt roomId)"}, symbol: text(40), icon: text(40), fixtures: ids, groups: ids, visible: bool, colorable: bool, duringFoh: bool, maxLevel: percent};
const zoneState = {on: bool, level: percent, brightness: {...percent, description: "Gleichbedeutend mit level"}, color, white, fade: seconds, panelId: id, id, universe: {type: "integer", minimum: 1, maximum: 63999}};
const functions = object(Object.fromEntries(Object.keys(panelDefaults.functions).map(name => [name, bool])));
const notices = {type:"array",maxItems:20,items:object({
  match:needed(240),icon:text(16),title:needed(80),subtitle:text(120),description:needed(600),
  titleEn:text(80),subtitleEn:text(120),descriptionEn:text(600)
},["match","title","description"])};
const panel = {notices,name: needed(60), room: text(60), scenes: {...ids, description: "Leer: alle freigegebenen Szenen"}, zones: ids, functions, maxBrightness: percent, locked: bool, appearance: {type: "string", enum: ["auto", "light", "dark"]}, tileSize: {type: "string", enum: ["large", "medium"]},
  id, enabled: bool, brightness: bool, zoneControl: bool, theme: {type: "string", enum: ["auto", "light", "dark"]},
  display: {type: ["object", "null"], additionalProperties: false, description: "Anzeige des iPads: Abdunkeln und Kalenderraum. Ändert nie das Raumlicht.", properties: {enabled: bool, roomId: text(120), roomName: text(100), eventBrightness: {type: "number", minimum: 20, maximum: 100}, standbyBrightness: {type: "number", minimum: 8, maximum: 100},
    beforeMinutes: {type: "number", minimum: 0, maximum: 180}, afterMinutes: {type: "number", minimum: 0, maximum: 180}, idleSeconds: {type: "number", minimum: 15, maximum: 600}, updatedAt: {type: "number", minimum: 0}, panelId: text(128)}}};
const channel = {type: ["integer", "null"], minimum: 1, maximum: 512};
const fixture = {name: needed(40), universe: {type: "integer", minimum: 1, maximum: 64}, start: channel, profile: {type: "string", enum: ["dimmer", "rgb", "dimmerRgb", "rgbDimmer", "custom", "moving"]}, channels: {type: "array", items: channel, maxItems: 9},
  profileRef: {type: ["object", "null"], additionalProperties: false, properties: {id, revision: {type: "integer", minimum: 1}, modeId: id}, required: ["id", "revision", "modeId"]}, location: text(80), notes: text(240)};
const universe = {name: needed(50), protocol: {type: "string", enum: ["sacn", "artnet"]}, mode: {type: "string", enum: ["unicast", "multicast"]}, host: text(45), address: {type: "integer", minimum: 0, maximum: 63999}, priority: {type: "integer", minimum: 1, maximum: 200}, enabled: bool};
const time = text(5, {pattern: "^([01]\\d|2[0-3]):[0-5]\\d$"});
const schedule = {name: needed(60), enabled: bool, days: {type: "array", items: {type: "integer", minimum: 0, maximum: 6}, uniqueItems: true, maxItems: 7, description: "0 = Sonntag … 6 = Samstag"}, date: {type: ["string", "null"], pattern: "^\\d{4}-\\d\\d-\\d\\d$"}, time,
  action: {type: "string", enum: ["scene", "off", "lock", "unlock"]}, scene: idOrNull, fade: {...seconds, type: ["number", "null"]}};
const protocolOutput = object({protocol: universe.protocol, host: text(45), address: universe.address, name: text(60)}, ["protocol", "address"]);
const hostName = text(100, {minLength: 1, pattern: "^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$"});
export const settingsSchema = object({
  general: object({name: needed(60), contact: text(120)}),
  fades: object({scene: seconds, off: seconds, adjust: {type: "number", minimum: 0, maximum: 10}}),
  control: object({heartbeatTimeout: {type: "integer", minimum: 2, maximum: 60}, fallback: {type: "string", enum: ["hold", "previous", "scene", "silent"]}, fallbackScene: idOrNull, fallbackFade: seconds,
    afterRelease: {type: "string", enum: ["hold", "previous", "scene"]}, releaseScene: idOrNull, releaseFade: seconds, panelsDuringFoh: {type: "string", enum: ["locked", "partial"]}, fohPriority: {type: "integer", minimum: 1, maximum: 200}}),
  start: object({mode: {type: "string", enum: ["restore", "scene", "off"]}, scene: idOrNull, fade: seconds}),
  autoOff: object({minutes: {type: "integer", minimum: 0, maximum: 1440}, warn: {type: "integer", minimum: 0, maximum: 60}}),
  output: object({networkInterface: text(45), protected: list(protocolOutput, 64)}),
  network: object({name: text(40, {minLength: 1, pattern: "^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$"}), extraNames: list(hostName, 10), allowedOrigins: list(text(200, {pattern: "^https://[a-z0-9.-]+(:\\d+)?$"}), 10)}),
  time: object({zone: needed(60)}),
  backup: object({daily: bool, keep: {type: "integer", minimum: 1, maximum: 60}})
});

const flatSettings = object({room: needed(60), defaultScene: text(128), startup: {type: "string", enum: ["last", "default", "off"]}, fade: seconds, autoOff: {type: "integer", minimum: 1, maximum: 1440}, autoOffEnabled: bool, protocol: {type: "string", enum: ["sACN", "Art-Net"]}, universe: universe.address, host: text(45),
  priority: {type: "integer", minimum: 0, maximum: 200}, fohPriority: {type: "integer", minimum: 0, maximum: 200}, theme: text(10)});
const examples = {scene: {name: "Gottesdienst", symbol: "church", color: "#e0a030", fade: 3, brightness: 80, levels: {saal: {level: 80, color: null, white: null}}}};
const clean = {panel: panelOut, key: ({token, ...item}) => item, fixture: item => item, scene: item => item};
const show = (kind, item) => (clean[kind] ?? (value => value))(item);

export function createRoutes(app) {
  const {store, room, auth} = app, routes = [];
  /** scope: "public" (no sign-in) or one of the scopes. people: only for signed-in persons and keys, never for an iPad. */
  const add = (method, path, scope, tag, summary, handler, more = {}) => routes.push({method, path, scope, tag, summary, handler, status: method === "POST" && more.created ? 201 : 200, ...more});
  const get = (kind, key) => store.get(kind, key) ?? fail("not_found");
  const actorName = actor => actor?.name ?? "";
  const configLog = (actor, message, details = null) => room.log({area: "config", message, actor: actorName(actor), details});
  const state = actor => ({state: room.view(actor)});

  // ---- Status ----
  add("GET", "/ping", "public", "System", "Ist der Server da?", () => ({service: "pgb-light-room-control", api: 1, version: app.version, name: room.settings().general.name, setupUrl: app.setupUrl(), setup: auth.needsSetup()}), {cors: true});
  add("GET", "/status", "read", "System", "Aktueller Zustand: Szene, Helligkeit, Bereiche, wer steuert, Sperre", ({actor}) => ({version: app.version, name: room.settings().general.name, ...room.view(actor)}));
  add("GET", "/system", "read", "System", "Zustand des Servers: DMX-Ausgabe, Netzwerk, Last, verbundene Geräte, Probleme", () => app.system(), {people: true});
  add("GET", "/openapi.json", "public", "System", "Diese Beschreibung als OpenAPI 3.1", () => app.openapi());
  add("GET", "/logs", "config", "System", "Fehlerprotokoll und Bedienhistorie (180 Tage, Bedienungen am iPad 30 Tage)", ({query}) => { const since = query.since ? Date.parse(query.since) : undefined; if (Number.isNaN(since)) fail("invalid_request", "since: ungültiger Zeitpunkt"); const entries = store.logs({...query, since, ...(query.area || query.since ? {} : {not: "panel"})}); return {entries, ...(query.since ? {logs: store.logs({since: Math.max(since, Date.now() - 30 * 86400000), area: "panel", limit: 5000}).map(eventOut)} : {})}; }, {people: true,
    query: object({level: {type: "string", enum: ["info", "warning", "error", "problems"]}, area: {type: "string", enum: ["system", "operation", "control", "config", "network", "security", "panel"]}, since: text(40), before: {type: "integer", minimum: 1}, search: text(80), limit: {type: "integer", minimum: 1, maximum: 500}})});

  add("POST", "/logs/events", "control", "System", "Bedienungen an einem iPad ins Protokoll übernehmen", ({body, actor}) => {
    let saved = 0;
    for (const event of body.events) {
      if (store.hasEvent(event.id)) continue;
      store.log({area: "panel", message: event.text, actor: actorName(actor), details: {eventId: event.id, textEn: event.textEn ?? "", action: event.action ?? "", targetId: event.targetId, panelId: actor.id}}); saved += 1;
    }
    return {saved};
  }, {body: object({events: list(object({id: text(80, {minLength: 1}), text: needed(300), textEn: text(300), detail: text(120), source: text(20), kind: text(20), action: text(40), targetId: text(128), panelId: text(128), time: text(40), icon: text(20)}, ["id", "text"]), 50)}, ["events"]), example: {events: [{id: "m1x2", text: "Lichtszene gewählt: Gottesdienst", action: "activate"}]}});

  // ---- Light ----
  add("GET", "/scenes", "read", "Szenen", "Alle Szenen in der eingestellten Reihenfolge", ({actor}) => ({scenes: visibleScenes(actor)}));
  add("GET", "/scenes/{id}", "read", "Szenen", "Eine Szene", ({params, actor}) => visibleScenes(actor).find(item => item.id === params.id) ?? fail("not_found"));
  add("POST", "/scenes/{id}/activate", "control", "Szenen", "Szene einschalten", ({params, body, actor}) => { room.activate(params.id, body, actor); return state(actor); }, {body: object({fade: seconds, brightness: percent, panelId: id}), optional: true, example: {fade: 3}});
  add("POST", "/scenes", "config", "Szenen", "Szene anlegen", ({body, actor}) => { const item = store.add("scene", {...structuredClone(sceneDefaults), ...freshId("scene", body.id), ...checkScene(sceneIn(body))}); configLog(actor, `Szene „${item.name}“ angelegt`); room.changed("scenes"); return shownScene(item); }, {body: object(scene, ["name"]), created: true, example: examples.scene});
  add("PATCH", "/scenes/{id}", "config", "Szenen", "Szene ändern", ({params, body, actor}) => {
    const before = get("scene", params.id), next = checkScene(sceneIn(body, before)), item = store.put("scene", {...before, ...next});
    configLog(actor, `Szene „${item.name}“ geändert`, {fields: Object.keys(body)});
    if (["levels", "looks", "kind"].some(name => name in next)) room.sceneChanged(item.id);
    room.changed("scenes"); return shownScene(item);
  }, {body: object(scene), example: {name: "Lobpreis", fade: 4}});
  add("POST", "/scenes/{id}/duplicate", "config", "Szenen", "Szene verdoppeln", ({params, actor}) => { const {id: old, source, ...rest} = get("scene", params.id); const item = store.add("scene", {...rest, source: null, name: `${rest.name.slice(0, 52)} Kopie`}); configLog(actor, `Szene „${rest.name}“ verdoppelt`); room.changed("scenes"); return shownScene(item); }, {created: true});
  add("POST", "/scenes/capture", "config", "Szenen", "Aktuelles Licht der Bereiche als neue Szene speichern", ({body, actor}) => {
    const now = room.state, from = now.scene && store.get("scene", now.scene);
    if (!now.on || now.held) fail("conflict", "Schalte zuerst eine Szene oder Bereiche ein.");
    const item = store.add("scene", {...sceneDefaults, name: body.name, brightness: now.brightness, levels: now.zones, looks: from?.looks ?? {}});
    configLog(actor, `Szene „${item.name}“ aus dem aktuellen Licht gespeichert`); room.changed("scenes"); return shownScene(item);
  }, {body: object({name: scene.name}, ["name"]), created: true, example: {name: "Bibelstunde"}});
  add("PUT", "/scenes/order", "config", "Szenen", "Reihenfolge der Szenen festlegen", ({body}) => { store.order("scene", body.ids); room.changed("scenes"); return {ids: store.list("scene").map(item => item.id)}; }, {body: object({ids}, ["ids"]), example: {ids: ["7d1f0a52", "a81c33e0"]}});
  add("PATCH", "/scenes/order", "config", "Szenen", "Reihenfolge der Szenen festlegen (gleichbedeutend mit PUT)", ({body}) => { store.order("scene", body.ids); room.changed("scenes"); return {ids: store.list("scene").map(item => item.id)}; }, {body: object({ids}, ["ids"]), example: {ids: ["7d1f0a52", "a81c33e0"]}});
  add("DELETE", "/scenes/{id}", "config", "Szenen", "Szene löschen", ({params, actor}) => {
    const item = get("scene", params.id), settings = room.settings();
    if ([settings.control.fallbackScene, settings.control.releaseScene, settings.start.scene].includes(item.id)) fail("in_use", "Diese Szene ist in den Einstellungen als Start- oder Ersatzszene gewählt.");
    if (store.list("schedule").some(entry => entry.scene === item.id)) fail("in_use", "Diese Szene wird in einem Zeitplan verwendet.");
    store.remove("scene", item.id); if (room.state.scene === item.id) room.state.scene = null;
    configLog(actor, `Szene „${item.name}“ gelöscht`); room.changed("scenes"); return {deleted: item.id};
  });
  add("PATCH", "/light", "control", "Licht", "Ein/Aus, Helligkeit und automatisches Ausschalten", ({body, actor}) => {
    if (body.on === true) room.on(body, actor);
    if (body.on === false) room.off(body, actor);
    if (body.brightness !== undefined) room.brightness(body.brightness, body, actor);
    if (body.autoOff !== undefined) room.autoOff({minutes: body.autoOff}, actor);
    return state(actor);
  }, {body: object({on: bool, brightness: percent, fade: seconds, autoOff: minutes, panelId: id}), example: {brightness: 60}});
  add("POST", "/blackout", "control", "Licht", "Alles ausschalten. Die Rückfrage gehört in die Oberfläche.", ({body, actor}) => { room.off(body, actor); return state(actor); }, {body: object({fade: seconds, panelId: id, confirm: bool}), optional: true, example: {fade: 4}});
  add("PATCH", "/brightness", "control", "Licht", "Gesamthelligkeit ändern", ({body, actor}) => { room.brightness(body.brightness, body, actor); return state(actor); }, {body: object({brightness: percent, fade: seconds, panelId: id}, ["brightness"]), example: {brightness: 60}});
  add("GET", "/zones", "read", "Bereiche", "Alle Bereiche mit ihrem aktuellen Licht", ({actor}) => ({zones: visibleZones(actor)}));
  add("GET", "/zones/{id}", "read", "Bereiche", "Ein Bereich", ({params, actor}) => visibleZones(actor).find(item => item.id === params.id) ?? fail("not_found"));
  add("PATCH", "/zones/{id}", "control", "Bereiche", "Licht eines Bereichs ändern – oder mit der Berechtigung „config“ den Bereich einrichten (Name, Geräte, Freigabe)", ({params, body, actor}) => {
    if (!zoneSetup.some(name => name in body)) { room.zone(params.id, {...body, level: body.level ?? body.brightness}, actor); return state(actor); }
    // A page that sends the whole area back does not mean to switch it.
    if (!actor.scopes.includes("config")) fail("forbidden");
    const before = get("zone", params.id), item = store.put("zone", {...before, ...checkZone({...zoneIn(body, before), ...roomOf(body)})});
    configLog(actor, `Bereich „${item.name}“ geändert`); room.refresh(); room.changed("zones"); return visibleZones(actor).find(entry => entry.id === item.id);
  }, {body: object({...zone, ...zoneState}), example: {level: 45, color: "#ffb060"}});
  add("POST", "/zones", "config", "Bereiche", "Bereich anlegen", ({body, actor}) => { const item = store.add("zone", {roomId: null, symbol: "light", fixtures: [], groups: [], visible: true, colorable: false, duringFoh: false, maxLevel: 100, ...freshId("zone", body.id), ...checkZone({...zoneIn(body), ...roomOf(body)})}); configLog(actor, `Bereich „${item.name}“ angelegt`); room.refresh(); room.changed("zones"); return visibleZones(actor).find(entry => entry.id === item.id); }, {body: object({...zone, ...zoneState}, ["name"]), created: true, example: {name: "Saal", fixtures: ["saal-1", "saal-2"]}});
  add("PUT", "/zones/order", "config", "Bereiche", "Reihenfolge der Bereiche festlegen", ({body}) => { store.order("zone", body.ids); room.changed("zones"); return {ids: store.list("zone").map(item => item.id)}; }, {body: object({ids}, ["ids"]), example: {ids: ["7d1f0a52", "a81c33e0"]}});
  add("DELETE", "/zones/{id}", "config", "Bereiche", "Bereich löschen", ({params, actor}) => {
    const item = get("zone", params.id);
    store.transaction(() => { store.remove("zone", item.id); for (const entry of store.list("scene")) if (entry.levels?.[item.id]) { delete entry.levels[item.id]; store.put("scene", entry); } });
    configLog(actor, `Bereich „${item.name}“ gelöscht`); room.refresh(); room.changed("zones", "scenes"); return {deleted: item.id};
  });

  // ---- Control ----
  add("GET", "/control/status", "read", "Steuerung", "Wer steuert das Licht, und ist die Bedienung gesperrt?", ({actor}) => { const {control, lock} = room.view(actor); return {control, lock}; });
  add("POST", "/control/lock", "config", "Steuerung", "Bedienung aller iPads sperren", ({body, actor}) => { room.lock(body, actor); return state(actor); }, {body: object({reason: text(120)}), optional: true, example: {reason: "Aufbau für Sonntag"}});
  add("POST", "/control/unlock", "config", "Steuerung", "Bedienung der iPads freigeben", ({actor}) => { room.unlock(actor); return state(actor); });
  add("POST", "/control/acquire", "foh", "Steuerung", "Lichtpult: Steuerung anfordern. Der Server sendet weiter, bis „confirm“ kommt.", ({body, actor}) => room.offer(body, actor), {body: object({outputs: list(protocolOutput, 64), force: bool}, ["outputs"]), example: {outputs: [{protocol: "sacn", host: "192.168.1.50", address: 1}]}});
  add("POST", "/control/confirm", "foh", "Steuerung", "Lichtpult: Ausgabe läuft, der Server verstummt", ({body, actor}) => { room.confirm(body.lease); return state(actor); }, {body: object({lease: text(80)}, ["lease"]), example: {lease: "…"}});
  add("POST", "/control/heartbeat", "foh", "Steuerung", "Lichtpult: Lebenszeichen mit dem letzten Bild (sonst über WebSocket)", ({body}) => { room.beat(body.lease, body.frames); return {ok: true}; }, {body: object({lease: text(80), frames}, ["lease"]), example: {lease: "…"}});
  add("POST", "/control/release", "foh", "Steuerung", "Steuerung zurückgeben. Ohne „lease“: von Hand, auch nach „takeover“.", ({body, actor}) => { if (body.lease) room.release(body.lease, body.frames); else room.revoke(actor); return state(actor); }, {body: object({lease: text(80), frames}), optional: true, example: {lease: "…"}});
  add("POST", "/control/takeover", "foh", "Steuerung", "Von Hand an ein Lichtpult übergeben, das diese Schnittstelle nicht kennt: Der Server verstummt, bis jemand „release“ aufruft.", ({actor}) => { room.takeover(actor); return state(actor); });
  add("POST", "/control/revoke", "config", "Steuerung", "Steuerung von Hand vom Lichtpult zurückholen", ({actor}) => { room.revoke(actor); return state(actor); });

  // ---- Devices and rooms ----
  add("GET", "/devices", "read", "Geräte", "Räume, Gruppen, Scheinwerfer, Universen und benutzte Geräteprofile", () => ({rooms: store.list("room"), groups: store.list("group"), fixtures: store.list("fixture").map(item => ({...item, problem: room.problems.find(problem => problem.id === item.id)?.message ?? null})), universes: store.list("universe").map(item => ({...item, id: Number(item.id)})),
    profiles: store.list("profile").map(({id: key, profile}) => ({key, id: profile.id, revision: profile.revision, manufacturer: profile.manufacturer, model: profile.model, type: profile.type, modes: profile.modes.map(mode => ({id: mode.id, name: mode.name, footprint: mode.footprint}))}))}), {people: true});
  add("POST", "/fixtures", "config", "Geräte", "Scheinwerfer anlegen", ({body, actor}) => { const item = store.add("fixture", room.checkFixture({profile: "dimmer", ...body, id: crypto.randomUUID()})); configLog(actor, `Gerät „${item.name}“ angelegt`); room.refresh(); room.changed("devices"); return item; }, {body: object(fixture, ["name", "universe"]), created: true, example: {name: "Saal 1", universe: 1, start: 1, profile: "dimmer"}});
  add("PATCH", "/fixtures/{id}", "config", "Geräte", "Scheinwerfer ändern (Name, Adresse, Universum)", ({params, body, actor}) => {
    const old = get("fixture", params.id), simple = !old.profileRef && !["custom", "moving"].includes(old.profile);
    const start = body.start ?? old.start ?? (simple ? Math.min(...old.channels.filter(Boolean)) : null);
    const item = store.put("fixture", {...room.checkFixture({...old, ...body, start, id: old.id})});
    configLog(actor, `Gerät „${item.name}“ geändert`, {fields: Object.keys(body)}); room.refresh(); room.changed("devices"); return item;
  }, {body: object(fixture), example: {start: 17}});
  add("POST", "/fixtures/{id}/identify", "config", "Geräte", "Scheinwerfer kurz aufleuchten lassen", ({params, actor}) => { room.identify(params.id, actor); return {ok: true}; });
  add("DELETE", "/fixtures/{id}", "config", "Geräte", "Scheinwerfer löschen", ({params, actor}) => {
    const item = get("fixture", params.id);
    store.transaction(() => { store.remove("fixture", item.id); for (const kind of ["zone", "group"]) for (const entry of store.list(kind)) if (entry.fixtures?.includes(item.id)) store.put(kind, {...entry, fixtures: entry.fixtures.filter(other => other !== item.id)}); });
    configLog(actor, `Gerät „${item.name}“ gelöscht`); room.refresh(); room.changed("devices", "zones"); return {deleted: item.id};
  });
  const simple = (kind, path, tag, one, many, properties, defaults, after) => {
    add("POST", `/${path}`, "config", tag, `${one} anlegen`, ({body, actor}) => { const item = store.add(kind, {...defaults, ...check(kind, body)}); configLog(actor, `${one} „${item.name}“ angelegt`); after?.(); room.changed("devices"); return item; }, {body: object(properties, ["name"]), created: true, example: {name: many}});
    add("PATCH", `/${path}/{id}`, "config", tag, `${one} ändern`, ({params, body, actor}) => { const item = store.put(kind, {...get(kind, params.id), ...check(kind, body)}); configLog(actor, `${one} „${item.name}“ geändert`); after?.(); room.changed("devices"); return item; }, {body: object(properties), example: {name: many}});
    add("DELETE", `/${path}/{id}`, "config", tag, `${one} löschen`, ({params, actor}) => { const item = get(kind, params.id); store.transaction(() => { for (const entry of store.list("zone")) { if (kind === "room" && entry.roomId === item.id) store.put("zone", {...entry, roomId: null}); if (kind === "group" && entry.groups?.includes(item.id)) store.put("zone", {...entry, groups: entry.groups.filter(other => other !== item.id)}); } store.remove(kind, item.id); }); configLog(actor, `${one} „${item.name}“ gelöscht`); after?.(); room.changed("devices", "zones"); return {deleted: item.id}; });
  };
  simple("room", "rooms", "Geräte", "Raum", "Gemeindesaal", {name: needed(60)}, {});
  simple("group", "groups", "Geräte", "Gerätegruppe", "Saallicht vorne", {name: needed(60), fixtures: ids}, {fixtures: []}, () => room.refresh());
  add("PUT", "/universes/{id}", "config", "Geräte", "DMX-Universum anlegen oder ändern (sACN oder Art-Net, Adresse, Priorität)", ({params, body, actor}) => {
    const number = Number(params.id);
    if (!Number.isInteger(number) || number < 1 || number > 64) fail("invalid_request", "Universen haben hier die Nummern 1 bis 64.");
    const old = store.get("universe", number), next = room.checkUniverse({name: `Universum ${number}`, mode: "unicast", host: "", priority: 100, enabled: true, ...old, ...body, id: String(number)});
    if (!next.protocol || next.address === undefined) fail("invalid_request", "Wähle Protokoll und Universumsnummer.");
    store.put("universe", {...next, id: String(number)});
    configLog(actor, `Universum ${number} eingestellt`, body); room.refresh(); app.monitor?.refresh(); room.changed("devices"); return next;
  }, {body: object(universe), example: {name: "Saal", protocol: "sacn", mode: "unicast", host: "192.168.1.50", address: 1, priority: 100}});
  add("DELETE", "/universes/{id}", "config", "Geräte", "DMX-Universum löschen", ({params, actor}) => { get("universe", params.id); if (store.list("fixture").some(item => item.universe === Number(params.id))) fail("in_use", "In diesem Universum sind noch Geräte."); store.remove("universe", params.id); configLog(actor, `Universum ${params.id} gelöscht`); room.refresh(); room.changed("devices"); return {deleted: params.id}; });
  add("GET", "/profiles", "config", "Geräte", "Geräteprofile suchen (Bibliothek von PGB Light)", async ({query}) => app.catalogue.search(query.search ?? "", query.limit ?? 40), {query: object({search: text(80), limit: {type: "integer", minimum: 1, maximum: 100}}), people: true});
  add("POST", "/profiles", "config", "Geräte", "Geräteprofil übernehmen: aus der Bibliothek (catalogue) oder als vollständiges Profil (profile)", async ({body, actor}) => { const saved = room.saveProfile(body.profile ?? await app.catalogue.get(body.catalogue ?? "") ?? fail("not_found")); configLog(actor, `Geräteprofil „${saved.profile.manufacturer} ${saved.profile.model}“ übernommen`); room.changed("devices"); return {key: saved.id, id: saved.profile.id, revision: saved.profile.revision, modes: saved.profile.modes.map(mode => ({id: mode.id, name: mode.name, footprint: mode.footprint}))}; }, {body: object({catalogue: text(300), profile: any}), created: true, large: true, example: {catalogue: "…"}});
  add("POST", "/import/pgb-light", "config", "Geräte", "Geräte, Profile und Szenen aus einem PGB-Light-Projekt übernehmen", ({body, actor}) => room.importDesk(body, actor), {large: true, body: object({project: needed(120), profiles: list(any, 256), fixtures: list(any, 512),
    universes: list(object({id: fixture.universe, protocol: universe.protocol, mode: universe.mode, host: universe.host, address: universe.address, name: universe.name}, ["id", "protocol", "address"]), 64), scenes: list(object({key: text(128), name: needed(60), symbol: scene.symbol, color, fade: scene.fade, looks: scene.looks}, ["key", "name", "looks"]), 200)}, ["project", "profiles", "fixtures", "scenes"]), example: {project: "Gottesdienst", profiles: [], fixtures: [], scenes: []}});

  // ---- Schedules ----
  add("GET", "/schedules", "read", "Zeitpläne", "Alle Zeitpläne", () => ({schedules: store.list("schedule")}), {people: true});
  add("POST", "/schedules", "config", "Zeitpläne", "Zeitplan anlegen", ({body, actor}) => { const item = store.add("schedule", {enabled: true, days: [], date: null, scene: null, fade: null, ...checkSchedule(body)}); configLog(actor, `Zeitplan „${item.name}“ angelegt`); room.changed("schedules"); return item; }, {body: object(schedule, ["name", "time", "action"]), created: true, example: {name: "Abends aus", days: [0, 1, 2, 3, 4, 5, 6], time: "23:30", action: "off"}});
  add("PATCH", "/schedules/{id}", "config", "Zeitpläne", "Zeitplan ändern", ({params, body, actor}) => { const item = store.put("schedule", checkSchedule({...get("schedule", params.id), ...body})); configLog(actor, `Zeitplan „${item.name}“ geändert`); room.changed("schedules"); return item; }, {body: object(schedule), example: {enabled: false}});
  add("DELETE", "/schedules/{id}", "config", "Zeitpläne", "Zeitplan löschen", ({params, actor}) => { const item = get("schedule", params.id); store.remove("schedule", item.id); configLog(actor, `Zeitplan „${item.name}“ gelöscht`); room.changed("schedules"); return {deleted: item.id}; });

  // ---- Settings ----
  add("GET", "/settings", "read", "Einstellungen", "Alle Einstellungen", () => settingsView(), {people: true});
  add("PATCH", "/settings", "config", "Einstellungen", "Einstellungen ändern; nur die genannten Felder. Gruppiert wie in der Antwort, oder flach wie unter „settings“.", ({body: sent, actor}) => {
    let body = sent;
    if (isFlat(sent)) {
      const {settings, output} = settingsIn(sent);
      if ((sent.fohPriority ?? room.settings().control.fohPriority) <= (output.priority ?? 0)) fail("invalid_request", "Die FOH-Priorität muss über der Room-Control-Priorität liegen.");
      const first = store.list("universe")[0], wished = {...first, ...output, priority: Math.max(1, output.priority ?? first?.priority ?? 100)};
      if (Object.keys(output).length && wished.host && ["protocol", "address", "host", "priority"].some(name => first?.[name] !== wished[name])) store.put("universe", {name: "Universum 1", mode: "unicast", enabled: true, ...wished, ...room.checkUniverse({mode: "unicast", ...wished, id: Number(first?.id ?? 1)}), id: String(first?.id ?? 1)});
      validate(settingsSchema, body = settings);
    }
    for (const key of [body.control?.fallbackScene, body.control?.releaseScene, body.start?.scene]) if (key) get("scene", key);
    if (body.time?.zone) { try { new Intl.DateTimeFormat("de", {timeZone: body.time.zone}); } catch { fail("invalid_request", "Diese Zeitzone gibt es nicht."); } }
    if ((body.network || body.output) && !actor.scopes.includes("admin")) fail("forbidden", "Netzwerk und Ausgänge ändert nur ein Administrator.");
    const next = merge(store.setting("settings") ?? {}, body), full = merge(defaultSettings, next);
    if (body.output?.protected && store.list("universe").some(item => full.output.protected.some(entry => entry.protocol === item.protocol && entry.address === item.address && (!entry.host || item.mode === "multicast" || entry.host === item.host)))) fail("conflict", "Ein gesperrter Ausgang wird gerade von einem Universum benutzt. Lösche zuerst das Universum.");
    store.save("settings", next); configLog(actor, "Einstellungen geändert", body);
    room.refresh(); app.settingsChanged?.(body); room.changed("settings", "devices"); return settingsView();
  }, {body: {anyOf: [settingsSchema, flatSettings]}, example: {control: {fallback: "hold", heartbeatTimeout: 4}, autoOff: {minutes: 180}}});

  // ---- iPads ----
  add("GET", "/panel", "read", "iPads", "Für ein iPad: eigene Einstellungen, sichtbare Szenen und Bereiche, Zustand", ({actor}) => {
    if (actor.kind !== "panel") fail("forbidden", "Nur für verbundene iPads.");
    return {panel: ownPanel(actor), title: room.settings().general.name, contact: room.settings().general.contact, scenes: visibleScenes(actor), zones: visibleZones(actor), rooms: store.list("room"), state: room.view(actor)};
  });
  add("GET", "/room/status", "read", "iPads", "Alles, was eine iPad-Seite braucht, in einer Antwort (zum regelmäßigen Abfragen)", ({actor, query}) => {
    if (actor.kind !== "panel") fail("forbidden", "Nur für verbundene iPads.");
    if (query.panelId && query.panelId !== actor.id) fail("forbidden", "Der Zugang gehört zu einem anderen iPad.");
    return {...room.view(actor), scenes: visibleScenes(actor), zones: visibleZones(actor), panel: ownPanel(actor)};
  }, {query: object({panelId: text(128)})});
  add("GET", "/panels", "config", "iPads", "iPads (panels) und verbundene Lichtpulte (desks)", () => { const all = store.list("panel").map(item => ({...show("panel", item), online: app.online(item.id)})); return {panels: all.filter(item => item.kind !== "desk"), desks: all.filter(item => item.kind === "desk").map(({id: key, name, created, lastSeen, paired, online}) => ({id: key, name, created, lastSeen, paired, online}))}; }, {people: true});
  add("POST", "/panels", "config", "iPads", "iPad anlegen; danach mit „pairing“ verbinden", ({body, actor}) => { const item = store.add("panel", {...structuredClone(panelDefaults), ...freshId("panel", body.id), ...checkPanel(panelIn(body, panelDefaults)), created: Date.now()}); configLog(actor, `iPad „${item.name}“ angelegt`); room.changed("panels"); return show("panel", item); }, {body: object(panel, ["name"]), created: true, example: {name: "Eingang Saal", room: "Foyer", maxBrightness: 90}});
  add("PATCH", "/panels/{id}", "config", "iPads", "iPad einstellen: Name, Szenen, Funktionen, Helligkeitsgrenze, Sperre", ({params, body, actor}) => { const old = get("panel", params.id), item = store.put("panel", {...old, ...checkPanel(panelIn(body, old))}); configLog(actor, `iPad „${item.name}“ geändert`, body); room.changed("panels"); app.pushState(); return show("panel", item); }, {body: object(panel), example: {locked: true}});
  add("DELETE", "/panels/{id}", "config", "iPads", "iPad oder Lichtpult entfernen; der Zugang gilt sofort nicht mehr", ({params, actor}) => { const item = get("panel", params.id); store.remove("panel", item.id); if (room.control.lease?.device === item.id) room.revoke(actor); app.disconnect(item.id); room.log({area: "security", message: `Zugang von „${item.name}“ entfernt`, actor: actorName(actor)}); room.changed("panels"); return {deleted: item.id}; });
  add("POST", "/panels/{id}/pairing", "admin", "iPads", "Einmal-Code zum Verbinden eines iPads (10 Minuten gültig). Ein altes Gerät verliert beim Verbinden den Zugang.", async ({params}) => { const item = get("panel", params.id); return {...auth.pairingCode({kind: "panel", panel: item.id}), url: `${app.origin()}/licht`, setupUrl: app.setupUrl(), qr: await app.qr(app.setupUrl())}; });
  add("POST", "/panels/{id}/token", "admin", "iPads", "Gerätetoken für eine eigene iPad-Seite (Bearer). Er wird nur einmal angezeigt; ein altes Gerät verliert den Zugang.", ({params, actor}) => {
    const item = get("panel", params.id), {token, hash} = auth.redeem(auth.pairingCode({kind: "panel", panel: item.id}).code);
    app.disconnect(item.id); store.put("panel", {...item, token: hash}); room.log({area: "security", message: `Gerätetoken für „${item.name}“ erstellt`, actor: actorName(actor)}); room.changed("panels");
    return {id: item.id, token};
  });
  add("POST", "/panels/{id}/revoke", "admin", "iPads", "Zugang eines iPads sperren, Einstellungen behalten", ({params, actor}) => { const item = get("panel", params.id); store.put("panel", {...item, token: null}); app.disconnect(item.id); room.log({area: "security", message: `Zugang von „${item.name}“ widerrufen`, actor: actorName(actor)}); room.changed("panels"); return {revoked: item.id}; });
  add("POST", "/desks/pairing", "admin", "iPads", "Einmal-Code zum Verbinden von PGB Light", () => ({...auth.pairingCode({kind: "desk"}), address: app.origin(), fingerprint: app.certificates().fingerprint}));
  add("POST", "/pair", "public", "Anmeldung", "iPad oder PGB Light mit dem Einmal-Code verbinden", ({body, reply}) => {
    const {target, token, hash} = auth.redeem(body.code);
    let item;
    if (target.kind === "panel") { item = get("panel", target.panel); app.disconnect(item.id); store.put("panel", {...item, token: hash, lastSeen: Date.now()}); if (!body.bearer) reply.cookie("pgb_panel", token, 400 * 86400); }
    else item = store.add("panel", {kind: "desk", name: body.name?.trim() || "PGB Light", token: hash, created: Date.now(), lastSeen: Date.now()});
    room.log({area: "security", message: `„${item.name}“ verbunden`, actor: item.name}); room.changed("panels");
    return {id: item.id, name: item.name, kind: target.kind, ...(target.kind === "desk" || body.bearer ? {token} : {})};
  }, {strict: true, body: object({code: text(20, {minLength: 8}), name: text(60), bearer: {...bool, description: "Token in der Antwort statt als Cookie"}}, ["code"]), example: {code: "1234 5678"}, note: "Ein iPad bekommt seinen Zugang als geschütztes Cookie oder mit „bearer“ als „token“, PGB Light immer als „token“."});
  add("POST", "/unpair", "read", "Anmeldung", "Dieses iPad abmelden", ({actor, reply}) => { if (actor.kind !== "panel") fail("forbidden"); store.put("panel", {...get("panel", actor.id), token: null}); reply.cookie("pgb_panel", "", 0); app.disconnect(actor.id); room.changed("panels"); return {ok: true}; });

  // ---- People and keys ----
  add("GET", "/auth/session", "public", "Anmeldung", "Wer ist angemeldet?", ({actor}) => ({setup: auth.needsSetup(), actor: actor ? {kind: actor.kind, id: actor.id, name: actor.name, role: actor.role ?? null, scopes: actor.scopes} : null}));
  add("POST", "/auth/setup", "public", "Anmeldung", "Ersten Administrator anlegen (Einrichtungscode vom Server)", ({body, reply}) => { const {user, token} = auth.setup(body); app.setupDone?.(); reply.cookie("pgb_session", token, 12 * 3600); room.log({area: "security", message: "Erster Administrator angelegt", actor: user.name}); return {user}; }, {strict: true, body: object({code: text(20), name: needed(40), password: text(200)}, ["code", "name", "password"]), example: {code: "1234-5678", name: "technik", password: "ein-eigenes-Passwort"}});
  add("POST", "/auth/login", "public", "Anmeldung", "Anmelden; die Sitzung gilt 12 Stunden", ({body, reply}) => {
    try { const {user, token} = auth.login(body); if (!body.bearer) reply.cookie("pgb_session", token, 12 * 3600); room.log({area: "security", message: "Angemeldet", actor: user.name}); return {user, ...(body.bearer ? {token} : {})}; }
    catch (error) { if (error.code === "wrong_login") room.log({level: "warning", area: "security", message: "Anmeldung fehlgeschlagen", actor: body.name}); throw error; }
  }, {strict: true, body: object({name: needed(40), password: text(200), bearer: {...bool, description: "Token in der Antwort statt als Cookie"}}, ["name", "password"]), example: {name: "technik", password: "ein-eigenes-Passwort"}});
  add("POST", "/auth/logout", "public", "Anmeldung", "Abmelden", ({token, reply}) => { if (token) auth.logout(token); reply.cookie("pgb_session", "", 0); return {ok: true}; });
  add("GET", "/users", "admin", "Benutzer", "Alle Benutzer", () => ({users: auth.users(), roles}));
  add("POST", "/users", "admin", "Benutzer", "Benutzer anlegen", ({body, actor}) => { const user = auth.addUser(body); room.log({area: "security", message: `Benutzer „${user.name}“ angelegt`, actor: actorName(actor)}); room.changed("users"); return user; }, {body: object({name: needed(40), password: text(200), role: {type: "string", enum: Object.keys(roles)}}, ["name", "password", "role"]), created: true, example: {name: "hausmeister", password: "ein-eigenes-Passwort", role: "operator"}});
  add("PATCH", "/users/{id}", "admin", "Benutzer", "Benutzer ändern (Name, Passwort, Rolle, gesperrt)", ({params, body, actor}) => { const user = auth.changeUser(params.id, body); room.log({area: "security", message: `Benutzer „${user.name}“ geändert`, actor: actorName(actor), details: {fields: Object.keys(body)}}); room.changed("users"); return user; }, {body: object({name: needed(40), password: text(200), role: {type: "string", enum: Object.keys(roles)}, disabled: bool}), example: {role: "technician"}});
  add("DELETE", "/users/{id}", "admin", "Benutzer", "Benutzer löschen", ({params, actor}) => { auth.removeUser(params.id); room.log({area: "security", message: "Benutzer gelöscht", actor: actorName(actor)}); room.changed("users"); return {deleted: params.id}; });
  add("GET", "/keys", "admin", "Benutzer", "API-Schlüssel für Wandtaster und andere Systeme", () => ({keys: store.list("key").map(item => show("key", item)), scopes}));
  add("POST", "/keys", "admin", "Benutzer", "API-Schlüssel anlegen. Er wird nur einmal angezeigt.", ({body, actor}) => { const {token, hash, hint} = auth.apiKey(), item = store.add("key", {expires: null, ...body, token: hash, hint, created: Date.now(), lastUsed: null}); room.log({area: "security", message: `API-Schlüssel „${item.name}“ angelegt`, actor: actorName(actor)}); room.changed("users"); return {...show("key", item), token}; }, {body: object({name: needed(60), scopes: {type: "array", items: {type: "string", enum: Object.keys(scopes)}, minItems: 1, uniqueItems: true}, expires: {type: ["integer", "null"], minimum: 0}}, ["name", "scopes"]), created: true, example: {name: "Wandtaster Eingang", scopes: ["read", "control"]}});
  add("DELETE", "/keys/{id}", "admin", "Benutzer", "API-Schlüssel widerrufen", ({params, actor}) => { const item = get("key", params.id); store.remove("key", item.id); app.disconnect(item.id); room.log({area: "security", message: `API-Schlüssel „${item.name}“ widerrufen`, actor: actorName(actor)}); room.changed("users"); return {deleted: item.id}; });

  // ---- Backup ----
  add("POST", "/backup", "admin", "Sicherung", "Sicherung herunterladen, mit einem eigenen Passwort verschlüsselt", ({body, actor}) => { room.log({area: "security", message: "Sicherung heruntergeladen", actor: actorName(actor)}); return app.backup.create(body.password); }, {body: object({password: text(200, {minLength: 8})}, ["password"]), example: {password: "ein-eigenes-Passwort"}});
  add("GET", "/backups", "admin", "Sicherung", "Automatische Sicherungen auf dem Server", () => ({backups: app.backup.list()}));
  add("POST", "/restore", "admin", "Sicherung", "Sicherung einspielen; der Server startet danach neu", ({body, actor}) => app.backup.restore(body, actor), {large: true, body: object({password: text(200), backup: any, file: text(80, {pattern: "^[0-9A-Za-z._-]+$"})}), example: {file: "2026-12-29.json"}});

  const settingsView = () => settingsOut(room.settings(), store.list("universe")[0]);
  const shownScene = item => sceneOut(item, store.list("zone"), room.zoneFixtures);
  const freshId = (kind, wanted) => wanted && /^[A-Za-z0-9_-]{1,60}$/.test(wanted) && !store.get(kind, wanted) ? {id: wanted} : {};
  function roomOf({roomId, room: title}) {
    if (roomId !== undefined || title === undefined) return {};
    if (!title.trim()) return {roomId: null};
    return {roomId: (store.list("room").find(item => item.name === title.trim()) ?? store.add("room", {name: title.trim()})).id};
  }
  function ownPanel(actor) { const {id: key, name, room: place, functions: own, maxBrightness, appearance, tileSize, scenes: chosen, enabled, brightness, zoneControl, theme, notices, display} = panelOut(get("panel", actor.id)); return {id: key, name, room: place, functions: own, maxBrightness, appearance, tileSize, scenes: chosen, enabled, brightness, zoneControl, theme, notices, display: display ?? null}; }
  function visibleScenes(actor) {
    const panelItem = actor?.kind === "panel" ? store.get("panel", actor.id) : null;
    const all = store.list("scene").filter(item => room.sceneVisible(panelItem, item)).map(shownScene);
    return panelItem ? all.map(({id: key, name, nameEn = "", descriptionEn = "", symbol, icon, color: tint, description, kind, confirm, brightness, fade, autoOff, visible, zones: areas}) => ({id: key, name, nameEn, symbol, icon, color: tint, description, descriptionEn, kind, confirm, brightness, fade: fade ?? room.settings().fades.scene, autoOff, visible, zones: areas})) : all;
  }
  function visibleZones(actor) {
    const panelItem = actor?.kind === "panel" ? store.get("panel", actor.id) : null, now = room.view(actor).zones, rooms = store.list("room"), fixtures = new Map(store.list("fixture").map(item => [item.id, item.universe]));
    return store.list("zone").filter(item => !panelItem || room.zoneVisible(panelItem, item)).map(item => {
      const shown = zoneOut(item, now[item.id], rooms, fixtures.get([...room.zoneFixtures(item)][0]) ?? 1);
      return panelItem ? {id: shown.id, name: shown.name, nameEn: shown.nameEn ?? "", room: shown.room, symbol: shown.symbol, icon: shown.icon, visible: shown.visible, on: shown.on, brightness: shown.brightness, color: shown.color, universe: shown.universe, colorable: item.colorable && panelItem.functions.color, maxLevel: item.maxLevel, light: shown.light} : shown;
    });
  }
  const known = (kind, values, what) => { for (const key of values ?? []) if (!store.get(kind, key)) fail("invalid_request", `${what} „${key}“ gibt es nicht.`); };
  function checkScene(body) { known("zone", Object.keys(body.levels ?? {}), "Den Bereich"); known("fixture", Object.keys(body.looks ?? {}), "Das Gerät"); if (Array.isArray(body.panels)) known("panel", body.panels, "Das iPad"); return body; }
  function checkZone(body) { known("fixture", body.fixtures, "Das Gerät"); known("group", body.groups, "Die Gruppe"); if (body.roomId) known("room", [body.roomId], "Den Raum"); return body; }
  function checkPanel(body) { if (Array.isArray(body.scenes)) known("scene", body.scenes, "Die Szene"); if (Array.isArray(body.zones)) known("zone", body.zones, "Den Bereich"); return body; }
  function checkSchedule(body) { if (body.action === "scene") { if (!body.scene) fail("invalid_request", "Wähle eine Szene."); known("scene", [body.scene], "Die Szene"); } return body; }
  function check(kind, body) { if (kind === "group") known("fixture", body.fixtures, "Das Gerät"); return body; }
  return routes;
}
