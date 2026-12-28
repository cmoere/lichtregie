// The demo project: a small stage with real devices, looks, movements, effects and three Live pages, so that everything
// in the desk can be tried without any connected technology. Pure function; nothing here reaches a DMX output.
import {objectFromMeters} from "./room-model.mjs";
import {bindDefinition, defaultUniverses, profileKey} from "./patch-model.mjs";
import {newLight, profileChannels} from "./show-model.mjs";
import {adoptPatch, newCue} from "./desk-convert.mjs";
import {addElement, updateFrames} from "./desk-edit.mjs";
import {createObject, shapeLibrary} from "./desk-objects.mjs";
import {newEffect} from "./lightkey-effects.mjs";
import {modelSizes} from "./desk-model-sizes.mjs";
import {unitsPerMetre} from "./desk-space.mjs";
import {areaColors, between, fades, pairs} from "./demo-colors.mjs";

const uid = () => crypto.randomUUID().toUpperCase(), degree = Math.PI / 180;
const rgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
const down = 90, up = -90;

/* [name, short name, device, mode, x, y on the stage, settings of the preview] */
const rig = [
  ...[-72, -24, 24, 72].map((x, index) => [`Front ${index + 1}`, `F${index + 1}`, "front", "1ch", x, -98, {home: down, depth: 5}]),
  ["Kanzel", "KA", "front", "1ch", -96, -98, {home: down, depth: 5}], ["Altar", "AL", "front", "1ch", 96, -98, {home: down, depth: 5}],
  ...[-90, -30, 30, 90].map((x, index) => [`Moving Head ${index + 1}`, `M${index + 1}`, "wash", "16ch", x, -54, {home: down}]),
  ...[-60, 60].map((x, index) => [`Spot ${index + 1}`, `S${index + 1}`, "spot", "12ch", x, -54, {home: down}]),
  ...[-105, -63, -21, 21, 63, 105].map((x, index) => [`PAR ${index + 1}`, `P${index + 1}`, "par", "6ch", x, 66, {home: up}]),
  ["LED-Bar links", "B1", "bar", "24ch", -126, 6, {home: 0, rotation: 90}], ["LED-Bar rechts", "B2", "bar", "24ch", 126, 6, {home: 180, rotation: 90}],
  ["LED-Bar Mitte", "B3", "bar", "24ch", 0, -54, {home: down}],
  ["Blinder links", "BL", "blinder", "2ch", -114, -66, {home: down}], ["Blinder rechts", "BR", "blinder", "2ch", 114, -66, {home: down}],
  ["Saallicht links", "H1", null, null, -168, -72, {home: down, depth: 8}], ["Saallicht rechts", "H2", null, null, 168, -72, {home: down, depth: 8}],
  ["Akku-Uplight links", "U1", "accu", "8ch", -150, 57, {home: up, depth: .6}], ["Akku-Uplight rechts", "U2", "accu", "8ch", 150, 57, {home: up, depth: .6}],
  ["LED-Schlauch Bühnenkante", "LS", "hose", "8bit", 0, 65, {home: up, depth: 3.2, shape: "hose", width: 262, height: 2}],
  ["Lichterkette", "LK", null, null, 0, -48, {home: down, depth: .5, shape: "chain", width: 250, height: 9}]
];

