// The demo projects, from a small room to a festival. Each one is described in metres: trusses, lights, things on the
// stage. Presets, effects and Live pages follow from what is there. Pure functions; nothing here reaches a DMX output.
import {objectFromMeters} from "./room-model.mjs";
import {bindDefinition, channelLimit, profileKey} from "./patch-model.mjs";
import {newLight, profileChannels} from "./show-model.mjs";
import {adoptPatch, newCue} from "./desk-convert.mjs";
import {addElement, updateFrames} from "./desk-edit.mjs";
import {createObject, shapeLibrary} from "./desk-objects.mjs";
import {effectChoices, newEffect} from "./lightkey-effects.mjs";
import {wheelOf} from "./wheel-colors.mjs";
import {modelSizes} from "./desk-model-sizes.mjs";
import {unitsPerMetre as unit} from "./desk-space.mjs";
import {areaColors, between, fades, pairs, palette} from "./demo-colors.mjs";
import {demoShow} from "./demo-show.mjs";

const uid = () => crypto.randomUUID().toUpperCase(), degree = Math.PI / 180, ground = 61;
const rgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
const round = value => Math.round(value * 100) / 100;
/** count places from one side to the other, in metres from the middle. */
const spread = (count, half) => Array.from({length: count}, (_, index) => count === 1 ? 0 : round(-half + 2 * half * index / (count - 1)));
/** The same places left and right, nothing in the middle. */
const sides = (count, inner, outer) => { const right = spread(count, 1).map(value => round(inner + (outer - inner) * (value + 1) / 2)); return [...right.map(value => -value).reverse(), ...right]; };
const ready = key => effectChoices.find(item => item.key === key).extra;
const modes = {front: "1ch", wash: "16ch", spot: "12ch", par: "6ch", bar: "24ch", blinder: "2ch", house: null, uplight: "6ch", accu: "8ch", flood: "6ch", hose: "8bit", tube: "48ch", strip: "10x1", strobe: "6ch1", haze: "2ch", chain: null};
const groupNames = {front: "Front", wash: "Washlights", spot: "Spots", par: "PAR", bar: "LED-Bars", blinder: "Blinder", house: "Saal", uplight: "Uplights", accu: "Akku-Uplights", flood: "Fluter", hose: "LED-Schlauch", tube: "LED-Röhren", strip: "Sunstrips", strobe: "Strobes", haze: "Nebel", chain: "Lichterketten"};
/** Decoration and light outside: has its own Live page. */
const decoration = ["uplight", "accu", "flood", "hose"];

/**
 * spec: {name, room: [width, depth, height], back: depth of the back truss, stage: [half width, from, to, height],
 *   trusses: [[name, half width, depth, height, towers?, middle?]], lamps: [[group name, short, device, [x…], depth, height, {floor, area, upright, shape, long: metres, deep: metres, turn: degrees, away, at: height in the drawing}]],
 *   figures: [[model, x, depth, extra]], hung: [[model, x, height, scale]], objects: [[kind, name, x, depth, w, d, z, h]], run: [[cue, colour, [presets], fade]], extra pages}
 * x is measured from the middle, depth from the back wall.
 */
