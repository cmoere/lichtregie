import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {addCable, cableEnds, cableLength, changeCable, checkPlan, documentPlan, emptyPlan, normalizeCablePlan, setLeads, shoppingList} from "../public/cable-plan.mjs";
import {plugFromText} from "../public/cable-plugs.mjs";
import {assignStock, missingStock, setStock, stockCables, stockCode, stockEnds, stockFor} from "../public/cable-stock.mjs";
import {documentedPlugs, normalizePlugs, withPlugs} from "../public/device-plugs.mjs";
import {createLabelLayout, inventoryLabelRows, renderLabel} from "../public/label-model.mjs";
import {planChanges, planCopy, readPlan} from "../public/plan-edit.mjs";
import {planLabelFields} from "../public/print-sources.mjs";
import {importProfiles, normalizeProfile, validateProfile} from "../public/profile-model.mjs";
import {createObject, normalizeObject} from "../public/room-model.mjs";

const room = {width: 20, depth: 10, height: 5};
const thing = (kind, id, x, y, rest = {}) => normalizeObject({...createObject(kind, room, [x, y]), id, name: id, ...rest});
const lamp = (id, x, plugs = null) => ({id, name: id, x: x * 5, y: 10, z: 1, universe: 1, type: "led-par", plugs});
const ends = (fixtures, overlays = []) => cableEnds({room, fixtures, overlays, heightOf: item => item.z});
const links = (plan, type, ...pairs) => pairs.reduce((next, [from, to]) => addCable(next, {type, from, to}), plan);
const bar = {power: {in: ["iec"], out: ["iec14"]}, dmx: {in: ["xlr3"], out: ["xlr3"]}}, head = {power: {in: ["true1"], out: []}, dmx: {in: ["xlr3", "xlr5"], out: ["xlr3", "xlr5"]}};
const id = letter => letter.repeat(16);

test("Stecker kommen nur aus belegten Gerätedaten", () => {
  assert.deepEqual(["3-pin", "5-pin XLR IP65", "powerCON TRUE1 TOP", "IEC C19", "powerCON 32 A", "powerCON", "KALTGERÄTESTECKER (IEC C13)", "irgendwas"].map(text => plugFromText(text)), ["xlr3", "xlr5", "true1", "iec19", "powercon32", null, "iec", null]);
  const catalogue = JSON.parse(readFileSync(new URL("../public/fixture-catalogue-data.json", import.meta.url), "utf8"));
  const linked = catalogue.fixtures.find(item => item.physical?.powerConnectors?.powerCON === "input and output" && item.physical.DMXconnector === "3-pin and 5-pin");
  assert.deepEqual(documentedPlugs(importProfiles([linked])[0]), {power: {in: ["powerconIn"], out: ["powerconOut"]}, dmx: {in: ["xlr3", "xlr5"], out: ["xlr3", "xlr5"]}});
  const single = catalogue.fixtures.find(item => JSON.stringify(item.physical?.powerConnectors) === '{"IEC C13":"input only"}');
  assert.deepEqual(documentedPlugs(importProfiles([single])[0]).power, {in: ["iec"], out: []}, "„nur Eingang“ heißt: kein Ausgang");
  assert.equal(documentedPlugs({manufacturer: "Generic", model: "PAR Spot", physical: []}), null);
  assert.deepEqual(documentedPlugs({manufacturer: "Eurolite", model: "LED PARty RGBW Spot", physical: []}).lead, {length: 0.9, plug: "euro"});
});

test("Eine Kopie des Geräts trägt eigene Stecker und bleibt ein gültiges Profil", () => {
  const catalogue = JSON.parse(readFileSync(new URL("../public/fixture-catalogue-data.json", import.meta.url), "utf8")), [profile] = importProfiles([catalogue.fixtures.find(item => item.physical?.powerConnectors)]);
  const copy = {...structuredClone(profile), id: "own-1", physical: withPlugs(profile.physical, {powerIn: ["true1"], powerOut: [], dmxIn: ["xlr5"], dmxOut: null, lead: {length: 1.5, plug: "schuko"}})};
  assert.deepEqual(validateProfile(copy), []);
  assert.deepEqual(documentedPlugs(normalizeProfile(copy)), {power: {in: ["true1"], out: []}, dmx: {in: ["xlr5"]}, lead: {length: 1.5, plug: "schuko"}});
  const known = {manufacturer: "Stairville", model: "LED Bar 240/8 RGB", physical: withPlugs([], {powerIn: null, powerOut: null, dmxIn: null, dmxOut: null, lead: null})};
  assert.equal(documentedPlugs(known), null, "frei gewählt bleibt frei, auch bei bekanntem Namen");
});

