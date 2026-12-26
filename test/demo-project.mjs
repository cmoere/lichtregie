// Demo project for the start page: a small church setup with front light, stage washes and
// two dimmer channels, plus scenes for a typical service. Built from the simple built-in
// profiles so it runs without any device library.
import {newLight, profileChannels} from "../public/show-model.mjs";
import {defaultUniverses} from "../public/patch-model.mjs";

const rig = [
  ["Front links", "dimmerRgb", 1, 14, 70], ["Front Mitte links", "dimmerRgb", 5, 38, 74], ["Front Mitte rechts", "dimmerRgb", 9, 62, 74],
  ["Front rechts", "dimmerRgb", 13, 86, 70], ["Wash Bühne links", "dimmerRgb", 17, 24, 36], ["Wash Bühne rechts", "dimmerRgb", 21, 76, 36],
  ["Kanzel", "dimmer", 25, 30, 54], ["Altar", "dimmer", 26, 50, 46]
];
const front = [0, 1, 2, 3];
const washes = [4, 5];
const look = (settings) => rig.map((_, index) => {
  const light = newLight();
  const value = settings(index);
  return value ? {...light, ...value} : light;
});
const scenes = [
  ["Einlass", 3, index => washes.includes(index) ? {level: 45, color: "#ffb36b"} : index === 7 ? {level: 30} : null, "#d97706"],
  ["Begrüßung", 2, index => front.includes(index) ? {level: 80, color: "#ffe2bf"} : washes.includes(index) ? {level: 35, color: "#ffb36b"} : index === 7 ? {level: 50} : null, "#ca8a04"],
  ["Lieder", 3, index => front.includes(index) ? {level: 55, color: "#ffe9d2"} : washes.includes(index) ? {level: 70, color: "#5b6cff"} : null, "#4f46e5"],
  ["Lesung", 2, index => index === 6 ? {level: 100} : front.includes(index) ? {level: 35, color: "#ffe2bf"} : washes.includes(index) ? {level: 25, color: "#ffb36b"} : null, "#0f766e"],
  ["Predigt", 3, index => index === 6 ? {level: 100} : front.includes(index) ? {level: 50, color: "#fff1dd"} : washes.includes(index) ? {level: 20, color: "#ffb36b"} : null, "#15803d"],
  ["Abendmahl", 4, index => index === 7 ? {level: 100} : washes.includes(index) ? {level: 55, color: "#ff9440"} : front.includes(index) ? {level: 30, color: "#ffd2a1"} : null, "#b45309"],
  ["Segen", 3, index => front.includes(index) ? {level: 90, color: "#fff4e5"} : washes.includes(index) ? {level: 60, color: "#ffffff"} : index >= 6 ? {level: 80} : null, "#9333ea"],
  ["Auszug", 5, index => washes.includes(index) ? {level: 40, color: "#ffb36b"} : index === 7 ? {level: 20} : null, "#64748b"],
  ["Aus", 4, () => null, "#334155"]
];

export function demoProject() {
  const fixtures = rig.map(([name, profile, start, x, y], index) => ({
    id: `demo-${index + 1}`, name, profile, channels: profileChannels(profile, start), x, y, groups: [front.includes(index) ? "Front" : washes.includes(index) ? "Bühne" : "Dimmer"]
  }));
  return {
    version: 2, projectName: "Demo-Projekt", master: 100, blackout: false, active: -1, fixtures,
    lights: fixtures.map(() => newLight()), universes: defaultUniverses(), catalogue: {}, presets: [], overlays: [],
    cues: scenes.map(([name, fade, settings, color], order) => ({name, fade, lights: look(settings), tile: {order, color, ...(order < 9 ? {shortcut: String(order + 1)} : {})}}))
  };
}