function build(devices, spec) {
  const [roomWidth, roomDepth, roomHeight] = spec.room, room = {width: roomWidth, depth: roomDepth, height: roomHeight}, middle = roomWidth / 2;
  const fixtures = [], places = new Map(), catalogue = {}, ids = {}, groups = {}, areas = {}, at = {}, stage = {items: {}, drawings: []};
  // Seen from the front, what hangs further towards the audience is drawn higher; so the trusses do not hide each other.
  const drawn = (depth, height) => height + Math.max(0, depth - spec.back) * .3;
  let universe = 1, start = 1;
  for (const [group, short, device, xs, depth, height, look = {}] of spec.lamps) xs.forEach((x, index) => {
    const definition = devices[device], mode = definition?.modes.find(item => item.id === modes[device]), width = mode?.footprint ?? 1, key = `${short}${index + 1}`, id = `demo-${key.toLowerCase()}`;
    if (start + width - 1 > channelLimit) { universe++; start = 1; }
    const upright = look.upright === true, side = x < 0 ? 1 : -1;
    fixtures.push({id, name: xs.length > 1 ? `${group} ${index + 1}` : group, shortName: key, x: round((middle + x) / roomWidth * 100), y: round(depth / roomDepth * 100), z: round(height), ...(upright ? {rotation: 90 * side} : {}), universe, start, groups: [groupNames[device], ...(look.area ? [look.area] : [])],
      ...(definition ? {profile: "custom", profileRef: {id: definition.id, revision: definition.revision, modeId: modes[device]}, channels: Array(9).fill(null)} : {profile: "dimmer", channels: profileChannels("dimmer", start)})});
    if (definition) { bindDefinition(fixtures.at(-1), definition); catalogue[profileKey(definition.id, definition.revision)] = definition; }
    start += width;
    const front = depth - spec.back, home = upright ? x < 0 ? 0 : 180 : look.floor ? -90 : 90;
    places.set(id, [key, {x: round(x * unit), y: round(ground - (look.at ?? (look.floor || upright || look.shape === "hose" ? height : drawn(depth, height))) * unit), home: home * degree, ...(upright ? {rotation: 90} : {}), ...(look.turn ? {rotation: (look.turn % 360 + 360) % 360} : {}), ...(look.shape ? {shape: look.shape} : {}), ...(look.long ? {width: round(look.long * unit), height: round((look.deep ?? .1) * unit), sized: true} : {}), ...(look.away ? {away: true} : {}), ...(Math.abs(front) > .2 ? {depth: round(front)} : {})}]);
    (groups[device] ??= []).push(key);
    if (look.area) (areas[look.area] ??= []).push(key);
    at[key] = {x, floor: look.floor === true};
  });
  const desk = {fixtures: {}};
  adoptPatch(desk, fixtures);
  for (const [uuid, info] of Object.entries(desk.fixtures)) { const [key, place] = places.get(info.fixture); ids[key] = uuid; stage.items[uuid] = place; }
  const of = (...names) => names.flatMap(name => groups[name] ?? []), byPlace = list => [...list].sort((a, b) => at[a].x - at[b].x);
  const color = of("wash", "par", "bar", "tube", ...decoration), deco = of(...decoration), heads = byPlace(of("wash", "spot")), low = of("par", "bar");

  /* ---------- the drawing of the stage ---------- */
  const shape = Object.fromEntries(shapeLibrary.map(([key, , properties]) => [key, properties])), [half, from, to] = spec.stage;
  const put = (properties, x, y) => stage.drawings.push(createObject(properties, {x: round(x), y: round(y)}, `demo-${stage.drawings.length + 1}`));
  const line = (x1, y1, x2, y2, depth) => put({kind: "truss", thick: 5, ...(Math.abs(depth) > .2 ? {depth: round(depth)} : {}), points: [[(x1 - x2) / 2, (y1 - y2) / 2], [(x2 - x1) / 2, (y2 - y1) / 2]], width: Math.abs(x2 - x1), height: Math.abs(y2 - y1)}, (x1 + x2) / 2, (y1 + y2) / 2);
  put({...shape.floor, width: 2 * half * unit, height: 34}, 0, ground + 17);
  const objects = [];
  for (const [name, reach, depth, height, towers = false, centre = 0] of spec.trusses) {
    const y = ground - (drawn(depth, height) + .3) * unit, d = depth - spec.back;
    line((centre - reach) * unit, y, (centre + reach) * unit, y, d);
    if (towers) for (const side of [-1, 1]) { line((centre + side * reach) * unit, y + 3, (centre + side * reach) * unit, ground + 4, d); objects.push(["trusstower", `${name} ${side < 0 ? "links" : "rechts"}`, centre + side * reach, depth, .3, .3, 0, height]); }
    objects.push(["truss", name, centre, depth, reach * 2, .3, height, .3]);
    if (depth - spec.back > 3) { const text = name; put({...shape.text, text, depth: round(d), width: text.length * 4.4, height: 7}, centre * unit, y - 9); }
  }
  // Things on the stage in their real size; what stands further in front covers what is behind.
  for (const [key, x, depth, rest = {}] of [...spec.figures].sort((a, b) => a[2] - b[2])) { const [w, h] = modelSizes[key].map(value => value * unit); put({kind: "figure", figure: key, width: round(w), height: round(h), depth: round(depth - spec.back), ...rest}, x * unit, ground - 2 - h / 2 - (rest.lift ?? 0) * unit); }
  for (const [key, x, bottom, scale = 1, depth = null] of spec.hung ?? []) { const [w, h] = modelSizes[key].map(value => value * unit * scale); put({kind: "figure", figure: key, width: round(w), height: round(h), ...(depth === null ? {} : {depth: round(depth - spec.back)})}, x * unit, ground - bottom * unit - h / 2); }
  const overlays = [["stage", "Bühne", 0, (from + to) / 2, half * 2, to - from, 0, spec.stage[3] ?? .6], ...objects, ...(spec.objects ?? [])]
    .map(([kind, name, x, cy, w, d, z, h]) => objectFromMeters({kind, name, cx: middle + x, cy, w, d, ...(z === undefined ? {} : {z}), ...(h === undefined ? {} : {h})}, room)).filter(Boolean);

  /* ---------- presets ---------- */
  const program = {format: 1, source: {}, fixtures: desk.fixtures, presets: {}, sequences: {}, palette: [], cues: {}, pages: [], bindings: [], settings: {bpm: spec.bpm ?? 120, id: uid(), scenesConverted: true}, stage: {width: 800, height: 600, ...stage}, raw: {}}, names = {};
  const segment = values => ({features: [...(values.intensity === undefined ? [] : ["Intensity"]), ...(values.color ? ["Color"] : []), ...(values.pan === undefined ? [] : ["PanTilt"]), ...(values.zoom === undefined ? [] : ["Zoom"]), ...Object.keys(values.custom ?? {})],
    segments: [Object.fromEntries(Object.entries(values).filter(([key]) => key !== "custom"))], custom: values.custom ?? {}});
  const preset = (name, values, effects = []) => {
    const id = uid();
    program.presets[id] = {name, fixtures: Object.fromEntries(Object.entries(values).map(([key, data]) => [ids[key], segment(data)])), effects: effects.map(([type, list, extra]) => newEffect(type, list.map(key => ids[key]), extra))};
    return names[name] = {kind: "preset", id};
  };
  const all = (list, data) => Object.fromEntries(list.map(key => [key, typeof data === "function" ? data(at[key]) : data])), lit = list => all(list, {intensity: 1});
  const group = (name, exclusive, children) => { if (children.length) program.palette.push({kind: "group", id: uid(), name, exclusive, children}); };
  /** Makes the presets whose lights exist and returns their names. */
  const make = rows => rows.filter(([, list]) => list.length).map(([name, , run]) => { run(name); return name; });
  const section = (name, exclusive, rows) => { const made = make(rows); group(name, exclusive, made.map(item => names[item])); return made; };

  const blocks = {};
  if (color.length) blocks.colors = section("Farben", true, palette.map(([name, hex]) => [name, color, title => preset(title, all(color, {intensity: 1, color: rgb(hex)}))]));
  const whites = Object.entries(areas).filter(([, list]) => list.every(key => groups.front?.includes(key)));
  blocks.white = section("Weißlicht", false, [...(whites.length > 1 ? whites.map(([name, list]) => [name, list, title => preset(title, lit(list))]) : [["Front", of("front"), title => preset(title, lit(of("front")))]]),
    ["Saal", of("house"), title => preset(title, lit(of("house")))], ["Spots an", of("spot"), title => preset(title, lit(of("spot")))], ["Lichterketten", of("chain"), title => preset(title, lit(of("chain")))], ["Sunstrips", of("strip"), title => preset(title, lit(of("strip")))]]);
  blocks.pairs = section("Zwei Farben", true, color.length > 3 ? pairs.map(([name, first, second]) => [name, color, title => { const line = byPlace(color); return preset(title, Object.fromEntries(line.map((key, index) => [key, {intensity: 1, color: rgb(index % 2 ? second : first)}]))); }]) : []);
  const far = Math.max(1, ...color.map(key => Math.abs(at[key].x)));
  blocks.fades = section("Farbverläufe", true, color.length > 3 ? fades.map(([name, list]) => [name, color, title => preset(title, all(color, ({x}) => ({intensity: 1, color: between(list, (x / far + 1) / 2)})))]) : []);
  const reach = Math.max(1, ...heads.map(key => Math.abs(at[key].x)));
  const pose = (pan, tilt) => Object.fromEntries(heads.map((key, index) => { const t = at[key].x / reach, turn = at[key].floor ? -1 : 1; return [key, {pan: round(pan(t, index) * turn) * degree, tilt: tilt(t, index) * degree}]; }));
  blocks.positions = section("Positionen", true, heads.length ? [["Gerade", () => 0, () => 60], ["Fächer außen", t => 50 * t, () => 70], ["Fächer innen", t => -42 * t, () => 70], ["Gekreuzt", (t, index) => index % 2 ? 40 : -40, () => 70], ["Zur Mitte", t => -48 * t, t => 56 + 18 * Math.abs(t)], ["In den Raum", t => t < 0 ? -80 - 15 * t : 80 - 15 * t, () => 85], ["Nach links", () => -38, () => 66], ["Nach rechts", () => 38, () => 66], ["Wechselnd", () => 0, (t, index) => index % 2 ? 40 : 74], ["Bogen", t => 24 * t, t => 74 - 34 * Math.abs(t)]]
    .map(([name, pan, tilt]) => [name, heads, title => preset(title, pose(pan, tilt))]) : []);
  const gobo = "custom--channel-9", turn = "custom--channel-10", spots = of("spot"), washes = byPlace(of("wash"));
  blocks.gobos = section("Gobos", true, spots.length ? [["Ohne Gobo", 0], ...[1, 2, 3, 4, 5, 6, 7].map(slot => [`Gobo ${slot + 1}`, slot])].map(([name, slot]) => [name, spots, title => preset(title, all(spots, {custom: {[gobo]: [slot, .5], ...(slot ? {} : {[turn]: [0, 0]})}}))]) : []);
  // The colour wheel of the spots: names and colours come from the profile of the device.
  const wheel = spots.length ? wheelOf(desk.fixtures[ids[spots[0]]].map, devices.spot.modes.find(({id}) => id === modes.spot)) : null, wheelSlots = (wheel?.slots ?? []).filter(slot => !slot.split);
  blocks.wheel = section("Spot-Farben", true, wheelSlots.map(({index, name}) => [`Spot ${name}`, spots, title => preset(title, all(spots, {custom: {[wheel.key]: [index, .5]}}))]));
  blocks.zoom = section("Zoom", true, [["Eng", .08], ["Mittel", .4], ["Weit", .9]].map(([name, zoom]) => [name, washes, title => preset(title, all(washes, {zoom}))]));
  const steps = (samples, speed = .0625) => ["color-steps", byPlace(color), {samples, speed}], bars = byPlace(of("bar")), pars = byPlace(of("par")), tubes = byPlace(of("tube")), strips = byPlace(of("strip")), edge = byPlace(low);
  blocks.colorEffects = section("Farbeffekte", true, [["Regenbogen", ["color-rainbow", byPlace(color), {speed: .125}]], ["Ozean", steps(["#0a3cff", "#0a8cff", "#12d6e0", "#0a8cff"])], ["Nordlicht", steps(["#0ad68a", "#12c8c8", "#6a4aff", "#12c8c8"])], ["Sonnenuntergang", steps(["#ff3a1c", "#ff7a1c", "#ffb84a", "#ff5a6a"])], ["Neon", steps(["#ff1cb4", "#8a28ff", "#14d2ff", "#8a28ff"], .25)], ["Eis", steps(ready("color-steps:ice").samples)], ["Wald", steps(ready("color-steps:forest").samples)], ["Blaue Nacht", steps(ready("color-steps:night").samples)], ["Gold", steps(ready("color-steps:gold").samples)], ["Pastell", steps(ready("color-steps:pastel").samples)], ["Blüten", steps(ready("color-steps:blossom").samples)], ["Farblauf", ["color-soft-chase", byPlace(color), {speed: .25}]]]
    .map(([name, effect]) => [name, color, title => preset(title, lit(color), [effect])]));
  blocks.chases = section("Lauflichter", true, [
    ["Bars laufen", bars.length > 1 ? bars : [], [["dimmer-chase", bars, {speed: .5}]]], ["Bars Meteor", bars.length > 1 ? bars : [], [["dimmer-meteor", bars, {}]]], ["PAR-Welle", pars.length > 2 ? pars : [], [["dimmer-wave", pars, {speed: .5}]]],
    ["Von der Mitte", pars.length > 3 ? pars : [], [["dimmer-wave", pars, {speed: .5, fanMode: "mirror"}]]], ["Funkeln", edge.length > 3 ? edge : [], [["dimmer-sparkle", edge, {}]]], ["Pendel", edge.length > 3 ? edge : [], [["dimmer-scan", edge, {}]]], ["Regen", edge.length > 5 ? edge : [], [["dimmer-rain", edge, {}]]], ["Schlangen", edge.length > 5 ? edge : [], [["dimmer-snakes", edge, {}]]], ["Herzschlag", edge, [["dimmer-curve", edge, ready("dimmer-curve:heart")]]],
    ["Röhren laufen", tubes.length > 1 ? tubes : [], [["dimmer-chase", tubes, {speed: .5}]]], ["Röhren Meteor", tubes.length > 1 ? tubes : [], [["dimmer-meteor", tubes, {}]]], ["Sunstrips laufen", strips.length > 1 ? strips : [], [["dimmer-chase", strips, {speed: 1}]]], ["Lichterketten funkeln", byPlace(of("chain")), [["dimmer-sparkle", byPlace(of("chain")), {speed: .5}]]], ["Atmen", color, [["dimmer-breathe", byPlace(color), {size: .6}]]], ["Lagerfeuer", edge, [["color-fire", edge, {}], ["dimmer-fire", edge, {}]]]
  ].map(([name, list, effects]) => [name, list, title => preset(title, lit(list), effects)]));
  blocks.moves = section("Bewegungen", true, heads.length > 1 ? [["Kreisen", "position-circle", {speed: .125, size: .3}], ["Acht", "position-eight", {speed: .0625, size: .4}], ["Schwenken", "position-pan", {speed: .125, size: .3}], ["Nicken", "position-tilt", {speed: .125, size: .25}], ["Ellipse", "position-ellipse", {}], ["Schräg", "position-diagonal", {}], ["Stern", "position-path", ready("position-path:star")], ["Suchlicht", "position-path", ready("position-path:search")]].map(([name, type, extra]) => [name, heads, title => preset(title, {}, [[type, heads, extra]])]) : []);
  const strobes = of("strobe"), haze = of("haze");
  blocks.blinder = section("Blitz", false, [["Blinder", of("blinder"), title => preset(title, lit(of("blinder")))], ...[["Strobes weiß", "#ffffff"], ["Strobes blau", "#1432ff"], ["Strobes rot", "#ff1414"]].map(([name, hex]) => [name, strobes, title => preset(title, all(strobes, {intensity: 1, color: rgb(hex)}))])]);
  // Pump and fan of the hazer: the two channels of its profile.
  blocks.haze = section("Nebel", true, [["Nebel leicht", .18, .35], ["Nebel dicht", .5, .7], ["Nur Lüfter", 0, .5]].map(([name, pump, fan]) => [name, haze, title => preset(title, all(haze, {custom: {"custom--channel-1": [0, pump], "custom--channel-2": [0, fan]}}))]));
  blocks.deco = section("Deko-Effekte", true, deco.length > 1 ? [["Deko Regenbogen", [["color-rainbow", byPlace(deco), {speed: .125}]]], ["Deko Ozean", [["color-steps", byPlace(deco), {samples: ready("color-steps:ocean").samples, speed: .0625}]]], ["Deko Herbst", [["color-steps", byPlace(deco), {samples: ["#ff3a1c", "#ffb030", "#8a28ff", "#ff7a1c"], speed: .0625}]]], ["Deko atmet", [["color-steps", byPlace(deco), {samples: ["#ffb030", "#ff8a1c"], speed: .0625}], ["dimmer-breathe", byPlace(deco), {size: .6}]]]].map(([name, effects]) => [name, deco, title => preset(title, lit(deco), effects)]) : []);
  // Every area of a big rig in its own colours.
  blocks.areas = Object.entries(areas).filter(([, list]) => list.some(key => color.includes(key))).map(([area, list]) => { const own = list.filter(key => color.includes(key)); return [area, section(area, true, areaColors.map(([name, hex]) => [`${area} ${name}`, own, title => preset(title, all(own, {intensity: 1, color: rgb(hex)}))]))]; });
  const sequence = (name, list, extra = {}) => { const id = uid(); program.sequences[id] = {name, steps: list.map(item => ({preset: names[item].id, duration: -1})), hold: 4, crossfade: 2, autoreverse: false, random: false, reversed: false, repeat: 0, freeze: false, ...extra}; return names[name] = {kind: "sequence", id}; };
  blocks.sequences = [...(color.length ? ["Farben im Wechsel"] : []), ...(heads.length > 1 ? ["Positionen im Wechsel"] : [])];
  if (color.length) sequence("Farben im Wechsel", ["Blau", "Lila", "Magenta", "Bernstein", "Cyan"]);
  if (heads.length > 1) sequence("Positionen im Wechsel", ["Fächer außen", "Gekreuzt", "Fächer innen", "Zur Mitte"], {hold: 3, crossfade: 3});
  group("Sequenzen", false, blocks.sequences.map(name => names[name]));

  /* ---------- Live pages: frames below and next to each other ---------- */
  const items = list => list.map(name => ({...names[name]})), hexOf = Object.fromEntries(palette);
  const page = (name, parts) => {
    const on = {id: uid(), name, fade: .5, priority: 0, items: []};
    program.pages.push(on);
    let x = 10, y = 10, widest = 0;
    for (const {title, list, columns = 2, width = 116, height = 46, tint, tints = {}, extra = {}, faders = false, cues = null} of parts) {
      if (!cues && !list?.length) continue;
      const w = cues ? 250 : faders ? list.length * 68 + 20 : columns * width + 20, h = cues ? Math.min(530, cues.length * 34 + 70) : faders ? 246 : Math.ceil(list.length / columns) * height + 40;
      if (y > 10 && y + h > 550) { x += widest + 10; y = 10; widest = 0; }
      if (cues) { const item = addElement(program, on, "cuelist", {name: title, rect: {x, y, width: w, height: h}}); item.cues = cues; }
      else {
        list.forEach((name, index) => {
          const rect = faders ? {x: x + 12 + index * 68, y: y + 34, width: 60, height: 200} : {x: x + 10 + index % columns * width, y: y + 30 + Math.floor(index / columns) * height, width, height};
          const {behavior, ...cue} = extra, item = addElement(program, on, faders ? "fader" : "button", {name, items: items([name]), rect});
          if (!faders) { item.color = tints[name] ?? tint ?? Object.entries(hexOf).find(([key]) => name.endsWith(key))?.[1] ?? "#8a8a94"; if (behavior) item.behavior = behavior; }
          Object.assign(program.cues[item.cue], faders ? {fadeIn: 0, fadeOut: 0} : {fadeIn: .8, fadeOut: .8, ...cue});
        });
        addElement(program, on, "frame", {name: title, rect: {x, y, width: w, height: h}});
      }
      widest = Math.max(widest, w);
      y += h + 10;
    }
    return on;
  };
  const look = ([name, , list, fade = 3]) => { const id = uid(); program.cues[id] = {...newCue(name, null, {fade}), items: items(list.filter(item => names[item]))}; return id; };
  const slow = {fadeIn: 2, fadeOut: 2}, big = fixtures.length > 60, small = fixtures.length < 25, outside = new Set(Object.entries(areas).filter(([, list]) => list.every(key => deco.includes(key))).map(([area]) => area));
  page(spec.page ?? "Live", [{title: "Farben", list: blocks.colors, columns: 4, width: 88}, {title: "Weißlicht", list: blocks.white, faders: true}, {title: "Positionen", list: blocks.positions, tint: "#5a7ae0", extra: slow}, {title: "Zoom", list: blocks.zoom, columns: 3, width: 78, tint: "#5ab0c8"}, {title: "Nebel", list: blocks.haze, columns: 3, width: 78, tint: "#8a9ab0"},
    ...(big ? [] : [{title: "Ruhige Effekte", list: ["Ozean", "Nordlicht", "Sonnenuntergang", "Atmen"].filter(name => names[name]), tint: "#4ab88a", extra: slow}]), {title: "Ablauf", cues: spec.run.map(look)}]);
  if (blocks.chases.length > 2 || heads.length) page("Effekte", [{title: "Farbeffekte", list: blocks.colorEffects, tint: "#c86ad8"}, {title: "Lauflichter", list: blocks.chases, width: 128, tint: "#e0a040"}, {title: "Bewegungen", list: blocks.moves, tint: "#4a9ae0"}, {title: "Gobos", list: blocks.gobos, columns: 4, width: 74, tint: "#9a9aa8"},
    {title: "Von allein", list: blocks.sequences, columns: 1, width: 200, tint: "#e0608a"}, {title: "Blitz", list: blocks.blinder, columns: 2, width: 100, height: 52, tint: "#ffffff", extra: {behavior: "flash", fadeIn: 0, fadeOut: .3}}]);
  const wheelHex = Object.fromEntries(wheelSlots.map(({name, hex}) => [`Spot ${name}`, hex]));
  if (blocks.pairs.length) page("Mehr Farben", [{title: "Zwei Farben", list: blocks.pairs, width: 140, tints: Object.fromEntries(pairs.map(([name, first]) => [name, first]))}, {title: "Farbverläufe", list: blocks.fades, width: 140, tints: Object.fromEntries(fades.map(([name, list]) => [name, list.at(-1)]))}, {title: "Spot-Farben", list: blocks.wheel, columns: 3, width: 104, tints: wheelHex}]);
  const inside = blocks.areas.filter(([area]) => !outside.has(area)), decorated = blocks.areas.filter(([area]) => outside.has(area));
  if (inside.length > 1 && !small) page("Bereiche", inside.map(([area, list]) => ({title: area, list, columns: 2, width: 130, height: 44})));
  if (decorated.length) page(spec.deco ?? "Deko", [...decorated.map(([area, list]) => ({title: area, list, columns: 2, width: 140, height: 40})), {title: "Deko-Effekte", list: blocks.deco, width: 140, tint: "#c86ad8", extra: slow}, {title: "Lichterketten", list: ["Lichterketten", "Lichterketten funkeln"].filter(name => names[name]), columns: 1, width: 180, tint: "#ffc88c"}]);
  if (spec.order) {
    const evening = {id: uid(), kind: "list", name: "Ablauf", fade: .5, priority: 0, items: []}, order = {kind: "cuelist", id: `${evening.id}-liste`, name: spec.name, cues: [], loops: false, groups: [], rect: {x: 10, y: 10, width: 620, height: 460}};
    let number = 0;
    for (const [name, rows] of spec.order) order.groups.push({id: uid(), name, cues: rows.map(row => { const id = look([`${String(++number).padStart(3, "0")} ${row[0]}`, ...row.slice(1)]); program.cues[id].hold = row[4] ?? -1; order.cues.push(id); return id; })});
    evening.items.push(order);
    program.pages.push(evening);
  }
  for (const on of program.pages) updateFrames(on);
  program.pages[0].selected = true;
  return {version: 2, projectName: spec.name, master: 100, blackout: false, active: -1, fixtures, lights: fixtures.map(() => newLight()), universes: Array.from({length: universe}, (_, index) => ({id: index + 1, name: `Universum ${index + 1}`, kind: "virtual"})), catalogue, presets: [], room, overlays, cues: [], lightkey: program};
}

