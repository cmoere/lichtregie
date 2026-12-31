import {effectFeature} from "./lightkey-effects.mjs";

export const darkMoveFields = [
  ["before", "Vorhalt dunkel (s)", .2, .05, 10],
  ["travel", "Fahrzeit mit Reserve (s)", 1.5, .15, 60],
  ["fade", "Einblenden am Ziel (s)", .4, 0, 10]
];

export function darkMoveTiming(config) {
  return Object.fromEntries(darkMoveFields.map(([key, , fallback, min, max]) => {
    const value = config?.[key];
    return [key, Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback];
  }));
}

export function canDarken(fixture) {
  const map = fixture?.map;
  return Boolean(map?.intensity || map?.dimmers?.length ||
    (map?.shutter?.channel && Number.isInteger(map.shutter.modes?.[0]?.[0]) &&
      map.shutter.modes[0][0] >= 0 && map.shutter.modes[0][0] <= 255));
}

/** Read the explicit, fixed position authored in the cue, independent of the current mix. */
export function darkMoveTarget(program, cue, id) {
  const fixture = Object.hasOwn(program.fixtures ?? {}, id) ? program.fixtures[id] : null;
  if (!fixture || program.storage?.includes(id) || !(fixture.map?.pan || fixture.map?.tilt)) return {problem: "device"};
  if (!canDarken(fixture)) return {problem: "black"};
  const axes = ["pan", "tilt"].filter(axis => fixture.map[axis]?.channel);
  const position = {};
  const affectsPosition = preset => {
    const entry = preset?.fixtures?.[id];
    return entry?.features?.includes("PanTilt") || preset?.effects?.some(effect =>
      (effect.engine === "pgb" ? effectFeature(effect) : effect.feature) === "PanTilt" &&
      (!effect.fixtures?.length || effect.fixtures.includes(id)));
  };
  for (const item of cue.items ?? []) {
    if (item.kind === "sequence") {
      if (program.sequences?.[item.id]?.steps?.some(step => affectsPosition(program.presets?.[step.preset]))) return {problem: "dynamic"};
      continue;
    }
    const preset = program.presets?.[item.id];
    const entry = preset?.fixtures?.[id];
    if (preset?.effects?.some(effect => (effect.engine === "pgb" ? effectFeature(effect) : effect.feature) === "PanTilt" &&
        (!effect.fixtures?.length || effect.fixtures.includes(id)))) return {problem: "dynamic"};
    if (!entry?.features?.includes("PanTilt")) continue;
    for (const axis of axes) if (Number.isFinite(entry.segments?.[0]?.[axis])) position[axis] = entry.segments[0][axis];
  }
  return Object.keys(position).length === axes.length && axes.length ? {position} : {problem: "position"};
}

export function darkMoveReason(reason) {
  return ({
    device: "Moving Head fehlt, ist im Lager oder hat keine zugeordnete Position.",
    black: "Dem Profil fehlt ein Dimmer oder ein geschlossenes Shutter-Feld.",
    dynamic: "Der Zielcue enthält eine Bewegung oder eine Positionssequenz.",
    position: "Speichere eine feste Zielposition für alle zugeordneten Achsen im Zielcue.",
    conflict: "Andere Cues, Effekte oder manuelle Werte halten die Zielposition auf.",
    cancelled: "Die Dunkelfahrt wurde abgebrochen. Der Kopf bleibt dunkel bis zu einer neuen Dunkelfahrt."
  })[reason] ?? "";
}
