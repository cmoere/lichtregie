import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {matchProfiles, readDisplay, compareDisplay} from "../public/photo-match.mjs";
import {describeRig, draftChanges, keywordDraft, moodOf, normalizeDraft} from "../public/scene-draft.mjs";
import {cleanItems, parseOrder, planScenes} from "../public/service-order.mjs";
import {checkProject} from "../public/project-check.mjs";
import {boxAround, findLabels, findWalls, straighten} from "../public/floor-plan.mjs";
import {demoProject as demo} from "../public/demo-project.mjs";
import {restoreProject} from "../public/show-model.mjs";

const demoProject = () => restoreProject(demo());
const {createAiTools} = createRequire(import.meta.url)("../lib/ai-tools.cjs");
const profiles = [["Eurolite", "LED TMH-8"], ["Eurolite", "LED KLS-120 FX"], ["Eurolite", "LED Bar 8 Swing QCL"], ["Lite-Tek", "Beam 230"], ["Cameo", "ROOT PAR TW"], ["Stairville", "MW19x15Z"], ["Stairville", "MW19x15ZX"]]
  .map(([manufacturer, model]) => ({manufacturer, model}));
const best = text => matchProfiles(text, profiles).map(item => item.profile.model);

test("Typenschild: nur wirklich passende Profile, Spannung und Kanalzahl zählen nicht als Modell", () => {
  assert.equal(best("EUROLITE\nLED TMH-8 Moving-Head\n230 V")[0], "LED TMH-8");
  assert.equal(best("Eurolite LED KLS 120 FX")[0], "LED KLS-120 FX");
  assert.equal(best("stairville MW19x15ZX 230V")[0], "MW19x15ZX");
  assert.equal(best("Lite-Tek Beam 230")[0], "Beam 230");
  assert.deepEqual(best("EUROLITE LED PLL-480 QCL Panel Power: 230 V AC DMX Adresse 025 8 CH"), []);
  assert.deepEqual(best("220V 50Hz CE Made in China"), []);
  assert.deepEqual(best(""), []);
});

test("DMX-Anzeige lesen und mit dem Patch vergleichen", () => {
  assert.deepEqual(readDisplay("A001"), {address: 1, channels: null});
  assert.deepEqual(readDisplay("DMX Addr: 045  24CH"), {address: 45, channels: 24});
  assert.deepEqual(readDisplay("Mode: 15ch\n001"), {address: 1, channels: 15});
  assert.deepEqual(readDisplay("230V 50Hz"), {address: null, channels: null});
  const {fixtures} = demoProject();
  const start = fixtures[0].start ?? fixtures[0].channels.find(Boolean);
  assert.deepEqual(compareDisplay({address: start}, fixtures[0], fixtures).map(item => item.ok), [true]);
  const other = fixtures[1].start ?? fixtures[1].channels.find(Boolean);
  const swapped = compareDisplay({address: other}, fixtures[0], fixtures);
  assert.ok(swapped.every(item => !item.ok) && swapped.some(item => item.message.includes(fixtures[1].name)));
});

test("Szenenentwurf ändert nur Helligkeit und Farbe bekannter Gruppen", () => {
  const {fixtures} = demoProject();
  const rig = describeRig(fixtures);
  const draft = keywordDraft("Warm und ruhig für die Predigt, Bühne in Dunkelblau", rig);
  assert.equal(draft.name, "Warm und ruhig für die Predigt");
  const level = role => draft.groups.find(group => group.id === rig.find(item => item.role === role).id).level;
  assert.ok(level("front") > level("stage"));
  for (const {indexes, patch} of draftChanges(draft, rig)) {
    assert.ok(indexes.every(index => fixtures[index]));
    assert.ok(Object.keys(patch).every(key => ["level", "color"].includes(key)));
  }
  const checked = normalizeDraft({name: "", fade: 999, groups: [{id: "g1", level: 400, color: "rot", strobe: 100}, {id: "erfunden", level: 50}, {id: "g1", level: 1}]}, rig);
  assert.deepEqual(checked, {name: "Neue Szene", fade: 30, groups: [{id: "g1", level: 100}]});
  assert.equal(keywordDraft("alles aus", rig).groups.every(group => group.level === 0), true);
  assert.equal(moodOf("Lied: Stille Nacht"), "lied");
});

test("Geräte ohne Gruppe werden nach Bauart und vorderer Reihe zusammengefasst", () => {
  const fixtures = demoProject().fixtures.map((fixture, index) => ({...fixture, name: `P${index + 1}`, groups: [], y: index % 2 ? 80 : 20}));
  const rig = describeRig(fixtures);
  assert.ok(rig.some(group => group.role === "front") && rig.some(group => group.role === "stage"));
  assert.equal(new Set(rig.flatMap(group => group.indexes)).size, rig.flatMap(group => group.indexes).length);
});

