import {occupied,profileMode} from "./patch-model.mjs";
import {functionNames,fixtureTypes} from "./profile-model.mjs";
import {brandLogo} from "./brand-assets.mjs";

const functionTitle = key => functionNames[key] || key;
const statusNames = {active:"Aktiv",storage:"Eingelagert",reserve:"Reserve",maintenance:"Wartung",repair:"In Reparatur",defective:"Defekt",loan:"Ausgeliehen",blocked:"Gesperrt",archived:"Archiviert"};
const assetLabel = item => [item?.label,item?.data?.name].filter(Boolean).join(" · ");
const address = (universe,channel) => `U${String(universe).padStart(2,"0")}:${String(channel).padStart(3,"0")}`;
export function deviceAddress(fixture) {
  const slots = occupied(fixture);
  return slots.length ? address(fixture.universe,slots[0]) : "Ungepatcht";
}
function shared(items, key) {
  const values = new Set(items.map(key));
  return values.size > 1 ? "Mehrere Werte" : values.values().next().value;
}
function link(text,url) {
  if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return null;
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.rel = "noopener noreferrer";
  anchor.target = "_blank";
  anchor.textContent = text;
  if (window.lichtregie?.openSource) anchor.addEventListener("click",event=>{
    event.preventDefault();
    window.lichtregie.openSource(url);
  });
  return anchor;
}

export function inspectedDevices(fixtures, snapshot, installation, edit) {
  if (!fixtures.length) return null;
  const single = fixtures.length===1 ? fixtures[0] : null;
  const type = single?.definition?.type ?? single?.profile;
  const connections = snapshot?.connections || [];
  const assets = snapshot?.assets || [];
  const ports = new Map((snapshot?.ports || []).map(port=>[port.id,port]));
  const asset = single && assets.find(candidate=>snapshot.links.some(link=>link.installation===installation && link.logical===single.id && link.asset===candidate.id));
  const cables = asset && connections.filter(item=>item.installation===installation && [item.end_a,item.end_b].some(id=>ports.get(id)?.asset===asset.id))
    .map(item=>assetLabel(assets.find(candidate=>candidate.id===item.cable))).filter(Boolean);
  const recent = asset && (snapshot.operations?.maintenance || []).find(item=>item.asset===asset.id);
  const audit = asset && snapshot.audit.find(item=>item.body?.result?.id===asset.id || item.body?.details?.id===asset.id);
  const groups = shared(fixtures,fixture=>fixture.groups.join(", "));
  const manual = link("Bedienungsanleitung öffnen",single?.definition?.manualUrl);
  const manufacturer = link("Herstellerseite öffnen",single?.definition?.websiteUrl);
  const logo = brandLogo(single?.definition?.manufacturer);
  const logoSource = link("Logoquelle öffnen",logo?.source);
  return {
    title:single?.name || `${fixtures.length} Geräte ausgewählt`,
    type,image:single?.definition?.imageUrl || logo?.url,edit,deviceId:single?.id,
    safetyTopics:[...new Set(fixtures.flatMap(deviceSafetyTopicIds))],
    sections:[
      ["Gerät",[
        ["Hersteller",shared(fixtures,fixture=>fixture.definition?.manufacturer)],
        ["Modell",shared(fixtures,fixture=>fixture.definition?.model)],
        ["Gerätetyp",fixtureTypes.find(item=>item.id===type)?.name],
        ["Kennung",shared(fixtures,fixture=>fixture.shortName)],
        ["Interne ID",single?.id || "Mehrere Werte",true]
      ],true],
      ["DMX",[
        ["Universum",shared(fixtures,fixture=>String(fixture.universe)),true],
        ["Adresse",shared(fixtures,deviceAddress),true],
        ["Modus",shared(fixtures,fixture=>profileMode(fixture)?.name)],
        ["Kanalanzahl",shared(fixtures,fixture=>String(occupied(fixture).length)),true],
        ["Gruppen",groups],
        ["Position",shared(fixtures,fixture=>fixture.location)],
        ["Funktionen",shared(fixtures,fixture=>profileMode(fixture)?.channels.map(channel=>functionTitle(channel.function)).filter(Boolean).join(", "))]
      ],true],
      ["Inventar und Wartung",asset ? [
        ["Inventarnummer",asset.inventory || asset.label,true],["Zustand",statusNames[asset.status] || asset.status],
        ["Verkabelung",cables.join(", ")],["Letzte Prüfung",recent?.performed],["Letzte Änderung",audit?.at && new Date(audit.at).toLocaleString(uiLocale)]
      ] : [],true],
      ["Sicherheit",single ? [["Sicherheitsinformationen zum Gerät",deviceSafetyTopics(single,uiLanguage).join(" · ")]] : [],true],
      ["Quellen",[...(manual?[["Unterlagen",manual]]:[]),...(manufacturer?[["Hersteller",manufacturer]]:[]),
        ...(logoSource ? [["Logo",logoSource]] : [])],true]
    ]
  };
}

