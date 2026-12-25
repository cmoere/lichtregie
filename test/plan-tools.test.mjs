import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {groupPoints, lightkeyPosition} from "../public/group-aim.mjs";
import {aimFixture, savePositionPreset} from "../public/moving-head-aim.mjs";
import {fixtureOptics, frameDetails, hull, litArea} from "../public/fixture-optics.mjs";
import {fixtureBeam} from "../public/stage-view.mjs";
import {barSymbol, spotSymbol} from "../public/fixture-symbols.mjs";
import {genericProfiles, normalizeProfile} from "../public/profile-model.mjs";
import {normalizeMount} from "../public/moving-head-geometry.mjs";
import {importLightkeyProject} from "../public/lightkey-import.mjs";
import {readSegments} from "../public/segment-digits.mjs";
import {editPlan, mergePlan, packPlan, planChanges, planCopy, unpackPlan} from "../public/plan-edit.mjs";
import {readStageShare, stageShareUrl} from "../public/stage-share.mjs";

const heads = [["a", 1], ["b", 4], ["c", 8], ["d", 11]].map(([id, x]) => ({id, position: [x, 5, 8]}));

test("Gemeinsam ausrichten: Punkt, Spiegelung und Fächer ergeben die richtigen Zielpunkte", () => {
  const target = [5, 1.6, 3];
  assert.deepEqual([...groupPoints(heads, {mode: "point", target}).values()], Array(4).fill(target));
  assert.deepEqual([...groupPoints(heads, {mode: "mirror", target}).entries()].map(([id, point]) => [id, point[0]]), [["a", 5], ["b", 5], ["c", 7], ["d", 7]]);
  assert.deepEqual([...groupPoints(heads, {mode: "mirror", target, side: "right"}).values()].map(point => point[0]), [7, 7, 5, 5]);
  assert.equal(groupPoints([...heads, {id: "m", position: [6, 5, 8]}], {mode: "mirror", target}).get("m")[0], 6, "ein Gerät in der Mitte leuchtet auf die Achse");
  assert.deepEqual([...groupPoints(heads, {mode: "fan", target, spread: 6}).values()].map(point => point[0]), [2, 4, 6, 8]);
  assert.deepEqual([...groupPoints(heads, {mode: "fan", target, spread: 6, crossed: true}).values()].map(point => point[0]), [8, 6, 4, 2]);
});

test("Gespiegelte Köpfe bekommen spiegelbildliche Pan-Werte und gleiche Tilt-Werte", () => {
  const profile = normalizeProfile({...genericProfiles.find(item => item.id === "generic-moving-spot-11")});
  const base = {profile: "custom", profileRef: {id: profile.id, revision: profile.revision, modeId: profile.modes[0].id}, definition: profile, start: 1, universe: 1, rotation: 0,
    mount: {type: "truss", panRange: 540, tiltRange: 270}};
  const points = groupPoints(heads, {mode: "mirror", target: [5, 1.6, 3]});
  const [first, , , last] = heads.map(head => aimFixture(base, head.position, points.get(head.id)));
  assert.ok(first.ok && last.ok);
  assert.ok(Math.abs(first.pan + last.pan) < 1e-6 && Math.abs(first.tilt - last.tilt) < 1e-6);
  const presets = [];
  savePositionPreset(presets, "Spiegel", [["a", first], ["d", last]]);
  for (const light of Object.values(presets[0].lights)) assert.equal(light.level, 0, "ein Positionspreset schaltet kein Licht ein");
});

