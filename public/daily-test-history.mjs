import {localize} from "./i18n.mjs";
import {testReportCsv,testReportDate,testReportDevices,testReportFacts,testReportLimitation,testReportTitle} from "./daily-test-report.mjs";

export function mountDailyTestHistory(field, request, onPrint) {
  const dialog = field("daily-history-dialog");
  const list = field("daily-history-list");
  const message = field("daily-history-message");
  const details = field("daily-history-detail");
  const banner = field("daily-result-banner");
  const unsaved = new Map();
  let selected, latest, revision = 0;
  let saving;

  function notify(text) {
    message.textContent = localize(text);
  }
  function show(report) {
    selected = report;
    details.hidden = !report;
    if (!report) return;
    field("daily-report-facts").replaceChildren(...testReportFacts(report).flatMap(([label,value])=>{
      const name = document.createElement("dt"), data = document.createElement("dd");
      name.textContent = label;
      data.textContent = value;
      return [name,data];
    }));
    field("daily-report-limitation").textContent = testReportLimitation(report);
    field("daily-report-devices").replaceChildren(...testReportDevices(report).map(device=>{
      const row = document.createElement("tr");
      for (const value of [device.name, device.address, device.model, device.planned, device.observed]) {
        row.insertCell().textContent = value;
      }
      return row;
    }));
  }
  function saveState() {
    field("daily-history-retry").hidden = !unsaved.size || saving;
    if (unsaved.size) notify(saving?"Lichttest-Berichte werden lokal gespeichert …":"Lichttest-Berichte konnten nicht lokal gespeichert werden.");
  }
  function savePending() {
    if (saving || !unsaved.size) return saving;
    saving = Promise.resolve().then(async()=>{
      for (const [id,body] of unsaved) {
        await request("/light-test-history",{action:"save",body});
        unsaved.delete(id);
      }
      if (dialog.open) notify("");
    }).catch(()=>{ /* Reports can still be exported and retried in this session. */ })
      .finally(()=>{ saving = undefined; saveState(); });
    saveState();
    return saving;
  }
  async function read(id) {
    const token = ++revision;
    try {
      const report = unsaved.get(id) ?? await request("/light-test-history",{action:"read",body:id});
      if (token === revision && dialog.open) show(report);
    } catch (error) {
      if (token === revision && dialog.open) { show(null); notify(error.message); }
    }
  }
  async function open(preferred) {
    const token = ++revision;
    if (!dialog.open) dialog.showModal();
    list.disabled = true;
    show(preferred);
    notify("Lichttest-Historie wird geladen …");
    let stored = [];
    let errorMessage = "";
    try {
      stored = await request("/light-test-history",{action:"list"});
    } catch (error) { errorMessage = error.message; }
    if (token !== revision || !dialog.open) return;
    const entries = new Map(stored.map(report=>[report.id,report]));
    for (const item of unsaved.values()) entries.set(item.id,item);
    if (preferred) entries.set(preferred.id,preferred);
    const reports = [...entries.values()].sort((a,b)=>b.endedAt-a.endedAt);
    list.replaceChildren(...reports.map(report=>new Option(
      [testReportDate(report.endedAt),testReportTitle(report),report.project].join(" · "),report.id)));
    list.disabled = !reports.length;
    notify(errorMessage || (reports.length?"":"Keine Lichttest-Berichte aus den letzten 60 Tagen."));
    saveState();
    if (preferred) list.value = preferred.id;
    else if (reports.length) await read(list.value);
  }
  list.addEventListener("change",()=>{ notify(""); saveState(); void read(list.value); });
  field("daily-history").addEventListener("click",()=>void open());
  field("daily-report-open").addEventListener("click",()=>{ banner.hidden = true; void open(latest); });
  field("daily-report-dismiss").addEventListener("click",()=>{ banner.hidden = true; });
  field("daily-history-close").addEventListener("click",()=>dialog.close());
  field("daily-history-retry").addEventListener("click",()=>void savePending());
  field("daily-report-print").addEventListener("click",()=>{ if (selected) onPrint(selected); });
  field("daily-report-download").addEventListener("click",()=>{
    if (!selected) return;
    const url = URL.createObjectURL(new Blob([testReportCsv(selected)],{type:"text/csv;charset=utf-8"}));
    const time = new Date(selected.endedAt).toISOString().slice(0,19).replaceAll(":","-");
    Object.assign(document.createElement("a"),{href:url,download:`PGB-Light_Lichttest_${time}.csv`}).click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  return {
    add(report) {
      latest = report;
      unsaved.set(report.id,report);
      field("daily-result-title").textContent = testReportTitle(report);
      const changed = report.devices.filter(device=>device.observed.length).length;
      field("daily-result-text").textContent = localize(`Geänderte Testwerte bei ${changed} von ${report.devices.length} Geräten.`);
      banner.hidden = false;
      if (dialog.open) void open(report);
      void savePending();
    },
    flush:savePending
  };
}
