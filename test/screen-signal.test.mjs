import test from "node:test";
import assert from "node:assert/strict";
import {createSignal, fitPicture, hasScreen, isAdapter, pictureColors, pictureGap, screenFaces, sortInputs} from "../public/screen-signal.mjs";
import {modelSizes} from "../public/desk-model-sizes.mjs";
import {figures} from "../public/desk-figures.mjs";

test("Bildsignal: jede Bildfläche liegt auf ihrem Körper", () => {
  for (const [key, faces] of Object.entries(screenFaces)) {
    assert.ok(figures[key], key);
    const [w, h, d] = modelSizes[key];
    for (const [middle, low, fw, fh, front] of faces) {
      assert.ok(Math.abs(middle) + fw / 2 <= w / 2 + .01, `${key}: Breite`);
      assert.ok(low >= 0 && low + fh <= h + .01, `${key}: Höhe`);
      assert.ok(front > 0 && front <= d, `${key}: Tiefe`);
    }
  }
  assert.equal(hasScreen({kind: "figure", figure: "ledwall"}), true);
  assert.equal(hasScreen({kind: "figure", figure: "monitor"}), false, "eine Monitorbox ist kein Bildschirm");
  assert.equal(hasScreen({kind: "area"}), false);
});

test("Bildsignal: ganzes Bild oder gefüllte Fläche", () => {
  const picture = {width: 1920, height: 1080}, square = {w: 2, h: 2};
  assert.deepEqual(fitPicture(picture, square), {source: {x: 0, y: 0, w: 1920, h: 1080}, target: {x: 0, y: (1 - 9 / 16) / 2, w: 1, h: 9 / 16}});
  assert.deepEqual(fitPicture(picture, square, {fill: true}).source, {x: 420, y: 0, w: 1080, h: 1080});
  const wide = fitPicture(picture, {w: 4, h: 1});
  assert.ok(Math.abs(wide.target.w - 16 / 9 / 4) < 1e-9 && wide.target.h === 1);
  const right = fitPicture(picture, {w: .46, h: 2.46}, {from: .78, share: .22});
  assert.ok(right.source.x >= 1920 * .78 && right.source.x + right.source.w <= 1920 + 1e-6, "die rechte Säule zeigt den rechten Rand");
  assert.equal(fitPicture({width: 0, height: 0}, square), null);
});

test("Bildsignal: Adapter stehen vor der eingebauten Kamera", () => {
  const list = sortInputs([{kind: "audioinput", deviceId: "a", label: "HDMI"}, {kind: "videoinput", deviceId: "1", label: "FaceTime HD Camera"}, {kind: "videoinput", deviceId: "2", label: "USB3.0 HD Video Capture"}, {kind: "videoinput", deviceId: "3", label: "OBS Virtual Camera"}]);
  assert.deepEqual(list.map(item => item.id), ["2", "3", "1"]);
  for (const label of ["Cam Link 4K", "NDI Webcam Video 1", "USB Video", "Blackmagic UltraStudio", "HDMI to USB"]) assert.ok(isAdapter(label), label);
  for (const label of ["FaceTime HD Camera (Built-in)", "Integrated Webcam", "", undefined]) assert.equal(isAdapter(label), false, String(label));
});

const pixels = (...groups) => Uint8ClampedArray.from(groups.flatMap(([count, r, g, b]) => Array.from({length: count}, () => [r, g, b, 255])).flat());
test("Bildsignal: Farben und Helligkeit des Bildes", () => {
  assert.deepEqual(pictureColors(pixels([100, 0, 0, 0])), {light: 0, colors: []});
  assert.deepEqual(pictureColors(pixels([100, 250, 250, 250])).colors, [[1, 1, 1]]);
  const two = pictureColors(pixels([70, 20, 60, 140], [30, 220, 120, 20], [5, 255, 255, 255])).colors;
  assert.equal(two.length, 2);
  assert.equal(two.some(([r, , b]) => b === 1 && r < .3), true, "Blau");
  assert.equal(two.some(([r, , b]) => r === 1 && b < .2), true, "Orange");
});

test("Bildsignal: auf einem langsamen Computer kommen weniger Bilder", () => {
  let gap = 64;
  for (let step = 0; step < 40; step++) gap = pictureGap(gap, 120);
  assert.equal(gap, 1500);
  for (let step = 0; step < 400; step++) gap = pictureGap(gap, 16);
  assert.equal(gap, 64);
});

