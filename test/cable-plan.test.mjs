import assert from "node:assert/strict";
import {test} from "node:test";
import {addCable, bendCable, cableEnds, cableLength, cablePath, cableRun, cablesOnRoutes, changeCable, fixedLeads, layOverRoutes, setLeads, setWay, checkPlan, circuits, connectable, connectProblem, documentedWatts, emptyPlan, normalizeCable, normalizeCablePlan, pathLength, prunePlan,
  removeCables, setFree, setWatts, shoppingList, suggestDmx} from "../public/cable-plan.mjs";
import {cablePlugs, isRarePlug, plugFromText, plugLabel, plugPair, plugsFor} from "../public/cable-plugs.mjs";
import {createObject, normalizeObject, objectFromMeters, objectMeters, resizeRoom} from "../public/room-model.mjs";
import {restoreProject} from "../public/show-model.mjs";
import {fixtureHeight} from "../public/stage-view.mjs";

const room = {width: 10, depth: 10, height: 5};
const thing = (kind, id, x, y, rest = {}) => normalizeObject({...createObject(kind, room, [x, y]), id, name: id, ...rest});
const lamp = (id, x, y, z = 4, universe = 1) => ({id, name: id, x: x * 10, y: y * 10, z, universe, type: "led-par"});
const scene = (fixtures, overlays) => ({room, fixtures, overlays, heightOf: item => item.z});
const links = (plan, type, ...pairs) => pairs.reduce((next, [from, to]) => addCable(next, {type, from, to}), plan);
const texts = (plan, ends, level) => checkPlan(plan, ends, room).filter(item => !level || item.level === level).map(item => item.text);

test("Kabellänge folgt dem Weg im Raum: Knicke, Höhenunterschied, Verlegehöhe und Reserve", () => {
  const ends = cableEnds(scene([lamp("a", 1, 1), lamp("b", 4, 1), lamp("c", 4, 5, 1)], []));
  const make = (values = {}) => normalizeCable({id: "k", type: "dmx", name: "D1", from: "f:a", to: "f:b", points: [], ...values});
  assert.equal(pathLength(cablePath(make(), ends, room)), 3);
  assert.equal(pathLength(cablePath(make({points: [{x: 10, y: 50}, {x: 40, y: 50}]}), ends, room)), 11);
  assert.equal(pathLength(cablePath(make({z: 0}), ends, room)), 11, "am Boden: hinunter, hinüber, hinauf");
  assert.equal(pathLength(cablePath(make({from: "f:a", to: "f:c"}), ends, room)), 8, "5 m weit und 3 m hinunter");
  assert.deepEqual(cableLength(make(), ends, room, 10), {way: 3, needed: 3.3, usual: 5});
  assert.equal(cablePath(make({to: "f:weg"}), ends, room), null);
});

test("Nur Geräte bekommen Kabel, Steckdosen nur Strom, Doppelte werden abgelehnt", () => {
  const overlays = [thing("powerSocket", "dose", 0, 1), thing("powerSocket", "dose2", 0, 3), thing("dmxSplitter", "split", 2, 2), thing("wall", "wand", 5, 0)];
  const ends = cableEnds(scene([lamp("a", 1, 1)], overlays)), plan = links(emptyPlan(), "dmx", ["o:split", "f:a"]);
  assert.ok(!connectable(overlays[3]) && !ends.has("o:wand"));
  assert.match(connectProblem(plan, ends, "dmx", "o:dose", "f:a"), /passt nur ein Stromkabel/);
  assert.match(connectProblem(plan, ends, "power", "o:dose", "o:dose2"), /Zwei Steckdosen/);
  assert.match(connectProblem(plan, ends, "dmx", "f:a", "o:split"), /schon so verbunden/);
  assert.match(connectProblem(plan, ends, "dmx", "f:a", "f:a"), /zwei verschiedene/);
  assert.equal(connectProblem(plan, ends, "power", "o:dose", "f:a"), "");
  assert.equal(links(plan, "dmx", ["f:a", "o:dose"]).cables[1].name, "D2", "fortlaufende Namen");
});