const amber = "#d97706", violet = "#7c3aed", blue = "#1d4ed8", green = "#15803d", pink = "#be185d", grey = "#64748b";
const specs = {
  andacht: {name: "Andachtsraum", room: [8, 9, 3.2], back: 1, stage: [3.2, .4, 3, .2], bpm: 80,
    trusses: [["Stange vorne", 2.2, 4.6, 2.7]],
    lamps: [["Front", "F", "front", [-1.4, 1.4], 4.6, 2.55], ["Wand", "P", "par", spread(4, 2.6), .7, .1, {floor: true}], ["Raumlicht", "H", "house", [-2.6, 2.6], 6.5, 2.9],
      ["LED-Schlauch Podest", "LS", "hose", [0], 3, .05, {shape: "hose", long: 6, area: "LED-Schlauch", at: -.2}], ["Lichterkette", "LK", "chain", [0], 0.6, 2.75, {shape: "chain", long: 5.6, deep: 0.4}], ["Akku-Uplight", "U", "accu", [-3.1, 3.1], .6, .1, {floor: true, area: "Uplights"}]],
    figures: [["speechslim", -1.7, 2.2], ["acoustic", 1.2, 1.9], ["cajonist", 2.3, 1.7], ["candlethree", -.5, 1.5], ["plant", -2.8, 1.2], ["micstand", 1.2, 2.5]], hung: [["cross", 0, 1.1, .75]],
    objects: [["cross", "Kreuz", 0, .15, 1.1, .12, 1, 1.8], ["lectern", "Pult", -1.7, 2.4, .6, .5, .2, 1.1], ["person", "Gitarre", 1.2, 1.9, .5, .35, .2], ["chairs", "Stühle", 0, 6.4, 5, 3], ["foh", "Technik", 2.9, 8.4, 1.4, .7]],
    run: [["Einlass", amber, ["Bernstein", "Saal"], 4], ["Begrüßung", amber, ["Warmweiß", "Front"]], ["Lied", blue, ["Blau", "Front"]], ["Stille", violet, ["Lila"], 6], ["Impuls", green, ["Warmweiß", "Front"]], ["Gebet", blue, ["Ozean"], 5], ["Segen", amber, ["Bernstein", "Front"], 4], ["Ausgang", grey, ["Warmweiß", "Saal"]]]},
  kleinkunst: {name: "Kleinkunst und Lesung", room: [10, 11, 4], back: 1.2, stage: [3.8, .5, 3.8, .4], bpm: 96,
    trusses: [["Traverse hinten", 3.4, 1.2, 3.2], ["Traverse vorne", 3, 5.4, 3.3]],
    lamps: [["Front", "F", "front", spread(4, 2.4), 5.4, 3.1, {area: "Vorne"}], ["Lesepult", "L", "front", [-2.8], 5.4, 3.1, {area: "Pult"}], ["PAR hinten", "P", "par", spread(4, 2.8), 1.2, 3], ["PAR Boden", "B", "par", sides(1, 2.9, 2.9), .8, .1, {floor: true}], ["LED-Bar", "L-B", "bar", [0], .8, .15, {floor: true}], ["Saallicht", "H", "house", [-3.5, 3.5], 8, 3.6],
      ["Lichterkette", "LK", "chain", [-2.4, 2.4], 7, 3.5, {shape: "chain", long: 4.4, deep: 0.5}], ["Akku-Uplight", "U", "accu", [-4.5, 4.5], 1, .1, {floor: true, area: "Uplights"}], ["LED-Schlauch Bühnenkante", "LS", "hose", [0], 3.8, .32, {shape: "hose", long: 7.4, area: "LED-Schlauch", at: -.2}]],
    figures: [["plantgrass", -4.5, .7], ["plantgrass", 4.5, .7], ["speechfree", -2.3, 2.8], ["armchairwing", .1, 2.2], ["tablecoffee", 1.2, 2.5], ["floorlamp", -.8, 1.7], ["pianist", 2.6, 1.9], ["shelfopen", -3, 1.1], ["plantbig", 3.6, .9]],
    objects: [["lectern", "Lesepult", -2.3, 3, .7, .5, .4, 1.1], ["piano", "Klavier", 2.6, 1.9, 1.5, 1.4, .4], ["chair", "Sessel", .1, 2.2, .8, .8, .4], ["roundtable", "Tisch 1", -2.6, 6.6, 1.3, 1.3], ["roundtable", "Tisch 2", 0, 7.2, 1.3, 1.3], ["roundtable", "Tisch 3", 2.6, 6.6, 1.3, 1.3], ["counter", "Theke", 3.2, 10.2, 2.6, .7], ["foh", "Technik", -3.2, 10.2, 1.8, .8]],
    run: [["Einlass", amber, ["Bernstein", "Saal"], 5], ["Moderation", amber, ["Warmweiß", "Vorne"]], ["Lesung", green, ["Pult", "Bernstein"], 4], ["Klavierstück", blue, ["Blau", "Atmen"], 4], ["Gespräch", amber, ["Warmweiß", "Vorne", "Pult"]], ["Pause", grey, ["Magenta", "Saal"]], ["Lied", violet, ["Lila", "Vorne"]], ["Applaus", pink, ["Regenbogen", "Vorne"], 1], ["Ausklang", grey, ["Sonnenuntergang", "Saal"], 5]]},
  theater: {name: "Theater und Musical", room: [16, 18, 7], back: 2, stage: [6.2, .8, 7.6, .9], bpm: 100,
    trusses: [["Zug 1", 5.6, 2, 5.2], ["Zug 2", 5.6, 4.6, 5.4], ["Portalbrücke", 5.8, 8.2, 5.6, true], ["Saalbrücke", 5, 12, 5.8]],
    lamps: [["Saal Front", "F", "front", spread(8, 4.4), 12, 5.6, {area: "Vorbühne"}], ["Portal", "V", "front", spread(6, 4.2), 8.2, 5.4, {area: "Mittelbühne"}], ["Gasse links", "GL", "par", [-5.9, -5.9, -5.9].map((x, index) => x + index * .001), 3.5, 1.4, {area: "Seiten"}], ["Gasse rechts", "GR", "par", [5.9, 5.9, 5.9].map((x, index) => x - index * .001), 3.5, 1.4, {area: "Seiten"}],
      ["PAR Zug 2", "P", "par", spread(6, 4.4), 4.6, 5.2, {area: "Oben"}], ["Wash", "W", "wash", spread(6, 4.6), 2, 5, {area: "Oben"}], ["Horizont", "H", "bar", spread(5, 4.4), 1.2, .15, {floor: true, area: "Horizont"}], ["Saallicht", "S", "house", [-5.6, 5.6], 14.5, 6],
      ["LED-Schlauch Bühnenkante", "LS", "hose", [0], 7.6, .8, {shape: "hose", long: 12, area: "LED-Schlauch", at: -.2}], ["Lichterkette Gasse", "LK", "chain", [-3, 3], 2.8, 3.7, {shape: "chain", long: 4.6, deep: 0.5}], ["Nebelgerät", "N", "haze", [6.4], 2, .2, {floor: true}]],
    figures: [["housefront", -3.8, 1.6], ["housefront", 3.9, 1.6], ["streetlamp", -1.6, 2.6], ["parkbench", 1.6, 3.4], ["dancerleap", -.2, 4.4], ["singerdress", 1.9, 5.2], ["vocalist", -2.4, 5], ["umbrella", 2.6, 4.4], ["leaftree", 5.2, 2.6], ["dancers", -4.6, 3.8]], hung: [["moonfull", 1, 3.4, 1.2]],
    objects: [["curtain", "Vorhang links", -5.6, 7.4, 1.2, .2, .9, 4.4], ["curtain", "Vorhang rechts", 5.6, 7.4, 1.2, .2, .9, 4.4], ["backdrop", "Horizont", 0, .9, 11, .08, .9, 4.2], ["person", "Hauptrolle", -.2, 4.4, .5, .35, .9], ["person", "Gesang", 1.9, 5.2, .5, .35, .9], ["chairs", "Parkett links", -3.3, 13, 5.4, 6], ["chairs", "Parkett rechts", 3.3, 13, 5.4, 6], ["foh", "Regie", 0, 17, 3, .9]],
    run: [["Einlass", amber, ["Saal", "Blau"], 5], ["Saal dunkel", grey, ["Blau"], 6], ["Morgen", amber, ["Bernstein", "Vorbühne", "Mittelbühne"], 6], ["Marktplatz", green, ["Warmweiß", "Vorbühne", "Mittelbühne", "Weit"]], ["Regen", blue, ["Cyan", "Mittelbühne"], 4], ["Nacht", blue, ["Blau", "Zur Mitte", "Eng"], 6], ["Duett", pink, ["Magenta", "Vorbühne", "Fächer innen"], 4], ["Finale", violet, ["Regenbogen", "Vorbühne", "Mittelbühne", "Kreisen"], 2], ["Applaus", amber, ["Warmweiß", "Vorbühne", "Mittelbühne", "Saal"], 1]],
    order: [["Akt 1", [["Vorspiel", blue, ["Blau", "Atmen"], 5], ["Morgen in der Stadt", amber, ["Sonnenuntergang", "Mittelbühne"], 8], ["Marktplatz", green, ["Warmweiß", "Vorbühne", "Mittelbühne", "Weit"], 3], ["Streit", pink, ["Rot", "Vorbühne", "Zur Mitte"], 1.5], ["Umbau", grey, ["Blau"], 2, 12]]], ["Akt 2", [["Nacht", blue, ["Ozean", "Eng", "Zur Mitte"], 6], ["Traum", violet, ["Nordlicht", "Acht"], 6], ["Duett", pink, ["Magenta", "Vorbühne", "Fächer innen"], 4]]], ["Schluss", [["Finale", violet, ["Regenbogen", "Vorbühne", "Mittelbühne", "Kreisen"], 2], ["Verbeugung", amber, ["Warmweiß", "Vorbühne", "Mittelbühne"], 1], ["Saal hell", amber, ["Warmweiß", "Saal"], 4]]]]},
  gottesdienst: {name: "Gottesdienst", room: [18, 21, 6.5], back: 1.8, stage: [6.4, .6, 6.6, .6], bpm: 84,
    trusses: [["Traverse hinten", 5.6, 1.8, 4.8], ["Traverse Mitte", 5.6, 4.6, 5], ["Traverse vorne", 5.8, 9, 5.2, true]],
    lamps: [["Bühne weiß", "F", "front", spread(6, 4.4), 9, 5, {area: "Bühne"}], ["Kanzel", "K", "front", [-3.85, -3.2], 9, 5, {area: "Kanzel"}], ["Altar", "A", "front", [-.3, .3], 9, 5, {area: "Altar"}], ["Wash", "W", "wash", spread(6, 4.8), 1.8, 4.6, {area: "Hinten"}], ["Spot", "S", "spot", sides(2, 1.92, 3.84), 1.8, 4.6, {area: "Hinten"}],
      ["PAR", "P", "par", spread(10, 5.2), 4.6, 4.8, {area: "Mitte"}], ["PAR vorne", "V", "par", [-5.2, 5.2], 9, 5, {area: "Mitte"}], ["Kreuzlicht", "C", "par", [-1, 1], 1, .15, {floor: true, area: "Wand"}], ["LED-Bar", "L", "bar", sides(2, 2.6, 4.9), 1, .15, {floor: true, area: "Wand"}], ["Saallicht vorne", "H", "house", spread(4, 5.6), 12.5, 5.8], ["Saallicht hinten", "R", "house", spread(4, 5.6), 17, 5.8],
      ["Akku-Uplight", "U", "accu", sides(2, 5.6, 6.6), .9, .1, {floor: true, area: "Uplights"}], ["LED-Schlauch Bühnenkante", "LS", "hose", [0], 6.6, .5, {shape: "hose", long: 12.4, area: "LED-Schlauch", at: -.2}], ["LED-Schlauch Kreuz", "LX", "hose", [-.95, .95], 0.35, 3.5, {shape: "hose", long: 2.8, area: "LED-Schlauch", turn: 90}], ["Nebelgerät", "N", "haze", [6.2], 1.4, .2, {floor: true}]],
    figures: [["pulpitmodern", -3.4, 5.6], ["preacher", -3.4, 5.1], ["altarwood", 0, 3.4], ["candlethree", -2.2, 2.7], ["flowersstand", -1.4, 2.9], ["paschal", 1.6, 2.8], ["riser", 4.4, 2.8], ["drums", 4.4, 2.9, {lift: .42}], ["keysdouble", 5.4, 5], ["bass", 3.1, 3.6], ["guitaracoustic", 2.6, 5.4], ["vocalist", 3.9, 5.9], ["singerduo", 1.6, 5.8], ["choirtwo", -5, 3], ["monitor", 2.6, 6.3], ["monitor", 4, 6.3], ["plantbig", -6, 1.4]],
    hung: [["cross", 0, 2, .95], ["screenwide", -3.8, 2.9, .75], ["screenwide", 3.8, 2.9, .75]],
    objects: [["cross", "Kreuz", 0, .4, 1.8, .15, 1.6, 2.8], ["pulpit", "Kanzel", -3.4, 5.6, .8, .6, .6, 1.2], ["altar", "Altar", 0, 3.4, 1.8, .8, .6, 1], ["person", "Predigt", -3.4, 5.1, .5, .35, .6], ["drumKit", "Schlagzeug", 4.4, 2.9, 2, 1.7, 1], ["keyboard", "Keys", 5.4, 5, 1.35, .43, .6], ["person", "Bass", 3.1, 3.6, .5, .35, .6], ["person", "Gitarre", 2.6, 5.4, .5, .35, .6], ["person", "Gesang", 3.9, 5.9, .5, .35, .6], ["choir", "Chor", -5, 3, 2.2, 1.6, .6], ["screen", "Leinwand links", -3.8, .8, 2.8, .1, 2.6, 1.6], ["screen", "Leinwand rechts", 3.8, .8, 2.8, .1, 2.6, 1.6],
      ["chairs", "Stühle links", -3.6, 13.6, 5.8, 7], ["chairs", "Stühle rechts", 3.6, 13.6, 5.8, 7], ["speaker", "PA links", -6.4, 9, .6, .6, 3.4, 1.2], ["speaker", "PA rechts", 6.4, 9, .6, .6, 3.4, 1.2], ["foh", "Licht und Ton", 0, 19.4, 4, .9]],
    run: [["Einlass", amber, ["Bernstein", "Saal"], 5], ["Begrüßung", amber, ["Warmweiß", "Bühne", "Kanzel"], 3], ["Lied kräftig", pink, ["Magenta", "Bühne", "Fächer außen", "Spots an"], 1], ["Lied ruhig", blue, ["Blau", "Bühne", "Zur Mitte"], 4], ["Gebet", violet, ["Lila", "Altar"], 5], ["Predigt", green, ["Warmweiß", "Kanzel", "Saal"], 4], ["Abendmahl", amber, ["Sonnenuntergang", "Altar"], 6], ["Segen", amber, ["Warmweiß", "Bühne", "Altar", "Kanzel"], 4], ["Ausgang", grey, ["Regenbogen", "Saal"], 4]],
    order: [["Ankommen", [["Einlass", amber, ["Bernstein", "Saal"], 5], ["Musik zum Anfang", blue, ["Ozean", "Bühne", "In den Raum"], 5], ["Begrüßung", amber, ["Warmweiß", "Bühne", "Kanzel"], 3]]], ["Lobpreis", [["Lied 1 – kräftig", pink, ["Neon", "Bühne", "Fächer außen", "Spots an", "Schwenken"], 1], ["Lied 2 – weit", amber, ["Bernstein", "Bühne", "In den Raum"], 3], ["Lied 3 – ruhig", blue, ["Blau", "Bühne", "Zur Mitte", "Atmen"], 5], ["Gebet", violet, ["Lila", "Altar"], 5]]],
      ["Wort", [["Lesung", green, ["Warmweiß", "Altar", "Kanzel"], 4], ["Predigt", green, ["Warmweiß", "Kanzel", "Saal"], 4], ["Stille", blue, ["Nordlicht"], 6]]], ["Abendmahl und Segen", [["Abendmahl", amber, ["Sonnenuntergang", "Altar"], 6], ["Fürbitte", violet, ["Lila", "Kanzel"], 4], ["Segen", amber, ["Warmweiß", "Bühne", "Altar", "Kanzel"], 4], ["Musik zum Ausgang", pink, ["Regenbogen", "Bühne", "Saal"], 4]]]]},
  konzert: {name: "Konzertbühne", room: [24, 26, 9], back: 2.2, stage: [8, .8, 8.4, 1.1], bpm: 124,
    trusses: [["Traverse hinten", 7.4, 2.2, 6.2, true], ["Traverse Mitte", 7.4, 5, 6.6], ["Fronttraverse", 7.2, 9.6, 7]],
    lamps: [["Front", "F", "front", spread(6, 5.6), 9.6, 6.8, {area: "Front weiß"}], ["Solo", "SO", "front", [-1.2, 1.2], 9.6, 6.8, {area: "Solo"}], ["Wash hinten", "W", "wash", spread(8, 6.4), 2.2, 6, {area: "Hinten"}], ["Spot hinten", "S", "spot", spread(7, 5.5), 2.2, 6, {area: "Hinten"}], ["Wash Mitte", "M", "wash", spread(6, 6), 5, 6.4, {area: "Mitte"}],
      ["Spot Boden", "B", "spot", sides(2, 4.6, 6.8), 3, .2, {floor: true, area: "Boden"}], ["PAR Front", "P", "par", spread(10, 6.6), 9.6, 6.8, {area: "Vorne"}], ["PAR Boden", "U", "par", spread(8, 6.8), 1.6, .15, {floor: true, area: "Boden"}], ["Bar Boden", "BB", "bar", spread(6, 6), 7.9, .15, {floor: true, area: "Kante"}], ["Bar Turm", "BT", "bar", [-7.1, 7.1], 2.2, 3, {upright: true, area: "Hinten"}], ["Blinder", "BL", "blinder", spread(6, 5.6), 5, 6.9],
      ["LED-Röhre", "R", "tube", sides(3, 4.3, 6.9), 1.7, 3.2, {upright: true, shape: "tube", area: "Röhren"}], ["Sunstrip", "ST", "strip", spread(6, 5.4), 2.2, 6.6], ["Strobe", "Z", "strobe", spread(4, 5), 5, 7.1, {shape: "strobe"}], ["LED-Schlauch Bühnenkante", "LS", "hose", [0], 8.4, 1, {shape: "hose", long: 15.6, area: "LED-Schlauch", at: -.2}], ["Nebelgerät", "N", "haze", [-7.7, 7.7], 3, .2, {floor: true}], ["Uplight Eingang", "UE", "uplight", [-10.6, 10.6], 3, .1, {floor: true, area: "Uplights"}]],
    figures: [["leaftreeyoung", -10.6, 2.6], ["leaftreeyoung", 10.6, 2.6], ["riser", 0, 2.8, {}], ["drums", 0, 2.9, {lift: .42}], ["ampstack", -4, 2.6], ["bassamp", 3.6, 2.6], ["guitarrock", -3, 5.4], ["vocalisthands", 0, 6.4], ["bass", 3, 5.4], ["keysdouble", 5.6, 4], ["singerduo", -5.6, 4.6], ["monitor", -3, 7.4], ["monitor", 0, 7.6], ["monitor", 3, 7.4], ["linearrayfloor", -7.4, 8], ["linearrayfloor", 7.4, 8]], hung: [["ledwallwide", 0, 2.6, 1.6]],
    objects: [["drums", "Drumriser", 0, 2.8, 2.4, 2, 1.1], ["drumKit", "Schlagzeug", 0, 2.9, 2, 1.7, 1.5], ["ledwall", "LED-Wand", 0, 1.2, 6.4, .2, 2.6, 2.6], ["person", "Gesang", 0, 6.4, .5, .35, 1.1], ["person", "Gitarre", -3, 5.4, .5, .35, 1.1], ["person", "Bass", 3, 5.4, .5, .35, 1.1], ["keyboard", "Keys", 5.6, 4, 1.35, .43, 1.1], ["speaker", "PA links", -9.2, 8, 1.2, 1.2, 0, 5], ["speaker", "PA rechts", 9.2, 8, 1.2, 1.2, 0, 5], ["sub", "Subs links", -7, 9.2, 2.4, .8], ["sub", "Subs rechts", 7, 9.2, 2.4, .8], ["foh", "FOH", 0, 21, 4, 1.4]],
    run: [["Einlass", amber, ["Ozean", "In den Raum"], 5], ["Intro", blue, ["Blau", "Gerade", "Eng"], 4], ["Opener", pink, ["Magenta", "Front weiß", "Fächer außen", "Spots an", "Kreisen"], .5], ["Strophe", blue, ["Cyan", "Front weiß", "Fächer innen"], 2], ["Refrain", violet, ["Neon", "Front weiß", "Gekreuzt", "Spots an", "Schwenken"], .5], ["Ballade", blue, ["Lila", "Solo", "Zur Mitte"], 5], ["Solo", amber, ["Bernstein", "Solo", "Zur Mitte", "Spots an", "Gobo 3"], 1], ["Zugabe", pink, ["Regenbogen", "Front weiß", "Spots an", "Acht"], 1], ["Dank", amber, ["Warmweiß", "Front weiß", "In den Raum"], 2]]},
  openair: {name: "Open-Air-Bühne", room: [36, 34, 14], back: 3, stage: [10, 1.4, 11, 1.4], deco: "Draußen und Deko", bpm: 122,
    trusses: [["Dach hinten", 9.4, 3, 7.6, true], ["Dach Mitte", 9.4, 6, 8], ["Dach vorne", 9.4, 10.6, 8.4, true], ["Seite links", 1.8, 8.4, 6.6, false, -12], ["Seite rechts", 1.8, 8.4, 6.6, false, 12]],
    lamps: [["Front", "F", "front", spread(10, 8), 10.6, 8.2, {area: "Front weiß"}], ["Solo", "SO", "front", [-1.4, 0, 1.4], 10.6, 8.2, {area: "Solo"}], ["Wash hinten", "W", "wash", spread(10, 8.4), 3, 7.4, {area: "Hinten"}], ["Spot hinten", "S", "spot", spread(9, 7.5), 3, 7.4, {area: "Hinten"}], ["Wash Mitte", "M", "wash", spread(8, 8), 6, 7.8, {area: "Mitte"}], ["Spot Mitte", "T", "spot", spread(7, 6.9), 6, 7.8, {area: "Mitte"}],
      ["Wash Seite", "Q", "wash", sides(2, 11, 13), 8.4, 6.4, {area: "Seiten"}], ["Spot Boden", "B", "spot", sides(3, 4.8, 8.8), 3.6, .2, {floor: true, area: "Boden"}], ["PAR Front", "P", "par", spread(14, 8.6), 10.6, 8.2, {area: "Vorne"}], ["PAR Boden", "U", "par", spread(12, 8.8), 2, .15, {floor: true, area: "Boden"}], ["Bar Kante", "BK", "bar", spread(8, 7.8), 10.5, .15, {floor: true, area: "Kante"}], ["Bar Turm", "BT", "bar", [-9, 9], 3, 4, {upright: true, area: "Hinten"}], ["Blinder", "BL", "blinder", spread(10, 8), 6, 8.3],
      ["Uplight Baum", "UB", "uplight", sides(4, 14.4, 17.4), 3, .1, {floor: true, area: "Uplights"}], ["Fluter Fassade", "FL", "flood", sides(2, 12.6, 14), 2.4, .3, {floor: true, area: "Fassade", away: true}], ["Lichterkette Weg", "LK", "chain", [-14.6, 14.6], 9, 4.2, {shape: "chain", long: 5.8, deep: 0.7}], ["LED-Schlauch Bühnenkante", "LS", "hose", [0], 11, 1.3, {shape: "hose", long: 19.6, area: "LED-Schlauch", at: -.2}], ["LED-Schlauch Theke", "LT", "hose", [-14.8, 14.8], 11, 1.0, {shape: "hose", long: 3.4, area: "LED-Schlauch"}], ["LED-Röhre", "R", "tube", sides(4, 4.6, 8.6), 2.4, 3.6, {upright: true, shape: "tube", area: "Röhren"}], ["Sunstrip", "ST", "strip", spread(8, 7.6), 3, 8], ["Strobe", "Z", "strobe", spread(6, 7), 6, 8.6, {shape: "strobe"}], ["Nebelgerät", "N", "haze", [-9.4, 9.4], 4, .2, {floor: true}]],
    figures: [["leaftree", -14.4, 2.2], ["leaftree", 14.4, 2.2], ["leaftreetall", -17.2, 2], ["leaftreetall", 17.2, 2], ["housefront", -12.4, 1.6], ["housefront", 12.4, 1.6], ["marketstall", -14.8, 10], ["marketstall", 14.8, 10], ["streetlamp", -16.8, 9], ["streetlamp", 16.8, 9], ["riser", -1.4, 3.8], ["riser", 1.4, 3.8], ["drums", -1.4, 3.9, {lift: .42}], ["congas", 1.4, 3.9, {lift: .42}], ["ampstack", -5, 3.6], ["bassamp", 4.8, 3.6], ["guitarrock", -4, 7.2], ["vocalisthands", 0, 8.6], ["bass", 4, 7.2], ["keysdouble", 7, 5.2], ["choirclap", -7.2, 5], ["trumpeter", 6, 7.4], ["saxophonist", 7.2, 7.6], ["monitor", -4, 9.6], ["monitor", 0, 9.8], ["monitor", 4, 9.6], ["linearraylong", -11.6, 10.4, {lift: 2}], ["linearraylong", 11.6, 10.4, {lift: 2}]], hung: [["ledwallwide", 0, 3.2, 2], ["banner", -6.8, 3.6, 1.1], ["banner", 6.8, 3.6, 1.1]],
    objects: [["ledwall", "LED-Wand", 0, 1.8, 8, .2, 3.2, 3.2], ["drumKit", "Schlagzeug", -1.4, 3.9, 2, 1.7, 1.8], ["person", "Gesang", 0, 8.6, .5, .35, 1.4], ["person", "Gitarre", -4, 7.2, .5, .35, 1.4], ["person", "Bass", 4, 7.2, .5, .35, 1.4], ["keyboard", "Keys", 7, 5.2, 1.35, .43, 1.4], ["speaker", "PA links", -11.6, 10.4, 1.4, 1.4, 1, 6], ["speaker", "PA rechts", 11.6, 10.4, 1.4, 1.4, 1, 6], ["sub", "Subs", 0, 12, 12, .9], ["foh", "FOH", 0, 26, 5, 2], ["box", "Delay links", -10, 25, 1, 1, 0, 5], ["box", "Delay rechts", 10, 25, 1, 1, 0, 5]],
    run: [["Tag", amber, ["Warmweiß", "Front weiß"], 3], ["Moderation", amber, ["Warmweiß", "Front weiß", "Solo"], 2], ["Opener", pink, ["Neon", "Front weiß", "Fächer außen", "Spots an", "Kreisen"], .5], ["Mitsingen", amber, ["Bernstein", "Front weiß", "In den Raum"], 1], ["Dämmerung", violet, ["Sonnenuntergang", "Front weiß", "Fächer innen"], 5], ["Ballade", blue, ["Blau", "Solo", "Zur Mitte", "Eng"], 5], ["Refrain", pink, ["Magenta", "Front weiß", "Gekreuzt", "Spots an", "Schwenken"], .5], ["Finale", violet, ["Regenbogen", "Front weiß", "Spots an", "Acht"], 1], ["Verabschiedung", amber, ["Warmweiß", "Front weiß", "In den Raum"], 3]],
    order: [["Nachmittag", [["Einlass", amber, ["Warmweiß"], 3], ["Moderation", amber, ["Warmweiß", "Front weiß", "Solo"], 2], ["Band 1 – schnell", pink, ["Cyan", "Front weiß", "PAR-Welle"], 1], ["Band 1 – ruhig", blue, ["Blau", "Front weiß"], 4], ["Umbau", grey, ["Ozean"], 4]]], ["Abend", [["Intro", blue, ["Blau", "Gerade", "Eng"], 6, 20], ["Opener", pink, ["Neon", "Front weiß", "Fächer außen", "Spots an", "Kreisen"], .5], ["Ballade", violet, ["Lila", "Solo", "Zur Mitte"], 5], ["Refrain", pink, ["Magenta", "Front weiß", "Gekreuzt", "Spots an"], .5], ["Finale", violet, ["Regenbogen", "Front weiß", "Spots an", "Acht"], 1]]], ["Schluss", [["Dank", amber, ["Warmweiß", "Front weiß", "In den Raum"], 3], ["Abbau hell", amber, ["Warmweiß", "Front weiß"], 3]]]]},
  festival: {name: "Festival-Arena", room: [54, 48, 20], back: 4, stage: [15, 2, 14, 1.8], deco: "Gelände und Deko", bpm: 128,
    trusses: [["Dach 1", 14.4, 4, 10, true], ["Dach 2", 14.4, 7, 10.6], ["Dach 3", 14.4, 10, 11.2], ["Dach vorne", 14.4, 14, 11.8, true], ["Flügel links", 3, 11, 8.6, false, -19], ["Flügel rechts", 3, 11, 8.6, false, 19], ["Laufsteg", 5, 20, 12.4]],
    lamps: [["Front", "F", "front", spread(14, 12), 14, 11.6, {area: "Front weiß"}], ["Laufsteg", "L", "front", spread(6, 4), 20, 12.2, {area: "Steg weiß"}], ["Wash 1", "W", "wash", spread(14, 13), 4, 9.8, {area: "Dach 1"}], ["Spot 1", "S", "spot", spread(13, 12), 4, 9.8, {area: "Dach 1"}], ["Wash 2", "X", "wash", spread(12, 12.6), 7, 10.4, {area: "Dach 2"}], ["Spot 2", "T", "spot", spread(11, 11.4), 7, 10.4, {area: "Dach 2"}], ["Wash 3", "Y", "wash", spread(10, 12), 10, 11, {area: "Dach 3"}],
      ["Wash Flügel", "Q", "wash", sides(4, 16.6, 21.4), 11, 8.4, {area: "Flügel"}], ["Spot Boden", "B", "spot", sides(6, 5, 13.6), 5, .2, {floor: true, area: "Boden"}], ["PAR vorne", "P", "par", spread(24, 13.6), 14, 11.6, {area: "Dach vorne"}], ["PAR Boden", "U", "par", spread(24, 14), 2.8, .15, {floor: true, area: "Boden"}], ["Bar Kante", "BK", "bar", spread(16, 13.6), 13.6, .15, {floor: true, area: "Kante"}], ["Bar Turm", "BT", "bar", [-14, 14].flatMap(x => [x, x * .999]), 4, 5, {upright: true, area: "Dach 1"}], ["Blinder", "BL", "blinder", spread(16, 13), 10, 11.5], ["Blinder Steg", "BS", "blinder", spread(6, 4.4), 20, 12.7],
      ["Uplight Gelände", "UG", "uplight", sides(4, 20, 25), 5, .1, {floor: true, area: "Uplights"}], ["Fluter Turm", "FL", "flood", sides(2, 17.6, 18.8), 4, .3, {floor: true, area: "Fluter"}], ["Lichterkette Gelände", "LK", "chain", [-22, 22], 12, 5, {shape: "chain", long: 8, deep: 0.9}], ["LED-Schlauch Bühnenkante", "LS", "hose", [0], 14, 1.7, {shape: "hose", long: 29.6, area: "LED-Schlauch", at: -.2}], ["LED-Schlauch Steg", "LG", "hose", [-1.6, 1.6], 17.4, 1.5, {shape: "hose", long: 2.8, area: "LED-Schlauch", at: -.75}], ["LED-Schlauch Bar", "LB", "hose", [-22, 22], 14, 1.0, {shape: "hose", long: 4, area: "LED-Schlauch"}], ["LED-Röhre", "R", "tube", sides(5, 6.4, 13), 3.4, 4, {upright: true, shape: "tube", area: "Röhren"}], ["Sunstrip", "ST", "strip", spread(10, 12), 4, 10.6], ["Strobe", "Z", "strobe", spread(8, 12), 7, 11.2, {shape: "strobe"}], ["Nebelgerät", "N", "haze", [-14, -5, 5, 14], 5, .2, {floor: true}]],
    figures: [["leaftreetall", -20, 4], ["leaftreetall", 20, 4], ["tentpeak", -22, 12], ["tentpeak", 22, 12], ["palm", -24.6, 6], ["palm", 24.6, 6], ["marketstall", -22, 13], ["marketstall", 22, 13], ["riser", -3.4, 5.6], ["riser", 0, 5.6], ["riser", 3.4, 5.6], ["drums", 0, 5.8, {lift: .42}], ["keysdouble", -3.4, 5.8, {lift: .42}], ["dj", 3.4, 5.8, {lift: .42}], ["ampstack", -6.4, 5.4], ["ampstack", 6.4, 5.4], ["guitarrock", -5.4, 9.6], ["guitar", 5.4, 9.6], ["bass", 2.8, 9.2], ["vocalisthands", 0, 11.4], ["singerdress", -2.6, 10.8], ["dancers", -10.4, 9], ["dancers", 10.4, 9], ["choirclap", -9.6, 5.6], ["choirclap", 9.6, 5.6], ["monitor", -5.4, 12.6], ["monitor", 0, 12.9], ["monitor", 5.4, 12.6], ["linearraylong", -16.2, 13.6, {lift: 4}], ["linearraylong", 16.2, 13.6, {lift: 4}]], hung: [["ledwallwide", 0, 4, 3], ["ledwallwide", -10, 4.4, 1.4], ["ledwallwide", 10, 4.4, 1.4]],
    objects: [["stage", "Laufsteg", 0, 17.4, 3, 6.8, 0, 1.6], ["stage", "Kleine Bühne", 0, 22, 6, 3.6, 0, 1.6], ["ledwall", "LED-Wand", 0, 2.4, 12, .3, 4, 4.8], ["ledwall", "Seitenwand links", -19, 9, 6, .3, 3, 4], ["ledwall", "Seitenwand rechts", 19, 9, 6, .3, 3, 4], ["drumKit", "Schlagzeug", 0, 5.8, 2, 1.7, 2.2], ["person", "Gesang", 0, 11.4, .5, .35, 1.8], ["person", "Gitarre links", -5.4, 9.6, .5, .35, 1.8], ["person", "Gitarre rechts", 5.4, 9.6, .5, .35, 1.8], ["person", "Bass", 2.8, 9.2, .5, .35, 1.8], ["keyboard", "Keys", -3.4, 5.8, 1.35, .43, 2.2],
      ["speaker", "PA links", -16.2, 13.6, 1.6, 1.6, 3, 7], ["speaker", "PA rechts", 16.2, 13.6, 1.6, 1.6, 3, 7], ["sub", "Subs links", -9, 15, 9, 1], ["sub", "Subs rechts", 9, 15, 9, 1], ["foh", "FOH", 0, 36, 7, 3], ["box", "Delay links", -14, 34, 1.4, 1.4, 0, 8], ["box", "Delay rechts", 14, 34, 1.4, 1.4, 0, 8]],
    run: [["Einlass", amber, ["Ozean", "In den Raum"], 5], ["Countdown", blue, ["Blau", "Gerade", "Eng"], 4], ["Opener", pink, ["Neon", "Front weiß", "Fächer außen", "Spots an", "Kreisen"], .3], ["Strophe", blue, ["Cyan", "Front weiß", "Fächer innen"], 2], ["Refrain", violet, ["Magenta", "Front weiß", "Gekreuzt", "Spots an", "Schwenken"], .3], ["Laufsteg", amber, ["Bernstein", "Steg weiß", "In den Raum"], 2], ["Ballade", blue, ["Lila", "Steg weiß", "Zur Mitte", "Eng"], 6], ["Lichtermeer", amber, ["Sonnenuntergang", "Funkeln"], 4], ["Finale", pink, ["Regenbogen", "Front weiß", "Spots an", "Acht"], .5], ["Dank", amber, ["Warmweiß", "Front weiß", "In den Raum"], 3]],
    order: [["Vor der Show", [["Einlass", amber, ["Ozean", "In den Raum"], 5], ["Moderation", amber, ["Warmweiß", "Front weiß"], 2], ["Countdown", blue, ["Blau", "Gerade", "Eng"], 3, 10]]], ["Show", [["Intro", blue, ["Nordlicht", "Gerade", "Spots an", "Gobo 3"], 4], ["Opener", pink, ["Neon", "Front weiß", "Fächer außen", "Spots an", "Kreisen"], .3], ["Lied 2 – Strophe", blue, ["Cyan", "Front weiß", "Fächer innen"], 2], ["Lied 2 – Refrain", violet, ["Magenta", "Front weiß", "Gekreuzt", "Spots an", "Schwenken"], .3], ["Akustikteil", amber, ["Bernstein", "Steg weiß"], 5], ["Ballade", blue, ["Lila", "Steg weiß", "Zur Mitte", "Eng"], 6], ["DJ-Übergang", pink, ["Bars Meteor", "Blau", "Nicken"], 1]]], ["Zugabe", [["Lichtermeer", amber, ["Sonnenuntergang", "Funkeln"], 4], ["Finale", pink, ["Regenbogen", "Front weiß", "Spots an", "Acht"], .5], ["Dank", amber, ["Warmweiß", "Front weiß", "In den Raum"], 3], ["Saal hell", amber, ["Warmweiß", "Front weiß", "Steg weiß"], 3]]]]}
};

