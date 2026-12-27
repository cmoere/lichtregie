import {profileKey} from "./patch-model.mjs";
import {fixtureTypes, functionNames} from "./profile-model.mjs";
import {channelNames, deviceProfiles} from "./show-model.mjs";
import {getPlanGraph} from "./inventory-planning.mjs";
import {eventOutcomeName,eventTypeName,formatEventTime} from "./event-log.mjs";
import {commandDefinitions,shortcutLabel} from "./commands.mjs";
import {protocolTypes,protocolStates,protocolOutcomes,displayProtocolDay,protocolTargetName} from "./protocol-model.mjs";
import {localize} from "./i18n.mjs";
import {qrMatrix} from "./qr-code.mjs";
import {arcPoints, dimensionLabel, normalizeRoom, objectKinds, objectMeters} from "./room-model.mjs";
import {cableEnds, cableLength, cableRun, cableTypes, checkPlan, circuits, documentPlan, documentedWatts, shoppingList} from "./cable-plan.mjs";
import {plugLabel, plugPair} from "./cable-plugs.mjs";
import {documentedPlugs} from "./device-plugs.mjs";
import {cableWays} from "./cable-ways.mjs";
import {fixtureHeight, powerSigns, wayLines} from "./stage-view.mjs";
import {propFootprint} from "./room-props.mjs";
import {outlinePaths, tones as modelTones} from "./desk-models.mjs";
import {modelSizes} from "./desk-model-sizes.mjs";
import {testReportDevices,testReportFacts,testReportLimitation} from "./daily-test-report.mjs";

/** Light grey for paper, by the brightness of the part. */
const paperTone = hex => { const [red, green, blue] = [1, 3, 5].map(at => parseInt((hex ?? "#888888").slice(at, at + 2), 16)), light = Math.round(150 + (red * .3 + green * .59 + blue * .11) * .38); return `rgb(${light},${light},${light})`; };

const collator = new Intl.Collator("de", {numeric: true});
const numberFormat = new Intl.NumberFormat("de", {maximumFractionDigits: 2});
const namesByType = Object.fromEntries(fixtureTypes.map(type => [type.id, type.name]));
const assetKinds = {device:"Gerät", cable:"Kabel", location:"Standort", case:"Behälter", consumable:"Verbrauchsmaterial"};
const assetStatuses = {active:"Aktiv", storage:"Eingelagert", reserve:"Reserve", maintenance:"Wartung", repair:"In Reparatur",
  defective:"Defekt", loan:"Ausgeliehen", blocked:"Gesperrt", archived:"Archiviert"};
const serviceKinds = {visual:"Sichtprüfung", functional:"Funktionsprüfung", electrical:"Elektrische Prüfung", cable:"Kabelprüfung",
  dmx:"DMX-Signalprüfung", battery:"Akkuprüfung", cleaning:"Reinigung", maintenance:"Wartung", repair:"Reparatur",
  replacement:"Austausch", retirement:"Ausmusterung", release:"Freigabe", return:"Wartungsbedarf bei Rückgabe"};
const serviceResults = {pass:"Bestanden", fail:"Nicht bestanden / Mangel", open:"Offen", done:"Durchgeführt", released:"Freigegeben"};
const loanStatuses = {planned:"Vorgemerkt", out:"Ausgeliehen", returned:"Zurückgegeben", cancelled:"Storniert"};
const purchaseStatuses = {proposed:"Vorgeschlagen", review:"In Prüfung", approval:"Genehmigung erforderlich", approved:"Genehmigt",
  rejected:"Abgelehnt", ordered:"Bestellt", delivered:"Geliefert", inventoried:"Inventarisiert", installed:"Installiert"};
const outputKinds = {usb:"USB-DMX", artnet:"Art-Net", sacn:"sACN", virtual:"Kein DMX-Ausgang"};
const overlayNames = {truss:"Traverse", wall:"Wand", stage:"Bühne"};
const svgNS = "http://www.w3.org/2000/svg";

const rows = value => Array.isArray(value) ? value : [];
const keyed = list => new Map(rows(list).map(item => [item.id, item]));
const sortName = (a, b) => collator.compare(a, b);
const join = (list, separator = " · ") => list.filter(item => item !== undefined && item !== null && item !== "").join(separator);
const number = (value, unit = "") => Number.isFinite(value) ? numberFormat.format(value) + (unit ? " " + unit : "") : "";
const currency = (cents, code = "EUR") => Number.isFinite(cents) ? number(cents / 100, code) : "";
const date = value => /^\d{4}-\d{2}-\d{2}/.test(value ?? "") ? value.slice(0, 10).split("-").reverse().join(".") : "";
const dmxChannel = value => String(value).padStart(3, "0");
const column = (key, label, options) => ({key, label, ...options});
const record = (key, values, sources = [key]) => ({key, values, sources});
const section = (id, title, columns, entries, extra) => ({id, title, columns, entries, ...extra});
const report = (title, icon, sections, extra) => ({title, icon, sections, ...extra});

function collectProfiles(state, supplied, fixtures) {
  const profiles = new Map();
  for (const profile of [...Object.values(supplied ?? {}), ...Object.values(state.catalogue ?? {}), ...fixtures.map(fixture => fixture.definition)]) {
    if (profile?.id && Array.isArray(profile.modes)) profiles.set(profileKey(profile.id, profile.revision), profile);
  }
  return profiles;
}

function assignedAddresses(fixture, mode) {
  if (mode && Number.isInteger(fixture.start)) return Array.from({length: mode.footprint}, (_, index) => fixture.start + index);
  return rows(fixture.channels).filter(Number.isInteger).sort((a, b) => a - b);
}

function addressRanges(addresses) {
  const ranges = [];
  for (const address of addresses) {
    const previous = ranges.at(-1);
    if (previous?.[1] === address - 1) previous[1] = address;
    else ranges.push([address, address]);
  }
  return ranges.map(([start, end]) => start === end ? dmxChannel(start) : `${dmxChannel(start)}–${dmxChannel(end)}`).join(", ");
}

