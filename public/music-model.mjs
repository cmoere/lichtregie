import {timecodeRates} from "./timecode.mjs";

export const musicModes={
  auto:"AutoShow",assisted:"Halbautomatisch",sound:"Sound to Light",beat:"Beat Sync",
  bpm:"Festes BPM",tap:"Tap Tempo",midi:"MIDI Clock",osc:"DJ-Synchronisation · Tempo",timeline:"Musik-Zeitachse",shuffle:"Effektfolgen",manual:"Manuell"
};
export const musicTransports={audio:"Lokale Audiospur",mtc:"MIDI Timecode",ltc:"SMPTE LTC über Audio",osc:"OSC-Zeitposition"};
export const generators={
  color:"Color FX",move:"Move FX",beam:"Beam FX",dimmer:"Dimmer FX",pixel:"Pixel FX",
  chase:"Chase FX",beat:"Beat FX",ambient:"Ambient FX",accent:"Weicher Lichtakzent",auto:"AutoShow FX"
};
export const movementPatterns={
  circle:"Kreis",eight:"Acht",wave:"Welle",pendulum:"Pendel",mirrored:"Gespiegelt",
  symmetric:"Symmetrisch",offset:"Versetzt",group:"Gemeinsam",wander:"Langsame Zufallsbewegung",
  ellipse:"Ellipse",diagonal:"Diagonalpendel"
};
export const pixelPatterns={wave:"Farbwelle",rainbow:"Regenbogen",chase:"Lauflicht",map:"2D nach Geräteprofil",
  bounce:"Pendellauflicht",center:"Von innen nach außen"};
export const palettes=Object.freeze({
  neon:["Neon",["#fd2eb3","#4dfd83","#8a52ff","#27dcff"]],rainbow:["Regenbogen",["#f73b38","#ffb035","#72f062","#37ccff","#8d57fe","#fb6aba"]],
  pastel:["Pastell",["#f5b5c8","#c9b9ff","#a5ded0","#f8daa1"]],warm:["Warmweiß",["#ffe0ae","#fff4df"]],
  cold:["Kaltweiß",["#c9e8ff","#ecf7ff"]],redblue:["Rot und Blau",["#f0284d","#2149f4"]],
  violet:["Blau und Violett",["#2849ff","#934cff","#536fff"]],pink:["Pink und Cyan",["#ff4da6","#36e4f6"]],
  gold:["Gold und Weiß",["#ecb64d","#fff0d6","#fff9ed"]],fire:["Feuer",["#da352b","#ff782d","#ffc260"]],
  ice:["Eis",["#498eec","#70e2ff","#effaff"]],sunset:["Sonnenuntergang",["#f99e47","#ee638b","#8555d4"]],
  ocean:["Ozean",["#214c9b","#098fb3","#4cd7ba"]],sharp:["Laser-Style",["#48ef77","#41decc","#395af4"]],
  disco:["Disco Classic",["#f24375","#444df6","#fbbc34","#37d7aa"]],cyber:["Cyberpunk",["#ff6c48","#d94bdf","#3edeff"]],
  christmas:["Weihnachtsfarben",["#bc293f","#18845f","#f0bf74"]],
  aurora:["Polarlicht",["#186c88","#34cfaa","#8d75e2","#314884"]],
  copper:["Kupfer und Bernstein",["#9b482e","#d68045","#ffc77a","#fff0cb"]],
  lavender:["Lavendel und Perlmutt",["#7b6cba","#c3a9ed","#e7dbea","#fff6e8"]],
  teal:["Petrol und Koralle",["#1b6d77","#40afa5","#f07c74","#ffd0aa"]]
});
const eventProfiles=[
  ["party","Party","neon",78,75],["disco","Disco","disco",76,69],["dj","DJ","cyber",78,72],["club","Club","violet",72,72],
  ["techno","Techno","violet",73,66],["house","House","pink",75,65],["edm","EDM","rainbow",80,76],["hardstyle","Hardstyle","redblue",80,78],
  ["hiphop","Hip-Hop","gold",66,56],["rap","Rap","redblue",64,56],["pop","Pop","pink",70,60],["rock","Rock","fire",80,69],
  ["metal","Metal","redblue",74,68],["schlager","Schlager","rainbow",72,60],["eighties","80er","cyber",70,62],
  ["nineties","90er","disco",74,65],["noughties","2000er","violet",74,61],["festival","Festival","rainbow",82,74],
  ["konzert","Konzert","ice",72,51],["birthday","Geburtstag","pastel",66,53],["wedding","Hochzeit","gold",58,35],
  ["newyear","Silvester","gold",76,65],["christmas","Weihnachten","christmas",56,30],["karneval","Karneval","rainbow",72,63],
  ["lounge","Lounge","sunset",46,24],["chill","Chillout","ocean",40,21],["ambient","Ambient","ice",40,15],
  ["background","Hintergrundmusik","warm",42,16],["service","Gottesdienst","warm",54,13],["worship","Lobpreis","ocean",60,32],
  ["youth","Jugendgottesdienst","pink",64,51],["custom","Benutzerdefiniert","warm",55,35]
];
const label=(value,length)=>typeof value==="string"?value.trim().slice(0,length):"";
export const limit=(value,min,max,otherwise)=>Number.isFinite(value)? Math.min(max,Math.max(min,value)):otherwise;
const integer=(value,min,max,otherwise)=>Math.round(limit(value,min,max,otherwise));
const keyed=(value,options,fallback)=>typeof value==="string" && Object.hasOwn(options,value)?value:fallback;
const id=value=>typeof value==="string" && /^[a-z\d][a-z\d_-]{0,79}$/i.test(value);
const hex=value=>typeof value==="string" && /^#[a-f\d]{6}$/i.test(value);
const validPosition=value=>Number.isFinite(value) && value>=0 && value<=21600;
const positions=(values,max)=>Array.isArray(values)?[...new Set(values.slice(0,max).filter(validPosition))].sort((a,b)=>a-b):[];
const targets=entries=>Array.isArray(entries)?[...new Set(entries.filter(item=>item==="@all" || typeof item==="string" &&
  /^(?:g|f):[^\u0000-\u001f]{1,80}$/.test(item)))].slice(0,128):[];
