import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {bulbs, bodyNames, glowsOnly, isLong} from "../public/desk-bodies.mjs";
import {demoProjectOf} from "../public/demo-shows.mjs";
import {nameWheels, namesLost, nearestSlot, wheelColor, wheelOf} from "../public/wheel-colors.mjs";

const {profiles} = JSON.parse(readFileSync(new URL("../public/demo-geraete.json", import.meta.url)));
const spot = profiles.spot, mode = spot.modes.find(({id}) => id === "12ch"), project = demoProjectOf("openair", profiles);
const mapOf = short => Object.values(project.lightkey.fixtures).find(({fixture}) => fixture === `demo-${short}`).map;

test("ein Farbrad liefert die Farben, die im Geräteprofil stehen", () => {
  const wheel = wheelOf(mapOf("t2"), mode);
  assert.equal(wheel.key, "custom--channel-6");
  assert.deepEqual(wheel.slots.slice(0, 5).map(({name}) => name), ["Offen", "Gelb", "Pink", "Grün", "Peachblow"]);
  assert.deepEqual(wheelColor(wheel, {[wheel.key]: [7, .5]}), [1, 0, 0]);
  assert.equal(nearestSlot(wheel, "#ff1414").name, "Rot");
  assert.equal(nearestSlot(wheel, "#1432ff").name, "Blau");
  // Lights that mix their colours and lights with one white have no wheel.
  assert.equal(wheelOf(mapOf("w1"), profiles.wash.modes[0]), null);
  assert.equal(wheelOf(mapOf("bl1"), profiles.blinder.modes[1]), null);
});

test("ältere gespeicherte Profile bekommen Namen und Farben zurück, ohne dass sich ein DMX-Wert ändert", () => {
  const old = structuredClone(spot), numbers = profile => profile.modes.map(item => item.channels.map(channel => (channel.ranges ?? []).map(({min, max, function: kind}) => [min, max, kind])));
  let count = 0;
  for (const item of old.modes) for (const channel of item.channels) for (const range of channel.ranges ?? []) if (range.description) { delete range.description; range.name = `Position ${++count}`; }
  assert.ok(namesLost(old));
  assert.ok(nameWheels(old, spot) >= count);
  assert.deepEqual(numbers(old), numbers(spot));
  assert.equal(namesLost(old), false);
  assert.ok(wheelOf(mapOf("t2"), old.modes.find(({id}) => id === "12ch")).slots.length > 8);
});

test("LED-Schlauch, Lichterkette und Nebelgerät: eigene Zeichnungen ohne Lichtstrahl", () => {
  for (const kind of ["hose", "chain", "haze"]) assert.ok(bodyNames[kind] && glowsOnly(kind));
  assert.ok(isLong("hose") && !isLong("haze") && !glowsOnly("bar"));
  const {swags, list} = bulbs(120, 8);
  assert.ok(swags > 1 && list.length >= swags * 3 && list.every(([x, y]) => Math.abs(x) <= .5 && y >= 0 && y <= 1));
});

test("die Demo-Projekte zeigen auch Uplights, LED-Schlauch, Lichterketten und viele Farben", () => {
  const groups = new Set(project.fixtures.flatMap(fixture => fixture.groups));
  for (const name of ["Uplights", "Fluter", "LED-Schlauch", "LED-Röhren", "Sunstrips", "Strobes", "Nebel", "Lichterketten"]) assert.ok(groups.has(name), name);
  const names = Object.values(project.lightkey.presets).map(({name}) => name);
  assert.equal(new Set(names).size, names.length, "jeder Name kommt einmal vor");
  for (const name of ["Türkis", "Blau und Magenta", "Verlauf Meer", "Spot Rot", "Uplights Blau", "LED-Schlauch Cyan"]) assert.ok(names.includes(name), name);
  // A LED hose hangs on three channels of a controller, nothing more is made up.
  const hose = project.fixtures.find(({shortName}) => shortName === "LS1"), used = profiles.hose.modes.find(({id}) => id === "8bit");
  assert.equal(hose.profileRef.id, profiles.hose.id);
  assert.deepEqual(used.channels.map(({label, name}) => label ?? name), ["Red", "Green", "Blue"]);
});