function rigReports(state, supplied, inventory, installation, profileId, stagePlanLink = null) {
  const fixtures = rows(state.fixtures);
  const universes = new Map(rows(state.universes).map(item => [item.id, item]));
  const profiles = collectProfiles(state, supplied, fixtures);
  const assets = keyed(inventory?.assets);
  const links = new Map(rows(inventory?.links).filter(link => link.installation === installation).map(link => [link.logical, link.asset]));
  const devices = fixtures.map(fixture => {
    const ref = fixture.profileRef;
    const profile = ref && profiles.get(profileKey(ref.id, ref.revision));
    const mode = profile?.modes.find(item => item.id === ref.modeId);
    const addresses = assignedAddresses(fixture, mode);
    return {fixture, profile, mode, addresses, universe: universes.get(fixture.universe), asset: assets.get(links.get(fixture.id))};
  }).sort((a, b) => (a.fixture.universe - b.fixture.universe) || ((a.addresses[0] ?? Infinity) - (b.addresses[0] ?? Infinity)) ||
    sortName(a.fixture.name, b.fixture.name));
  const usedByProfile = new Map();
  const usedByUniverse = new Map();
  const patchEntries = [];
  const channelEntries = [];
  for (const {fixture, profile, mode, addresses, universe, asset} of devices) {
    const id = profile && profileKey(profile.id, profile.revision);
    if (id) {
      if (!usedByProfile.has(id)) usedByProfile.set(id, []);
      usedByProfile.get(id).push(fixture.id);
    }
    if (!usedByUniverse.has(fixture.universe)) usedByUniverse.set(fixture.universe, {fixtures: [], addresses: new Set()});
    const used = usedByUniverse.get(fixture.universe);
    used.fixtures.push(fixture.id);
    for (const address of addresses) used.addresses.add(address);
    patchEntries.push(record(fixture.id, {
      number: fixture.number, name: fixture.name, shortName: fixture.shortName, universe: fixture.universe, universeName: universe?.name,
      address: addressRanges(addresses) || "Ungepatcht", footprint: addresses.length,
      model: profile?.model ?? deviceProfiles[fixture.profile]?.name, manufacturer: profile?.manufacturer,
      profile: id, mode: mode?.name ?? fixture.profileRef?.modeId, inventory: asset?.inventory ?? asset?.label,
      groups: join(rows(fixture.groups), ", "), location: fixture.location, shared: fixture.shared ? "Ja" : "",
      position: `${number(fixture.x, "%")} / ${number(fixture.y, "%")}`, rotation: number(fixture.rotation, "°"), notes: fixture.notes
    }));
    if (mode && Number.isInteger(fixture.start)) {
      for (const channel of mode.channels) {
        const address = fixture.start + channel.number - 1;
        channelEntries.push(record(`${fixture.id}:${channel.number}`, {name: fixture.name, number: fixture.number,
          universe: fixture.universe, address: dmxChannel(address), offset: channel.number, channel: channel.name,
          function: functionNames[channel.function] ?? channel.function,
          fine: channel.fine == null ? "" : dmxChannel(fixture.start + channel.fine - 1),
          ranges: channel.ranges.map(range => `${range.min}–${range.max} ${range.name}`).join("\n"),
          limits: `${channel.min}–${channel.max}`, mode: mode.name}, [fixture.id]));
      }
    } else {
      for (const [index, address] of rows(fixture.channels).entries()) {
        if (!Number.isInteger(address)) continue;
        channelEntries.push(record(`${fixture.id}:${index}`, {name: fixture.name, number: fixture.number,
          universe: fixture.universe, address: dmxChannel(address), channel: channelNames[index], limits: "0–255"}, [fixture.id]));
      }
    }
  }
  channelEntries.sort((a, b) => a.values.universe - b.values.universe || sortName(a.values.address, b.values.address) || sortName(a.values.name, b.values.name));
  const profileEntries = [...profiles.entries()].sort(([, a], [, b]) => sortName(join([a.manufacturer, a.model]), join([b.manufacturer, b.model])))
    .flatMap(([id, profile]) => profile.modes.map(mode => record(`${id}:${mode.id}`, {manufacturer: profile.manufacturer, model: profile.model,
      revision: profile.revision, type: namesByType[profile.type] ?? profile.type, mode: mode.name, footprint: mode.footprint,
      description: profile.description, profile: id, sources: join(rows(profile.sources).map(source => source.title), ", ")},
      [id, profile.id, mode.id, ...(usedByProfile.get(id) ?? [])])));
  const manufacturers = new Map();
  for (const [id, profile] of profiles) {
    if (!profile.manufacturer) continue;
    const key = profile.manufacturer.normalize("NFC").toLocaleLowerCase("de");
    if (!manufacturers.has(key)) manufacturers.set(key, {name: profile.manufacturer, models: new Set(), profiles: 0, modes: 0, fixtures: [], websites: new Set()});
    const manufacturer = manufacturers.get(key);
    manufacturer.models.add(profile.model);
    manufacturer.profiles += 1;
    manufacturer.modes += profile.modes.length;
    manufacturer.fixtures.push(...(usedByProfile.get(id) ?? []));
    if (profile.websiteUrl) manufacturer.websites.add(profile.websiteUrl);
  }
  const makerEntries = [...manufacturers.values()].sort((a, b) => sortName(a.name, b.name)).map(maker => record(maker.name,
    {manufacturer: maker.name, modelCount: maker.models.size, modelNames: [...maker.models].sort(sortName).join(", "),
      profiles: maker.profiles, modes: maker.modes, fixtures: maker.fixtures.length, websites: [...maker.websites].join("\n")}, maker.fixtures));
  const universeEntries = [...universes.values()].sort((a, b) => a.id - b.id).map(universe => {
    const used = usedByUniverse.get(universe.id);
    return record(String(universe.id), {universe: universe.id, name: universe.name, type: outputKinds[universe.kind] ?? universe.kind,
      target: universe.host ?? universe.path, outputAddress: universe.address, profile: universe.profile,
      devices: used?.fixtures.length ?? 0, channels: used?.addresses.size ?? 0}, used?.fixtures ?? []);
  });
  const positionColumns = [column("number", "Nr."), column("name", "Gerät"), column("position", "Position X / Y"),
    column("rotation", "Drehung"), column("location", "Standort"), column("universe", "Univ."), column("address", "Adresse"),
    column("groups", "Gruppen", {optional:true})];
  const reports = new Map([
    ["patch", report("DMX-Patch", "patch", [section("patch", "", [column("number", "Nr."), column("name", "Gerät"),
      column("universe", "Univ."), column("address", "Adresse"), column("footprint", "Kanäle"), column("model", "Modell"),
      column("mode", "Modus"), column("location", "Standort", {optional:true}), column("inventory", "Inventar", {optional:true}),
      column("universeName", "Universumsname", {optional:true}), column("shortName", "Kurzname", {optional:true}),
      column("manufacturer", "Hersteller", {optional:true}), column("profile", "Profilkennung", {optional:true}),
      column("groups", "Gruppen", {optional:true}), column("shared", "Geteilte Adresse", {optional:true}),
      column("notes", "Notizen", {optional:true})], patchEntries)])],
    ["channels", report("DMX-Kanalliste", "faders", [section("channels", "", [column("universe", "Univ."), column("address", "Adresse"),
      column("name", "Gerät"), column("channel", "Kanal"), column("function", "Funktion"), column("fine", "Feinkanal", {optional:true}),
      column("number", "Gerätenr.", {optional:true}), column("offset", "Position im Modus", {optional:true}), column("mode", "Modus", {optional:true}),
      column("limits", "Wertebereich", {optional:true}), column("ranges", "Kanalbereiche", {optional:true})], channelEntries)])],
    ["fixtures", report("Geräteliste", "lamp", [section("fixtures", "", [column("number", "Nr."), column("name", "Gerät"),
      column("manufacturer", "Hersteller"), column("model", "Modell"), column("mode", "Modus"), column("groups", "Gruppen"),
      column("location", "Standort"), column("universe", "Univ.", {optional:true}), column("address", "Adresse", {optional:true}),
      column("inventory", "Inventar", {optional:true}), column("notes", "Notizen", {optional:true})], patchEntries)])],
    ["profiles", report("Geräteprofile", "library", [section("profiles", "", [column("manufacturer", "Hersteller"), column("model", "Modell"),
      column("revision", "Rev."), column("type", "Geräteart"), column("mode", "DMX-Modus"), column("footprint", "Kanäle"),
      column("profile", "Profilkennung", {optional:true}), column("description", "Beschreibung", {optional:true}),
      column("sources", "Quellen", {optional:true})], profileEntries)])],
    ["manufacturers", report("Herstellerliste", "library", [section("manufacturers", "", [column("manufacturer", "Hersteller"),
      column("modelCount", "Modelle"), column("profiles", "Profilrevisionen"), column("modes", "DMX-Modi"), column("fixtures", "Im Projekt"),
      column("modelNames", "Modellnamen", {optional:true}), column("websites", "Webseiten", {optional:true})], makerEntries)])],
    ["universes", report("DMX-Universen", "patch", [section("universes", "", [column("universe", "Univ."), column("name", "Name"),
      column("type", "Ausgabe"), column("target", "Schnittstelle / Ziel-IP"), column("outputAddress", "Zieluniversum"),
      column("devices", "Geräte"), column("channels", "Belegte Kanäle"), column("profile", "USB-Profil", {optional:true})], universeEntries)])],
    ["stage", report("Bühnenplan", "map", [section("stage-map", "", [column("qr", "QR-Code zum Online-Ansehen (Handy/Tablet)", {optional:true})], [],
      {options:true, optionsTitle:"Bühnenplan", graphic: (document, visible, enabled) => stageGraphic(document,
      devices.filter(({fixture}) => visible.has(fixture.id)).map(({fixture}) => fixture), rows(state.overlays),
      enabled?.has("qr") ? stagePlanLink : null, state.room)}),
      section("stage-list", "Gerätepositionen", positionColumns, patchEntries)], {landscape:true})]
  ]);
  const cableReport = printCablePlan(state, devices.map(({fixture}) => fixture));
  if (cableReport) reports.set("cableplan", cableReport);
  if (profileId) {
    const profile = profiles.get(profileId) ?? [...profiles.values()].find(profile => profile.id === profileId);
    if (profile) reports.set("profile-detail", profileReport(profile));
  }
  return reports;
}

