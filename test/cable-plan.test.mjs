import assert from "node:assert/strict";
import {test} from "node:test";
import {addCable, cableEnds, cableLength, cablePath, changeCable, checkPlan, circuits, connectable, connectProblem, documentedWatts, emptyPlan, normalizeCable, normalizeCablePlan, pathLength, prunePlan,
  removeCables, setFree, setWatts, shoppingList, suggestDmx} from "../public/cable-plan.mjs";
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
  assert.deepEqual(shoppingList(links(emptyPlan(), "dmx", ["f:a", "f:b"], ["f:b", "f:c"]), ends, room), [{type: "dmx", length: 5, count: 2}]);
  assert.equal(fixtureHeight({x: 10, y: 10, z: 3}, room, []), 3);
});