test("Die Prüfung findet Ring, Abzweig, fremdes Universum, fehlende Quelle, zu viele Geräte und kurze Kabel", () => {
  const lamps = ["a", "b", "c", "d"].map((id, index) => lamp(id, index + 1, 1)), overlays = [thing("usbDmxInterface", "usb", 0, 1), thing("dmxSplitter", "split", 0, 2)], ends = cableEnds(scene(lamps, overlays));
  const line = links(emptyPlan(), "dmx", ["o:usb", "f:a"], ["f:a", "f:b"], ["f:b", "f:c"], ["f:c", "f:d"]);
  assert.deepEqual(texts(line, ends, "error"), []);
  assert.deepEqual(texts(line, ends, "warning"), []);
  assert.match(texts(line, ends, "info")[0], /letzten Gerät d .*Abschlussstecker/);
  assert.ok(texts(links(line, "dmx", ["f:d", "o:usb"]), ends).some(text => /DMX-Ring/.test(text)));
  assert.ok(texts(links(emptyPlan(), "dmx", ["o:usb", "f:a"], ["f:a", "f:b"], ["f:a", "f:c"]), ends).some(text => /mehr als zwei DMX-Kabel/.test(text)));
  assert.ok(texts(links(emptyPlan(), "dmx", ["f:a", "f:b"]), ends).some(text => /keine Quelle: a, b/.test(text)));
  assert.ok(texts(links(emptyPlan(), "dmx", ["o:usb", "f:a"]), ends).some(text => /Ohne DMX-Kabel: b, c, d/.test(text)));
  assert.ok(!texts(["b", "c", "d"].reduce((plan, id) => setFree(plan, `f:${id}`, "dmx", true), links(emptyPlan(), "dmx", ["o:usb", "f:a"])), ends).some(text => /Ohne DMX/.test(text)), "Funkgeräte zählen nicht");
  const other = cableEnds(scene([lamps[0], {...lamps[1], universe: 2}], overlays));
  assert.ok(texts(links(emptyPlan(), "dmx", ["o:usb", "f:a"], ["f:a", "f:b"]), other).some(text => /verschiedenen Universen/.test(text)));
  const many = Array.from({length: 33}, (_, index) => lamp(`g${index}`, index / 4, 2)), all = cableEnds(scene(many, overlays));
  const long = links(emptyPlan(), "dmx", ["o:usb", "f:g0"], ...many.slice(1).map((_, index) => [`f:g${index}`, `f:g${index + 1}`]));
  assert.ok(texts(long, all).some(text => /33 Geräte in einer DMX-Linie/.test(text)));
  const split = links(emptyPlan(), "dmx", ["o:usb", "o:split"], ["o:split", "f:g0"], ["o:split", "f:g20"], ...many.slice(1).map((_, index) => [`f:g${index}`, `f:g${index + 1}`]).filter(([from]) => from !== "f:g19"));
  assert.ok(!texts(split, all).some(text => /in einer DMX-Linie/.test(text)), "nach dem Splitter zählt eine neue Linie");
  assert.ok(texts(changeCable(line, line.cables[1].id, {length: .5}), ends).some(text => /D2 ist zu kurz/.test(text)));
});