function svgNodes(document) {
  return (tag, attributes, value) => {
    const element = document.createElementNS(svgNS, tag);
    for (const [key, attribute] of Object.entries(attributes)) element.setAttribute(key, attribute);
    if (value) element.textContent = value;
    return element;
  };
}

/** The cable plan with the documented data of the devices, and what its cables end on. */
function wiredPlan(state, fixtures) {
  const room = normalizeRoom(state.room), overlays = rows(state.overlays);
  const typed = fixtures.map(fixture => ({...fixture, type: fixture.definition?.type ?? "", watts: documentedWatts(fixture), plugs: documentedPlugs(fixture.definition)}));
  const ends = cableEnds({room, fixtures: typed, overlays, heightOf: item => fixtureHeight(item, room, overlays)});
  return {plan: documentPlan(state.cablePlan, ends), ends, room, overlays};
}
/** Label fields of the cables that come from the inventory: Map inventory id → {planCable, start, target, laid}. */
export function planLabelFields(state) {
  if (!state?.cablePlan?.cables?.some(({asset}) => asset)) return new Map();
  const {plan, ends, room} = wiredPlan(state, rows(state.fixtures));
  return new Map(plan.cables.filter(({asset}) => asset).map(cable => {
    const ways = [...new Set((cableRun(cable, ends, room)?.legs ?? []).map(({way}) => way).filter(Boolean))];
    return [cable.asset.id, {planCable: cable.name, start: ends.get(cable.from)?.name, target: ends.get(cable.to)?.name, laid: ways.map(way => localize(cableWays[way].label)).join(", ")}];
  }));
}

/** Plan with the cables, list of cables, packing list, circuits and findings. */
function printCablePlan(state, fixtures) {
  if (!state.cablePlan?.cables.length) return null;
  const {plan, ends, room, overlays} = wiredPlan(state, fixtures);
  const metres = value => `${(Math.round(value * 10) / 10).toLocaleString("de-DE")} m`;
  const cables = plan.cables.map(cable => {
    const {needed, usual, fixed} = cableLength(cable, ends, room, plan), ways = [...new Set((cableRun(cable, ends, room)?.legs ?? []).map(({way}) => way).filter(Boolean))];
    return record(cable.id, {name: cable.name, type: cableTypes[cable.type].label, from: ends.get(cable.from)?.name, to: ends.get(cable.to)?.name, needed: needed ? metres(needed) : "–", length: cable.length || usual ? metres(cable.length ?? usual) : "–",
      way: ways.map(way => localize(cableWays[way].label)).join(", "), fixed: fixed ? metres(fixed) : "", stock: cable.asset?.label ?? "", plug: plugPair(cable.plugs, localize), note: cable.note});
  });
  const {rows: power} = circuits(plan, ends);
  const leads = Object.entries(plan.leads ?? {}).flatMap(([ref, list]) => list.map((lead, index) => record(`${ref}-${index}`, {name: ends.get(ref)?.name, type: cableTypes[lead.type].label, length: metres(lead.length), plug: localize(plugLabel(lead.plug)), count: lead.count ?? 1})));
  return report("Kabelplan", "cable", [
    section("cable-map", "", [], [], {graphic: document => stageGraphic(document, fixtures, overlays, null, room, plan.cables.flatMap(cable => { const run = cableRun(cable, ends, room); return run ? [{path: run.points, ways: run.legs.map(({way}) => way), shift: Object.keys(cableTypes).indexOf(cable.type) * 2.6, color: cableTypes[cable.type].color, name: cable.name}] : []; }))}),
    section("cable-list", "Kabelliste", [column("name", "Kabel"), column("type", "Art"), column("from", "Von"), column("to", "Nach"), column("needed", "Bedarf mit Reserve"), column("length", "Kabellänge"),
      column("fixed", "Davon fest am Gerät"), column("way", "Verlegung"), column("plug", "Stecker", {weight: 2.2}), ...(cables.some(({values, stock}) => values?.stock ?? stock) ? [column("stock", "Inventar")] : []), column("note", "Notiz", {optional:true})], cables),
    section("cable-pack", "Packliste", [column("type", "Art"), column("length", "Länge"), column("plug", "Stecker"), column("count", "Anzahl")], shoppingList(plan, ends, room).map((item, index) => record(String(index), {type: cableTypes[item.type].label, length: metres(item.length), plug: plugPair(item.plugs, localize), count: item.count}))),
    ...(leads.length ? [section("cable-leads", "Feste Kabel an Geräten", [column("name", "Gerät"), column("type", "Art"), column("length", "Länge"), column("plug", "Stecker"), column("count", "Anzahl")], leads)] : []),
    section("cable-circuits", "Stromkreise", [column("name", "Stromkreis"), column("amps", "Absicherung"), column("watts", "Eingetragene Leistung"), column("open", "Ohne Leistungsangabe"), column("users", "Geräte")],
      power.filter(item => item.users.length || item.named).map((item, index) => record(String(index), {name: item.name, amps: item.amps ? `${item.amps} A` : "", watts: `${item.watts.toLocaleString("de-DE")} W`, open: item.open.length || "", users: item.users.map(({name}) => name).join(", ")}))),
    section("cable-findings", "Hinweise", [column("text", "Hinweis")], checkPlan(plan, ends, room).map((item, index) => record(String(index), {text: item.text})))
  ], {landscape: true});
}

