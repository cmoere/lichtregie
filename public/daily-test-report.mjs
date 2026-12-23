import {dailyTestDuration, dailyTestPhase} from "./daily-light-test.mjs";
import {localize, uiLocale} from "./i18n.mjs";

export const dailyPhaseLabels = ["Rot","Grün","Blau","Weiß","Bewegung"];
const roles = {red:"Rot",green:"Grün",blue:"Blau",white:"Weiß",pan:"Pan",tilt:"Tilt"};
const outcomes = {complete:"Abgeschlossen",cancelled:"Abgebrochen",interrupted:"Unterbrochen",error:"Ausgabefehler"};
const formatDate = new Intl.DateTimeFormat(uiLocale, {dateStyle:"short", timeStyle:"medium", timeZone:"Europe/Berlin"});
const formatDuration = new Intl.NumberFormat(uiLocale, {maximumFractionDigits:1});

export function testReportTitle({physical,outcome}) {
  return localize(physical?"Anlagentest":"Lichttest-Vorschau") + " · " + localize(outcomes[outcome]);
}

export const testReportDate = time => formatDate.format(time);

export function collectTestFrame(run, frames, elapsed) {
  const phase = dailyTestPhase(elapsed);
  run.phases.add(phase.phase);
  if (run.physical) run.acknowledged++;
  for (const [index, fixture] of run.plan.entries()) {
    const frame = frames[fixture.universe], baseline = run.baseline[fixture.universe];
    if (!frame || !baseline) continue;
    const controls = fixture.colors.filter(channel => channel.role === phase.role);
    if (phase.phase === 4) controls.push(...fixture.axes);
    for (const {role,slot,fine} of controls) {
      if (frame[slot] !== baseline[slot] || (fine !== null && frame[fine] !== baseline[fine])) {
        run.devices[index].observed.add(role);
      }
    }
  }
}

export function makeTestReport(run, outcome, elapsed, {baseline = false, reason = ""} = {}) {
  return {id:run.id, physical:run.physical, automatic:run.automatic, project:run.project,
    installation:run.installation, startedAt:run.startedAt, endedAt:Date.now(), duration:Math.max(0,Math.round(elapsed)),
    outcome, reason, baseline, acknowledged:run.acknowledged, phases:[...run.phases].sort(),
    devices:run.devices.map(({observed,...device})=>({...device,observed:[...observed]}))};
}

export const testReportAddress = ({universe,start}) => `U${String(universe).padStart(2,"0")}:${String(start).padStart(3,"0")}`;
export const testReportDevices = report => report.devices.map(device=>({
  key:device.id, name:device.name, address:testReportAddress(device), model:device.model,
  planned:device.planned.map(role=>localize(roles[role])).join(", "),
  observed:device.observed.map(role=>localize(roles[role])).join(", ") || localize("Keine Änderung")
}));

export function testReportFacts(report) {
  const observed = report.devices.filter(device=>device.observed.length).length;
  return [
    ["Ergebnis",testReportTitle(report)], ["Projekt",report.project], ["Installation",report.installation],
    ["Start",testReportDate(report.startedAt)], ["Ende",testReportDate(report.endedAt)],
    ["Dauer",`${formatDuration.format(report.duration/1000)} s / ${dailyTestDuration/1000} s`],
    ["Auslösung",localize(report.automatic?"Automatisch":"Manuell")],
    ["Durchlaufene Phasen",report.phases.map(phase=>localize(dailyPhaseLabels[phase])).join(", ") || localize("Keine")],
    ["Geräte mit geänderten Testwerten",`${observed} / ${report.devices.length}`],
    ...(report.physical ? [["Vom DMX-Dienst bestätigte Testframes",String(report.acknowledged)],
      ["Blackout-Ausgangswerte",localize(report.baseline?"Erneut übertragen":"Rückkehr im Testbericht nicht bestätigt")]] : []),
    ...(report.reason ? [["Grund",localize(report.reason)]] : [])
  ].map(([label,value])=>[localize(label),value]);
}

export const testReportLimitation = report => localize(report.physical ?
  "Der Bericht belegt die Übertragung durch den lokalen DMX-Dienst. Prüfe die Reaktion der Scheinwerfer vor Ort." :
  "Die Vorschau verwendet berechnete Werte. Es werden keine DMX-Frames ausgegeben.");

export function testReportCsv(report) {
  const cell = value => {
    const text = String(value ?? "");
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/u.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"','""') + '"';
  };
  return "\ufeff" + [
    ...testReportFacts(report), [testReportLimitation(report)], [],
    ["Gerät","DMX-Adresse","Modell","Vorgesehen","Geänderte Testwerte"].map(label=>localize(label)),
    ...testReportDevices(report).map(({name,address,model,planned,observed})=>[name,address,model,planned,observed])
  ].map(row=>row.map(cell).join(";")).join("\r\n");
}