test("Stromkreise summieren nur eingetragene oder dokumentierte Leistungen und melden Überlast", () => {
  const overlays = [thing("powerSocket", "dose", 0, 1, {circuit: "Bühne links", amps: 16, outlets: 1}), thing("multiSocket", "leiste", 1, 1, {outlets: 2}), thing("powerSocket", "dose2", 9, 1, {circuit: "Bühne links", amps: 16})];
  const lamps = [{...lamp("a", 2, 1), watts: 2000}, lamp("b", 3, 1), lamp("c", 4, 1)], ends = cableEnds(scene(lamps, overlays));
  let plan = links(emptyPlan(), "power", ["o:dose", "o:leiste"], ["o:leiste", "f:a"], ["f:a", "f:b"], ["o:dose2", "f:c"]);
  let [row] = circuits(plan, ends).rows;
  assert.deepEqual([row.name, row.watts, row.limit, row.users.length, row.open.map(({name}) => name)], ["Bühne links", 2000, 3680, 3, ["b", "c"]]);
  plan = setWatts(setWatts(plan, "f:b", 1200), "f:c", 900);
  assert.ok(texts(plan, ends, "error").some(text => /„Bühne links“ ist überlastet: 4100 W/.test(text)));
  assert.ok(texts(removeCables(plan, [plan.cables[3].id]), ends).some(text => /Ohne Strom: c/.test(text)));
  assert.ok(texts(links(plan, "power", ["o:leiste", "f:c"], ["o:leiste", "o:dose2"]), ends).some(text => /„leiste“ hat 2 Anschlüsse/.test(text)));
  assert.equal(documentedWatts({definition: {physical: [{label: "Leistung", value: "107 W"}]}}), 107);
  assert.equal(documentedWatts({definition: {physical: [{label: "Lampe", value: "LED 100 W"}]}}), null, "nichts wird geraten");
});

test("Der DMX-Vorschlag verbindet jedes Gerät genau einmal und bleibt unter 32 je Linie", () => {
  const lamps = Array.from({length: 40}, (_, index) => lamp(`g${index}`, (index * 7 % 40) / 4, 1 + index % 2)), overlays = [thing("dmxSplitter", "split", 0, 5), thing("usbDmxInterface", "usb", 0, 6)], ends = cableEnds(scene(lamps, overlays));
  const fed = links(emptyPlan(), "dmx", ["o:usb", "o:split"]), {plan, added, left} = suggestDmx(fed, ends, {source: "o:split"});
  assert.equal(added, 40);
  assert.deepEqual(left, []);
  assert.deepEqual(texts(plan, ends, "error"), []);
  assert.deepEqual(texts(plan, ends, "warning"), []);
  const single = suggestDmx(emptyPlan(), ends, {source: "o:usb"});
  assert.deepEqual([single.added, single.left.length], [32, 8], "ohne Splitter nur eine Linie");
  assert.equal(suggestDmx(plan, ends, {source: "o:split"}).added, 0, "vorhandene Kabel bleiben");
  // An interface has one output: the suggestion goes on at the end of the line that is there.
  const begun = links(emptyPlan(), "dmx", ["o:usb", "f:g0"], ["f:g0", "f:g1"]), more = suggestDmx(begun, ends, {source: "o:usb"});
  assert.equal(more.added, 30);
  assert.equal(more.plan.cables.filter(cable => [cable.from, cable.to].includes("o:usb")).length, 1);
  assert.equal(more.plan.cables[2].from, "f:g1");
});