test("Belegte Stecker sind gesperrt, der gespeicherte Plan bleibt unverändert", () => {
  const all = ends([lamp("a", 1, bar), lamp("b", 3, bar), lamp("c", 5, head), lamp("d", 7)], [thing("powerSocket", "dose", 0, 1)]);
  // Drawn the wrong way round on purpose: what counts is where the supply is.
  let plan = links(emptyPlan(), "power", ["f:a", "o:dose"], ["f:a", "f:b"], ["f:c", "f:d"]);
  plan = changeCable(links(plan, "dmx", ["f:b", "f:c"]), plan.cables[0].id, {plugs: {from: "schuko"}});
  const before = JSON.stringify(plan), full = documentPlan(plan, all), [first, chain, wrong, data] = full.cables;
  assert.deepEqual([first.plugs, chain.plugs, data.plugs], [{from: "iec", to: "schuko"}, {from: "iec14", to: "iec"}, {from: "xlr3", to: "xlr3"}]);
  assert.ok(full.documented.get(first.id).from.locked && !full.documented.get(first.id).to && !full.documented.get(data.id).to.locked, "zwei Möglichkeiten bleiben wählbar");
  assert.ok(checkPlan(full, all, room).some(({text}) => text.includes(`c hat laut Gerätedaten keinen Stromausgang, im Plan hängt dort Kabel ${wrong.name}`)));
  assert.equal(JSON.stringify(plan), before);
  assert.equal(documentPlan(plan, all), full, "gleiche Daten werden nicht neu berechnet");
});

test("Ein belegtes festes Kabel verkürzt das Zusatzkabel und lässt nur den offenen Stecker wählen", () => {
  const all = ends([lamp("a", 9, {lead: {length: 1.3}}), lamp("b", 1, {lead: {length: 2, plug: "euro"}})], [thing("powerSocket", "dose", 0, 1)]);
  const plan = links(emptyPlan(), "power", ["o:dose", "f:a"], ["o:dose", "f:b"]), full = documentPlan(plan, all), [long, short] = full.cables;
  assert.equal(cableLength(long, all, room, full).fixed, 1.3);
  assert.deepEqual([long.plugs, short.plugs, cableLength(short, all, room, full).needed], [{from: "schuko"}, {from: "schuko", to: "schuko"}, 0], "ein Eurostecker passt in eine Schuko-Verlängerung");
  const chosen = documentPlan(setLeads(plan, "f:a", [{type: "power", length: 9, plug: "schuko"}]), all);
  assert.deepEqual([chosen.leads["f:a"].length, chosen.leads["f:a"][0].length, chosen.leads["f:a"][0].plug], [1, 1.3, "schuko"], "die Länge kommt aus den Gerätedaten");
  const plainEnds = ends([lamp("a", 9)], [thing("powerSocket", "dose", 0, 1)]), entered = setLeads(links(emptyPlan(), "power", ["o:dose", "f:a"]), "f:a", [{type: "power", length: 1, plug: "schuko"}]), shown = documentPlan(entered, plainEnds);
  assert.deepEqual([shown.cables[0].plugs, shown.documented.size], [{from: "schuko", to: "schuko"}, 0], "von Hand eingetragen: vorgeschlagen, nicht gesperrt");
});

const snapshot = {assets: [
  {id: id("A"), kind: "cable", code: "DMX3", label: "DMX3-0001", status: "storage", data: {name: "DMX", signal: "DMX", meters: 3}}, {id: id("B"), kind: "cable", code: "DMX3", label: "DMX3-0002", status: "storage", data: {signal: "DMX", meters: 10}},
  {id: id("C"), kind: "cable", code: "DMX5", label: "DMX5-0001", status: "storage", data: {signal: "DMX", meters: 5}}, {id: id("D"), kind: "cable", code: "DMX3", label: "DMX3-0003", status: "defective", data: {signal: "DMX", meters: 5}},
  {id: id("E"), kind: "cable", code: "IEC", label: "IEC-0001", status: "active", data: {signal: "Strom", meters: 5}}, {id: id("F"), kind: "cable", code: "IEC", label: "IEC-0002", status: "active", data: {signal: "Strom", meters: 5}},
  {id: id("G"), kind: "device", code: "P", label: "P01", status: "active", data: {}}, {id: id("H"), kind: "cable", code: "DMX", label: "DMX-0001", status: "archived", data: {signal: "DMX", meters: 5}}],
  ports: [{asset: id("F"), name: "ENDE A", connector: "SCHUKO"}, {asset: id("F"), name: "ENDE B", connector: "KALTGERÄTESTECKER (IEC C13)"}], connections: [], links: []};

