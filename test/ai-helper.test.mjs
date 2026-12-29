import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {restoreProject} from "../public/show-model.mjs";
import {demoShow} from "../public/demo-show.mjs";
import {normalizeRoom, objectFromMeters, objectMeters} from "../public/room-model.mjs";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {answerQuestion, chooseCue, chooseFixtures, factsText, projectFacts} from "../public/ai-project.mjs";
import {understand} from "../public/ai-understand.mjs";
import {faultSteps, symptomIds, symptomIn} from "../public/ai-faults.mjs";
import {changeColor, changeIn, planLook} from "../public/ai-look.mjs";
import {fromPicture, layStage, readStage} from "../public/ai-stage.mjs";
import {planPlace} from "../public/ai-place.mjs";
import {buildEffect, effectPreset, readEffect} from "../public/ai-effect.mjs";
import {sampleEffect} from "../public/desk-effects.mjs";
import {cueNames, fixtureGroups, fixtureNames, mergeAiNames} from "../public/ai-names.mjs";
import {inWords, manualHits} from "../public/ai-say.mjs";
import {localize} from "../public/i18n.mjs";
import {cableEnds} from "../public/cable-plan.mjs";
import {deskMode as profileMode} from "../public/desk-convert.mjs";
import manual from "../public/handbuch/help-content-de.mjs";

const {profiles} = JSON.parse(readFileSync(new URL("../public/demo-geraete.json", import.meta.url), "utf8"));
const project = () => restoreProject(JSON.parse(JSON.stringify(demoShow(profiles))));
const show = project(), facts = projectFacts(show);
const names = list => list.map(({name}) => name);
const intent = sentence => understand(sentence, facts).intent;

test("Fragen zum Projekt: Antworten stammen aus den echten Daten", () => {
  const first = show.universes[0].id, there = show.fixtures.filter(fixture => fixture.universe === first);
  const answer = answerQuestion(`Welche Geräte hängen an Universum ${first}?`, facts);
  assert.equal(answer.rows.length, there.length);
  assert.match(answer.text, new RegExp(`hängen ${there.length} Geräte`));
  const par = show.fixtures.find(({name}) => name === "PAR 1"), start = par.start;
  assert.match(answerQuestion(`Was liegt auf Adresse ${start} in Universum ${par.universe}?`, facts).text, /PAR 1/);
  assert.match(answerQuestion("Welche Adresse hat PAR 1?", facts).text, new RegExp(`Universum ${par.universe}, Adresse ${start}`));
  const cue = answerQuestion("Wo ist die Szene Predigt?", facts);
  assert.equal(show.lightkey.cues[cue.cue].name, "Predigt");
  assert.deepEqual(cue.openFirst, {kind: "cue", id: cue.cue});
  assert.match(answerQuestion("Which fixtures are in universe 99?", facts).text, /gibt es in diesem Projekt nicht/);
  assert.equal(answerQuestion("Wie warm ist es heute?", facts), null, "wovon das Projekt nichts weiß, wird nicht beantwortet");
  assert.ok(factsText("Predigt", facts).length <= 6000);
});

test("Geräte und Cues werden am Namen, an Bereichen und an der Art erkannt", () => {
  assert.deepEqual(names(chooseFixtures("PAR 1 bis PAR 4", facts).list), ["PAR 1", "PAR 2", "PAR 3", "PAR 4"]);
  assert.deepEqual(names(chooseFixtures("PAR 1 und PAR 3", facts).list), ["PAR 1", "PAR 3"]);
  assert.ok(chooseFixtures("alle Moving Heads", facts).list.every(({type}) => type.startsWith("moving-head")));
  assert.equal(chooseCue("Mach die Prediht heller", facts)?.cue.name, "Predigt", "ein Tippfehler schadet nicht");
});