test("Kabel, Steckdosen und Leistungen bleiben im Projekt; ältere Projekte bleiben unverändert", () => {
  const overlays = [thing("powerSocket", "dose", 0, 1, {circuit: "F12", amps: 16, outlets: 2})], plan = setWatts(links(emptyPlan(), "power", ["o:dose", "f:a"]), "f:a", 90);
  const base = {version: 2, fixtures: [{id: "a", name: "A", profile: "dimmer", universe: 1, channels: [1], x: 50, y: 50, groups: []}], cues: [], universes: [{id: 1, name: "U1", kind: "none"}], lights: [{level: 0, color: "#ffffff"}], master: 100, blackout: false, active: -1, catalogue: {}, presets: [], overlays, room};
  const kept = restoreProject(JSON.parse(JSON.stringify({...base, cablePlan: plan})));
  assert.deepEqual(kept.cablePlan, plan);
  assert.deepEqual(kept.overlays[0], overlays[0]);
  assert.ok(!("cablePlan" in restoreProject(base)));
  assert.deepEqual(normalizeCablePlan(JSON.parse(JSON.stringify(plan))), plan);
  assert.equal(normalizeCablePlan({cables: [{id: "x", type: "dmx", from: "f:a", to: "f:a"}, {id: "<b>", type: "dmx", from: "f:a", to: "f:b"}, {id: "y", type: "gas", from: "f:a", to: "f:b"}]}), null);
  assert.equal(normalizeCablePlan(undefined), null);
  // Moving an object in metres keeps its name for the cables and its circuit.
  assert.deepEqual(objectFromMeters({...objectMeters(overlays[0], room), cx: 5}, room).circuit, "F12");
  assert.equal(objectFromMeters({...objectMeters(overlays[0], room), cx: 5}, room).id, "dose");
  assert.equal(prunePlan(plan, {fixtures: [{id: "a"}], overlays}), plan);
  assert.equal(prunePlan(plan, {fixtures: [], overlays}), null, "ohne das Gerät bleibt nichts übrig");
  const state = {room, fixtures: [{id: "a", x: 50, y: 50}], overlays, cablePlan: changeCable(plan, plan.cables[0].id, {points: [{x: 50, y: 50}]})};
  resizeRoom(state, {width: 20});
  assert.equal(state.cablePlan.cables[0].points[0].x, 25, "Knicke bleiben beim Ändern der Raumgröße am Ort");
});

test("Die Packliste zählt übliche Längen je Kabelart", () => {
  const ends = cableEnds(scene([lamp("a", 1, 1), lamp("b", 4, 1), lamp("c", 7, 1)], []));
  assert.deepEqual(shoppingList(links(emptyPlan(), "dmx", ["f:a", "f:b"], ["f:b", "f:c"]), ends, room).map(({ids: _ids, ...row}) => row), [{type: "dmx", length: 5, count: 2}]);
  assert.equal(fixtureHeight({x: 10, y: 10, z: 3}, room, []), 3);
});

test("Kabelwege: Kanal, Traverse und Decke bestimmen Verlauf und Länge", () => {
  const overlays = [thing("usbDmxInterface", "usb", 1, 9), thing("cableDuct", "kanal", 1, 5, {name: "Kanal"}), thing("truss", "trav", 5, 2, {name: "Traverse"})];
  Object.assign(overlays[1], objectFromMeters({...objectMeters(overlays[1], room), w: 8, rotation: 90}, room));
  Object.assign(overlays[2], objectFromMeters({...objectMeters(overlays[2], room), w: 9, cx: 5}, room));
  const lamps = [lamp("a", 3, 2, 4), lamp("b", 8, 2, 4)], ends = cableEnds(scene(lamps, overlays));
  assert.ok(!ends.has("o:kanal") && !ends.has("o:trav"), "Kabelwege sind keine Geräte");
  assert.deepEqual(ends.routes.map(({way}) => way), ["duct", "truss"]);
  let plan = links(emptyPlan(), "dmx", ["o:usb", "f:a"], ["f:a", "f:b"]);
  // Two lamps on the same truss: recognised without any setting.
  assert.equal(cableRun(plan.cables[1], ends, room).legs[0].way, "truss");
  const led = layOverRoutes(plan.cables[0], ends, room), run = cableRun(led, ends, room);
  assert.ok(led.points.length && run.legs.some(({way}) => way === "duct") && run.legs.some(({way}) => way === "truss"), "erst Kanal, dann Traverse");
  plan = {...plan, cables: [led, plan.cables[1]]};
  assert.deepEqual([...cablesOnRoutes(plan, ends, room).values()].map(list => list.map(({name}) => name)), [["D1"], ["D1", "D2"]]);
  const straight = {...plan.cables[1], points: []}, flat = cableEnds(scene([lamp("a", 1, 1, 1), lamp("b", 5, 1, 1)], []));
  assert.equal(pathLength(cablePath({...straight, way: "ceiling"}, flat, room)), 12, "4 m hinauf, 4 m hinüber, 4 m hinunter");
  assert.equal(pathLength(cablePath({...straight, way: "floor"}, flat, room)), 6);
  assert.equal(pathLength(cablePath({...straight, way: "wall", z: 2}, flat, room)), 6, "eigene Höhe");
});