function stageGraphic(document, fixtures, overlays, link, roomValue, cables = []) {
  if (!fixtures.length && !overlays.length) return null;
  const room = normalizeRoom(roomValue);
  const node = svgNodes(document);
  // True to scale: the room keeps its proportions, with a metre grid and a scale bar.
  const scale = Math.min(1000 / room.width, 900 / room.depth);
  const planW = room.width * scale;
  const planH = room.depth * scale;
  const x0 = 20;
  const y0 = 30;
  const totalW = (link ? planW + 210 : planW) + 40;
  const totalH = Math.max(planH + 80, link ? 300 : 0);
  const graphic = node("svg", {xmlns:svgNS, viewBox:`0 0 ${totalW} ${totalH}`, width:String(totalW), height:String(totalH), role:"img", "aria-label":"Bühne mit Gerätepositionen"});
  if (link) {
    // QR code: opens the plan on https://cmoere.github.io/lichtregie/buehnenplan/ (data in the link, nothing uploaded).
    const qr = qrMatrix(link, "L");
    const size = 150;
    const cell = size / (qr.size + 8);
    const qx = x0 + planW + 30;
    const qy = y0;
    graphic.append(node("rect", {x:qx, y:qy, width:size, height:size, fill:"#ffffff", stroke:"#a1a89e"}));
    let path = "";
    for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) if (qr.modules[y * qr.size + x]) {
      path += `M${(qx + (x + 4) * cell).toFixed(2)} ${(qy + (y + 4) * cell).toFixed(2)}h${cell.toFixed(3)}v${cell.toFixed(3)}h${(-cell).toFixed(3)}z`;
    }
    graphic.append(node("path", {d:path, fill:"#000000"}));
    graphic.append(node("text", {x:qx + size / 2, y:qy + size + 22, "text-anchor":"middle", fill:"#172b19", "font-family":"sans-serif", "font-size":15, "font-weight":700}, localize("Online ansehen")));
    graphic.append(node("text", {x:qx + size / 2, y:qy + size + 42, "text-anchor":"middle", fill:"#4a574b", "font-family":"sans-serif", "font-size":12}, localize("2D- und 3D-Ansicht")));
    graphic.append(node("text", {x:qx + size / 2, y:qy + size + 60, "text-anchor":"middle", fill:"#4a574b", "font-family":"sans-serif", "font-size":12}, localize("mit dem Handy scannen")));
  }
  graphic.append(node("rect", {x:x0, y:y0, width:planW, height:planH, rx:4, fill:"#fafbf9", stroke:"#a1a89e"}));
  for (let m = 1; m < room.width; m++) graphic.append(node("path", {d:`M${x0 + m * scale} ${y0}V${y0 + planH}`, stroke:m % 5 ? "#e8ece7" : "#d2d8d0"}));
  for (let m = 1; m < room.depth; m++) graphic.append(node("path", {d:`M${x0} ${y0 + m * scale}H${x0 + planW}`, stroke:m % 5 ? "#e8ece7" : "#d2d8d0"}));
  const label = (x, y, text, extra = {}) => graphic.append(node("text", {x, y, fill:"#4a574b", "font-family":"sans-serif", "font-size":12, ...extra}, text));
  label(x0 + planW / 2, y0 - 10, `${localize("Hinten / Altar · Bühne")}`, {"text-anchor":"middle"});
  label(x0 + planW / 2, y0 + planH + 18, `${localize("Vorne / Publikum")} · ${numberFormat.format(room.width)} × ${numberFormat.format(room.depth)} m, ${localize("Höhe")} ${numberFormat.format(room.height)} m`, {"text-anchor":"middle"});
  const bar = room.width > 20 ? 5 : room.width > 8 ? 2 : 1;
  graphic.append(node("path", {d:`M${x0} ${y0 + planH + 34}h${bar * scale}M${x0} ${y0 + planH + 30}v8M${x0 + bar * scale} ${y0 + planH + 30}v8`, stroke:"#172b19", "stroke-width":2}));
  label(x0 + bar * scale + 6, y0 + planH + 38, `${bar} m`);
  const signs = [];
  for (const overlay of overlays) {
    const m = objectMeters(overlay, room);
    const group = node("g", {transform:`translate(${x0 + m.cx * scale} ${y0 + m.cy * scale}) rotate(${m.rotation})`});
    const info = objectKinds[overlay.kind] ?? objectKinds.box;
    const W = m.w * scale;
    const D = m.d * scale;
    if (info.shape === "text") {
      group.append(node("text", {x:0, y:m.size * scale * 0.35, "text-anchor":"middle", fill:overlay.color ?? "#172b19", "font-family":"sans-serif",
        "font-weight":700, "font-size":Math.max(7, m.size * scale)}, overlay.text || ""));
      graphic.append(group);
      continue;
    }
    if (info.shape === "dimension") {
      const stroke = overlay.color ?? "#8a5a00";
      group.append(node("path", {d:`M${-W / 2} 0H${W / 2}M${-W / 2} -6v12M${W / 2} -6v12`, stroke, "stroke-width":1.5, fill:"none"}));
      group.append(node("text", {x:0, y:-5, "text-anchor":"middle", fill:stroke, "font-family":"sans-serif", "font-size":12, "font-weight":700}, dimensionLabel(overlay, room)));
      graphic.append(group);
      continue;
    }
    if (info.shape === "line" || info.shape === "arc") {
      const d = info.shape === "line" ? `M${-W / 2} 0H${W / 2}` : arcPoints(m).map(([x, y], index) => `${index ? "L" : "M"}${x * scale} ${y * scale}`).join("");
      group.append(node("path", {d, stroke:overlay.color ?? "#6f7c70", "stroke-width":2, fill:"none", "stroke-linecap":"round"}));
      graphic.append(group);
      continue;
    }
    const dark = ["wall", "stone", "door", "desk", "speaker", "piano", "metal"].includes(info.material);
    const round = ["cylinder", "font", "plant", "tree", "candle", "stand", "camera", "person"].includes(info.shape);
    const fill = overlay.color ?? (dark ? "#8b938a" : info.material === "truss" ? "#ffffff" : info.material === "area" ? "#e3f1fb" : "#dce4da");
    const name = overlay.name || info.label || overlayNames[overlay.kind] || "";
    if (info.shape === "model") {
      const [wide, , deep] = modelSizes[info.model], inner = node("g", {transform: `scale(${W / wide} ${D / deep})`});
      for (const {tone, d} of outlinePaths(info.model, "top")) inner.append(node("path", {d, fill: overlay.color ?? paperTone(modelTones[tone]), stroke: "#4a574b", "stroke-width": 1.3, "vector-effect": "non-scaling-stroke", "paint-order": "stroke"}));
      group.append(inner);
      if (W > 18 && name) group.append(node("text", {x: 0, y: D / 2 + 10, "text-anchor": "middle", fill: "#172b19", "font-family": "sans-serif", "font-size": 10}, name));
    } else if (wayLines[overlay.kind] && Math.min(W, D) < 9) {
      const wide = W >= D, long = Math.max(W, D);
      group.append(node("rect", {x: wide ? -long / 2 : -4.5, y: wide ? -4.5 : -long / 2, width: wide ? long : 9, height: wide ? 9 : long, rx: 1.5, fill: "#eceff3", stroke: "#7b8593", "stroke-width": 1}));
      if (long > 60 && name) group.append(node("text", {x: 0, y: wide ? 16 : 0, "text-anchor": "middle", fill: "#172b19", "font-family": "sans-serif", "font-size": 10}, name));
    } else if (powerSigns[overlay.kind] && Math.max(W, D) < 34) {
      const [sign, tone] = powerSigns[overlay.kind], upright = node("g", {transform: `rotate(${-m.rotation})`});
      upright.append(node("rect", {x: -11, y: -11, width: 22, height: 22, rx: 5, fill: "#ffffff", stroke: tone, "stroke-width": 1.8}), node("path", {d: sign, fill: "none", stroke: tone, "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round"}));
      if (name) upright.append(node("text", {x: 0, y: 23, "text-anchor": "middle", fill: "#172b19", stroke: "#fafbf9", "stroke-width": 3, "paint-order": "stroke", "font-family": "sans-serif", "font-size": 11, "font-weight": 600}, overlay.circuit ? `${name} · ${overlay.circuit}` : name));
      signs.push([group, upright]);
      continue;
    } else if (info.shape === "prop") {
      const tones = {frame:"#a4afaa",dark:"#4a574f",face:"#f4f6f1",accent:"#d3a53e"};
      for (const {tag,attrs,tone} of propFootprint(info.parts,W,D)) {
        group.append(node(tag,{...attrs,fill:tones[tone] ?? fill,stroke:"#4a574b","stroke-width":0.65}));
      }
      if (W > 18 && name) group.append(node("text",{x:0,y:D/2+10,"text-anchor":"middle",fill:"#172b19",
        "font-family":"sans-serif","font-size":10},name));
    } else {
      group.append(node(round ? "ellipse" : "rect", {...(round ? {cx:0, cy:0, rx:W / 2, ry:D / 2} : {x:-W / 2, y:-D / 2, width:W, height:D, rx:2}),
        fill, "fill-opacity":dark || overlay.color ? ".9" : ".6", stroke:"#6f7c70",
        ...(info.material === "truss" || info.material === "area" ? {"stroke-dasharray":"6 3"} : {})}));
      if (W > 34 && D > 16) group.append(node("text", {x:0, y:5, "text-anchor":"middle", fill:"#3d5140", "font-family":"sans-serif", "font-size":12},
        name.slice(0, Math.floor(W / 7))));
    }
    graphic.append(group);
  }
  for (const {path, ways, shift, color, name} of cables) {
    const points = path.map(([x, y]) => [x0 + x * scale + shift, y0 + y * scale + shift]);
    points.slice(1).forEach((point, index) => {
      const look = cableWays[ways[index]], d = `M${points[index].map(value => value.toFixed(1)).join(" ")}L${point.map(value => value.toFixed(1)).join(" ")}`;
      if (look?.cover) graphic.append(node("path", {d, fill: "none", stroke: "#c9d0d9", "stroke-width": 8}));
      graphic.append(node("path", {d, fill: "none", stroke: color, "stroke-width": 2.4, ...(look?.dash ? {"stroke-dasharray": look.dash} : {"stroke-linecap": "round"})}));
    });
    let best = 1, long = 0;
    for (let index = 1; index < points.length; index++) { const far = Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]); if (far > long) { long = far; best = index; } }
    if (long > 26) graphic.append(node("text", {x: (points[best][0] + points[best - 1][0]) / 2, y: (points[best][1] + points[best - 1][1]) / 2 + 3.5, "text-anchor": "middle", fill: "#20242a", stroke: "#ffffff", "stroke-width": 3.5, "paint-order": "stroke", "font-family": "sans-serif", "font-size": 10, "font-weight": 700}, name));
  }
  // Sockets and interfaces stand above the cables.
  for (const [group, sign] of signs) { group.append(sign); graphic.append(group); }
  const markers = new Set();
  for (const fixture of fixtures) {
    const x = x0 + fixture.x / 100 * planW;
    const y = y0 + fixture.y / 100 * planH;
    let short = String(fixture.number ?? fixture.shortName).trim();
    if (!short || markers.has(short)) short = fixture.name;
    markers.add(short);
    graphic.append(node("circle", {cx:x, cy:y, r:5, fill:"#3f6b41", stroke:"#fff", "stroke-width":1.5}));
    const left = x > x0 + planW - 100;
    graphic.append(node("text", {x:x + (left ? -9 : 9), y:y + 5, "text-anchor":left ? "end" : "start", fill:"#172b19", stroke:"#fafbf9",
      "stroke-width":3, "paint-order":"stroke", "font-family":"sans-serif", "font-size":13, "font-weight":600}, short));
  }
  return graphic;
}

