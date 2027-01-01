// Fixed rules that look for gaps in a project. No AI involved; the built-in AI may explain the result.
import {newCue} from "./desk-convert.mjs";
import {createLightkeyEngine} from "./lightkey-engine.mjs";
import {darkMoveTiming} from "./dark-move.mjs";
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

  if (!cues.length && !Object.keys(project.lightkey?.cues ?? {}).length) add("hint", "Es sind noch keine Cues angelegt.", "cues");
  const deskPresets = Object.values(project.lightkey?.presets ?? {});
  const emptyPresets = (deskPresets.length ? deskPresets.filter(preset => !Object.keys(preset.fixtures ?? {}).length && !preset.effects?.length && preset.dark !== true)
    : presets.filter(preset => !Object.keys(preset.lights ?? {}).length)).map(preset => preset.name);
  if (emptyPresets.length) add("hint", `Presets ohne Geräte: ${list(emptyPresets)}.`, "presets");
  if (project.lightkey) {
    const rows=auditCues(project.lightkey);
    const stored=rows.filter(row=>row.stored.length);
    if (stored.length) add("warning","Cues mit Geräten im Lager · "+list(stored.map(row=>row.name+" ("+list(row.stored)+")")),"cues");
    const unclear=rows.filter(row=>row.missingIntensity.length);
    if (unclear.length) add("warning","Dimmer ohne gespeicherten Wert · "+list(unclear.map(row=>row.name)),"cues");
    const empty=rows.filter(row=>row.status!=="values");
    if (empty.length) add("hint","Cues ohne erkennbare Gerätewerte · "+list(empty.map(row=>row.name)),"cues");
    for (const b of project.lightkey.bindings ?? []) if (b.action?.type==="Unbekannt") add("warning",b.source.toUpperCase()+" · Unbekannte Zuordnung prüfen","live");
  }
  const order = {error: 0, warning: 1, hint: 2};
  return findings.sort((a, b) => order[a.level] - order[b.level]);
}

// Inspect references without activating any cue. An explicit zero is a value.
export function auditCues(program) {
  const storage=new Set(program.storage ?? []);
  const name=id=>program.fixtures?.[id]?.name || id;
  return Object.entries(program.cues ?? {}).map(([id,cue])=>{
    const stored=new Set(), missing=new Set();
    let values=false;
    const inspect=preset=>{
      for (const [key,entry] of Object.entries(preset?.fixtures ?? {})) {
        if (storage.has(key)) stored.add(name(key));
        const segments=entry.segments ?? [];
        if (entry.features?.includes("Intensity") && !segments.some(s=>Number.isFinite(s.intensity))) missing.add(name(key));
        if (segments.some(s=>Object.keys(s).length) || Object.keys(entry.custom ?? {}).length) values=true;
      }
      for (const effect of preset?.effects ?? []) {
        values=true;
        for (const key of effect.fixtures ?? []) if (storage.has(key)) stored.add(name(key));
      }
    };
    for (const part of cue.items ?? []) {
      if (part.kind==="sequence") for (const step of program.sequences?.[part.id]?.steps ?? []) inspect(program.presets?.[step.preset]);
      else inspect(program.presets?.[part.id]);
    }
    return {id,name:cue.name || id,stored:[...stored],missingIntensity:[...missing],
      status:values ? "values" : cue.items?.length ? "check" : "empty"};
  });
}

// Sample one pass with the real mixer and a private clock. Never opens an output.
export function rehearseList(program,listId) {
  const list=program.pages.flatMap(p=>p.items).find(i=>i.kind==="cuelist" && i.id===listId);
  if (!list) return [];
  let at=0, previous={}, tail=0;
  const engine=createLightkeyEngine(program,{now:()=>at});
  const rows=[], stored=new Set(program.storage ?? []);
  for (const [index,id] of list.cues.entries()) {
    if (list.skip?.includes(id)) continue;
    const cue=program.cues[id];
    if (!cue || !engine.cuelistTo(listId,index)) {
      rows.push({id,name:cue?.name ?? id,error:true});
      continue;
    }
    const {fade,hold,release}=engine.cuelistTiming(listId);
    const span=hold ? fade+hold : Math.max(fade,tail,1);
    const start=at;
    let lit=0, peak=0, movement=0, minimum=Infinity, known=false;
    for (const fraction of [0,.25,.5,.75,1]) {
      at=start+span*fraction;
      const {values}=engine.preview();
      lit=0;
      for (const [key,value] of Object.entries(values)) {
        if (stored.has(key)) continue;
        const level=value.intensity;
        if (Number.isFinite(level)) known=true;
        if (level>0 && value.shutter!==0) lit++;
        const last=previous[key];
        peak=Math.max(peak,Math.abs((level ?? 0)-(last?.intensity ?? 0)));
        for (const axis of ["pan","tilt"]) if (Number.isFinite(last?.[axis]) && Number.isFinite(value[axis]))
          movement=Math.max(movement,Math.abs(value[axis]-last[axis])*180/Math.PI);
      }
      if (fraction>0 && fraction<1) minimum=Math.min(minimum,lit);
      previous=values;
    }
    rows.push({id,name:cue.name,lit,known,dark:known && lit===0,dip:minimum===0 && lit>0 && rows.at(-1)?.lit>0,
      jump:Math.round(peak*100),movement:Math.round(movement),start,span,manual:!hold});
    tail=release;
  }
  return rows;
}

