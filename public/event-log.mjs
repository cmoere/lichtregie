import {uiLocale} from "./i18n.mjs";
const types = Object.freeze({check:"Technikcheck",handover:"Dienstübergabe",fault:"Störung",note:"Veranstaltungsnotiz"});
const outcomes = Object.freeze({open:"Offen",ok:"Geprüft",issue:"Mangel dokumentiert",done:"Erledigt"});
const dateFormat = new Intl.DateTimeFormat(uiLocale,{dateStyle:"short",timeStyle:"medium",timeZone:"Europe/Berlin"});
const text = (value,limit) => typeof value === "string" ? value.trim().slice(0,limit) : "";
const id = value => typeof value === "string" && /^[\da-f-]{36}$/i.test(value);
const iso = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : "";
const day = value => {
  const clean = text(value,10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return "";
  const time = new Date(clean+"T00:00:00Z");
  return Number.isFinite(time.valueOf()) && time.toISOString().slice(0,10)===clean ? clean : "";
};

// Local all-day calendar file. Keep internal records and contact details in PGB Light.
export function calendarFile(event,now=new Date()) {
  const date=day(event.day);
  if (!date || !id(event.id)) return null;
  const encode=value=>String(value??"").replaceAll("\\","\\\\").replace(/\r\n?|\n/g,"\\n").replace(/[,;]/g,"\\$&");
  const next=new Date(date+"T00:00:00Z");
  next.setUTCDate(next.getUTCDate()+1);
  const bytes=new TextEncoder();
  function fold(line) {
    let count=0,result="";
    for (const point of line) {
      const length=bytes.encode(point).length;
      if (count+length>75) {result+="\r\n ";count=1;}
      count+=length;
      result+=point;
    }
    return result;
  }
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//PGB Light//Events//DE","BEGIN:VEVENT",
    "UID:"+event.id+"@pgb-light.local","DTSTAMP:"+now.toISOString().replace(/[-:]|\.\d{3}/g,""),
    "DTSTART;VALUE=DATE:"+date.replaceAll("-",""),"DTEND;VALUE=DATE:"+next.toISOString().slice(0,10).replaceAll("-",""),
    "SUMMARY:"+encode(event.title),"LOCATION:"+encode(event.place),"END:VEVENT","END:VCALENDAR",""].map(fold).join("\r\n");
}

export function normalizeEventLog(value) {
  const events = (Array.isArray(value?.events)?value.events:[]).slice(0,100).flatMap(event=>{
    const title = text(event?.title,100);
    if (!title || !id(event.id)) return [];
    return [{id:event.id,title,day:day(event.day),responsible:text(event.responsible,100),place:text(event.place,100)}];
  });
  const eventIds = new Set(events.map(event=>event.id));
  const records = (Array.isArray(value?.records)?value.records:[]).slice(0,1000).flatMap(row=>{
    const at = iso(row?.at);
    const description = text(row?.description,1800);
    if (!at || !description || !id(row.id) || !eventIds.has(row.event) || !Object.hasOwn(types,row.type) || !Object.hasOwn(outcomes,row.outcome)) return [];
    return [{id:row.id,event:row.event,at,type:row.type,outcome:row.outcome,description,person:text(row.person,100)}];
  });
  return {events,records,active:eventIds.has(value?.active)?value.active:null};
}

export const eventTypeName = type=>types[type];
export const eventOutcomeName = outcome=>outcomes[outcome];
export const formatEventTime = time=>dateFormat.format(new Date(time));

function element(tag, label = "") {
  const node = document.createElement(tag);
  node.textContent = label;
  return node;
}
function action(label, callback) {
  const button = element("button",label);
  button.type = "button";
  button.addEventListener("click",callback);
  return button;
}
function detailsTable(columns,rows) {
  const wrap = element("div");
  wrap.className = "pgb-event-table";
  const table = element("table");
  const heading = table.createTHead().insertRow();
  for (const column of columns) {
    const cell = element("th",column);
    cell.scope = "col";
    heading.append(cell);
  }
  const body = table.createTBody();
  for (const list of rows) {
    const row = body.insertRow();
    for (const value of list) row.insertCell().append(value ?? "");
  }
  wrap.append(table);
  return wrap;
}