function profileReport(profile) {
  const metadata = [
    ["Hersteller", profile.manufacturer], ["Modell", profile.model], ["Geräteart", namesByType[profile.type] ?? profile.type],
    ["Profilkennung", profile.id], ["Profilrevision", profile.revision], ["Geräteversion", profile.deviceVersion], ["Firmware", profile.firmware],
    ["Beschreibung", profile.description], ["Handbuch", profile.manualUrl], ["Herstellerseite", profile.websiteUrl],
    ...rows(profile.physical).map(item => [item.label, item.value])
  ];
  const details = section("profile-info", "Gerätedaten", [column("label", "Angabe"), column("text", "Wert")], metadata
    .filter(([, value]) => value != null && value !== "").map(([label, text], index) => record(String(index), {label, text})));
  const sources = section("profile-sources", "Dokumentation und Quellen", [column("name", "Quelle"), column("page", "Seite"),
    column("url", "Adresse"), column("status", "Status"), column("text", "Auszug", {optional:true})], rows(profile.sources).map(source =>
    record(source.id, {name:source.title, page:source.page, url:source.url, status:source.status, text:source.excerpt})));
  const modes = profile.modes.map((mode, index) => section(`profile-mode-${index + 1}`, `${mode.name} · ${mode.footprint} DMX-Kanäle`, [
    column("offset", "Position"), column("name", "Kanal"), column("function", "Funktion"), column("fine", "Feinkanal"),
    column("limits", "Wertebereich"), column("ranges", "Kanalbereiche"), column("default", "Standardwert", {optional:true}),
    column("home", "Grundstellung", {optional:true}), column("blackout", "Blackout-Wert", {optional:true})],
    rows(mode.channels).map(channel => record(channel.id, {offset:channel.number, name:channel.name,
      function:functionNames[channel.function] ?? channel.function, fine:channel.fine, limits:`${channel.min}–${channel.max}`,
      ranges:rows(channel.ranges).map(range => `${range.min}–${range.max} ${range.name}`).join("\n"),
      default:channel.default, home:channel.home, blackout:channel.blackout}))));
  return report(join([profile.manufacturer, profile.model], " "), "library", [details, sources, ...modes], {landscape:true});
}

const independent = item => item?.safety?.classification === "independent";
const noShowControl = "Durch Showsteuerung nicht steuerbar";