/** devices: profiles from demo-geraete.json. */
export function demoShow(devices) {
  const fixtures = [], stage = {items: {}, drawings: []}, ids = {}, places = new Map(), catalogue = {}, groups = {};
  // The same stage as a room in metres: the middle of the drawing is the middle of the room.
  const room = {width: 14, depth: 12, height: 6}, metre = x => 7 + x * .036, percent = value => Math.round(value * 100) / 100;
  const spots = {front: [6.9, 4.7], wash: [1.7, 4.4], spot: [1.7, 4.4], par: [.95, .75], blinder: [1.5, 4.85], house: [9.6, 5.4], accu: [1.2, .7], hose: [4.9, .6], chain: [1.2, 4.2]};
  let start = 1;
  for (const [name, short, device, modeId, x, y, look] of rig) {
    const [deep, high] = short === "B3" ? [1.7, 4.35] : device === "bar" ? [1.7, 2.4] : spots[short === "LK" ? "chain" : device ?? "house"];
    const definition = devices[device], mode = definition?.modes.find(item => item.id === modeId), id = `demo-${short.toLowerCase()}`, width = mode?.footprint ?? 1;
    fixtures.push({id, name, shortName: short, x: percent(metre(x) / room.width * 100), y: percent(deep / room.depth * 100), z: high, ...(look.rotation && short !== "B3" ? {rotation: look.home ? -90 : 90} : {}), universe: 1, start, groups: [{front: "Front", wash: "Moving Heads", spot: "Moving Heads", par: "PAR", bar: "LED-Bars", blinder: "Blinder", accu: "Uplights", hose: "LED-Schlauch"}[device] ?? (short === "LK" ? "Lichterketten" : "Saal")],
      ...(definition ? {profile: "custom", profileRef: {id: definition.id, revision: definition.revision, modeId}, channels: Array(9).fill(null)} : {profile: "dimmer", channels: profileChannels("dimmer", start)})});
    if (definition) bindDefinition(fixtures.at(-1), definition);
    if (definition) catalogue[profileKey(definition.id, definition.revision)] = definition;
    start += width;
    places.set(id, [short, {x, y, home: look.home * degree, ...(look.rotation ? {rotation: look.rotation} : {}), ...(look.depth ? {depth: look.depth} : {}), ...(look.shape ? {shape: look.shape, width: look.width, height: look.height, sized: true} : {})}]);
    (groups[short === "LK" ? "chain" : device ?? "house"] ??= []).push(short);
  }
  // The desk reads the channels of every device from its profile, as for any other patch.
  const desk = {fixtures: {}};
  adoptPatch(desk, fixtures);
  for (const [uuid, info] of Object.entries(desk.fixtures)) { const [short, place] = places.get(info.fixture); ids[short] = uuid; stage.items[uuid] = place; }
  groups.color = [...groups.wash, ...groups.par, ...groups.bar];
  groups.deco = [...groups.accu, ...groups.hose];
  groups.heads = [...groups.wash, ...groups.spot];

  /* ---------- the drawing of the stage ---------- */
  const shape = Object.fromEntries(shapeLibrary.map(([key, , properties]) => [key, properties]));
  const put = (properties, x, y) => stage.drawings.push(createObject(properties, {x, y}, `demo-${stage.drawings.length + 1}`));
  const figure = (key, x, y, ratio, height, rest = {}) => put({kind: "figure", figure: key, width: Math.round(height * ratio * 10) / 10, height, ...rest}, x, y);
  /** Something from the list in its real size, standing on the floor at x. */
  const stand = (key, x, rest = {}) => { const [w, h] = modelSizes[key].map(value => value * unitsPerMetre); figure(key, x, 59 - h / 2, w / h, Math.round(h * 10) / 10, rest); };
  put({...shape.floor, width: 270, height: 34}, 0, 78);
  const truss = (from, to, rest = {}) => put({kind: "truss", thick: 5, ...rest, points: [[from[0] - (from[0] + to[0]) / 2, from[1] - (from[1] + to[1]) / 2], [to[0] - (from[0] + to[0]) / 2, to[1] - (from[1] + to[1]) / 2]], width: Math.abs(to[0] - from[0]), height: Math.abs(to[1] - from[1])}, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2);
  truss([-132, -60], [132, -60]); truss([-132, -57], [-132, 66]); truss([132, -57], [132, 66]); truss([-108, -104], [108, -104], {depth: 5});
  stand("riser", -48, {depth: .75}); stand("palm", -116, {depth: .6}); stand("palm", 118, {depth: .6}); stand("flowers", -24, {depth: 2.1}); stand("paschal", 25, {depth: 1.6}); stand("ampstack", 72, {depth: .1});
  for (const [x, turn] of [[44, 180], [68, 190], [-66, 170]]) stand("monitor", x, {depth: 3.4, turn});
  figure("cross", 0, -14, .62, 44); figure("altar", 0, 48, 1.6, 20); figure("speech", -84, 41, .62, 34);
  figure("singer", 42, 42, .5, 34); figure("guitar", 66, 42, .82, 34); figure("keys", 96, 42, .95, 34); figure("drums", -48, 35, 1.12, 32, {depth: .75, lift: .42});
  for (const [text, x, y, depth] of [["Front-Traverse", 0, -112, 5], ["Saal", -168, -97, 8], ["Saal", 168, -97, 8]]) put({...shape.text, text, depth, width: text.length * 4.4, height: 7}, x, y);

  /* ---------- the same stage as a room, for "Bühne und Kabel" ---------- */
  const overlays = [["stage", "Bühne", 7, 2.6, 11, 4.6], ["steps", "Stufen", 7, 5.35, 3, .9], ["truss", "Traverse hinten", 7, 1.7, 9.6, .3, 4.5], ["trusstower", "Turm links", 2.25, 1.7, .3, .3, .6, 3.9], ["trusstower", "Turm rechts", 11.75, 1.7, .3, .3, .6, 3.9],
    ["truss", "Front-Traverse", 7, 6.9, 8.2, .3, 4.8], ["cross", "Kreuz", 7, .5, 1.3, .15, 1.9, 2.1], ["altar", "Altar", 7, 3.1, 1.9, .9, .6, 1], ["lectern", "Kanzel", 3.9, 3.6, .8, .6, .6, 1.2], ["person", "Predigt", 3.9, 3.1, .5, .35, .6],
    ["drumKit", "Schlagzeug", 5.2, 2.2, 2, 1.7, .6], ["person", "Gesang", 8.6, 3.7, .5, .35, .6], ["person", "Gitarre", 9.5, 3.5, .5, .35, .6], ["keyboard", "Keyboard", 10.6, 3.3, 1.35, .43, .6], ["person", "Keyboard", 10.6, 2.8, .5, .35, .6],
    ["chairs", "Stühle links", 4.1, 9.2, 4.2, 3.6], ["chairs", "Stühle rechts", 9.9, 9.2, 4.2, 3.6], ["foh", "Technikplatz", 7, 11.4, 2.2, .8]]
    .map(([kind, name, cx, cy, w, d, z, h]) => objectFromMeters({kind, name, cx, cy, w, d, ...(z === undefined ? {} : {z}), ...(h === undefined ? {} : {h})}, room)).filter(Boolean);

  /* ---------- presets ---------- */
  const program = {format: 1, source: {}, fixtures: desk.fixtures, presets: {}, sequences: {}, palette: [], cues: {}, pages: [], bindings: [], settings: {bpm: 120, id: uid(), scenesConverted: true}, stage: {width: 800, height: 600, ...stage}, raw: {}};
  const names = {};
  const segment = values => ({features: [...(values.intensity === undefined ? [] : ["Intensity"]), ...(values.color ? ["Color"] : []), ...(values.pan === undefined ? [] : ["PanTilt"]), ...(values.zoom === undefined ? [] : ["Zoom"]), ...Object.keys(values.custom ?? {})],
    segments: [Object.fromEntries(Object.entries(values).filter(([key]) => key !== "custom"))], custom: values.custom ?? {}});
  /** values: {short name: settings}, effects: [[type, short names, settings]]. */
  const preset = (name, values, effects = []) => {
    const id = uid(), shapes = Object.fromEntries(Object.entries(values).map(([short, data]) => [ids[short], segment(data)]));
    program.presets[id] = {name, fixtures: shapes, effects: effects.map(([type, list, extra]) => newEffect(type, list.map(short => ids[short]), extra))};
    names[name] = {kind: "preset", id};
    return names[name];
  };
  const all = (list, data) => Object.fromEntries(list.map((short, index) => [short, typeof data === "function" ? data(index) : data]));
  const group = (name, exclusive, children) => program.palette.push({kind: "group", id: uid(), name, exclusive, children});

  const colors = [["Warmweiß", "#ffc88c"], ["Bernstein", "#ff8a1c"], ["Rot", "#ff1414"], ["Magenta", "#ff1cb4"], ["Lila", "#8a28ff"], ["Blau", "#1432ff"], ["Cyan", "#14d2ff"], ["Grün", "#1ee650"]];
  group("Farben", true, colors.map(([name, color]) => preset(name, all([...groups.color, ...groups.deco], {intensity: 1, color: rgb(color)}))));
  group("Weißlicht", false, [preset("Front", all(groups.front.filter(short => /^F/.test(short)), {intensity: 1})), preset("Kanzel", {KA: {intensity: 1}}), preset("Altar", {AL: {intensity: 1}}),
    preset("Saal", all(groups.house, {intensity: 1})), preset("Spots an", all(groups.spot, {intensity: 1}))]);

  // Pan and tilt of the six heads from left to right: M1, S1, M2, M3, S2, M4. Positive pan turns to the right in the preview.
  const heads = ["M1", "S1", "M2", "M3", "S2", "M4"];
  const pose = (pans, tilts) => Object.fromEntries(heads.map((short, index) => [short, {pan: pans[index] * degree, tilt: (Array.isArray(tilts) ? tilts[index] : tilts) * degree}]));
  group("Positionen", true, [
    preset("Gerade", pose([0, 0, 0, 0, 0, 0], 60)), preset("Fächer außen", pose([-50, -34, -14, 14, 34, 50], 70)), preset("Fächer innen", pose([42, 28, 12, -12, -28, -42], 70)),
    preset("Gekreuzt", pose([55, -30, 40, -40, 30, -55], 72)), preset("Zum Altar", pose([44, 32, 17, -17, -32, -44], [74, 66, 56, 56, 66, 74])), preset("Zur Kanzel", pose([4, -14, -30, -50, -58, -62], [55, 58, 66, 78, 82, 88])),
    preset("In den Raum", pose([-80, -72, -65, 65, 72, 80], 85))
  ]);
  const gobo = "custom--channel-9", goboTurn = "custom--channel-10", wheel = "custom--channel-6";
  group("Spots", true, [preset("Ohne Gobo", all(groups.spot, {custom: {[gobo]: [0, .5], [goboTurn]: [0, 0]}})), ...[1, 2, 4].map(slot => preset(`Gobo ${slot + 1}`, all(groups.spot, {custom: {[gobo]: [slot, .5]}}))),
    preset("Spots blau", all(groups.spot, {custom: {[wheel]: [8, .5]}})), preset("Spots weiß", all(groups.spot, {custom: {[wheel]: [0, .5]}}))]);
  group("Zoom", true, [preset("Eng", all(groups.wash, {zoom: .08})), preset("Mittel", all(groups.wash, {zoom: .4})), preset("Weit", all(groups.wash, {zoom: .9}))]);

  const lit = list => all(list, {intensity: 1});
  group("Farbeffekte", true, [
    preset("Regenbogen", lit(groups.color), [["color-rainbow", groups.color, {speed: .125}]]),
    preset("Ozean", lit(groups.color), [["color-steps", groups.color, {samples: ["#0a3cff", "#0a8cff", "#12d6e0", "#0a8cff"], speed: .0625}]]),
    preset("Nordlicht", lit(groups.color), [["color-steps", groups.color, {samples: ["#0ad68a", "#12c8c8", "#6a4aff", "#12c8c8"], speed: .0625}]]),
    preset("Sonnenuntergang", lit(groups.color), [["color-steps", groups.color, {samples: ["#ff3a1c", "#ff7a1c", "#ffb84a", "#ff5a6a"], speed: .0625}]]),
    preset("Lagerfeuer", lit([...groups.par, ...groups.bar]), [["color-fire", [...groups.par, ...groups.bar], {}], ["dimmer-fire", [...groups.par, ...groups.bar], {}]])
  ]);
  group("Lauflichter", true, [
    preset("Bars laufen", lit(groups.bar), [["dimmer-chase", groups.bar, {speed: .5}]]), preset("Bars Meteor", lit(groups.bar), [["dimmer-meteor", groups.bar, {}]]),
    preset("PAR-Welle", lit(groups.par), [["dimmer-wave", groups.par, {speed: .5}]]), preset("PAR von der Mitte", lit(groups.par), [["dimmer-wave", groups.par, {speed: .5, fanMode: "mirror"}]]),
    preset("Funkeln", lit([...groups.par, ...groups.bar]), [["dimmer-sparkle", [...groups.par, ...groups.bar], {}]]), preset("Atmen", lit(groups.color), [["dimmer-breathe", groups.color, {size: .6}]])
  ]);
  group("Bewegungen", true, [
    preset("Kreisen", {}, [["position-circle", heads, {speed: .125, size: .3}]]), preset("Acht", {}, [["position-eight", heads, {speed: .0625, size: .4}]]),
    preset("Schwenken", {}, [["position-pan", heads, {speed: .125, size: .3}]]), preset("Nicken", {}, [["position-tilt", heads, {speed: .125, size: .25}]]),
    preset("Zoom-Welle", {}, [["zoom-wave", groups.wash, {fan: 1}]])
  ]);
  group("Blinder", false, [preset("Blinder voll", all(groups.blinder, {intensity: 1})), preset("Blinder Puls", lit(groups.blinder), [["dimmer-curve", groups.blinder, {speed: .5}]])]);

  // From the left to the right, seen from the audience.
  const line = [...groups.color, ...groups.deco].sort((a, b) => rig.find(item => item[1] === a)[4] - rig.find(item => item[1] === b)[4]), placeOf = short => rig.find(item => item[1] === short)[4];
  group("Zwei Farben", true, pairs.map(([name, first, second]) => preset(name, Object.fromEntries(line.map((short, index) => [short, {intensity: 1, color: rgb(index % 2 ? second : first)}])))));
  group("Farbverläufe", true, fades.map(([name, list]) => preset(name, Object.fromEntries(line.map(short => [short, {intensity: 1, color: between(list, (placeOf(short) / 150 + 1) / 2)}])))));
  group("Uplights", true, areaColors.map(([name, color]) => preset(`Uplights ${name}`, all(groups.accu, {intensity: 1, color: rgb(color)}))));
  group("LED-Schlauch", true, areaColors.map(([name, color]) => preset(`LED-Schlauch ${name}`, all(groups.hose, {intensity: 1, color: rgb(color)}))));
  group("Deko", false, [preset("Lichterkette", lit(groups.chain)), preset("Deko Regenbogen", lit(groups.deco), [["color-rainbow", groups.deco, {speed: .125}]])]);

  const steps = (name, list, extra) => { const id = uid(); program.sequences[id] = {name, steps: list.map(item => ({preset: names[item].id, duration: -1})), hold: 4, crossfade: 2, autoreverse: false, random: false, reversed: false, repeat: 0, freeze: false, ...extra}; names[name] = {kind: "sequence", id}; return names[name]; };
  group("Sequenzen", false, [steps("Farben im Wechsel", ["Blau", "Lila", "Magenta", "Bernstein", "Cyan"]), steps("Positionen im Wechsel", ["Fächer außen", "Gekreuzt", "Fächer innen", "Gerade"], {hold: 3, crossfade: 3})]);

  /* ---------- Live pages ---------- */
  const page = name => { const next = {id: uid(), name, fade: .5, priority: 0, items: []}; program.pages.push(next); return next; };
  const items = list => list.map(name => ({...names[name]}));
  const button = (on, name, x, y, width, height, color, list = [name], extra = {}) => {
    const {behavior, ...cue} = extra, item = addElement(program, on, "button", {name, items: items(list), rect: {x, y, width, height}});
    item.color = color;
    if (behavior) item.behavior = behavior;
    Object.assign(program.cues[item.cue], {fadeIn: .8, fadeOut: .8, ...cue});
    return item.cue;
  };
  const fader = (on, name, x, y, list = [name]) => { const item = addElement(program, on, "fader", {name, items: items(list), rect: {x, y, width: 60, height: 200}}); Object.assign(program.cues[item.cue], {fadeIn: 0, fadeOut: 0}); return item.cue; };
  /** Buttons edge to edge: one switches off the other. */
  const grid = (on, list, x, y, columns, width, height, color, extra) => list.forEach((name, index) => button(on, name, x + index % columns * width, y + Math.floor(index / columns) * height, width, height, typeof color === "function" ? color(name) : color, [name], extra));
  const frame = (on, name, x, y, width, height) => addElement(program, on, "frame", {name, rect: {x, y, width, height}});
  const colorOf = name => colors.find(([key]) => key === name)?.[1] ?? "#8a8a94";

  const service = page("Gottesdienst"), band = page("Band und Jugendabend");
  grid(service, colors.map(([name]) => name), 20, 40, 2, 120, 50, colorOf); frame(service, "Farben", 10, 10, 260, 240);
  grid(service, ["Gerade", "Fächer außen", "Fächer innen", "Zum Altar", "Zur Kanzel", "In den Raum"], 300, 40, 2, 130, 50, "#5a7ae0", {fadeIn: 2, fadeOut: 2}); frame(service, "Moving Heads", 290, 10, 280, 190);
  grid(service, ["Eng", "Mittel", "Weit"], 300, 230, 3, 86, 40, "#5ab0c8"); frame(service, "Zoom", 290, 206, 280, 74);
  grid(service, ["Ozean", "Nordlicht", "Sonnenuntergang", "Atmen"], 20, 290, 2, 120, 50, "#4ab88a", {fadeIn: 2, fadeOut: 2}); frame(service, "Ruhige Effekte", 10, 260, 260, 140);
  ["Front", "Kanzel", "Altar", "Saal"].forEach((name, index) => fader(service, name, 300 + index * 68, 316)); frame(service, "Weißlicht", 290, 286, 280, 240);
  const look = (name, color, list, fade) => { const id = uid(); program.cues[id] = {...newCue(name, null, {fade}), items: items(list)}; return {id, color}; };
  const run = [
    look("Einlass", "#d97706", ["Bernstein", "Atmen", "Saal"], 4), look("Begrüßung", "#ca8a04", ["Warmweiß", "Front", "Gerade"], 3), look("Lied 1", "#4f46e5", ["Blau", "Front", "Fächer außen", "Spots an", "Gobo 3"], 3),
    look("Lied 2", "#a21caf", ["Lila", "Front", "Gekreuzt", "Spots an", "Gobo 5"], 3), look("Gebet", "#1d4ed8", ["Blau", "Altar"], 5), look("Lesung", "#0f766e", ["Warmweiß", "Kanzel", "Zur Kanzel"], 3), look("Predigt", "#15803d", ["Kanzel", "Front", "Sonnenuntergang"], 4),
    look("Abendmahl", "#b45309", ["Bernstein", "Altar", "Zum Altar"], 5), look("Segen", "#9333ea", ["Warmweiß", "Front", "Altar", "Fächer innen"], 4), look("Auszug", "#64748b", ["Regenbogen", "Saal", "Fächer außen"], 4)
  ];
  const list = addElement(program, service, "cuelist", {name: "Ablauf", rect: {x: 590, y: 10, width: 250, height: 516}});
  list.cues = run.map(({id}) => id);

  grid(band, colors.map(([name]) => name), 20, 40, 4, 96, 50, colorOf); frame(band, "Farben", 10, 10, 404, 140);
  grid(band, ["Regenbogen", "Lagerfeuer", "Ozean", "Nordlicht"], 20, 190, 2, 112, 48, "#c86ad8"); button(band, "Farben im Wechsel", 20, 290, 224, 40, "#e0608a"); frame(band, "Farbeffekte", 10, 160, 244, 180);
  grid(band, ["Bars laufen", "Bars Meteor", "PAR-Welle", "PAR von der Mitte", "Funkeln"], 274, 190, 1, 140, 40, "#e0a040"); frame(band, "Lauflichter", 264, 160, 160, 240);
  grid(band, ["Fächer außen", "Fächer innen", "Gekreuzt", "Gerade", "In den Raum"], 440, 40, 1, 130, 44, "#5a7ae0", {fadeIn: 1.5, fadeOut: 1.5}); frame(band, "Positionen", 430, 10, 150, 260);
  grid(band, ["Kreisen", "Acht", "Schwenken", "Nicken"], 600, 40, 1, 130, 44, "#4a9ae0"); button(band, "Positionen im Wechsel", 600, 220, 130, 44, "#4a9ae0"); frame(band, "Bewegungen", 590, 10, 150, 264);
  button(band, "Spots an", 440, 310, 66, 44, "#d8d8e0"); grid(band, ["Ohne Gobo", "Gobo 2", "Gobo 3", "Gobo 5"], 516, 310, 2, 80, 44, "#9a9aa8"); grid(band, ["Spots weiß", "Spots blau"], 440, 404, 2, 118, 36, "#7a8ad0"); frame(band, "Spots", 430, 280, 256, 170);
  button(band, "Blinder", 700, 310, 90, 60, "#ffffff", ["Blinder voll"], {behavior: "flash", fadeIn: 0, fadeOut: .3}); button(band, "Blinder Puls", 700, 380, 90, 60, "#d8d0b0");
  ["Front", "Saal"].forEach((name, index) => fader(band, name, 760 + index * 68, 40));
  const more = page("Mehr Farben und Deko"), hexOf = Object.fromEntries([...pairs.map(([name, first]) => [name, first]), ...fades.map(([name, list]) => [name, list.at(-1)])]), tail = name => areaColors.find(([key]) => name.endsWith(key))[1];
  grid(more, pairs.map(([name]) => name), 20, 40, 2, 140, 46, name => hexOf[name]); frame(more, "Zwei Farben", 10, 10, 300, 224);
  grid(more, fades.map(([name]) => name), 20, 274, 2, 140, 46, name => hexOf[name]); frame(more, "Farbverläufe", 10, 244, 300, 178);
  grid(more, areaColors.map(([name]) => `Uplights ${name}`), 330, 40, 2, 140, 46, tail); frame(more, "Uplights", 320, 10, 300, 224);
  grid(more, areaColors.map(([name]) => `LED-Schlauch ${name}`), 330, 274, 2, 140, 46, tail); frame(more, "LED-Schlauch", 320, 244, 300, 224);
  grid(more, ["Lichterkette", "Deko Regenbogen"], 640, 40, 1, 150, 50, name => name === "Lichterkette" ? "#ffc88c" : "#c86ad8"); frame(more, "Deko", 630, 10, 170, 140);
  /* The last page is a list: the same evening as an order with groups, times and an opening that runs by itself. */
  const evening = {id: uid(), kind: "list", name: "Ablauf", fade: .5, priority: 0, items: []}, order = {kind: "cuelist", id: `${evening.id}-liste`, name: "Gottesdienst", cues: [], loops: false, groups: [], rect: {x: 10, y: 10, width: 620, height: 460}};
  const step = (name, list, fade, hold = -1, rest = {}) => { const id = uid(); program.cues[id] = {...newCue(name, null, {fade}), items: items(list), hold, ...rest}; order.cues.push(id); return id; };
  const part = (name, ...cues) => order.groups.push({id: uid(), name, cues});
  part("Ankommen", step("001 Einlass", ["Bernstein", "Atmen", "Saal"], 4), step("002 Countdown", ["Blau", "Saal"], 3, 6), step("003 Saal dunkel", ["Blau"], 5));
  part("Lobpreis", step("004 Lied 1 – Strophe", ["Blau", "Front", "Fächer außen", "Spots an", "Gobo 3"], 3), step("005 Lied 1 – Refrain", ["Cyan", "Front", "Fächer innen", "Spots an", "Gobo 5"], 1.5), step("006 Lied 2", ["Lila", "Front", "Gekreuzt"], 3), step("007 Lied 3 mit Lauflicht", ["Regenbogen", "Front", "Kreisen"], 2));
  part("Wort", step("008 Begrüßung", ["Warmweiß", "Front", "Gerade"], 3), step("009 Lesung", ["Warmweiß", "Kanzel", "Zur Kanzel"], 3), step("010 Predigt", ["Kanzel", "Front", "Sonnenuntergang"], 4), step("011 Gebet", ["Blau", "Altar"], 5));
  part("Abschluss", step("012 Abendmahl", ["Bernstein", "Altar", "Zum Altar"], 5), step("013 Segen", ["Warmweiß", "Front", "Altar", "Fächer innen"], 4), step("014 Auszug", ["Regenbogen", "Saal", "Fächer außen"], 4));
  evening.items.push(order);
  program.pages.push(evening);

  for (const on of program.pages) updateFrames(on);
  program.pages[0].selected = true;

  return {version: 2, projectName: "Demo-Projekt", master: 100, blackout: false, active: -1, fixtures, lights: fixtures.map(() => newLight()), universes: defaultUniverses(), catalogue, presets: [], room, overlays, cues: [], lightkey: program};
}