export function mountEvents(container,{data,change,form,openPrint}) {
  let selected = null;
  let filter = "";
  const inputOptions = {required:true,maxLength:100};
  function render(nextType) {
    if (typeof nextType === "string") filter = nextType;
    const eventLog = data() || normalizeEventLog();
    const displayed = eventLog.events.find(item=>item.id===(selected || eventLog.active)) || eventLog.events.at(-1);
    const controls = element("div");
    controls.className = "pgb-overview-actions";
    container.replaceChildren(controls);
    if (eventLog.events.length<100) controls.append(action("Veranstaltung anlegen",()=>editEvent()));
    if (!displayed) {
      container.append(element("p","Lege eine Veranstaltung an, um Technikchecks, Störungen und Übergaben zu protokollieren."));
      return;
    }
    const combo = element("select");
    combo.setAttribute("aria-label","Veranstaltung");
    combo.replaceChildren(...eventLog.events.map(item=>new Option(item.title+(item.id===eventLog.active ? " · Aktiv" : ""),item.id)));
    combo.value = displayed.id;
    combo.addEventListener("change",()=>{selected=combo.value;render();});
    controls.prepend(combo);
    controls.append(action("Bearbeiten",()=>editEvent(displayed)),action(displayed.id===eventLog.active ? "Veranstaltung abschließen" : "Als aktiv setzen",()=>{
      change({...eventLog,active:displayed.id===eventLog.active ? null : displayed.id});
      render();
    }));
    if(eventLog.events.length<100)controls.append(action("Als Vorlage verwenden",()=>editEvent(displayed,true)));
    if(displayed.day)controls.append(action("Kalenderdatei (.ics)",()=>{
      const content=calendarFile(displayed);
      if(!content)return;
      const link=element("a");
      link.href=URL.createObjectURL(new Blob([content],{type:"text/calendar;charset=utf-8"}));
      link.download="PGB-Light-"+displayed.day+".ics";
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),5000);
    }));
    const heading = element("h3",displayed.title);
    const summary = element("p",[displayed.day.split("-").reverse().join("."),displayed.place,displayed.responsible].filter(Boolean).join(" · "));
    const recordControls = element("div");
    recordControls.className = "pgb-overview-actions";
    if (eventLog.records.length<1000) recordControls.append(action(filter ? types[filter]+" erfassen" : "Protokolleintrag erfassen",()=>addRecord(displayed,filter)));
    recordControls.append(action("Druckvorschau",()=>openPrint({report:filter==="check" ? "checklist" : filter==="fault" ? "incidents" : "events",selection:[displayed.id]})));
    const category = element("select");
    category.setAttribute("aria-label","Protokoll filtern");
    category.replaceChildren(new Option("Alle Vorgänge",""),...Object.entries(types).map(([key,title])=>new Option(title,key)));
    category.value = filter;
    category.addEventListener("change",()=>render(category.value));
    recordControls.append(category);
    const records = eventLog.records.filter(row=>row.event===displayed.id && (!filter || row.type===filter)).slice().reverse();
    container.append(heading,summary,recordControls,records.length ? detailsTable(["Zeitpunkt","Vorgang","Ergebnis","Person","Dokumentation"],
      records.map(row=>[formatEventTime(row.at),types[row.type],outcomes[row.outcome],row.person,row.description]))
      : element("p","Für diese Auswahl sind noch keine Vorgänge dokumentiert."));
  }
  function editEvent(event,copy=false) {
    form(event && !copy?"Veranstaltung bearbeiten":"Veranstaltung anlegen",[
      ["title","Veranstaltungsname",event?.title,inputOptions],
      ["day","Datum",copy ? "" : event?.day,{type:"date"}],
      ["place","Ort",event?.place,{maxLength:100}],
      ["responsible","Verantwortlich",event?.responsible,{maxLength:100}]
    ],values=>{
      if (!values.title.trim()) throw Error("Gib einen Veranstaltungsnamen ein.");
      const log = data() || normalizeEventLog();
      const entry = {...values,id:copy ? crypto.randomUUID() : event?.id || crypto.randomUUID()};
      selected = entry.id;
      change({...log,events:event && !copy ? log.events.map(item=>item.id===event.id ? entry : item) : [...log.events,entry]});
      render();
    });
  }
  function addRecord(event,preset,description = "") {
    form("Protokolleintrag erfassen",[
      ["type","Vorgang",preset || "check",Object.entries(types)],
      ["outcome","Dokumentiertes Ergebnis","open",Object.entries(outcomes)],
      ["person","Bearbeitet durch",event.responsible,inputOptions],
      ["description","Dokumentation",description.slice(0,1800),{required:true,maxLength:1800}]
    ],values=>{
      if (!values.person.trim() || !values.description.trim()) throw Error("Erfasse die verantwortliche Person und die Dokumentation.");
      const log = data();
      const entry = {...values,id:crypto.randomUUID(),event:event.id,at:new Date().toISOString()};
      change({...log,records:[...log.records,entry]});
      render();
    });
  }
  return {render, draftFromTeam(description, type = "handover") {
    const log = data(), event = log?.events.find(row => row.id === log.active) || log?.events.at(-1);
    if (!event) throw Error("Lege zuerst eine Veranstaltung an, der du die Übergabe zuordnen kannst.");
    if (description.length > 1800) throw Error("Die Übergabe ist zu lang für einen einzelnen Protokolleintrag. Lade die vollständige Übergabe herunter.");
    addRecord(event, type === "check" ? "check" : "handover", description);
  }};
}