const divisions=[1,2,4,8,16,32];
export const musicSections={intro:"Intro",verse:"Strophe",chorus:"Refrain",bridge:"Bridge",buildup:"Build-up",drop:"Drop",break:"Break",outro:"Outro"};
const markerKinds={cue:"Szene",preset:"Preset",list:"Cue-Liste",palette:"Farbpalette",generator:"Effektgenerator",section:"Musikabschnitt"};

export const eventNames=Object.fromEntries(eventProfiles.map(([key,name])=>[key,name]));
export const markersByKind=markerKinds;
export function defaultLayers() {
  return Object.keys(generators).map((kind,index)=>({id:kind,kind,enabled:["color","dimmer","auto"].includes(kind),
    priority:index*5,amount:45,division:kind==="move" ? 16 : kind==="accent" ? 4 : 8,targets:[]}));
}
function layers(value,energy) {
  const clean=[];
  for (const layer of Array.isArray(value)?value.slice(0,24):[]) {
    if (!id(layer?.id) || clean.some(item=>item.id===layer.id) || !keyed(layer.kind,generators,null)) continue;
    clean.push({id:layer.id,kind:layer.kind,enabled:layer.enabled===true,priority:integer(layer.priority,0,100,50),
      amount:integer(layer.amount,0,100,45),division:divisions.includes(layer.division)?layer.division:8,targets:targets(layer.targets)});
  }
  return clean.length ? clean : defaultLayers().map(layer=>({...layer,
    enabled:energy<25 ? ["ambient","color","dimmer"].includes(layer.kind) :
      layer.enabled || (energy>=60 && ["move","pixel","chase","beat"].includes(layer.kind))}));
}
function profile(value,key) {
  const [,name,defaultPalette,brightness,energy]=eventProfiles.find(([item])=>item===key) || eventProfiles.at(-1);
  const input=value || {};
  const minimum=limit(input.minimum,1,120,4);
  const timing=input.transport==="ltc" || (input.transport==="mtc" && ["timecodeRate","timecodeOffset","ltcChannel"].some(key=>key in input)) ? {
    timecodeRate:keyed(input.timecodeRate,timecodeRates,"25"),
    timecodeOffset:limit(input.timecodeOffset,0,86399,0),ltcChannel:input.ltcChannel===1?1:0
  } : {};
  return {name:label(input.name,60) || name,palette:id(input.palette)?input.palette:defaultPalette,...timing,
    mode:keyed(input.mode,musicModes,"auto"),transport:keyed(input.transport,musicTransports,"audio"),bpm:limit(input.bpm,30,240,120),
    energy:integer(input.energy,0,100,energy),brightness:integer(input.brightness,0,100,brightness),
    speed:limit(input.speed,0.25,2,1),movement:integer(input.movement,0,100,35),
    movementPattern:keyed(input.movementPattern,movementPatterns,"circle"),pixelPattern:keyed(input.pixelPattern,pixelPatterns,"wave"),
    minimum,maximum:limit(input.maximum,minimum,240,Math.max(minimum,32)),fade:limit(input.fade,0.5,20,2),
    beats:integer(input.beats,1,128,16),bars:integer(input.bars,0,32,0),meter:integer(input.meter,2,12,4),
    chance:integer(input.chance,0,100,85),repeat:integer(input.repeat,0,7,2),
    fallback:Math.min(integer(input.fallback,0,100,15),integer(input.brightness,0,100,brightness)),
    paletteSpeed:limit(input.paletteSpeed,0.25,2,1),
    weights:Array.from({length:5},(_,i)=>integer(input.weights?.[i],0,10,i===0 && energy<25?7:4)),
    targets:targets(input.targets),layers:layers(input.layers,energy)};
}
export function normalizeMusic(value) {
  const source=value?.version===1 ? value : {};
  const customPalettes={};
  for (const [key,item] of Object.entries(source.palettes || {}).slice(0,32)) {
    if (!id(key) || Object.hasOwn(palettes,key) || !Array.isArray(item?.colors)) continue;
    const colors=item.colors.filter(hex).slice(0,12).map(color=>color.toLowerCase());
    const name=label(item.name,60);
    if (name && colors.length>=2) Object.defineProperty(customPalettes,key,{value:{name,colors},enumerable:true});
  }
  const names={...palettes,...customPalettes};
  const profiles={};
  for (const [key,item] of Object.entries(source.profiles || {}).slice(0,64)) {
    if (!id(key) || !item || typeof item!=="object") continue;
    const saved=profile(item,key);
    if (!Object.hasOwn(names,saved.palette)) saved.palette="warm";
    Object.defineProperty(profiles,key,{value:saved,enumerable:true});
  }
  const markerIds=new Set();
  const markers=(Array.isArray(source.markers)?source.markers.slice(0,400):[]).flatMap(item=>{
    if (!id(item?.id) || markerIds.has(item.id) || !Object.hasOwn(markerKinds,item.kind) || !id(item.ref) ||
      (item.kind==="section" && !Object.hasOwn(musicSections,item.ref)) || !Number.isFinite(item.at)) return [];
    markerIds.add(item.id);
    return [{id:item.id,kind:item.kind,ref:item.ref,at:limit(item.at,0,21600,0),fade:limit(item.fade,0.5,20,2),
      ...(item.kind==="section" && item.source==="model" ? {source:"model"} : {})}];
  }).sort((a,b)=>a.at-b.at);
  const active=keyed(source.active,{...eventNames,...profiles},"party");
  const favorites=(Array.isArray(source.favorites)?[...new Set(source.favorites)]:[]).filter(key=>Object.hasOwn(names,key)).slice(0,32);
  const analysis=source.analysis?.provider==="allin1" ? {provider:"allin1",
    bpm:limit(source.analysis.bpm,30,300,null),beats:positions(source.analysis.beats,16000),
    downbeats:positions(source.analysis.downbeats,8000)} : null;
  return {version:1,active,profiles,palettes:customPalettes,favorites,markers,...(analysis?{analysis}:{})};
}