function planGraphic(document, graph, visible) {
  const devices = graph.nodes.filter(({asset}) => visible.has(asset.id));
  if (!devices.length) return null;
  const node = svgNodes(document);
  const size = devices.reduce((bounds, {x, y}) => ({width:Math.max(bounds.width, x + 170), height:Math.max(bounds.height, y + 84)}),
    {width:180, height:98});
  const index = new Map(devices.map(item => [item.asset.id, item]));
  const graphic = node("svg", {xmlns:svgNS, width:size.width, height:size.height, viewBox:`0 0 ${size.width} ${size.height}`,
    role:"img", "aria-label":"Geräte und Verbindungen im Anlagenplan"});
  const signals = {DMX:"#75559a", Strom:"#9c491e", Netzwerk:"#287071", Audio:"#416688", Video:"#476a98", USB:"#a34e77"};
  graphic.append(node("rect", {x:1, y:1, width:size.width - 2, height:size.height - 2, rx:6, fill:"#fafbf9", stroke:"#a1a89e"}));
  for (const edge of graph.edges) {
    const start = index.get(edge.a.asset);
    const end = index.get(edge.b.asset);
    if (!start || !end) continue;
    const startX = start.x + 82;
    const endX = end.x + 82;
    const startY = start.y + 38;
    const endY = end.y + 38;
    const centerX = (startX + endX) / 2;
    const centerY = (startY + endY) / 2;
    const color = signals[edge.signal] ?? "#687168";
    graphic.append(node("path", {d:`M${startX} ${startY} C${centerX} ${startY} ${centerX} ${endY} ${endX} ${endY}`,
      fill:"none", stroke:color, "stroke-width":2, "stroke-dasharray":edge.connection.status === "planned" ? "5 4" : "none"}),
    node("text", {x:centerX, y:centerY - 5, "text-anchor":"middle", stroke:"#fafbf9", "stroke-width":4, "paint-order":"stroke",
      fill:color, "font-family":"sans-serif", "font-size":13}, edge.cable.label + (edge.connection.safetyIndependent ? " · Gesperrt" : "")));
  }
  for (const {asset, x, y, saved} of devices) {
    graphic.append(node("rect", {x:x + 10, y:y + 9, width:144, height:58, rx:6, fill:"#edf1ee", stroke:"#526f5a",
      "stroke-dasharray":saved ? "none" : "4 4"}),
    node("text", {x:x + 18, y:y + 32, fill:"#263b30", "font-family":"sans-serif", "font-size":15, "font-weight":700}, asset.label),
    node("text", {x:x + 18, y:y + 51, fill:"#46594c", "font-family":"sans-serif", "font-size":12},
      independent(asset) ? "Show gesperrt" : (asset.data?.name || asset.data?.model || assetKinds[asset.kind] || "").slice(0, 20)));
  }
  return graphic;
}

function inventoryReports(snapshot, installation) {
  const reports = new Map();
  if (!Array.isArray(snapshot?.assets)) return reports;
  const assets = keyed(snapshot.assets);
  const ports = keyed(snapshot.ports);
  const assetName = id => {
    const asset = assets.get(id);
    return asset ? join([asset.label, asset.data?.name]) : id;
  };
  const portName = id => {
    const port = ports.get(id);
    return port ? join([assets.get(port.asset)?.label || port.asset, port.name], " / ") : id;
  };
  const installed = list => rows(list).filter(item => item.installation === installation);
  const sortedAssets = [...assets.values()].sort((a, b) => sortName(a.label, b.label));
  reports.set("inventory", report("Inventarliste", "box", [section("assets", "", [column("number", "Kennung"), column("inventory", "Inventarnr."),
    column("name", "Bezeichnung"), column("type", "Typ"), column("status", "Status"), column("place", "Standort / Behälter"),
    column("maker", "Hersteller", {optional:true}), column("model", "Modell", {optional:true}), column("serial", "Seriennummer", {optional:true}),
    column("quantity", "Bestand", {optional:true}), column("notes", "Notizen", {optional:true}), column("id", "Objekt-ID", {optional:true})],
    sortedAssets.map(asset => {
      const data = asset.data ?? {};
      return record(asset.id, {id:asset.id, number:asset.label, inventory:asset.inventory, name:data.name, type:assetKinds[asset.kind],
        status:assetStatuses[asset.status], place:assetName(asset.place), maker:data.maker, model:data.model, serial:data.serial,
        quantity:number(data.quantity, data.unit), notes:data.notes});
    }))]));
  if (Array.isArray(snapshot.connections)) {
    const connections = new Map(installed(snapshot.connections).map(connection => [connection.cable, connection]));
    const cableEntries = sortedAssets.filter(asset => asset.kind === "cable").map(asset => {
      const connection = connections.get(asset.id);
      return record(asset.id, {name:assetName(asset.id), inventory:asset.inventory, signal:asset.data?.signal || ports.get(connection?.end_a)?.signal,
        length:number(asset.data?.meters, "m"), a:join([portName(connection?.cable_a), portName(connection?.end_a)], " → "),
        b:join([portName(connection?.cable_b), portName(connection?.end_b)], " → "),
        documentation:connection?.safetyIndependent || independent(asset) ? noShowControl : connection ?
          (connection.status === "planned" ? "Geplant" : "Dokumentiert") : "Ohne Verbindung", status:assetStatuses[asset.status],
        place:assetName(asset.place), notes:asset.data?.notes});
    });
    reports.set("cables", report("Kabel und Verbindungen", "cable", [section("cables", "", [column("name", "Kabel"), column("length", "Länge"),
      column("signal", "Signal"), column("a", "Ende A → Anschluss"), column("b", "Ende B → Anschluss"), column("documentation", "Verbindung"),
      column("inventory", "Inventarnr.", {optional:true}), column("status", "Status", {optional:true}), column("place", "Standort", {optional:true}),
      column("notes", "Notizen", {optional:true})], cableEntries)], {installation:true, landscape:true}));
  }
  const planning = snapshot.planning ?? {};
  if (Array.isArray(planning.positions) && Array.isArray(snapshot.connections) && Array.isArray(snapshot.ports) && Array.isArray(snapshot.links)) {
    const graph = getPlanGraph(snapshot, installation);
    const graphEntries = graph.nodes.map(({asset, saved}) => record(asset.id, {number:asset.label, name:asset.data?.name,
      type:assetKinds[asset.kind], status:independent(asset) ? noShowControl : assetStatuses[asset.status],
      place:assetName(asset.place), position:saved ? "Gespeichert" : "Automatisch"}));
    const edgeEntries = graph.edges.map(edge => record(edge.connection.cable, {name:assetName(edge.cable.id), signal:edge.signal,
      a:portName(edge.a.id), b:portName(edge.b.id), status:edge.connection.safetyIndependent ? noShowControl :
        edge.connection.status === "planned" ? "Geplant" : "Dokumentiert"}, [edge.a.asset, edge.b.asset]));
    reports.set("plan", report("Anlagenplan", "map", [section("plan-graphic", "", [], [], {graphic:(document, visible) => planGraphic(document, graph, visible)}),
      section("plan-items", "Objekte im Plan", [column("number", "Kennung"), column("name", "Bezeichnung"), column("type", "Typ"),
        column("status", "Status"), column("place", "Standort"), column("position", "Position", {optional:true})], graphEntries),
      section("plan-connections", "Verbindungen", [column("name", "Kabel"), column("signal", "Signal"), column("a", "Anschluss A"),
        column("b", "Anschluss B"), column("status", "Verbindung")], edgeEntries)], {installation:true, landscape:true}));
  }
  if (Array.isArray(planning.circuits)) {
    const circuits = keyed(installed(planning.circuits));
    reports.set("power", report("Stromkreise und Verbraucher", "plug", [section("circuits", "Stromkreise", [column("name", "Stromkreis"),
      column("phase", "Phasen"), column("voltage", "Spannung"), column("amps", "Nennstrom"), column("load", "Erfasste Last"),
      column("reserve", "Geschätzte Reserve"), column("unknown", "Offene Leistungen"), column("notes", "Notizen", {optional:true})],
      [...circuits.values()].map(item => record(item.id, {name:item.name, phase:{single:"Einphasig", three:"Dreiphasig"}[item.phase],
        voltage:number(item.voltage, "V"), amps:number(item.amps, "A"), load:number(item.documentedWatts, "W"),
        reserve:number(item.estimatedReserveVA, "VA"), unknown:item.unknownLoads, notes:item.notes}))),
    section("loads", "Verbraucher", [column("circuit", "Stromkreis"), column("asset", "Gerät"), column("watts", "Leistung"), column("notes", "Notizen")],
      installed(planning.loads).map(item => record(`${item.circuit}:${item.asset}`, {circuit:circuits.get(item.circuit)?.name, asset:assetName(item.asset),
        watts:number(item.watts, "W"), notes:item.notes}, [item.asset, item.circuit])))], {installation:true}));
  }
  if (Array.isArray(planning.network)) {
    reports.set("network", report("Netzwerkplan", "cable", [section("network", "", [column("asset", "Gerät"), column("port", "Anschluss"),
      column("address", "IPv4 / CIDR"), column("vlan", "VLAN"), column("host", "Hostname"), column("notes", "Notizen")],
      installed(planning.network).map(item => record(item.id, {asset:assetName(item.asset), port:portName(item.port),
        address:item.address ? join([item.address, item.prefix], "/") : "", vlan:item.vlan, host:item.hostname, notes:item.notes}, [item.asset])))],
      {installation:true}));
  }
  const operations = snapshot.operations ?? {};
  if (Array.isArray(operations.loans)) {
    reports.set("loans", report("Ausleihen und Übergaben", "loan", [section("loans", "", [column("borrower", "Verantwortlich"), column("purpose", "Verwendungszweck"),
      column("status", "Status"), column("planned", "Vorgemerkt"), column("objects", "Objekte"), column("actual", "Ausgabe / Rückgabe", {optional:true}),
      column("evidence", "Protokolle", {optional:true})], operations.loans.map(item => record(item.id, {borrower:item.borrower, purpose:item.purpose,
        status:loanStatuses[item.status], planned:join([date(item.planned_start), date(item.planned_end)], " – "),
        objects:rows(item.items).map(row => assetName(row.asset)).join("\n"), actual:join([date(item.checked_out), date(item.checked_in)], " / "),
        evidence:join([item.handover_evidence, item.return_evidence], "\n")}, rows(item.items).map(row => row.asset))))]));
  }
  if (Array.isArray(operations.maintenance)) {
    reports.set("service", report("Wartung und Prüfungen", "wrench", [section("due", "Prüftermine", [column("asset", "Objekt"), column("kind", "Vorgang"),
      column("next", "Prüftermin"), column("responsible", "Verantwortlich")], rows(operations.due).map(item => record(item.id,
      {asset:assetName(item.asset), kind:serviceKinds[item.kind], next:date(item.next_due), responsible:item.responsible}, [item.asset]))),
    section("service", "Wartungsprotokolle", [column("date", "Datum"), column("asset", "Objekt"), column("kind", "Vorgang"), column("result", "Ergebnis"),
      column("person", "Ausgeführt durch"), column("notes", "Dokumentation"), column("defects", "Mängel", {optional:true}),
      column("measurements", "Messwerte", {optional:true}), column("actions", "Maßnahmen", {optional:true}), column("evidence", "Nachweis", {optional:true})],
      operations.maintenance.map(item => record(item.id, {date:date(item.performed), asset:assetName(item.asset), kind:serviceKinds[item.kind],
        result:serviceResults[item.result], person:item.person, notes:item.notes, defects:item.defects, measurements:item.measurements,
        actions:item.action_taken, evidence:item.evidence}, [item.asset])))], {landscape:true}));
  }
  if (Array.isArray(operations.procurement)) {
    reports.set("procurement", report("Beschaffung und Budget", "purchase", [section("purchases", "Beschaffungen", [column("name", "Bezeichnung"),
      column("quantity", "Stück"), column("status", "Status"), column("year", "Budgetjahr"), column("estimate", "Schätzung"),
      column("supplier", "Lieferant"), column("order", "Bestellnummer", {optional:true}), column("actual", "Tatsächliche Summe", {optional:true}),
      column("objects", "Inventar", {optional:true}), column("notes", "Begründung", {optional:true})], operations.procurement.map(item => {
      const details = item.details ?? {};
      return record(item.id, {name:item.title, quantity:item.quantity, status:purchaseStatuses[item.status], year:item.budget_year,
        estimate:currency(item.estimate_cents, item.currency), supplier:details.supplier, order:details.orderNumber,
        actual:currency(details.actualAmountCents, item.currency), objects:rows(item.assets).map(assetName).join("\n"), notes:details.reason}, rows(item.assets));
    })), section("budgets", "Budgets", [column("year", "Budgetjahr"), column("budget", "Budget"), column("planned", "Geschätzt"),
      column("committed", "Bestellt"), column("actual", "Tatsächlich"), column("unknown", "Ohne Preis")], rows(operations.budgets).map(item =>
      record(`${item.year}:${item.currency}`, {year:item.year, budget:currency(item.cents, item.currency), planned:currency(item.plannedCents, item.currency),
        committed:currency(item.committedCents, item.currency), actual:currency(item.actualCents, item.currency), unknown:item.unknown})))], {landscape:true}));
  }
  return reports;
}