test("Position im Lightkey-Bereich trifft denselben DMX-Wert wie die Berechnung", () => {
  const data = importLightkeyProject(readFileSync(new URL("../public/vorlagen/PGB-Gottesdienst.lightkeyproj", import.meta.url)));
  const movers = Object.values(data.lightkey.fixtures).filter(info => info.map?.pan);
  assert.equal(movers.length, 2);
  for (const info of movers) for (const zero of [Math.PI / 2, -Math.PI / 2]) for (const invertPan of [false, true]) {
    const patched = {...info, tiltZero: zero, invertPan};
    const {pan, tilt} = lightkeyPosition({shares: {pan: 0.3, tilt: 0.7}}, patched);
    // Same formulas as the Lightkey engine uses for its output.
    assert.ok(Math.abs(0.5 + pan * 180 / Math.PI / info.map.pan.range * (invertPan ? -1 : 1) - 0.3) < 1e-9);
    assert.ok(Math.abs(0.5 + (tilt - zero) * 180 / Math.PI / info.map.tilt.range * (patched.invertTilt ? -1 : 1) - 0.7) < 1e-9);
  }
});

test("Leisten zeigen nur Segmente, die der DMX-Modus steuert, mit den Farben aus dem Frame", () => {
  const profile = normalizeProfile(genericProfiles.find(item => item.id === "generic-rgb-pixels"));
  const bar = {profile: "custom", profileRef: {id: profile.id, modeId: profile.modes[0].id}, definition: profile, start: 11, universe: 1};
  const optics = fixtureOptics(bar, "pixel-bar");
  assert.deepEqual([optics.segments, optics.length, optics.lengthSource, optics.angleSource], [4, 1, "assumed", "assumed"]);
  const frame = Array(512).fill(0);
  frame[10] = 255;
  frame[10 + 5] = 128;
  assert.deepEqual(frameDetails(bar, frame).cells, [[255, 0, 0], [0, 0, 128], [0, 0, 0], [0, 0, 0]]);
  const own = fixtureOptics({...bar, mount: {beam: 25, length: 1.2}}, "pixel-bar");
  assert.deepEqual([own.angle, own.length, own.lengthSource], [25, 1.2, "manual"]);
  assert.equal((barSymbol({length: 50, segments: 4}).match(/fx-cell/g) ?? []).length, 4);
  assert.match(spotSymbol({type: "profile-spot"}), /fx-body/);
  const documented = {...bar, definition: {...profile, physical: [{label: "Abstrahlwinkel", value: "7–30°"}, {label: "Maße (B × H × T)", value: "1070 × 90 × 65 mm"}]}};
  assert.deepEqual([fixtureOptics(documented, "led-bar").zoom, fixtureOptics(documented, "led-bar").length], [[7, 30], 1.07]);
});

test("Montageangaben mit Winkel und Länge bleiben erhalten, ungültige entfallen, alte Projekte laden weiter", () => {
  assert.deepEqual(normalizeMount({type: "truss", beam: 19, length: 1.07}), {type: "truss", beam: 19, length: 1.07});
  assert.equal(normalizeMount({beam: 500, length: -1}), undefined);
  assert.equal(normalizeMount(undefined), undefined);
});

test("Ausleuchtungsfläche: Größe senkrecht unter dem Gerät, offen bei flachem Licht, keine nach oben", () => {
  const down = litArea({origin: [0, 4, 0], dir: [0, -1, 0], angle: 53.13});
  const radius = Math.max(...down.points.map(([x, y]) => Math.hypot(x, y)));
  assert.ok(Math.abs(radius - 2) < 0.02 && !down.open);
  const bar = litArea({origin: [0, 4, 0], dir: [0, -1, 0], angle: 53.13}, {length: 1, along: [1, 0]});
  assert.ok(Math.abs(Math.max(...bar.points.map(([x]) => x)) - 2.5) < 0.02);
  assert.equal(litArea({origin: [0, 1, 0], dir: [0, 1, 0], angle: 20}), null);
  assert.equal(litArea({origin: [0, 3, 0], dir: [0, 0, 1], angle: 20}).open, true);
  assert.equal(hull([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1]]).length, 4);
  assert.equal(fixtureBeam({x: 50, y: 50, type: "led-par", angle: 60}).angle, 60);
});

