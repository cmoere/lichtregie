import {newLight,restoreProject,validShowId} from "./show-model.mjs";
import {profileMode,validateRig} from "./patch-model.mjs";

export const showFormat = "pgb-light-project";

export function ensureShowIds(show, createId = () => crypto.randomUUID()) {
  for (const key of ["showId","cueListId"]) if (!validShowId(show[key])) show[key]=createId();
  show.cueListName ||= "Hauptliste";
  show.cueListRevision ||= 1;
  show.cueLists ||= [];
  show.macros ||= [];
  for (const list of [show.cues,show.presets,...show.cueLists.map(item=>item.cues)]) {
    const ids=new Set();
    for (const item of list) {
      if (!validShowId(item.id) || ids.has(item.id)) item.id=createId();
      ids.add(item.id);
      if (!Number.isSafeInteger(item.revision) || item.revision<1) item.revision=1;
    }
  }
  return show;
}

function publicUrl(value) {
  try {
    const url=new URL(value);
    if (!["https:","http:"].includes(url.protocol) || url.username || url.password) return "";
    url.search="";url.hash="";
    return url.href;
  } catch { return ""; }
}

export function offlineShow(input) {
  if (input?.format===showFormat && input.schema!==1) throw Error("Dieses .pgblight-Dateiformat wird noch nicht unterstützt.");
  const project=input?.format===showFormat ? input.project : input;
  const value=restoreProject(project);
  if (!value) throw Error("Die Datei enthält kein gültiges Lichtprojekt.");
  if (project.universes?.length && project.universes.length!==value.universes.length) throw Error("Die Universumszuordnungen sind ungültig oder doppelt.");
  if (value.fixtures.some((item,index)=>project.fixtures?.[index]?.profileRef && !profileMode(item))) {
    throw Error("Eine benötigte Profilversion oder ein DMX-Modus fehlt.");
  }
  validateRig(value.fixtures,value.universes);
  const fixtures=value.fixtures.map(({movementLimits,...fixture})=>fixture);
  const catalogue=Object.fromEntries(Object.entries(value.catalogue).map(([key,profile])=>[key,{...profile,
    manualUrl:publicUrl(profile.manualUrl),websiteUrl:publicUrl(profile.websiteUrl),imageUrl:publicUrl(profile.imageUrl),
    sources:profile.sources.map(source=>({...source,url:publicUrl(source.url)}))}]));
  const {eventLog,...offline}=value;
  return ensureShowIds({...offline,fixtures,catalogue,universes:value.universes.map(({id,name})=>({id,name,kind:"virtual"})),
    lights:fixtures.map(newLight),blackout:true,master:100,active:-1});
}

export function packShow(project) {
  return {format:showFormat,schema:1,project:offlineShow(project)};
}

const comparable = value => JSON.stringify(value);
const definition = fixture => fixture.profileRef ? [fixture.profileRef,profileMode(fixture)] : [fixture.profile,fixture.channels.map(Boolean)];

export function compareInstallation(installed,incoming) {
  const items = new Map(installed.fixtures.map((fixture,index)=>[fixture.id,{fixture,index}]));
  const checked = new Set();
  const errors = [];
  const notices = [];
  const indices = [];
  for (const source of incoming.fixtures) {
    const match=items.get(source.id);
    if (!match) { errors.push(`${source.name} fehlt in der aktiven Installation.`);continue; }
    const {fixture,index}=match;
    checked.add(fixture.id);
    indices.push(index);
    if (comparable(definition(fixture))!==comparable(definition(source))) errors.push(`${source.name} verwendet ein anderes Profil, einen anderen Modus oder andere Funktionen.`);
    if (source.installedAsset && fixture.installedAsset && source.installedAsset!==fixture.installedAsset) {
      errors.push(`${source.name} ist einem anderen physischen Inventargerät zugeordnet.`);
    } else if (source.installedAsset && !fixture.installedAsset) {
      notices.push(`Für ${source.name} fehlt vor Ort eine bestätigte Inventarzuordnung.`);
    }
    if (fixture.x!==source.x || fixture.y!==source.y || fixture.rotation!==source.rotation || fixture.location!==source.location) {
      notices.push(`${source.name} hat eine abweichende Bühnenposition.`);
    }
    if (comparable(fixture.groups)!==comparable(source.groups)) notices.push(`${source.name} hat abweichende Gruppen.`);
    if (fixture.universe!==source.universe || fixture.start!==source.start || comparable(fixture.channels)!==comparable(source.channels)) {
      notices.push(`${source.name} wird über die vor Ort gespeicherte Adresse ausgegeben.`);
    }
  }
  for (const {fixture} of items.values()) if (!checked.has(fixture.id)) errors.push(`${fixture.name} ist im zu übernehmenden Projekt nicht enthalten.`);
  return {errors,notices,indices};
}

export function applyShowProgramming(installed,incoming) {
  const {errors,indices}=compareInstallation(installed,incoming);
  if (errors.length) throw Error(errors.join("\n"));
  const remap=cue=>{
    const lights=[];
    for (const [source,target] of indices.entries()) lights[target]=cue.lights[source];
    return {...cue,lights};
  };
  // The desk of the release comes along; its fixtures point to the installed ones. A release from the time
  // of the former scene pages has none, its scenes are taken into the desk when the project opens.
  const ids=new Map(incoming.fixtures.map((fixture,index)=>[fixture.id,installed.fixtures[indices[index]]?.id]));
  const lightkey=incoming.lightkey ? {...incoming.lightkey,fixtures:Object.fromEntries(Object.entries(incoming.lightkey.fixtures ?? {})
    .map(([uuid,info])=>[uuid,{...info,fixture:ids.get(info.fixture) ?? info.fixture}]))} : incoming.cues.length ? undefined : installed.lightkey;
  return restoreProject({...installed,lightkey,showId:incoming.showId,cueListId:incoming.cueListId,cueListName:incoming.cueListName,
    cueListRevision:incoming.cueListRevision,projectName:incoming.projectName,presets:incoming.presets,cues:incoming.cues.map(remap),
    cueLists:incoming.cueLists.map(list=>({...list,cues:list.cues.map(remap)})),macros:incoming.macros,
    shortcutProfile:incoming.shortcutProfile,musicShow:incoming.musicShow,roomLight:incoming.roomLight,
    lights:installed.fixtures.map(newLight),active:-1,blackout:true});
}
