import test from "node:test";
import assert from "node:assert/strict";
import {easter, firstName, greeting, isChristmas, seasonOf} from "../public/start-season.mjs";

const day = (month, date, hour = 14, year = 2026) => new Date(year, month - 1, date, hour);

test("Animation und Lichterkette folgen dem Kalender", () => {
  assert.deepEqual([day(12, 26), day(2, 10), day(12, 31), day(1, 1), day(4, 15), day(7, 1), day(10, 3)].map(seasonOf), ["snow", "snow", "fireworks", "fireworks", "blossoms", "fireflies", "leaves"]);
  assert.deepEqual([day(12, 1), day(1, 6), day(1, 7), day(11, 30)].map(isChristmas), [true, true, false, false]);
  assert.deepEqual([2024, 2025, 2026, 2027].map(easter), [[3, 31], [4, 20], [4, 5], [3, 28]]);
});

test("die Begrüßung nimmt den Vornamen, nie eine Adresse oder einen kaputten Namen", () => {
  assert.deepEqual(greeting(day(12, 26), "Corbin Mörchen"), ["Frohe Weihnachten", "Corbin"]);
  assert.deepEqual(greeting(day(4, 6), "Corbin"), ["Frohe Ostern", "Corbin"]);
  assert.deepEqual([3, 8, 14, 20].map(hour => greeting(day(9, 9, hour), "")[0]), ["Gute Nacht", "Guten Morgen", "Hallo", "Guten Abend"]);
  assert.deepEqual(["corbin@example.org", "M\ufffdrchen", "pc_7", "Jörg Müller", null].map(firstName), ["", "", "", "Jörg", ""]);
});
