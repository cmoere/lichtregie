import assert from "node:assert/strict";
import {test} from "node:test";
import {stageShareUrl, readStageShare} from "../public/stage-share.mjs";
import {fixtureBeam} from "../public/stage-view.mjs";
import {qrMatrix} from "../public/qr-code.mjs";
import {standText} from "../public/print-stand.mjs";
import {fitStagePositions} from "../public/lightkey-import.mjs";

test("Bühnenplan steckt im Link und passt in einen QR-Code", async () => {
  const fixtures = Array.from({length: 46}, (_, index) => ({name: `Scheinwerfer ${index + 1}`, x: index * 2, y: 20 + index, rotation: 15,
    definition: {type: index % 2 ? "moving-head-wash" : "led-par"}, universe: 1, start: index * 8 + 1}));
  const url = await stageShareUrl({projectName: "Gottesdienst", fixtures, overlays: [{kind: "truss", x: 5, y: 10, width: 90, height: 4, name: "Traverse"}]});
  assert.ok(url.startsWith("https://cmoere.github.io/lichtregie/buehnenplan/#p1."));
  assert.ok(qrMatrix(url, "L").size <= 117, "QR-Code bleibt gut scanbar");
  const plan = await readStageShare(url.slice(url.indexOf("#")));
  assert.equal(plan.projectName, "Gottesdienst");
  assert.equal(plan.fixtures.length, 46);
  assert.equal(plan.fixtures[3].type, "moving-head-wash");
  assert.equal(plan.fixtures[3].start, 25);
  assert.equal(plan.overlays[0].name, "Traverse");
  assert.equal(await readStageShare("#kaputt"), null);
});

test("Lichtstrahl: hängende Geräte leuchten nach unten, Uplights nach oben", () => {
  const hanging = fixtureBeam({x: 50, y: 50, type: "led-par"});
  assert.equal(hanging.origin[1], 4.5);
  assert.ok(hanging.dir[1] < 0 && hanging.hit);
  const up = fixtureBeam({x: 50, y: 10, type: "uplight"});
  assert.ok(up.origin[1] < 1 && up.dir[1] > 0 && !up.hit);
});

test("Stand-Angabe im Format TT.MM.JJJJ HH:MM", () => {
  assert.equal(standText(new Date(2020, 0, 1, 20, 0)), "Stand: 01.01.2020 20:00");
});

test("Lightkey-Positionen werden über den Plan verteilt", () => {
  const fixtures = [{id: "a", x: 10, y: 0}, {id: "b", x: 90, y: 15}, {id: "c", x: 50, y: 7}];
  fitStagePositions(fixtures, new Set(["a", "b", "c"]));
  assert.deepEqual(fixtures.map(item => item.x), [10, 90, 50]);
  assert.ok(fixtures[1].y - fixtures[0].y > 60);
});