test("Jeder Abschnitt behält seine Verlegung, wenn Knicke dazukommen oder verschwinden", () => {
  const ends = cableEnds(scene([lamp("a", 1, 1, 1), lamp("b", 9, 1, 1)], [])), spot = (x, y) => ({x, y});
  let plan = links(emptyPlan(), "dmx", ["f:a", "f:b"]);
  const id = plan.cables[0].id, ways = () => cableRun(plan.cables[0], ends, room).legs.map(({way}) => way);
  plan = setWay(plan, id, {way: "floor"});
  plan = bendCable(plan, id, [spot(50, 10)]);
  assert.deepEqual(ways(), ["floor", "floor"]);
  plan = setWay(plan, id, {way: "ceiling"}, 1);
  assert.deepEqual(ways(), ["floor", "ceiling"]);
  plan = bendCable(plan, id, [spot(30, 20), spot(50, 10)]);
  assert.deepEqual(ways(), ["floor", "floor", "ceiling"]);
  plan = bendCable(plan, id, [spot(30, 20)]);
  assert.deepEqual(ways(), ["floor", "floor"], "der Abschnitt hinter dem gelöschten Knick geht im vorigen auf");
  plan = setWay(plan, id, {});
  assert.deepEqual(ways(), ["", ""]);
  assert.equal(normalizeCable({...plan.cables[0], ways: [{way: "tunnel", z: 900}, {way: "floor"}, {way: "wall"}]}).ways.length, 2, "nur gültige Abschnitte");
});

test("Feste Gerätekabel verkürzen das Zusatzkabel, Stecker stehen auf der Packliste", () => {
  const overlays = [thing("powerSocket", "dose", 0, 1), thing("powerSocket", "nah", 4, 1.5)], ends = cableEnds(scene([lamp("a", 4, 1, .3), lamp("b", 8, 1, .3)], overlays));
  let plan = links(emptyPlan(), "power", ["o:dose", "f:a"], ["f:a", "f:b"]);
  const free = cableLength(plan.cables[0], ends, room, plan);
  plan = setLeads(plan, "f:a", [{type: "power", length: 1.5, plug: "schuko"}, {type: "gas", length: 2}, {type: "dmx", length: 900}]);
  assert.deepEqual(plan.leads, {"f:a": [{type: "power", length: 1.5, plug: "schuko"}]});
  const with_ = cableLength(plan.cables[0], ends, room, plan);
  assert.deepEqual([with_.fixed, Math.round((free.needed - with_.needed) * 100) / 100, cableLength(plan.cables[1], ends, room, plan).fixed], [1.5, 1.5, undefined], "nur die Zuleitung ist fest");
  assert.equal(fixedLeads(setLeads(plan, "f:a", [{type: "power", length: 1.5, count: 2}])).size, 2, "zwei feste Kabel: Zuleitung und Weiterleitung");
  const near = setLeads(links(emptyPlan(), "power", ["o:nah", "f:a"]), "f:a", [{type: "power", length: 1.5}]);
  assert.deepEqual([cableLength(near.cables[0], ends, room, near).needed, shoppingList(near, ends, room)], [0, []], "das feste Kabel reicht");
  assert.ok(!texts(changeCable(plan, plan.cables[0].id, {length: 3}), ends).some(text => /zu kurz/.test(text)), "3 m und 1,5 m fest reichen für 4 m");
  plan = {...plan, cables: [{...plan.cables[0], plugs: {from: "schuko", to: "powerconIn"}}, {...plan.cables[1], plugs: {from: "powerconIn", to: "schuko", mitte: "x"}}].map(normalizeCable)};
  plan = changeCable(changeCable(plan, plan.cables[0].id, {length: 5}), plan.cables[1].id, {length: 5});
  assert.deepEqual(shoppingList(plan, ends, room).map(({ids: _ids, ...row}) => row), [{type: "power", length: 5, count: 2, plugs: {from: "powerconIn", to: "schuko"}}], "Richtung ist egal");
  assert.equal(plugPair({from: "schuko", to: "powerconIn"}), "Schuko → powerCON blau (Eingang)");
  assert.equal(normalizeCable({...plan.cables[0], plugs: {from: "constructor", to: "unbekannt"}}).plugs, undefined);
  for (const type of ["dmx", "power", "network", "audio", "video", "usb", "other"]) assert.ok(plugsFor(type).length >= 5, type);
  assert.ok(Object.values(cablePlugs).every(({shape, types}) => shape.length && types.length));
  assert.equal(prunePlan(plan, {fixtures: [{id: "b"}], overlays}), null, "mit dem Gerät verschwinden seine festen Kabel");
  assert.deepEqual(normalizeCablePlan(JSON.parse(JSON.stringify(plan))), plan);
});