export function workspaceCounts(state,snapshot,profiles,destinations,notices) {
  const addresses = new Set(state.fixtures.flatMap(fixture=>occupied(fixture).map(channel=>address(fixture.universe,channel))));
  const assets = snapshot?.assets;
  return [
    ["Geräte im Projekt",state.fixtures.length],["Gepatchte Geräte",state.fixtures.filter(fixture=>occupied(fixture).length).length],
    ["Universen konfiguriert",state.universes.length],["DMX-Ausgänge aktiv",destinations.length],
    ["Belegte DMX-Adressen",addresses.size],["Freie DMX-Adressen",state.universes.length*512-addresses.size],
    ["Geräteprofile",profiles.length],["Szenen",state.cues.length],
    ...(assets?[
      ["Kabel im Inventar",assets.filter(item=>item.kind==="cable" && item.status!=="archived").length],
      ["Defekte Geräte",assets.filter(item=>item.kind==="device" && item.status==="defective").length],
      ["Anstehende Prüfungen",snapshot.operations?.due?.length || 0]
    ]:[]),
    ["Warnungen und Fehler",notices.filter(item=>item.level!=="info").length]
  ];
}

export function workspaceSearch(state,snapshot,profiles,open) {
  return [
    ["Geräte",state.fixtures.map((fixture,index)=>({
      label:fixture.name,detail:`${deviceAddress(fixture)} · ${fixture.definition?.model || fixture.profile}`,
      search:[fixture.id,fixture.shortName,fixture.definition?.manufacturer,fixture.groups?.join(" "),fixture.location].join(" "),
      icon:"lamp",open:()=>open.fixture(index)
    }))],
    ["Szenen",state.cues.map((cue,index)=>({label:cue.name,icon:"play",open:()=>open.cue(index)}))],
    ["Bausteine",state.presets.map(preset=>({label:preset.name,icon:"faders",open:()=>open.preset()}))],
    ["Universen",state.universes.map(item=>({label:item.name,detail:`Universum ${item.id} · ${item.kind}`,icon:"patch",open:()=>open.universe(item.id)}))],
    ["Geräteprofile",profiles.map(profile=>({
      label:[profile.manufacturer,profile.model].filter(Boolean).join(" "),detail:profile.type,icon:"library",open:()=>open.profile(profile)
    }))],
    ["Inventar", (snapshot?.assets || []).map(item=>({
      label:assetLabel(item),detail:[item.inventory,item.data.maker,item.data.model].filter(Boolean).join(" · "),
      search:[item.id,item.data.serial,snapshot.ports.filter(port=>port.asset===item.id).map(port=>port.name).join(" ")].join(" "),
      icon:item.kind==="cable"?"cable":"box",open:()=>open.asset(item.id)
    }))],
    ["Wartung",(snapshot?.operations?.maintenance || []).map(item=>({
      label:assetLabel(snapshot.assets.find(asset=>asset.id===item.asset)),detail:`${item.performed} · ${item.person}`,
      search:item.notes,icon:"wrench",open:open.maintenance
    }))]
  ];
}
import {uiLanguage,uiLocale} from "./i18n.mjs";
import {deviceSafetyTopicIds,deviceSafetyTopics} from "./safety-guide.mjs";
