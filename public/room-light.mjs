export const roomLightModes = Object.freeze({normal:"Normal",bright:"Heller Raum",dark:"Dunkler Raum"});

export function normalizeRoomLight(input) {
  const active = Object.hasOwn(roomLightModes, input?.active) ? input.active : "normal";
  const groups = Object.fromEntries(Object.entries(input?.groups ?? {}).slice(0, 256).flatMap(([name, levels]) =>
    name.trim() && name.length <= 60 && ["bright", "dark"].every(mode =>
      Number.isInteger(levels?.[mode]) && levels[mode] >= 0 && levels[mode] <= 100)
      ? [[name, {bright: levels.bright, dark: levels.dark}]] : []));
  return {active, groups};
}

export function roomLightFactor(groups, settings) {
  const mode = settings?.active;
  if (!mode || mode === "normal") return 1;
  return (groups ?? []).reduce((value, group) =>
    Object.hasOwn(settings.groups, group) ? Math.min(value, settings.groups[group][mode] / 100) : value, 1);
}