test("Hinweise: Strom und Signal im selben Kanal, offene Kabel auf dem Boden, Wand nur am Durchbruch", () => {
  const overlays = [thing("powerSocket", "dose", 1, 5), thing("usbDmxInterface", "usb", 1, 5.2), thing("cableDuct", "kanal", 5, 5, {name: "Kanal"})];
  Object.assign(overlays[2], objectFromMeters({...objectMeters(overlays[2], room), w: 8}, room));
  const ends = cableEnds(scene([lamp("a", 9, 5, 1)], overlays));
  let plan = addCable(links(emptyPlan(), "power", ["o:dose", "f:a"]), {type: "dmx", from: "o:usb", to: "f:a"});
  plan = {...plan, cables: plan.cables.map(cable => layOverRoutes(cable, ends, room))};
  assert.ok(cableRun(plan.cables[0], ends, room).legs.some(({way}) => way === "duct"));
  assert.ok(texts(plan, ends, "info").some(text => /In „Kanal“ liegen Strom und Signalkabel zusammen/.test(text)));
  assert.ok(texts(setWay(plan, plan.cables[0].id, {way: "floor"}), ends, "info").some(text => /Offen auf dem Boden: S1/.test(text)));
  // A wall in the way: the cable goes through the opening.
  const wall = objectFromMeters({...objectMeters(thing("wall", "wand", 5, 4), room), w: 6, d: .2}, room), hole = thing("cablePass", "loch", 7, 4);
  const behind = cableEnds(scene([lamp("a", 5, 1, 1), lamp("b", 5, 7, 1)], [wall, hole, thing("cableDuct", "k", 9, 9)])), cable = links(emptyPlan(), "dmx", ["f:a", "f:b"]).cables[0];
  assert.deepEqual(layOverRoutes(cable, behind, room).points.map(({x, y}) => [Math.round(x), Math.round(y)]), [[70, 40]]);
});

test("connectors: usual ones first, every label is read back, no label twice", () => {
  const ids = Object.keys(cablePlugs);
  assert.ok(ids.length >= 70);
  assert.equal(new Set(ids.map(plugLabel)).size, ids.length);
  for (const id of ids) assert.equal(plugFromText(plugLabel(id)), id);
  for (const type of ["dmx", "power", "audio", "video", "usb", "network", "other"]) { const rare = plugsFor(type).map(isRarePlug); assert.deepEqual(rare, [...rare].sort((a, b) => a - b), type); }
  assert.deepEqual([["IEC C20", "in"], ["IEC C19", "out"], ["CEE 32 A blau", ""], ["CEE 125A", ""], ["Mini-XLR 3 pol", ""], ["XLR 4-pol", ""], ["Speakon NL8", ""]].map(([text, way]) => plugFromText(text, way)),
    ["iec19", "iec20", "ceeBlue32", "cee125", "miniXlr3", "xlr4", "speakon8"]);
});