const literalProtocolText = text => ({text,literal:true});

function addProtocolReports(reports,{document,register} = {}) {
  if (document) {
    const {id, day, title, type, status, target, project, revision, author, place, event, updated, updatedBy,
      notes, followUp, followUpOwner, checks, photos = [], web} = document;
    const raw = literalProtocolText;
    const fields = (key, heading, entries)=>section(key,heading,[column("field","Feld"),column("text","Angabe")],
      entries.filter(([,value])=>value != null && value !== "" && (typeof value !== "object" || value.text))
        .map(([label,value],index)=>record(String(index),{field:label,text:value})));
    const metadata = fields("protocol-meta","Protokolldaten",[
      ["Dokumenttitel",raw(title)],["Protokollart",protocolTypes[type].title],["Status",protocolStates[status]],
      ["Protokoll-ID",raw(id)],["Revision",revision],["Protokolldatum",displayProtocolDay(day)],["Erfasst von",raw(author)],
      ["Projekt",raw(project.name)],["Ort",raw(place)],["Veranstaltung",raw(event)],["Letzte Bearbeitung",formatEventTime(updated)],
      ["Zuletzt bearbeitet von",raw(updatedBy)],...(web ? [["Erfassungsweg","Prüfportal"]] : [])
    ]);
    const equipment = fields("protocol-target","Gerät / Inventarobjekt",target ? [
      ["Bezeichnung",raw(target.name)],["Gerätekennung",raw(target.label)],["Interne ID",raw(target.id)],
      ["Inventarnummer",raw(target.inventory)],["Hersteller",raw(target.maker)],["Modell",raw(target.model)],
      ["Seriennummer",raw(target.serial)],["Position",raw(target.place)],["DMX-Adresse",raw(target.dmx)],["DMX-Modus",raw(target.mode)]
    ] : []);
    const findings = section("protocol-findings","Prüfpunkte und Befunde",[
      column("name","Prüfpunkt"),column("result","Ergebnis"),column("text","Befund / Messwert")
    ],checks.map((check,index)=>record(String(index),{name:raw(check.item),result:protocolOutcomes[check.outcome],text:raw(check.notes)})));
    const followup = fields("protocol-summary","Zusammenfassung und Folgemaßnahmen",[
      ["Zusammenfassung",raw(notes)],["Folgemaßnahmen und Fristen",raw(followUp)],["Zuständig für Folgemaßnahmen",raw(followUpOwner)]
    ]);
    const pictures = section("protocol-photos","Fotos",[column("photo","Fotos mit Bildbeschreibung")],
      photos.map((photo,index)=>record(String(index),{photo:raw(photo.caption || localize("Foto")+" "+(index+1))})),{photos});
    reports.set("protocol",report("Protokoll","history",[metadata,equipment,findings,followup,pictures],
      {fileName:[localize(protocolTypes[type].title),target?.inventory || target?.label,id].filter(Boolean).join("_"),
        printDefaults:{project:project.name,signature:"Datum, Unterschrift"}}));
  }
  if (register?.length) {
    reports.set("protocol-register",report("Protokollübersicht","history",[
      section("protocol-register","",[
        column("date","Datum"),column("title","Protokoll"),column("type","Protokollart"),column("target","Protokollbezug"),
        column("status","Status"),column("issues","Mängel"),column("person","Erfasst von"),column("id","Protokoll-ID",{technical:true})
      ],register.map(entry=>record(entry.id,{date:displayProtocolDay(entry.day),title:literalProtocolText(entry.title),
        type:protocolTypes[entry.type].title,target:entry.target ? literalProtocolText(protocolTargetName(entry.target)) : "Allgemein",
        status:protocolStates[entry.status],issues:entry.issues,person:literalProtocolText(entry.author),id:entry.id})))
    ],{landscape:true,printDefaults:{project:""}}));
  }
}