test("Sätze werden der richtigen Aufgabe zugeordnet, deutsch und englisch", () => {
  const expected = {"Mach die Predigt etwas wärmer": "look", "PAR 5 leuchtet nicht": "fault", "Why is PAR 2 dark?": "fault", "Stell sechs PARs auf die Fronttraverse": "place", "Put PAR 1 to PAR 4 on the front truss": "place",
    "Band links, Kanzel rechts, 40 Stühle": "stage", "Füge ein Sofa und zwei Sessel hinzu": "stage", "langsame blaue Welle von links nach rechts": "effect", "slow blue wave from left to right": "effect", "Alle Moving Heads kreisen langsam": "effect",
    "Nenne PAR 1 in Kanzel links um": "rename", "PAR 1 bis PAR 4 in die Gruppe Boden": "group", "Namen aufräumen": "names", "Füge 4 PARs hinzu": "add-fixture", "Neue Szene warm und ruhig fürs Gebet": "scene", "mehr Licht bitte": "which-cue", "Hallo": "hello"};
  for (const [sentence, wanted] of Object.entries(expected)) assert.equal(intent(sentence), wanted, sentence);
  assert.equal(understand("Wie drucke ich einen Kabelplan?", facts).manual, true);
  assert.equal(understand("noch etwas dunkler", facts, {cue: chooseCue("Predigt", facts).cue.id}).cue.name, "Predigt", "Nachsatz bezieht sich auf den Cue davor");
  assert.equal(understand("Lobpreisabend blauer", facts, {cue: chooseCue("Predigt", facts).cue.id}).intent, "which-cue", "ein unbekannter Name trifft nie den falschen Cue");
});

test("Der KI-Helfer schaltet und löscht nie", () => {
  for (const sentence of ["Schalte die Predigt an", "Licht aus", "Blackout", "turn the light on", "Mach alles aus"]) assert.equal(intent(sentence), "switch", sentence);
  for (const sentence of ["Lösche PAR 3", "Entferne die Predigt", "delete PAR 3"]) assert.equal(intent(sentence), "delete", sentence);
  const source = readFileSync(new URL("../public/ai-helper.mjs", import.meta.url), "utf8");
  assert.equal(/\b(?:toggleCue|setCue|allOff|setMaster|startDmx|playTouchCue|togglePreset|deactivateAll)\b/.test(source), false);
});

test("Lichtstimmung ändern: nur ein Vorschlag, gemeinsame Presets bleiben für andere Cues gleich", () => {
  const program = show.lightkey, before = JSON.stringify(program), cue = chooseCue("Predigt", facts).cue;
  const plan = planLook(program, cue.id, changeIn("etwas dunkler und wärmer"));
  assert.equal(JSON.stringify(program), before, "das Original bleibt unberührt");
  assert.ok(plan.any && plan.cue.intensity < 1);
  const lights = (source, id) => { const engine = createLightkeyEngine(structuredClone(source), {now: () => 0}); engine.setCue(id, true, {fade: 0, force: true}); return JSON.stringify(engine.lights(engine.output(), show.fixtures, profileMode)); };
  assert.notEqual(lights(program, cue.id), lights(plan.program, cue.id));
  for (const id of Object.keys(program.cues)) if (id !== cue.id) assert.equal(lights(program, id), lights(plan.program, id), program.cues[id].name);
  const [red, , blue] = changeColor([.5, .5, .5], changeIn("wärmer"));
  assert.ok(red > blue);
  assert.throws(() => planLook(program, "gibt-es-nicht", changeIn("heller")));
});

test("Geräte platzieren: auf die Traverse, im Raum, ohne Geräte zu erfinden", () => {
  const plan = planPlace("Stell sechs PARs auf die Fronttraverse", facts), truss = facts.overlays.find(({key}) => key === `o:${plan.target.index}`), room = normalizeRoom(show.room);
  assert.equal(plan.moves.length, 6);
  assert.match(truss.name, /front/i);
  for (const move of plan.moves) {
    assert.ok(Math.abs(move.cy - truss.m.cy) < .05 && Math.abs(move.cx - truss.m.cx) <= truss.m.w / 2 && move.cx >= 0 && move.cx <= room.width);
    assert.deepEqual(move.mount, {type: "truss"});
  }
  assert.equal(new Set(plan.moves.map(({cx}) => cx)).size, 6, "alle an einem eigenen Platz");
  const many = planPlace("Stell 99 PARs auf die Fronttraverse", facts);
  assert.ok(many.moves.length < 99 && many.notes.some(note => note.includes("nur")));
  const bare = projectFacts({...show, overlays: []}), made = planPlace("Häng PAR 1 bis PAR 4 an die hintere Traverse", bare);
  assert.equal(made.create.kind, "truss");
  assert.ok(objectFromMeters(made.create, room));
});

