import {uiLocale} from "./i18n.mjs";

export const protocolTypes = {
  inspection:{title:"Geräteprüfung",checks:[
    "Gehäuse, Schutzabdeckungen und Befestigung", "Anschlussleitungen und Steckverbinder", "Sicherung und Montageposition",
    "Bedienelemente, Signal und Grundfunktionen", "Gerätespezifische Prüfpunkte laut Hersteller"]},
  maintenance:{title:"Wartungsprotokoll",checks:[
    "Ausgangszustand und Wartungsanlass", "Arbeiten nach Herstellervorgabe", "Verwendete Teile oder Betriebsmittel",
    "Zustand nach der Wartung", "Erforderliche Nachprüfung"]},
  event:{title:"Veranstaltungsprotokoll",checks:[
    "Aufbau und Sichtkontrolle", "Lichttechnik-Check vor Beginn", "Lichtshow und Ausgabe während der Veranstaltung",
    "Besondere Vorkommnisse", "Abbau, Rückgabe und Abschluss"]},
  handover:{title:"Übergabeprotokoll",checks:[
    "Übergebene Technik und Unterlagen", "Aktuelle Konfiguration", "Bekannte Mängel und Einschränkungen",
    "Offene Aufgaben, Zuständigkeiten und Fristen"]},
  fault:{title:"Störungsprotokoll",checks:[
    "Beobachtung, Zeitpunkt und betroffene Funktionen", "Unmittelbare Maßnahmen", "Ursachenprüfung",
    "Wiederholungsprüfung und weiterer Handlungsbedarf"]},
  general:{title:"Allgemeines Protokoll",checks:[]}
};
export const protocolStates = {draft:"Entwurf",recorded:"Dokumentiert"};
export const protocolOutcomes = {open:"Offen",ok:"In Ordnung",issue:"Mangel",skipped:"Nicht geprüft",na:"Nicht zutreffend"};

export function protocolChecks(type,target) {
  const checks = protocolTypes[type].checks;
  if (!target || type !== "inspection") return checks;
  if (target.assetKind === "cable") return ["Leitungsmantel, Stecker und Zugentlastung","Kennzeichnung und vorgesehener Einsatz",
    "Prüfnachweis und Messwerte","Verbleib oder Austauschbedarf"];
  const topics = new Set(target.topics);
  const code = target.code;
  return [...checks,
    ...(topics.has("movement") || ["M","MW","MS","MB","MH"].includes(code) ?
      ["Bewegungsbereich, mechanische Freigängigkeit und konfigurierte Grenzen"] : []),
    ...(topics.has("fog") || ["H","N","FN","SN","CF"].includes(code) ?
      ["Vorgeschriebenes Fluid, Dichtheit und Abstände laut Hersteller","Lüftung und Abstimmung mit dem Veranstaltungsort"] : [])];
}

const calendar = new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"});
const displayDate = new Intl.DateTimeFormat(uiLocale,{timeZone:"UTC",dateStyle:"medium"});
export function protocolDay(now = new Date()) {
  const values = Object.fromEntries(calendar.formatToParts(now).map(({type,value})=>[type,value]));
  return `${values.year}-${values.month}-${values.day}`;
}
export function displayProtocolDay(day) {
  return displayDate.format(new Date(day + "T00:00:00Z"));
}
export function protocolTargetName(target) {
  if (!target) return "Allgemein";
  return [...new Set([target.label,target.name,target.inventory].filter(Boolean))].join(" · ");
}