export function createPrintSources(data, inventory, installation = "active", profileId) {
  const state = data?.state ?? data ?? {};
  const projectReports = rigReports(state,data?.profiles,inventory,installation,profileId,data?.stagePlanLink ?? null);
  addProtocolReports(projectReports,data?.protocolData);
  if (data?.dailyTestReport) {
    const item = data.dailyTestReport;
    projectReports.set("daily-test", report("RGBW- und Bewegungstest","history",[
      section("result","Testbericht",[column("field","Merkmal"),column("text","Ergebnis")],
        testReportFacts(item).map(([field,text],index)=>record(String(index),{field,text:literalProtocolText(text)}))),
      section("devices","Geräte",[
        column("name","Gerät"),column("address","DMX-Adresse",{technical:true}),column("model","Modell"),
        column("planned","Vorgesehen"),column("observed","Geänderte Testwerte")
      ],testReportDevices(item).map(({key,name,model,...values})=>record(key,{...values,name:literalProtocolText(name),model:literalProtocolText(model)})))
    ],{fileName:"Lichttest",
      printDefaults:{project:item.project, installation:item.installation, subtitle:testReportLimitation(item)}}));
  }
  if (data?.keyboard?.profile) {
    const {profile,mac}=data.keyboard;
    const rows=commandDefinitions.map(item=>record(item.id,{
      area:item.category,command:item.label,first:shortcutLabel(profile.bindings[item.id][0],mac),second:shortcutLabel(profile.bindings[item.id][1],mac)
    }));
    projectReports.set("keyboard",report("Tastaturbelegung","faders",[section("keyboard",profile.name,
      [column("area","Bereich"),column("command","Befehl"),column("first","Erste Belegung",{technical:true}),column("second","Zweite Belegung",{technical:true})],rows)]));
  }
  const log = state.eventLog;
  const events = keyed(log?.events);
  const records = rows(log?.records).map(row=>record(row.id,{
    event:events.get(row.event)?.title,date:formatEventTime(row.at),type:eventTypeName(row.type),outcome:eventOutcomeName(row.outcome),
    person:row.person,notes:row.description
  },[row.event,row.id]));
  const eventColumns = [column("event","Veranstaltung"),column("date","Zeitpunkt"),column("type","Vorgang"),column("outcome","Ergebnis"),
    column("person","Person"),column("notes","Dokumentation")];
  if (events.size) {
    projectReports.set("events",report("Veranstaltungsprotokolle","history",[
      section("events","Veranstaltungen",[column("title","Veranstaltung"),column("date","Datum"),column("place","Ort"),column("responsible","Verantwortlich")],
        [...events.values()].map(event=>record(event.id,{title:event.title,date:date(event.day),place:event.place,responsible:event.responsible}))),
      section("protocols","Vorgänge",eventColumns,records)
    ]));
    for (const [id,label,icon,type] of [["checklist","Lichttechnik-Check","check","check"],["incidents","Störungsberichte","alert","fault"]]) {
      const selected = new Set(rows(log.records).filter(row=>row.type===type).map(row=>row.id));
      projectReports.set(id,report(label,icon,[section(id,"",eventColumns,records.filter(row=>selected.has(row.key)))]));
    }
  }
  // Verlauf: everything that happened on this computer, with person and time.
  if (Array.isArray(data?.history)) {
    projectReports.set("history",report("Verlauf","history",[section("history","Verlauf",
      [column("time","Zeitpunkt"),column("who","Person"),column("area","Bereich"),column("type","Art"),column("entry","Eintrag",{weight:4})],
      data.history.map(entry=>record(entry.id,{time:entry.time,who:entry.who,area:entry.area,type:entry.type,entry:entry.message})))]));
  }
  return new Map([...projectReports,...inventoryReports(inventory,installation)]);
}

export function sourceSelection(data, selection) {
  const fixtures = rows((data?.state ?? data)?.fixtures);
  return new Set(Array.from(selection ?? data?.selection ?? [], item => typeof item === "number" ? fixtures[item]?.id : item?.id ?? item).filter(Boolean));
}

export function matchPrintRow(row, query) {
  return Object.values(row.values).some(value => String(value?.literal ? value.text ?? "" : value ?? "").toLocaleLowerCase("de").includes(query));
}

export function selectPrintRows(source, {mode = "all", query = "", selected = new Set(), context = new Set()} = {}) {
  const needle = query.trim().toLocaleLowerCase("de");
  return source.sections.map(part => ({...part, entries: part.entries.filter(row => {
    if (mode === "filtered") return matchPrintRow(row, needle);
    if (mode === "selected") return selected.has(`${part.id}/${row.key}`);
    if (mode === "context") return row.sources.some(id => context.has(id));
    return true;
  })}));
}

export function composePrintReport(document, source, parts, enabledColumns) {
  const visible = new Set(parts.flatMap(part => part.entries.map(row => row.key)));
  const sections = parts.flatMap(part => {
    if (part.photos) return enabledColumns.get(part.id)?.has("photo") ?
      part.entries.map((row,index)=>({title:index ? "" : part.title,
        image:{src:part.photos[Number(row.key)].src,alt:row.values.photo.text},caption:row.values.photo.text,photo:true})) : [];
    const graphic = part.graphic?.(document, visible, enabledColumns.get(part.id));
    if (graphic) return [{title:part.title, graphic}];
    if (!part.entries.length) return [];
    const columns = part.columns.filter(col => enabledColumns.get(part.id)?.has(col.key));
    if (!columns.length) return [];
    return [{title:part.title, columns:fitColumns(columns), rows:part.entries.map(row => columns.map(col => row.values[col.key] ?? ""))}];
  });
  if (!sections.length) sections.push({text:"Für diese Auswahl sind keine Daten vorhanden."});
  return {title:source.title, sections};
}

const shortColumns = new Set(["number", "universe", "address", "footprint", "revision", "quantity", "vlan", "fine", "offset", "year", "unknown", "issues"]);
const longColumns = new Set(["name", "description", "notes", "text", "ranges", "objects", "modelNames", "websites", "sources", "target", "a", "b"]);
const centeredColumns = new Set(["universe", "footprint", "revision", "quantity", "vlan", "fine", "offset", "unknown"]);

function fitColumns(columns) {
  const weights = columns.map(col => col.weight ?? (shortColumns.has(col.key) ? .65 : longColumns.has(col.key) ? 1.65 : 1));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return columns.map((col, index) => ({...col, width:weights[index] * 100 / total,
    align:centeredColumns.has(col.key) ? "center" : "left"}));
}