function setup({devices = [{kind: "videoinput", deviceId: "cap", label: "HDMI Capture"}], stored = null, fail = null} = {}) {
  const store = new Map(stored ? [["pgb-light-signal-v1", JSON.stringify(stored)]] : []), heard = {}, tracks = [];
  const media = {
    devices, fail, asked: [], addEventListener: (type, run) => { heard[type] = run; }, enumerateDevices: async () => media.devices,
    async getUserMedia(wish) {
      media.asked.push(wish);
      if (media.fail) throw Object.assign(Error("x"), {name: media.fail});
      const track = {label: "HDMI Capture", stopped: false, stop() { track.stopped = true; }, getSettings: () => ({deviceId: "cap"})};
      tracks.push(track);
      return {getTracks: () => [track], getVideoTracks: () => [track]};
    }
  };
  const video = {videoWidth: 1280, videoHeight: 720, currentTime: 1, play: async () => {}};
  const signal = createSignal({media, storage: {getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value)}, makeVideo: () => video,
    sheet: () => ({getContext: () => ({drawImage() {}, getImageData: () => ({data: pixels([10, 0, 0, 0])})})})});
  return {signal, media, tracks, video, heard, stored: () => JSON.parse(store.get("pgb-light-signal-v1") ?? "null")};
}

test("Bildsignal: öffnen, neue Bilder, ausschalten", async () => {
  const {signal, media, tracks, video, stored} = setup();
  assert.equal(signal.state, "off"); assert.equal(signal.video, null); assert.equal(signal.fresh(1000), false);
  assert.equal(await signal.open("cap"), true);
  assert.equal(media.asked[0].audio, false, "es wird nie Ton aufgenommen");
  assert.deepEqual(media.asked[0].video.deviceId, {exact: "cap"});
  assert.equal(signal.state, "on"); assert.deepEqual(signal.size, {width: 1280, height: 720}); assert.deepEqual(stored(), {id: "cap", label: "HDMI Capture", on: true, fill: false});
  assert.equal(signal.fresh(1000), true);
  assert.equal(signal.fresh(1200), false, "dasselbe Bild wird nicht noch einmal gezeichnet");
  video.currentTime = 2; assert.equal(signal.fresh(1300), true);
  // Black for more than four seconds.
  for (let now = 2000; now < 8000; now += 500) signal.fresh(now);
  assert.equal(signal.dark, true);
  signal.stop();
  assert.equal(tracks[0].stopped, true); assert.equal(signal.state, "off"); assert.equal(signal.video, null); assert.equal(stored().on, false);
});

test("Bildsignal: abgezogener Adapter kommt von selbst wieder, Fehler werden erklärt", async () => {
  const {signal, media, tracks, heard} = setup();
  await signal.open("cap");
  media.devices = [];
  tracks[0].onended();
  assert.equal(signal.state, "lost"); assert.match(signal.message, /getrennt/);
  await heard.devicechange(); assert.equal(signal.state, "lost");
  media.devices = [{kind: "videoinput", deviceId: "new", label: "HDMI Capture"}];
  await heard.devicechange(); assert.equal(signal.state, "on");
  for (const [name, text] of [["NotAllowedError", /nicht erlaubt/], ["NotFoundError", /kein Videoeingang/], ["NotReadableError", /anderen Programm/], ["Etwas", /lässt sich nicht öffnen/]]) {
    media.fail = name;
    assert.equal(await signal.open("cap"), false);
    assert.equal(signal.state, "error"); assert.match(signal.message, text);
  }
});

test("Bildsignal: nach dem Neustart geht es nur mit demselben Eingang weiter", async () => {
  const on = setup({stored: {id: "alt", label: "HDMI Capture", on: true, fill: true}});
  await on.signal.resume();
  assert.equal(on.signal.state, "on"); assert.equal(on.signal.choice.fill, true);
  const other = setup({stored: {id: "alt", label: "Cam Link 4K", on: true}, devices: [{kind: "videoinput", deviceId: "face", label: "FaceTime HD Camera"}]});
  await other.signal.resume();
  assert.equal(other.signal.state, "lost"); assert.equal(other.media.asked.length, 0, "eine andere Kamera wird nie von selbst eingeschaltet");
  const off = setup({stored: {id: "cap", label: "HDMI Capture", on: false}});
  await off.signal.resume(); assert.equal(off.media.asked.length, 0);
  const broken = setup(); await broken.signal.resume(); assert.equal(broken.signal.state, "off");
});