/** The shelf of demos, from small to very big. */
export const demoList = Object.freeze([
  {id: "andacht", size: "Klein", name: "Andachtsraum", fixtures: 12, text: "PARs, Uplights, LED-Schlauch und Lichterkette"},
  {id: "kleinkunst", size: "Klein", name: "Kleinkunst und Lesung", fixtures: 19, text: "Kleine Bühne mit Klavier und Lichterketten"},
  {id: "gemeinde", size: "Mittel", name: "Demo-Projekt", fixtures: 29, text: "Gemeindesaal mit Band, Kanzel und Altar"},
  {id: "theater", size: "Mittel", name: "Theater und Musical", fixtures: 43, text: "Vorbühne, Seitenlicht und Horizont"},
  {id: "gottesdienst", size: "Mittel", name: "Gottesdienst", fixtures: 54, text: "Lobpreis, Predigt, Uplights und LED-Schlauch"},
  {id: "konzert", size: "Groß", name: "Konzertbühne", fixtures: 86, text: "Moving Heads, LED-Röhren, Strobes und LED-Wand"},
  {id: "openair", size: "Groß", name: "Open-Air-Bühne", fixtures: 144, text: "Dachtraversen, Uplights an Bäumen und Lichterketten"},
  {id: "festival", size: "Ganz groß", name: "Festival-Arena", fixtures: 241, text: "Mehrere Traversen, Laufsteg und viele Universen"}
].map(Object.freeze));

/** Makes a demo project; devices: profiles from demo-geraete.json. */
export function demoProjectOf(id, devices) {
  if (id === "gemeinde") return demoShow(devices);
  if (!Object.hasOwn(specs, id)) throw Error("Dieses Demo-Projekt gibt es nicht.");
  return build(devices, specs[id]);
}
