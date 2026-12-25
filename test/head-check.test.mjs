import test from "node:test";
import assert from "node:assert/strict";
import {headCheckLight, headCheckProblem, headings, solveHead} from "../public/head-check.mjs";
import {aimFixture, headReading} from "../public/moving-head-aim.mjs";
import {headDirection} from "../public/moving-head-geometry.mjs";
import {genericProfiles, normalizeProfile} from "../public/profile-model.mjs";

const profile = normalizeProfile(genericProfiles.find(item => item.id === "generic-moving-spot-11"));
const fixture = (mount = {}, rotation = 0) => ({id: "kopf", name: "Kopf", profile: "custom", profileRef: {id: profile.id, revision: profile.revision, modeId: profile.modes[0].id}, definition: profile, universe: 1, start: 1, rotation,
  mount: {type: "truss", panRange: 540, tiltRange: 270, ...mount}});
/** DMX values of a light for the pan and tilt channels. */
function frameOf(device, light) {
  const frame = Array(512).fill(0);
  for (const channel of profile.modes[0].channels) {
    const value = light.values?.[channel.id];
    if (value === undefined) continue;
    const fine = channel.fine == null ? null : channel.fine;
    frame[device.start + channel.number - 2] = fine ? value >> 8 : value;
    if (fine) frame[device.start + fine - 2] = value & 255;
  }
  return frame;
}
/** What a person sees: the direction of a device that is really mounted like `real`. */
function seen(real, light) {
  const direction = headDirection({...headReading(real, frameOf(real, light)), rotation: real.rotation, upright: ["floor", "stand"].includes(real.mount.type)});
  const angle = (Math.atan2(direction[0], direction[2]) * 180 / Math.PI + 360) % 360;
  return {direction, heading: headings.map(([value]) => value).sort((a, b) => Math.abs(((angle - a + 540) % 360) - 180) - Math.abs(((angle - b + 540) % 360) - 180))[0]};
}

test("die Prüfung findet jede Einbaulage, danach trifft der Kopf den Zielpunkt", () => {
  for (const type of ["truss", "floor"]) for (const rotation of [0, 90, 180, 270]) for (const invertPan of [false, true]) for (const invertTilt of [false, true]) {
    const real = fixture({type, invertPan, invertTilt}, rotation);
    // The project knows only the mounting type; everything else is still wrong.
    const entered = fixture({type}, 135);
    assert.equal(headCheckProblem(entered), "");
    const centre = seen(real, headCheckLight(entered, "centre")).direction;
    assert.ok(Math.abs(centre[1]) > 0.999);
    const found = solveHead(entered, seen(real, headCheckLight(entered, "lean")).heading, seen(real, headCheckLight(entered, "turn")).heading);
    assert.equal(found.ok, true, JSON.stringify({type, rotation, invertPan, invertTilt, found}));
    const corrected = fixture({type, invertPan: found.invertPan}, found.rotation);
    const origin = [3, type === "floor" ? 0.4 : 5, 8], target = [6, type === "floor" ? 3 : 1.6, 3];
    const aimed = aimFixture(corrected, origin, target);
    assert.ok(aimed.ok);
    const {direction} = seen(real, headCheckLight(corrected, aimed.shares));
    const wanted = target.map((value, axis) => value - origin[axis]);
    const length = Math.hypot(...wanted);
    const angle = Math.acos(Math.min(1, direction.reduce((sum, value, axis) => sum + value * wanted[axis] / length, 0))) * 180 / Math.PI;
    assert.ok(angle < 1.6, `Abweichung ${angle.toFixed(2)}° bei ${JSON.stringify({type, rotation, invertPan, invertTilt})}`);
  }
});

test("falscher Pan-Bereich und stehender Kopf werden verständlich gemeldet", () => {
  assert.match(solveHead(fixture(), 0, 0).message, /nicht bewegt/);
  const half = solveHead(fixture(), 0, 45);
  assert.deepEqual([half.ok, half.panRange], [false, 270]);
  assert.match(headCheckProblem(fixture({panRange: undefined, tiltRange: undefined})), /Bereich/);
  assert.match(headCheckProblem({id: "p", name: "PAR", profile: "dimmerRgb", channels: [1, 2, 3, 4], universe: 1}), /Profil/);
});

test("die Prüfung ändert nur Licht dieses Geräts: gedämpft, kein Strobe, keine gesperrten Werte", () => {
  const light = headCheckLight(fixture(), "turn");
  assert.equal(light.level, 40);
  assert.equal(light.effect ?? null, null);
  for (const channel of profile.modes[0].channels) if (/strobe|macro|reset|gobo/.test(channel.function)) assert.equal(light.values[channel.id], undefined, channel.name);
});