test("Inventarkabel: passend zuerst, zu kurze, defekte und fremde Stecker nie, jedes nur einmal", () => {
  const all = ends([lamp("a", 1, bar), lamp("b", 3, bar), lamp("c", 5, bar)], [thing("powerSocket", "dose", 0, 1)]), stock = stockCables(snapshot);
  assert.equal(stock.length, 6, "ohne Gerät und ohne archiviertes Kabel");
  const plan = links(links(emptyPlan(), "dmx", ["f:a", "f:b"], ["f:b", "f:c"]), "power", ["o:dose", "f:a"]), full = documentPlan(plan, all), rows = stockFor(full.cables[0], full, all, room, stock);
  assert.deepEqual(rows.map(({label, state}) => [label, state]), [["DMX3-0001", "ok"], ["DMX3-0002", "ok"], ["DMX3-0003", "no"], ["DMX5-0001", "no"]]);
  assert.deepEqual(rows[2].why, ["nicht einsatzbereit"]);
  const {plan: next, added, left} = assignStock(plan, full, all, room, stock);
  assert.deepEqual([added, left, next.cables.map(({asset, length}) => [asset.label, length])], [3, 0, [["DMX3-0001", 3], ["DMX3-0002", 10], ["IEC-0002", 5]]], "Strom ohne erfasste Stecker wird nicht von selbst genommen");
  assert.deepEqual(normalizeCablePlan(JSON.parse(JSON.stringify(next))), normalizeCablePlan(next));
  const twice = {...next, cables: next.cables.map(cable => ({...cable, asset: {id: id("A"), label: "DMX3-0001"}}))};
  assert.equal(normalizeCablePlan(twice).cables.filter(({asset}) => asset).length, 1);
  const off = setStock(next, next.cables[0].id, null).cables[0];
  assert.ok(!off.asset && off.length === undefined);
  assert.deepEqual(missingStock(documentPlan(next, all), all, room), []);
});

test("Fehlende Kabel bekommen die Kürzel und Enden unseres Inventars", () => {
  const all = ends([lamp("a", 1, bar), lamp("b", 3, bar)], [thing("powerSocket", "dose", 0, 1)]), plan = links(links(emptyPlan(), "dmx", ["f:a", "f:b"]), "power", ["o:dose", "f:a"]), full = documentPlan(plan, all);
  assert.deepEqual(missingStock(full, all, room).map(({code, length, ids}) => [code, length, ids.length]), [["DMX3", 3, 1], ["IEC", 1.5, 1]]);
  assert.deepEqual([stockCode("power", {from: "schuko", to: "true1"}), stockCode("power", {from: "schuko", to: "schuko"}), stockCode("dmx", {from: "xlr3", to: "xlr5"}), stockCode("network"), stockCode("other")], ["PCT", "SCH", "DMX", "CAT", ""]);
  assert.deepEqual(stockEnds("dmx", {from: "xlr3", to: "xlr3"}).map(({name, gender}) => [name, gender]), [["ENDE A", "male"], ["ENDE B", "female"]]);
  assert.equal(shoppingList(full, all, room).length, 2);
});

test("Kabeletikett: Kennung und QR aus dem Inventar, Start und Ziel aus dem Plan", () => {
  const fixtures = [lamp("a", 1), lamp("b", 3)], plan = setStock(links(emptyPlan(), "dmx", ["f:a", "f:b"]), "", null);
  const cablePlan = {...plan, cables: plan.cables.map(cable => ({...cable, asset: {id: id("A"), label: "DMX3-0001"}}))};
  const row = inventoryLabelRows(snapshot, [], planLabelFields({room, overlays: [], fixtures, cablePlan})).find(item => item.id === id("A"));
  assert.deepEqual([row.fields.label, row.fields.planCable, row.fields.start, row.fields.target], ["DMX3-0001", "D1", "a", "b"]);
  const qr = {size: 21, modules: Array.from({length: 441}, (_, index) => index % 2)}, {svg, warnings} = renderLabel(createLabelLayout("cablePlan"), {row, qr});
  for (const text of ["DMX3-0001", ">D1<", "3 m", "Von: a", "Nach: b"]) assert.ok(svg.includes(text), text);
  assert.deepEqual(warnings, []);
  assert.equal(planLabelFields({room, fixtures, overlays: []}).size, 0);
});

test("Der Plan für die Webseite behält Stecker und Inventarkabel", () => {
  const fixtures = [lamp("a", 1, {...bar, source: "https://example.org"}), lamp("b", 3)], plan = links(emptyPlan(), "dmx", ["f:a", "f:b"]), cablePlan = {...plan, cables: [{...plan.cables[0], asset: {id: id("A"), label: "DMX3-0001"}}]};
  const copy = readPlan(JSON.parse(JSON.stringify(planCopy({room, fixtures, cablePlan}))));
  assert.deepEqual([copy.fixtures[0].plugs, copy.fixtures[1].plugs, copy.cablePlan.cables[0].asset.label], [bar, undefined, "DMX3-0001"]);
  assert.equal(planChanges(copy, structuredClone(copy)).count, 0);
  assert.equal(normalizePlugs({power: {in: ["<b>"]}, lead: {length: -1}})?.power?.in.length, 0);
});
