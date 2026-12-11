export const deviceProfiles = {
  dimmer: {name: "Dimmer · 1 Kanal", offsets: [0, null, null, null]},
  rgb: {name: "RGB · 3 Kanäle", offsets: [null, 0, 1, 2]},
  dimmerRgb: {name: "Dimmer + RGB · 4 Kanäle", offsets: [0, 1, 2, 3]},
  rgbDimmer: {name: "RGB + Dimmer · 4 Kanäle", offsets: [3, 0, 1, 2]}
};

export function profileChannels(profile, start) {
  if (!Object.hasOwn(deviceProfiles, profile)) throw Error("Wähle ein Geräteprofil.");
  const {offsets} = deviceProfiles[profile];
  if (!Number.isInteger(start) || start < 1 || start + Math.max(...offsets) > 512) {
    throw Error("Das Profil muss vollständig in das DMX-Universum passen.");
  }
  return offsets.map(offset => offset === null ? null : start + offset);
}

export function validatePatch(addresses, allowEmpty = false) {
  const occupied = new Set();
  for (const [dimmer, red, green, blue] of addresses) {
    const colors = [red, green, blue].filter(value => value !== null);
    if (colors.length !== 0 && colors.length !== 3) throw Error("Trage für RGB-Geräte alle drei Farbkanäle ein.");
    for (const address of [dimmer, ...colors]) {
      if (address === null) continue;
      if (!Number.isInteger(address) || address < 1 || address > 512) throw Error("DMX-Kanäle müssen zwischen 1 und 512 liegen.");
      if (occupied.has(address)) throw Error("DMX-Kanal " + address + " ist doppelt belegt.");
      occupied.add(address);
    }
  }
  if (!allowEmpty && occupied.size === 0) throw Error("Trage mindestens einen DMX-Kanal ein.");
  return addresses;
}

export function moveCue(state, cue, offset) {
  const from = state.cues.indexOf(cue);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= state.cues.length) return false;
  const active = state.cues[state.active];
  state.cues.splice(from, 1);
  state.cues.splice(to, 0, cue);
  state.active = state.cues.indexOf(active);
  return true;
}