/** Simple seven-segment display as RGBA picture. */
function display(text, {on = [255, 60, 40], off = [18, 16, 18], slant = 0, height = 80, extra = []} = {}) {
  const segments = {0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", A: "abcefg"};
  const w = height * 0.52, t = height * 0.13, gap = height * 0.32, width = Math.round(80 + text.length * (w + gap) + height * 0.3), rows = height + 60;
  const data = new Uint8ClampedArray(width * rows * 4);
  for (let index = 0; index < width * rows; index++) data.set([...off, 255], index * 4);
  const fill = (x1, y1, x2, y2) => { for (let y = Math.round(y1); y < y2; y++) for (let x = x1; x < x2; x++) data.set(on, (y * width + Math.round(x + slant * (30 + height - y))) * 4); };
  [...text].forEach((char, place) => {
    const x = 30 + place * (w + gap), y = 30, m = y + height / 2 - t / 2, e = 2;
    const parts = {a: [x + e, y, x + w - e, y + t], d: [x + e, y + height - t, x + w - e, y + height], g: [x + e, m, x + w - e, m + t],
      f: [x, y + e, x + t, m + t / 2 - e], b: [x + w - t, y + e, x + w, m + t / 2 - e], e: [x, m + t / 2 + e, x + t, y + height - e], c: [x + w - t, m + t / 2 + e, x + w, y + height - e]};
    for (const segment of segments[char] ?? "") fill(...parts[segment]);
  });
  for (const area of extra) fill(...area);
  return {data, width, height: rows};
}

test("Leuchtziffern: Adressen auf hellen, dunklen und schrägen Anzeigen", () => {
  for (const text of ["001", "025", "137", "264", "389", "470", "512", "A108"]) assert.equal(readSegments(display(text))?.address, Number(text.slice(-3)), text);
  assert.equal(readSegments(display("253", {on: [30, 40, 32], off: [140, 180, 150]}))?.address, 253, "LCD");
  assert.equal(readSegments(display("469", {slant: 0.14}))?.address, 469, "schräg");
});

test("Leuchtziffern: unvollständige oder unmögliche Anzeigen werden nicht geraten", () => {
  assert.equal(readSegments(display("888"))?.address ?? null, null, "keine DMX-Adresse");
  assert.equal(readSegments(display("4", {}))?.address ?? null, null);
  // One digit covered by a reflection: better no address than a wrong one.
  assert.equal(readSegments(display("25", {extra: [[116, 30, 158, 110]]}))?.address ?? null, null);
  assert.equal(readSegments({data: new Uint8ClampedArray(200 * 100 * 4).fill(120), width: 200, height: 100}), null);
});

const project = () => ({projectName: "Test", room: {width: 12, depth: 16, height: 6}, targets: [{id: "pult", name: "Pult", x: 50, y: 20, z: 1.6}],
  overlays: [{kind: "stage", name: "Bühne", x: 10, y: 0, width: 80, height: 25}, {kind: "box", name: "Fest", x: 1, y: 90, width: 5, height: 5, locked: true}],
  fixtures: [{id: "p1", name: "PAR 1", x: 20, y: 70, type: "led-par"}, {id: "p2", name: "PAR 2", x: 80, y: 70, z: 4, rotation: 180, mount: {type: "truss"}, type: "led-par"}]});

test("Leuchtziffern: sichere Lesungen sind gekennzeichnet, schwacher Kontrast und Störungen am Rand stören nicht", () => {
  assert.equal(readSegments(display("137"))?.sure, true);
  const weak = readSegments(display("253", {on: [96, 104, 96], off: [128, 138, 128]}));
  assert.equal(weak?.address, 253, "schwaches LCD");
  // A label strip and a button next to the row must not become digits.
  const beside = readSegments(display("264", {extra: [[2, 2, 200, 8], [4, 60, 14, 74]]}));
  assert.equal(beside?.address, 264, "Rahmen und Taste neben der Anzeige");
  for (const text of ["7", "42"]) { const found = readSegments(display(text)); assert.ok(!found?.sure, `${text}: zu kurz für eine sichere Adresse`); }
});

test("Browser-Bearbeitung überträgt nur Geometrie und meldet genau die Änderungen", async () => {
  const sent = planCopy({...project(), fixtures: project().fixtures.map(item => ({...item, lights: "geheim", definition: {id: "x"}, start: 5}))});
  assert.doesNotMatch(JSON.stringify(sent), /geheim|definition|"start"/);
  const received = await unpackPlan(await packPlan(sent));
  assert.equal(planChanges(sent, received).count, 0, "ohne Bearbeitung keine Änderung");
  let edited = editPlan(received, "f:p1", {cx: 6, cy: 8});
  edited = editPlan(edited, "f:p1", {z: 3.3});
  edited = editPlan(edited, "f:p2", {mount: {type: undefined}, rotation: 90});
  edited = editPlan(edited, "o:0", {w: 6});
  edited = editPlan(edited, "t:pult", {z: 1.2});
  const changes = planChanges(sent, await unpackPlan(await packPlan(edited)));
  assert.deepEqual([changes.fixtures.map(item => item.id), changes.overlays.map(item => item.index), changes.targets.map(item => item.id)], [["p1", "p2"], [0], ["pult"]]);
  assert.deepEqual([changes.fixtures[0].to.x, changes.fixtures[0].to.y, changes.fixtures[0].to.z], [50, 50, 3.3]);
  assert.equal(changes.fixtures[1].to.mount, undefined);
  assert.equal(edited.overlays[0].width, 50);
});

test("Was inzwischen am PC geändert wurde, bleibt unangetastet", () => {
  const sent = planCopy(project());
  const edited = editPlan(editPlan(sent, "f:p1", {cx: 1}), "f:p2", {cx: 11});
  const now = {fixtures: project().fixtures.map(item => item.id === "p2" ? {...item, x: 60} : item), overlays: project().overlays, aimTargets: project().targets};
  const merged = mergePlan(now, planChanges(sent, edited));
  assert.deepEqual([merged.fixtures.map(item => item.id), merged.skipped, merged.count], [["p1"], ["PAR 2"], 1]);
  assert.throws(() => planChanges(sent, {...edited, room: {width: 5, depth: 5, height: 3}}), /Raummaße/);
});

test("Beschädigte Pläne werden abgewiesen", async () => {
  await assert.rejects(unpackPlan("kein Plan"));
  await assert.rejects(unpackPlan(await packPlan({v: 2})), /ungültig/);
  const strange = await unpackPlan(await packPlan({v: 1, room: {}, fixtures: [{id: "a", x: 900, y: "x", rotation: 1e9, mount: {type: "erfunden"}}, {x: 1}], overlays: [{kind: "unbekannt"}, null], targets: "nein"}));
  assert.deepEqual([strange.fixtures.length, strange.fixtures[0].x, strange.fixtures[0].rotation, strange.fixtures[0].mount, strange.overlays], [1, 100, 0, undefined, [null, null]]);
});

test("Online-Bühnenplan enthält Montage, Leistenlänge und Zielpunkte; alte Links bleiben lesbar", async () => {
  const {fixtures, overlays, room, targets} = project();
  const url = await stageShareUrl({projectName: "T", room, overlays, targets, fixtures: fixtures.map((item, index) => ({...item, universe: 1, start: index + 1, length: 1, segments: 8, angle: 25}))});
  const plan = await readStageShare(url.slice(url.indexOf("#")));
  assert.deepEqual([plan.fixtures[1].mount, plan.fixtures[1].length, plan.fixtures[1].segments, plan.fixtures[1].angle], [{type: "truss"}, 1, 8, 25]);
  assert.deepEqual(plan.targets, [{name: "Pult", x: 50, y: 20, z: 1.6}]);
  const old = await stageShareUrl({projectName: "Alt", fixtures: [{name: "A", x: 1, y: 2, type: "led-par"}]});
  assert.deepEqual((await readStageShare(old.slice(old.indexOf("#")))).targets, []);
});
