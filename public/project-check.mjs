// Fixed rules that look for gaps in a project. No AI involved; the built-in AI may explain the result.
import {localize} from "./i18n.mjs";
import {isMovingHead} from "./moving-head-geometry.mjs";
import {movementAxes} from "./moving-head-aim.mjs";
import {channelLimit, occupied, profileMode} from "./patch-model.mjs";
import {assertSafeProfiles} from "./universe-output.mjs";
import {supports} from "./show-model.mjs";

const list = names => names.length > 4 ? `${names.slice(0, 4).join(", ")} ${localize(`und ${names.length - 4} weitere`)}` : names.join(", ");

/** Findings, most important first: [{level: "error"|"warning"|"hint", text, action}]. action: view that fixes it. */
export function checkProject(project) {
  const findings = [];
  const add = (level, text, action) => findings.push({level, text, action});
  const {fixtures = [], universes = [], cues = [], presets = []} = project;
  if (!fixtures.length) { add("warning", "Das Projekt enthält noch keine Geräte.", "patch"); return findings; }
  const byName = matches => fixtures.filter(matches).map(fixture => fixture.name);

  const lost = byName(fixture => fixture.profileRef && !profileMode(fixture));
  if (lost.length) add("error", `Geräteprofil oder DMX-Modus fehlt: ${list(lost)}.`, "patch");
  const unpatched = byName(fixture => !occupied(fixture).length);
  if (unpatched.length) add("error", `Ohne DMX-Adresse: ${list(unpatched)}.`, "patch");
  const over = byName(fixture => occupied(fixture).some(address => address > channelLimit));
  if (over.length) add("error", `Reicht über Kanal 512 hinaus: ${list(over)}.`, "patch");

  const channels = new Map();
  const clashes = new Set();
  for (const fixture of fixtures) for (const address of occupied(fixture)) {
    const key = `${fixture.universe}:${address}`;
    const other = channels.get(key);
    if (other && other !== fixture && !(other.shared && fixture.shared)) clashes.add([other.name, fixture.name].join(" / "));
    channels.set(key, fixture);
  }
  if (clashes.size) add("error", `Doppelt belegte Kanäle: ${list([...clashes])}.`, "patch");

  for (const universe of universes) {
    const count = fixtures.filter(fixture => fixture.universe === universe.id && occupied(fixture).length).length;
    if (count && universe.kind === "virtual") add("warning", `Ohne DMX-Ausgang: ${universe.name} mit ${count} Geräten.`, "outputs");
  }
  const missing = byName(fixture => !universes.some(universe => universe.id === fixture.universe));
  if (missing.length) add("error", `Das Universum fehlt für: ${list(missing)}.`, "outputs");

  const unsafe = byName(fixture => {
    if (!profileMode(fixture)) return false;
    try { assertSafeProfiles([fixture]); return false; } catch { return true; }
  });
  if (unsafe.length) add("error", `Für die DMX-Ausgabe gesperrt, weil sichere Werte im Profil fehlen oder das Gerät nur dokumentiert werden darf: ${list(unsafe)}.`, "patch");

  const moving = fixtures.filter(fixture => isMovingHead(fixture.definition?.type) || (supports(fixture, "position") && profileMode(fixture)));
  const unranged = moving.filter(fixture => { const {pan, tilt} = movementAxes(fixture); return pan && tilt && (!pan.range || !tilt.range); }).map(fixture => fixture.name);
  if (unranged.length) add("warning", `Pan- oder Tilt-Bereich fehlt: ${list(unranged)}. Ohne ihn lassen sich keine Zielpunkte berechnen.`, "stage");
  const unmounted = moving.filter(fixture => !fixture.mount?.type).map(fixture => fixture.name);
  if (unmounted.length) add("hint", `Montageart nicht angegeben: ${list(unmounted)}.`, "stage");

  const ungrouped = byName(fixture => !fixture.groups?.length);
  if (ungrouped.length && fixtures.length > 3) add("hint", `Ohne Gruppe: ${list(ungrouped)}. Gruppen erleichtern Szenen und Vorschläge.`, "patch");
  const twins = Object.entries(Object.groupBy(fixtures, fixture => fixture.name)).filter(([, items]) => items.length > 1).map(([name]) => name);
  if (twins.length) add("hint", `Mehrere Geräte heißen gleich: ${list(twins)}.`, "patch");

  if (!cues.length && !Object.keys(project.lightkey?.cues ?? {}).length) add("hint", "Es sind noch keine Szenen angelegt.", "cues");
  const deskPresets = Object.values(project.lightkey?.presets ?? {});
  const emptyPresets = (deskPresets.length ? deskPresets.filter(preset => !Object.keys(preset.fixtures ?? {}).length && !preset.effects?.length && preset.dark !== true)
    : presets.filter(preset => !Object.keys(preset.lights ?? {}).length)).map(preset => preset.name);
  if (emptyPresets.length) add("hint", `Bausteine ohne Geräte: ${list(emptyPresets)}.`, "presets");
  const order = {error: 0, warning: 1, hint: 2};
  return findings.sort((a, b) => order[a.level] - order[b.level]);
}