test("Bühne beschreiben: Objekte des Plans, Anzahl, Seite, nichts außerhalb des Raums", () => {
  const read = readStage("Band links, Kanzel rechts, 40 Stühle und ein Einhorn"), room = {width: 12, depth: 9, height: 5};
  assert.deepEqual(read.unknown, ["einhorn"]);
  const items = layStage(read.entries, {room, overlays: []}).map(({item}) => item), meters = items.map(item => ({kind: item.kind, ...objectMeters(item, room)}));
  assert.ok(items.some(({kind}) => kind === "drumKit") && items.some(({kind}) => kind === "lectern") && items.some(({kind}) => kind === "chairs"));
  assert.ok(meters.find(({kind}) => kind === "drumKit").cx < 6 && meters.find(({kind}) => kind === "lectern").cx > 6);
  for (const m of meters) assert.ok(m.cx - m.w / 2 > -.01 && m.cx + m.w / 2 < 12.01 && m.cy - m.d / 2 > -.01 && m.cy + m.d / 2 < 9.01, m.kind);
  assert.deepEqual(readStage("two plants and a table").entries.map(({count, kind}) => [count, kind]), readStage("zwei Pflanzen und ein Tisch").entries.map(({count, kind}) => [count, kind]));
  assert.equal(readStage("Setz ein Sofa neben den Altar").entries.length, 1, "der Altar ist hier nur die Ortsangabe");
  const seen = fromPicture([{what: "Schlagzeug", x: .1, y: .2, w: .2, h: .3}, {what: "Drache", x: .5, y: .5, w: .1, h: .1}, {what: "Rednerpult", x: .8, y: .5, w: .1, h: .4}], {room, overlays: []});
  assert.deepEqual(seen.unknown, ["Drache"]);
  const [drums, desk] = layStage(seen.entries, {room, overlays: []}).map(({item}) => objectMeters(item, room));
  assert.ok(drums.cx < desk.cx && drums.cy < desk.cy, "links und weiter hinten");
});

test("Effekt beschreiben: Richtung, Farbe und Tempo kommen an", () => {
  const wish = readEffect("langsame blaue Welle von links nach rechts"), effect = buildEffect(wish, ["0", "1", "2", "3", "4", "5", "6", "7"]);
  assert.equal(wish.type, "dimmer-wave");
  assert.equal(wish.color, "#1f4dff");
  const brightest = time => { const levels = sampleEffect(effect, time).map(({intensity}) => intensity); return levels.indexOf(Math.max(...levels)); };
  const path = [0, .5, 1, 1.5, 2].map(brightest), steps = path.slice(1).map((at, index) => (at - path[index] + 8) % 8);
  assert.ok(steps.every(step => step < 4) && steps.some(step => step > 0), `läuft nach rechts: ${path}`);
  assert.equal(readEffect("wave from right to left").direction, -1);
  assert.ok(readEffect("schnelles Lauflicht").speed > readEffect("langsames Lauflicht").speed);
  assert.equal(readEffect("Guten Morgen"), null);
  const uuids = Object.keys(show.lightkey.fixtures).slice(0, 3), preset = effectPreset("Welle", wish, uuids, show.lightkey);
  assert.deepEqual(Object.keys(preset.fixtures), uuids);
  assert.equal(preset.effects.length, 1);
});

test("Fehlerhilfe: findet, was im Projekt steht, und fragt nur nach dem Rest", () => {
  const fixture = facts.fixtures.find(({name}) => name === "PAR 5"), dark = faultSteps(fixture, facts, "dark", {now: {level: 0, color: "#ffffff"}});
  assert.equal(dark[0].id, "output");
  assert.equal(dark.find(({id}) => id === "value").state, "bad");
  assert.match(dark.find(({id}) => id === "address").question, new RegExp(String(fixture.start).padStart(3, "0")));
  assert.equal(dark.at(-1).state, "end");
  for (const symptom of symptomIds) for (const step of faultSteps(fixture, facts, symptom)) assert.ok(["ok", "bad", "ask", "end"].includes(step.state) && step.title && (step.text || step.question && step.advice), `${symptom}/${step.id}`);
  const again = projectFacts(project());
  assert.equal(faultSteps(fixture, again, "flicker").find(({id}) => id === "clash").state, "ok", "ein Gerät stört sich nicht selbst");
  const twin = project();
  twin.fixtures[1].universe = twin.fixtures[0].universe; twin.fixtures[1].start = twin.fixtures[0].start;
  const clash = projectFacts(twin);
  assert.equal(faultSteps(clash.fixtures[0], clash, "flicker").find(({id}) => id === "clash").state, "bad");
  assert.match(faultSteps(fixture, facts, "dark").find(({id}) => id === "power").advice, /Netzstecker.*Öffne das Gerät nicht selbst/);
  const plan = {version: 1, cables: [{id: "k1", name: "D1", type: "dmx", from: `f:${facts.fixtures[0].id}`, to: `f:${fixture.id}`, points: []}]};
  const wired = projectFacts({...show, cablePlan: plan}, {ends: cableEnds({room: show.room, fixtures: show.fixtures, overlays: show.overlays})});
  assert.match(faultSteps(wired.fixtures[fixture.index], wired, "dark").find(({id}) => id === "cable").question, /D1/);
  assert.equal(symptomIn("PAR 5 flackert"), "flicker");
  assert.equal(symptomIn("MH1 does not move"), "move");
  assert.equal(symptomIn("Make it darker"), null);
});

