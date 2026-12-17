import {addPrintStand} from "./print-stand.mjs";
import {localize,startLocalization,uiLanguage} from "./i18n.mjs";
import {protocolTypes,protocolChecks,protocolDay,protocolOutcomes,protocolTargetName} from "./protocol-model.mjs";
import {mountProtocolPhotos} from "./protocol-photos.mjs";

/* Phone inspection form. The transport is pluggable: the local portal posts to /api/inspection,
   the HTTPS page on GitHub Pages relays through Firebase (see site/src/pruefung.mjs). */
let root;
let status;
let token = location.hash.slice(1);
let transport = localTransport;
const el = (tag,text) => Object.assign(document.createElement(tag),{textContent:text ?? ""});
const group = (tag,className,...children) => {
  const box = el(tag);
  box.className = className;
  box.append(...children);
  return box;
};
function notify(message,error=false) {
  delete status.dataset.localized;
  status.textContent = message;
  status.dataset.error = String(error);
}
function input(type,value,maxLength,required=false) {
  const control = el(type === "textarea" ? "textarea" : "input");
  if (type !== "textarea") control.type = type;
  control.value = value ?? "";
  if (maxLength) control.maxLength = maxLength;
  control.required = required;
  return control;
}
const field = (title,control) => group("label","",el("span",title),control);

async function send(action,form) { return transport(action,token,form); }

async function localTransport(action,token,form) {
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),25000);
  try {
    const response = await fetch("/api/inspection",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,token,form}),signal:controller.signal
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    return result;
  } finally { clearTimeout(timeout); }
}

function literal(tag,text) {
  const node = el(tag,text);
  node.dataset.localized = "";
  return node;
}

function complete(receipt,submission,target) {
  notify("Prüfprotokoll gespeichert.");
  const entry = group("div","inspection-receipt",el("h2","Protokoll-ID"),literal("code",receipt.id),
    el("p","Das Protokoll und die Fotos findest du in PGB Light unter Betrieb → Protokolle."));
  root.replaceChildren(entry);
  if (!submission) return;
  const summary = el("dl");
  for (const [label,value] of [
    ["Gerät / Inventarobjekt",target && protocolTargetName(target)],["Protokolldatum",submission.day],["Erfasst von",submission.author],
    ["Ort",submission.place],["Veranstaltung",submission.event],["Zusammenfassung",submission.notes],
    ["Folgemaßnahmen und Fristen",submission.followUp],["Zuständig für Folgemaßnahmen",submission.followUpOwner]
  ]) if (value) summary.append(el("dt",label),literal("dd",value));
  const printable = group("article","inspection-print",literal("h2",submission.title),summary);
  if (submission.checks.length) {
    printable.append(el("h3","Prüfpunkte und Befunde"));
    for (const check of submission.checks) printable.append(group("section","inspection-check",literal("strong",check.item),
      el("span",protocolOutcomes[check.outcome]),...(check.notes ? [literal("p",check.notes)] : [])));
  }
  if (submission.photos.length) printable.append(el("h3","Fotos"),mountProtocolPhotos({initial:submission.photos,editable:false}).element
    .querySelector(".pgb-protocol-photo-list"));
  const print = el("button","Protokoll drucken / PDF");
  print.type = "button";
  print.addEventListener("click",()=>{addPrintStand(document,printable);window.print();});
  root.append(printable,print);
}

function render({type,target,event:defaultEvent}) {
  const template = protocolTypes[type];
  document.querySelector("h1").textContent = template.title;
  if (target) {
    notify(protocolTargetName(target));
    status.dataset.localized = "";
  } else notify("Allgemeines Protokoll");
  const title = input("text",localize(template.title),140,true);
  const day = input("date",protocolDay(),null,true);
  const author = input("text","",120,true);
  author.autocomplete = "name";
  const place = input("text",target?.place,140);
  const event = input("text",defaultEvent,140);
  const notes = input("textarea","",7000);
  const followUp = input("textarea","",5000);
  const owner = input("text","",120);
  const checks = group("section","inspection-checks");
  const formError = el("p");
  formError.setAttribute("role","status");
  const submit = el("button","Protokoll speichern");
  submit.type = "submit";
  const add = el("button","Prüfpunkt hinzufügen");
  add.type = "button";
  function appendCheck(text) {
    const item = input("text",localize(text),180,true);
    const outcome = el("select");
    for (const [value,name] of Object.entries(protocolOutcomes)) outcome.add(Object.assign(el("option",name),{value}));
    const finding = input("textarea","",1500);
    const remove = el("button","Prüfpunkt entfernen");
    remove.type = "button";
    const row = group("div","inspection-check",field("Prüfpunkt",item),field("Ergebnis",outcome),field("Befund / Messwert",finding),remove);
    row.values = ()=>({item:item.value,outcome:outcome.value,notes:finding.value});
    remove.addEventListener("click",()=>{row.remove();add.disabled=false;});
    checks.append(row);
    add.disabled = checks.children.length >= 30;
  }
  add.addEventListener("click",()=>appendCheck(""));
  for (const item of protocolChecks(type,target)) appendCheck(item);
  let pending = false;
  const photos = mountProtocolPhotos({mobile:true,onBusy:busy=>{submit.disabled = busy || pending;}});
  const fields = group("fieldset","",
    group("div","inspection-fields",field("Dokumenttitel",title),field("Protokolldatum",day),field("Erfasst von",author),
      field("Ort",place),field("Veranstaltung",event)),el("h2","Prüfpunkte und Befunde"),checks,add,
    field("Zusammenfassung",notes),field("Folgemaßnahmen und Fristen",followUp),field("Zuständig für Folgemaßnahmen",owner),photos.element);
  const form = group("form","",fields,formError,submit);
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if (pending || submit.disabled) return;
    pending = fields.disabled = submit.disabled = true;
    formError.dataset.error = "false";
    formError.textContent = "Protokoll wird gespeichert …";
    try {
      const submission = {title:title.value,day:day.value,author:author.value,place:place.value,event:event.value,
        notes:notes.value,followUp:followUp.value,followUpOwner:owner.value,
        checks:[...checks.children].map(row=>row.values()),photos:photos.values()};
      const result = await send("submit",submission);
      complete(result,submission,target);
    } catch (error) {
      formError.dataset.error = "true";
      formError.textContent = error.name === "AbortError" ? "Das Prüfportal antwortet nicht. Die Eingaben sind noch im Formular." : error.message;
    } finally { pending = fields.disabled = submit.disabled = false; }
  });
  root.replaceChildren(form);
}

export function runInspection({send:customTransport,token:customToken}={}) {
  startLocalization(document);
  const help = document.querySelector("[data-inspection-help]");
  if (help) {
    const url = new URL(help.href);
    url.searchParams.set("lang",uiLanguage);
    help.href = url.href;
  }
  root = document.querySelector("#inspection-form");
  status = document.querySelector("#inspection-status");
  if (customTransport) transport = customTransport;
  if (customToken !== undefined) token = customToken;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notify("Öffne einen Prüf-Link aus PGB Light oder scanne den zugehörigen QR-Code.",true);
  else send("open").then(result=>result.receipt ? complete(result.receipt) : render(result)).catch(error=>notify(error.message,true));
}

if (document.querySelector('meta[name="pgb-inspection"][content="local"]')) runInspection();