test("Ablauf: Kopfzeilen entfallen, vorhandene Szenen werden wiederverwendet", () => {
  const items = parseOrder("Gottesdienst am 24.12.2026\nLeitung: Anna\n10:00 Uhr  Musik zum Eingang   Band\n10:05 Begrüßung    Peter\n10:30 Predigt (20 min)\n10:55 Segen");
  assert.deepEqual(items.map(item => item.title), ["Musik zum Eingang", "Begrüßung", "Predigt", "Segen"]);
  const rig = describeRig(demoProject().fixtures);
  const plan = planScenes(items, [{name: "Lobpreis"}, {name: "Predigt"}], rig);
  assert.equal(plan[2].cue, 1);
  assert.equal(plan[3].cue, null);
  assert.ok(plan.every(item => item.draft.groups.length === rig.length));
  assert.deepEqual(parseOrder("Einfach nur ein langer Text ohne Programm"), []);
  assert.ok(cleanItems(Array.from({length: 60}, (_, index) => ({title: "Punkt " + index + " " + "x".repeat(60), kind: "quatsch"}))).every(item => item.title.length <= 32 && item.kind === "sonstiges"));
});

test("Projektprüfung findet doppelte Kanäle, fehlende Adressen und fehlende Ausgänge", () => {
  const project = demoProject();
  const text = value => checkProject(value).map(item => item.text).join("\n");
  assert.doesNotMatch(text(project), /Doppelt belegte/);
  const copy = structuredClone(project);
  copy.fixtures.push({...structuredClone(copy.fixtures[0]), id: "doppelt", name: "Zweites Gerät"});
  assert.match(text(copy), /Doppelt belegte Kanäle: .*Zweites Gerät/);
  assert.match(text({...project, universes: project.universes.map(universe => ({...universe, kind: "virtual"}))}), /Ohne DMX-Ausgang/);
  const empty = {...project, cues: []};
  assert.match(text(empty), /noch keine Szenen/);
  assert.doesNotMatch(text({...empty, lightkey: {cues: {a: {name: "Predigt"}}}}), /noch keine Szenen/);
  assert.deepEqual(checkProject({fixtures: []}).map(item => item.level), ["warning"]);
  assert.ok(checkProject(copy).every(item => ["error", "warning", "hint"].includes(item.level) && item.action));
});

test("Grundriss: schräges Foto entzerren, Wände und Bühne finden", () => {
  const [width, height] = [400, 500];
  const plan = {width, height, data: new Uint8ClampedArray(width * height * 4).fill(255)};
  const line = (x1, y1, x2, y2) => { for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) plan.data.set([0, 0, 0], (y * width + x) * 4); };
  line(100, 150, 300, 156); line(100, 40, 106, 156); line(294, 40, 300, 156); line(100, 40, 300, 46);
  const flat = straighten(plan, [[0, 0], [width, 0], [width, height], [0, height]], width, height);
  assert.deepEqual([...flat.data.slice((152 * width + 200) * 4, (152 * width + 200) * 4 + 3)], [0, 0, 0]);
  const walls = findWalls(flat);
  assert.equal(walls.length, 4);
  const [label] = findLabels([{text: "BÜHNE", x0: 180, y0: 90, x1: 220, y1: 110}, {text: "Tisch", x0: 0, y0: 0, x1: 9, y1: 9}], width, height);
  assert.equal(label.kind, "stage");
  const box = boxAround(walls, label.x, label.y);
  assert.ok(Math.abs(box.w - 0.47) < 0.04 && Math.abs(box.h - 0.21) < 0.04);
  assert.throws(() => straighten(plan, [[0, 0], [10, 10], [20, 20], [30, 30]], 50, 50), /keine Fläche/);
});

test("KI-Routen: ohne Modell klare Absage, Eingaben begrenzt, unbekannte Pfade bleiben frei", async () => {
  const off = createAiTools({builtinAi: {installed: () => false}, reader: {ocrImage: async (bytes, {words}) => words ? {text: "A001", words: []} : "A001"}});
  await assert.rejects(off.run("scene", {text: "warm", groups: []}), error => error.status === 409 && error.missingModel);
  const jpeg = Buffer.from([255, 216, 255, 224, 0, 0]).toString("base64");
  assert.deepEqual(await off.run("ocr", {data: jpeg}), {text: "A001"});
  assert.deepEqual(await off.run("ocr", {data: jpeg, words: true}), {text: "A001", words: []});
  await assert.rejects(off.run("ocr", {data: Buffer.from("GIF89a").toString("base64")}), {status: 400});
  assert.equal(off.matches({method: "POST", url: "/ai-tools/live"}), false);
  assert.equal(off.matches({method: "GET", url: "/ai-tools/scene"}), false);
  const seen = [];
  const on = createAiTools({builtinAi: {installed: () => true, generate: async options => { seen.push(options); return {value: {items: []}, text: "Erklärung"}; }}});
  assert.deepEqual(await on.run("order", {text: "Predigt"}), {items: []});
  assert.deepEqual(await on.run("explain", {findings: ["Ohne DMX-Adresse: PAR 1"]}), {text: "Erklärung"});
  assert.ok(seen[0].schema && !seen[1].schema);
  await assert.rejects(on.run("scene", {text: "x".repeat(1001), groups: []}), {status: 413});
});