test("Namen aufräumen: eindeutig, nach Muster, ohne Zahlenwerte zu ändern", () => {
  for (const scheme of ["kind", "place", "short"]) {
    const rows = fixtureNames(facts.fixtures, scheme), next = new Map(facts.fixtures.map(({id, name}) => [id, name]));
    for (const row of rows) next.set(row.id, row.name);
    assert.equal(new Set(next.values()).size, facts.fixtures.length, scheme);
    assert.ok([...next.values()].every(name => name.length <= 40));
  }
  const cue = (id, name, inside = "") => ({id, name, page: {id: "s"}, parts: inside ? [{name: inside}] : []});
  const cues = [cue("a", "predigt  ruhig ,"), cue("b", "Neuer Cue 3", "Warmweiß"), cue("c", "Gebet"), cue("d", "Gebet"), cue("e", "50 %"), cue("f", "50 %"), cue("g", "Segen Kopie")];
  assert.deepEqual(cueNames(cues).map(({id, name}) => [id, name]), [["a", "Predigt Ruhig"], ["b", "Warmweiß"], ["d", "Gebet 2"], ["g", "Segen"]]);
  const mixed = mergeAiNames([], cues, [{id: "c", name: "Fürbitte"}, {id: "zz", name: "Erfunden"}, {id: "d", name: "50 %"}]);
  assert.deepEqual(mixed.map(({id, name}) => [id, name]), [["c", "Fürbitte"]], "nur bekannte Cues, keine doppelten Namen");
  const loose = facts.fixtures.map(fixture => ({...fixture, groups: []}));
  assert.ok(fixtureGroups(loose).every(({group}) => group));
  assert.equal(fixtureGroups(loose.map(fixture => ({...fixture, groups: ["A"]}))).length, 0);
});

test("Antworten auf Englisch und Suche im Handbuch", () => {
  const english = text => inWords(text, value => localize(value, "en"), "en", () => null);
  assert.equal(english("An Universum 1 hängen 25 Geräte. Belegt sind 208 von 512 Kanälen."), "Universe 1 has 25 fixtures. 208 of 512 channels are in use.");
  assert.equal(english("LED-PAR · Universum 1 · Adresse 8–15"), "LED PAR · Universe 1 · Address 8–15");
  assert.match(english("„Lied. Eins“ steht auf der Live-Seite „Gottesdienst“."), /“Lied\. Eins” is on the live page “Gottesdienst”\./);
  assert.match(manualHits("Wie drucke ich einen Kabelplan?", manual)[0].title, /Kabelplan/);
  assert.deepEqual(manualHits("Quark mit Sauce", manual), []);
});

test("Was gerade in Design ist: Der Helfer liest Auswahl und Handwerte", () => {
  const blinder = show.fixtures.find(({shortName}) => shortName === "BL"), state = design => projectFacts(show, {runtime: {design}});
  const ask = (sentence, design) => understand(sentence, state(design)).answer;
  assert.match(ask("grade mit Design bei BL", {}).text, /^Nein, Blinder links/);
  assert.match(ask("nein der BL ist ja grade im design oder", {selected: [blinder.id], manual: []}).text, /ausgewählt, aber noch nicht verändert/);
  const answer = ask("nein der BL ist ja grade im design oder", {selected: [blinder.id], manual: [{id: blinder.id, words: ["Dimmer 60 %"]}]});
  assert.match(answer.text, /^Ja, .* von Hand eingestellt/);
  assert.match(answer.rows[0].detail, /Dimmer 60 %/);
  assert.match(ask("Was ist gerade in Design ausgewählt?", {}).text, /nichts ausgewählt/);
});

test("LUMI erkennt den eigenen Namen und direkte Anreden", () => {
  for (const question of ["Wer bist du?", "Wie heißt du?", "LUMI, wer bist du?", "Who are you?"]) {
    assert.equal(understand(question, {}).intent, "identity");
  }
  assert.equal(understand("Hallo LUMI!", {}).intent, "hello");
  assert.equal(understand("LUMI, hallo!", {}).intent, "hello");
});
