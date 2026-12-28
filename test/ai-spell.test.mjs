import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {corrected, understand} from "../public/ai-understand.mjs";
import {projectFacts} from "../public/ai-project.mjs";
import {demoProjectOf} from "../public/demo-shows.mjs";
import {restoreProject} from "../public/show-model.mjs";
import {meantWord, mistakes, readWords} from "../public/ai-spell.mjs";
import {buildEffect, lookPreset, readEffect} from "../public/ai-effect.mjs";
import {sampleEffect} from "../public/desk-effects.mjs";

const {profiles} = JSON.parse(readFileSync(new URL("../public/demo-geraete.json", import.meta.url), "utf8"));
const project = restoreProject(JSON.parse(JSON.stringify(demoProjectOf("gottesdienst", profiles)))), facts = projectFacts(project);
const read = sentence => understand(corrected(sentence, facts).text, facts);

test("Tippfehler werden gelesen, Namen des Projekts und gewöhnliche Wörter bleiben", () => {
  assert.equal(mistakes("lauflciht", "lauflicht"), 1, "zwei vertauschte Buchstaben sind ein Fehler");
  for (const [written, meant] of Object.entries({lauflitz: "Lauflicht", lauflciht: "Lauflicht", dunkelbau: "dunkelblau", wele: "Welle", gruen: "grün", waermer: "wärmer", schneler: "schneller", regenbgen: "Regenbogen"})) assert.equal(meantWord(written), meant, written);
  for (const word of ["Feier", "Wolle", "gerade", "Schwester", "kleinen", "Name", "Kanzler", "Lisa", "flickers", "Keyboarder", "Universen"]) assert.equal(meantWord(word), null, word);
  assert.deepEqual(readWords("mach predigt dunkel blau"), {text: "mach predigt dunkelblau", read: []});
  assert.equal(readWords("Mach Gelp heller", ["Gelp"]).text, "Mach Gelp heller", "ein eigener Name ist kein Tippfehler");
  assert.equal(readWords("Mach „Lauflitz“ heller").text, "Mach „Lauflitz“ heller", "in Anführungszeichen steht ein Name");
});

test("„mach lauflitz blitz rot dunkelblau“ wird ein schnelles Lauflicht in beiden Farben, nicht der Cue „Rot“", () => {
  assert.ok(facts.cues.some(({name}) => name === "Rot"));
  const {intent, wish} = read("mach lauflitz blitz rot dunkelblau");
  assert.equal(intent, "effect");
  assert.equal(wish.type, "color-chase");
  assert.deepEqual(wish.colors, ["#ff1f1f", "#0a2aff"]);
  assert.ok(wish.speed >= 2);
});

test("Farben im Satz sind nicht der gleichnamige Cue, außer er ist gemeint", () => {
  const about = sentence => { const {intent, cue, change} = read(sentence); return [intent, cue?.name, Object.keys(change ?? {}).join()]; };
  assert.deepEqual(about("mach rot heller"), ["look", "Rot", "level"], "die Farbe steckt nur im Namen");
  assert.deepEqual(about("mach die predigt rot"), ["look", "Predigt", "color"]);
  assert.deepEqual(about("mach Einlass 20 % heller"), ["look", "Einlass", "level"]);
  assert.deepEqual(read("mach Einlass 20 % heller").change.level, {factor: 1.2});
  assert.equal(read("mach lauflicht rot").intent, "effect");
  assert.equal(read("Lauflicht von der Mitte nach außen in Lila").wish.fanMode, "mirror");
  assert.equal(read("Lauflicht von der Mitte nach außen in Lila").fixtures.list.length, 0, "die Richtung ist keine Auswahl von Geräten");
});

test("Geräte bekommen eine Farbe oder Helligkeit, auch ohne Cue", () => {
  for (const [sentence, count] of [["PAR 1 blau", 1], ["P1 bis P4 rot", 4], ["setz par 1 auf 50%", 1], ["mach die LED-Bars rot", 4]]) { const {intent, fixtures} = read(sentence); assert.equal(intent, "paint", sentence); assert.equal(fixtures.length, count, sentence); }
  const {lightkey} = project, [uuid] = Object.entries(lightkey.fixtures).find(([, {map}]) => Object.keys(map.color ?? {}).length), preset = lookPreset("Blau", {color: "#0000ff", level: .5}, [uuid], lightkey);
  assert.deepEqual(preset.fixtures[uuid].segments, [{intensity: .5, color: [0, 0, 1]}]);
  assert.deepEqual(preset.effects, []);
});

test("Fehlt etwas, fragt der Helfer nach", () => {
  const about = sentence => { const result = read(sentence); return result.intent === "ask" ? result.about : result.intent; };
  assert.equal(about("mach einen effekt"), "effect");
  assert.equal(about("mach die predigt schöner"), "cue");
  assert.equal(about("mach blau"), "color");
  assert.equal(about("mach was mit PAR 1"), "fixtures");
  assert.equal(about("mach einen effekt mit blau und grün"), "effect", "zwei Farben reichen für einen Farbwechsel");
  assert.equal(read("mach einen effekt mit blau und grün").wish.type, "color-fade");
  assert.equal(read("blubb").intent, null);
});

test("Blitz: alle zugleich an und aus, höchstens drei Mal in der Sekunde", () => {
  const wish = readEffect("Blitz in Weiß"), effect = buildEffect(wish, ["A", "B"]);
  assert.equal(wish.flash, true);
  const levels = Array.from({length: 1200}, (_, index) => sampleEffect(effect, index / 400).map(({intensity}) => intensity));
  assert.ok(levels.every(([a, b]) => Math.abs(a - b) < .001), "alle zugleich");
  const starts = levels.filter(([a], index) => index && a > .5 && levels[index - 1][0] <= .5).length;
  assert.ok(starts >= 6 && starts <= 9, `${starts} Blitze in drei Sekunden`);
  const two = buildEffect(readEffect("Blitz rot und blau"), ["A", "B"]);
  assert.equal(two.type, "color-steps");
  assert.ok(two.speed * two.samples.length <= 3.01);
});