export function importMusicAnalysis(value,createId=()=>crypto.randomUUID()) {
  if (!Array.isArray(value?.segments) || value.segments.length>400) throw Error("Die Analyse enthält keine gültige Abschnittsliste.");
  const markers=value.segments.flatMap(item=>{
    if (!item || !validPosition(item.start) || !validPosition(item.end) || item.end<=item.start ||
        typeof item.label!=="string" || !Object.hasOwn(musicSections,item.label)) return [];
    return [{id:createId(),kind:"section",ref:item.label,at:item.start,fade:0.5,source:"model"}];
  });
  const analysis={provider:"allin1",bpm:limit(value.bpm,30,300,null),beats:positions(value.beats,16000),downbeats:positions(value.downbeats,8000)};
  if (!markers.length && !analysis.beats.length) throw Error("Die lokale Analyse enthält keine nutzbaren Abschnitte oder Beats.");
  return {analysis,markers};
}
export function selectedMusicProfile(music,key=music.active) {
  return Object.hasOwn(music.profiles,key)?music.profiles[key]:profile(null,key);
}
export function musicPalette(music,key) {
  const item=Object.hasOwn(music.palettes,key)?music.palettes[key]:null;
  const builtIn=Object.hasOwn(palettes,key)?palettes[key]:palettes.warm;
  return item || {name:builtIn[0],colors:builtIn[1]};
}