export function dimmerTargets(program,id) {
  const cue=program.cues[id], first=cue?.items?.[0];
  if (cue?.items?.length!==1 || first.kind!=="preset" || cue.requiresUnlock ||
      !program.pages.some(page=>page.items.some(item=>item.kind==="fader" && item.cue===id))) return [];
  const preset=program.presets[first.id], entries=Object.entries(preset?.fixtures ?? {});
  if (preset?.effects?.length || entries.some(([key,entry])=>!program.fixtures[key] ||
      entry.features?.length!==1 || entry.features[0]!=="Intensity" ||
      entry.segments?.some(s=>Object.keys(s).length) || Object.keys(entry.custom ?? {}).length)) return [];
  return entries.map(([key])=>key);
}

// Explicit alternative on a separate page, never a guess about the source's intent.
export function createDimmerCopy(program,id,page) {
  const targets=dimmerTargets(program,id);
  if (!targets.length) return null;
  const preset=crypto.randomUUID(), cue=crypto.randomUUID();
  const name=("Dimmer · "+program.cues[id].name).slice(0,60);
  const fixtures=Object.fromEntries(targets.map(key=>[key,{features:["Intensity"],segments:[{intensity:1}]}]));
  program.presets[preset]={name,fixtures,effects:[]};
  program.palette.push({kind:"preset",id:preset});
  program.cues[cue]=newCue(name,preset,{fade:0,priority:program.cues[id].priority ?? 0});
  const item={kind:"fader",id:crypto.randomUUID(),cue,vertical:true,behavior:"toggle",rect:{x:20,y:20,width:118,height:220}};
  page.items.push(item);
  return item;
}

/** Model the press of the second button on a private clock and retain the transmitted values. */
export function rehearseTransition(program, from, to, {source, destination} = {}) {
  const cueA = program?.cues?.[from], cueB = program?.cues?.[to];
  if (!cueA || !cueB || from === to) return null;
  const buttons = program.pages?.flatMap(page => page.items).filter(item => item.kind === "button") ?? [];
  const first = source ?? buttons.find(item => item.cue === from)?.id;
  const next = destination ?? buttons.find(item => item.cue === to)?.id;
  let at = 0;
  const engine = createLightkeyEngine(program, {now: () => at});
  engine.setCue(from, true, {source: first, fade: 0});
  const before = engine.preview().values;
  const started = engine.setCue(to, true, {source: next || null, release: next ? null : from});
  const failure = engine.darkMoveProblem;
  const configured = Object.keys(cueB.darkMove ?? {});
  const possible = Object.entries(program.fixtures ?? {}).filter(([id, fixture]) => (fixture.map?.pan || fixture.map?.tilt) &&
    !program.storage?.includes(id));
  const rows = new Map(possible.map(([id, fixture]) => [id, {id, name: fixture.name || id, before: before[id] ?? {},
    configured: configured.includes(id), shutterOnly: !fixture.map.intensity && !fixture.map.dimmers?.length,
    phases: [], samples: [], litMove: false, last: before[id] ?? {}, timing: cueB.darkMove?.[id]}]));
  const guardSpan = Math.max(0, ...configured.map(id => Object.values(darkMoveTiming(cueB.darkMove[id])).reduce((sum, n) => sum + n, 0)));
  const endTick = Math.ceil(20 * Math.min(95, Math.max(1, cueB.fadeIn || 0, cueA.fadeOut || 0, guardSpan + .4)));
  for (let tick = 0; tick <= endTick; tick++) {
    at = tick / 20;
    const frame = engine.preview();
    for (const row of rows.values()) {
      const current = frame.values[row.id] ?? {};
      const guard = frame.darkMoves[row.id];
      const phase = guard?.phase ?? "normal";
      const changed = ["pan", "tilt"].some(axis => Math.abs((current[axis] ?? row.last[axis] ?? 0) - (row.last[axis] ?? current[axis] ?? 0)) > .0001);
      const lit = value => value.shutter !== 0 && (value.intensity ?? 0) > .001;
      if (changed && lit(current) && (!guard || lit(row.last))) row.litMove = true;
      const phaseChanged = phase !== row.phases.at(-1)?.phase;
      if (phaseChanged) row.phases.push({at, phase});
      if (phaseChanged || tick % 5 === 0 || tick === endTick) {
        row.samples.push({at, phase, pan: current.pan, tilt: current.tilt, level: lit(current) ? current.intensity : 0});
      }
      row.last = current;
    }
  }
  return {started, failure, from: cueA.name, to: cueB.name, ends: endTick / 20, rows: [...rows.values()].filter(row =>
    row.configured || row.litMove || ["pan","tilt"].some(axis => row.before[axis] !== row.last[axis]))};
}
