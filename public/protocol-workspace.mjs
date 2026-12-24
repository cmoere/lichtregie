import {ask} from "./ask-dialog.mjs";
import {attachIcon} from "./icons.mjs";
import {localize} from "./i18n.mjs";
import {protocolTypes,protocolStates,protocolOutcomes,protocolChecks,protocolDay,displayProtocolDay,protocolTargetName} from "./protocol-model.mjs";
import {mountInspectionControls} from "./inspection-controls.mjs";
import {mountProtocolPhotos} from "./protocol-photos.mjs";
import {attachPhonePhoto} from "./phone-photo.mjs";

const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const group = (tag, className, ...children) => {
  const node = el(tag,null,className);
  node.append(...children);
  return node;
};
const literal = (tag, text) => {
  const node = el(tag,text);
  node.dataset.localized = "";
  return node;
};
const button = (label, action, icon) => {
  const control = el("button",label);
  control.type = "button";
  if (icon) attachIcon(control,icon);
  control.addEventListener("click",action);
  return control;
};
const options = (select, entries, value) => {
  select.replaceChildren(...entries.map(([key,label,raw])=>{
    const option = raw ? literal("option",label) : el("option",label);
    option.value = key;
    return option;
  }));
  select.value = value;
};
const label = (title, control) => group("label","pgb-protocol-field",el("span",title),control);
const field = (type, value, maxLength, required = false) => {
  const control = el(type === "textarea" ? "textarea" : "input");
  if (type !== "textarea") control.type = type;
  else control.rows = 3;
  if (maxLength) control.maxLength = maxLength;
  control.value = value ?? "";
  control.required = required;
  return control;
};
const selectFrom = (entries,value) => {
  const control = el("select");
  options(control,entries,value);
  return control;
};
const choices = Object.entries(protocolTypes).map(([id,{title}])=>[id,title]);
const scopeKey = target => target ? target.kind + ":" + target.id : "";
const generalOptions = [["","Alle Protokolle"],["general","Allgemeine Protokolle"]];

export function mountProtocols(host,{inventory, getContext, openPrint, signIn, portal, openExternal}) {
  const request = (action,body) => inventory("protocol-" + action,body);
  const scope = selectFrom(generalOptions,"");
  const kind = selectFrom([["","Alle Protokollarten"],...choices],"");
  const query = field("search","",160);
  const announcement = el("p",null,"pgb-protocol-status");
  announcement.setAttribute("role","status");
  const listing = el("div",null,"pgb-protocol-results");
  const add = button("Neues Protokoll",()=>openEditor(),"plus");
  const printList = button("Liste drucken / als PDF speichern",()=>print(),"print");
  const login = button("Inventarzugang öffnen",signIn,"team");
  login.hidden = true;
  const previous = button("Vorherige Seite",()=>load(page-1));
  const next = button("Nächste Seite",()=>load(page+1));
  const pageInfo = el("span");
  const paging = group("div","pgb-protocol-actions",previous,pageInfo,next);
  const reload = button("Neu laden",()=>open(),"history");
  const inspection = mountInspectionControls({inventory,portal,openExternal,selectAsset:open});
  const share = button("Prüf-Link und QR-Code",()=>inspection.share({
    target:targets.get(scope.value),project:context.project,type:kind.value,event:context.event
  }),"qr");
  const scan = button("QR-Code scannen",()=>inspection.scan(targets),"find");
  const dialog = el("dialog",null,"pgb-protocol-editor");
  dialog.setAttribute("aria-labelledby","pgb-protocol-editor-title");
  host.replaceChildren(
    group("div","pgb-protocol-actions",add,share,scan,printList,reload,login),
    group("div","pgb-protocol-fields",label("Protokollbezug",scope),label("Protokollart",kind),label("Protokolle suchen",query)),
    announcement,listing,paging,dialog,inspection.dialog
  );
  let targets = new Map();
  let context;
  let access;
  let current = [];
  let page = 1;
  let loadId = 0;
  let openId = 0;
  let timer;
  let editor;
  let recordRequest = 0;
  let resultsReady = false;

  function setStatus(message,error = false) {
    announcement.textContent = message;
    announcement.dataset.error = String(error);
  }
  function controls() {
    add.disabled = !access?.capabilities.includes("protocol-save");
    share.disabled = !access?.capabilities.includes("inspection-issue");
    scan.disabled = !access?.role;
    printList.disabled = !resultsReady || !current.length;
    login.hidden = Boolean(access?.role);
  }
  function resetResults() {
    current = [];
    resultsReady = false;
    listing.replaceChildren();
    paging.hidden = true;
    controls();
  }
  function presentTargets(selection, fallback) {
    if (selection && !targets.has(selection) && fallback) targets.set(selection,fallback);
    options(scope,[...generalOptions,...[...targets].map(([key,target])=>[key,protocolTargetName(target),true])],
      targets.has(selection) || selection === "general" ? selection : "");
  }

  async function open(preferred) {
    const generation = ++openId;
    ++loadId;
    ++recordRequest;
    clearTimeout(timer);
    access = null;
    resetResults();
    login.hidden = true;
    setStatus("Protokolle werden geladen …");
    let display = scope.value;
    const fallback = targets.get(display);
    try {
      const snapshot = await inventory("snapshot");
      if (generation !== openId) return;
      access = snapshot.access;
      context = getContext(snapshot);
      targets = new Map([
        ...snapshot.assets.map(item=>({kind:"asset",id:item.id,label:item.label,inventory:item.inventory,assetKind:item.kind,code:item.code,
          name:item.data.name || item.data.model || item.label})),
        ...context.fixtures
      ].sort((a,b)=>protocolTargetName(a).localeCompare(protocolTargetName(b),undefined,{numeric:true}))
        .map(target=>[scopeKey(target),target]));
      let preferredTarget = preferred;
      if (preferred?.kind === "fixture") preferredTarget = context.byFixture.get(preferred.id) ?? preferred;
      if (preferredTarget) {
        display = scopeKey(preferredTarget);
        kind.value = "";
        query.value = "";
      }
      presentTargets(display,preferredTarget || fallback);
      await load();
    } catch (error) {
      if (generation === openId) {
        if (error.status === 403) {
          targets.clear();
          presentTargets("");
        }
        controls();
        setStatus(error.message,true);
      }
    }
  }

  async function load(requestedPage = 1) {
    if (!access?.role) return;
    const serial = ++loadId;
    setStatus("Protokolle werden geladen …");
    resetResults();
    const target = targets.get(scope.value);
    const filter = scope.value === "general" ? "general" : target && {...target,project:target.project ?? context.project.id};
    try {
      const answer = await request("list",{scope:filter,type:kind.value,query:query.value,page:requestedPage});
      if (serial !== loadId) return;
      ({entries:current,page} = answer);
      resultsReady = true;
      showList(answer.more);
    } catch (error) {
      if (serial !== loadId) return;
      if (error.status === 403) access = null;
      controls();
      setStatus(error.message,true);
    }
  }

  function showList(more) {
    controls();
    setStatus(current.length ? "" : "Keine Protokolle für diese Auswahl.");
    if (!current.length) return;
    const columns = ["Datum","Protokoll","Protokollbezug","Status","Erfasst von"];
    const header = group("tr","",...columns.map(title=>{
      const cell = el("th",title);
      cell.scope = "col";
      return cell;
    }));
    const rows = current.map(entry=>{
      const title = button(entry.title,()=>read(entry.id));
      title.dataset.localized = "";
      const subtitle = el("small",protocolTypes[entry.type].title);
      const state = el("span",protocolStates[entry.status]);
      return group("tr","",literal("td",displayProtocolDay(entry.day)),group("td","",title,subtitle),
        entry.target ? literal("td",protocolTargetName(entry.target)) : el("td","Allgemein"),
        group("td","",state,...(entry.issues ? [el("small",`${entry.issues} ${entry.issues === 1 ? "Mangel" : "Mängel"}`,"pgb-protocol-issue")] : [])),literal("td",entry.author));
    });
    listing.replaceChildren(group("table","",group("thead","",header),group("tbody","",...rows)));
    previous.disabled = page === 1;
    next.disabled = !more;
    pageInfo.textContent = `Seite ${page}`;
    paging.hidden = page === 1 && !more;
  }

  async function read(id) {
    const generation = ++recordRequest;
    setStatus("Protokoll wird geöffnet …");
    try {
      const saved = await request("get",{id});
      if (generation !== recordRequest || dialog.open) return;
      setStatus("");
      openEditor(saved);
    } catch (error) {
      if (generation === recordRequest) setStatus(error.message,true);
    }
  }

  function openEditor(saved) {
    ++recordRequest;
    const editable = access.capabilities.includes("protocol-save");
    const checks = el("div",null,"pgb-protocol-checks");
    const notice = el("p",null,"pgb-protocol-status");
    notice.setAttribute("role","status");
    function message(text,error = false) {
      notice.textContent = text;
      notice.dataset.error = String(error);
    }
    const selectedTarget = saved ? saved.target : targets.get(scope.value);
    const target = selectFrom([["","Allgemein"],...[...targets].map(([key,item])=>[key,protocolTargetName(item),true])],scopeKey(selectedTarget));
    const type = el("select");
    const title = field("text",saved?.title,140,true);
    const date = field("date",saved?.day || protocolDay(),null,true);
    const author = field("text",saved?.author ?? access.account?.username,120);
    const place = field("text",saved?.place,140);
    const event = field("text",saved?.event ?? context.event,140);
    const status = selectFrom(Object.entries(protocolStates),saved?.status || "draft");
    const notes = field("textarea",saved?.notes,7000);
    const followUp = field("textarea",saved?.followUp,5000);
    const owner = field("text",saved?.followUpOwner,120);
    let activeType;
    let previousTemplate = [];
    let pending = false;
    let preparingPhotos = false;
    let dirty = false;
    let cachedRequest;
    const writable = group("fieldset","pgb-protocol-form-fields");
    const heading = el("h3",saved ? "Protokoll" : "Neues Protokoll");
    heading.id = "pgb-protocol-editor-title";
    const reference = el("p",null,"pgb-protocol-reference");
    const identity = el("p",null,"pgb-protocol-reference");
    const form = group("form","pgb-protocol-form");
    const close = button("Schließen",()=>leave(),"close");
    const printOne = button("Druckvorschau / PDF",()=>print(),"print");
    const copy = el("button","Als Kopie speichern");
    attachIcon(copy,"plus");
    copy.hidden = true;
    copy.type = "submit";
    const save = el("button","Protokoll speichern");
    attachIcon(save,"save");
    save.type = "submit";
    save.hidden = !editable;
    const addCheck = button("Prüfpunkt hinzufügen",()=>{appendCheck();change();},"plus");
    const photos = mountProtocolPhotos({initial:saved?.photos,editable,onChange:change,
      onBusy:busy=>{preparingPhotos=busy;updateActions();}});
    const photoInput = editable && photos.element.querySelector("input[type=file]");
    if (photoInput) attachPhonePhoto(photoInput,{kind:"protocol"});
    function onlyValidTypes(wanted) {
      const hasTarget = saved ? Boolean(saved.target) : Boolean(target.value);
      const available = hasTarget ? choices : choices.filter(([id])=>!["inspection","maintenance"].includes(id));
      options(type,available,available.some(([id])=>id===wanted) ? wanted : hasTarget ? "inspection" : "general");
    }
    function appendCheck(check) {
      const item = field("text",check?.item,180,true);
      const result = selectFrom(Object.entries(protocolOutcomes),check?.outcome || "open");
      const finding = field("textarea",check?.notes,1500);
      finding.rows = 2;
      const remove = button("Prüfpunkt entfernen",()=>{
        row.remove();
        checkControls();
        change();
      },"close");
      const row = group("div","pgb-protocol-check",label("Prüfpunkt",item),label("Ergebnis",result),label("Befund / Messwert",finding),...(editable ? [remove] : []));
      row.values = ()=>({item:item.value,outcome:result.value,notes:finding.value});
      checks.append(row);
      checkControls();
    }
    function checkControls() {
      addCheck.disabled = checks.children.length >= 30;
    }

    function chooseTemplate(initial = false) {
      const template = protocolTypes[type.value];
      const items = protocolChecks(type.value,targets.get(target.value)).map(item=>localize(item));
      if (!title.value.trim() || title.value === localize(protocolTypes[activeType]?.title)) title.value = localize(template.title);
      const hasOwnChecks = [...checks.children].some((row,index)=>{
        const value = row.values();
        return value.notes || value.outcome !== "open" || value.item !== previousTemplate[index];
      }) || checks.children.length !== previousTemplate.length;
      if (initial || !hasOwnChecks) {
        checks.replaceChildren();
        for (const item of items) appendCheck({item});
        previousTemplate = items;
        checkControls();
      }
      activeType = type.value;
    }

    function header() {
      identity.replaceChildren(...(saved ? [el("span","Protokoll-ID"),literal("code",saved.id),
        el("span","Revision"),literal("code",String(saved.revision))] : []));
      const equipment = saved ? saved.target : targets.get(target.value);
      if (equipment) reference.replaceChildren(el("span","Gerät / Inventarobjekt"),literal("span",protocolTargetName(equipment)));
      else reference.replaceChildren(el("span","Allgemeines Protokoll"));
    }

    function updateActions() {
      printOne.disabled = pending || preparingPhotos || dirty || !saved;
      save.disabled = pending || preparingPhotos || !dirty;
      copy.disabled = pending || preparingPhotos;
      close.disabled = pending || preparingPhotos;
      author.required = status.value === "recorded";
    }
    function change() {
      dirty = true;
      message("Ungespeicherte Änderungen.");
      updateActions();
    }
    async function leave() {
      if (pending || preparingPhotos) return;
      if (!dirty || await ask(localize("Ungespeicherte Änderungen am Protokoll verwerfen?"))) dialog.close();
    }

    onlyValidTypes(saved?.type || kind.value);
    if (saved) {
      activeType = saved.type;
      previousTemplate = protocolChecks(activeType,targets.get(target.value)).map(item=>localize(item));
      for (const check of saved.checks) appendCheck(check);
    } else chooseTemplate(true);
    header();
    const onCancel = e=>{e.preventDefault();leave();};
    dialog.addEventListener("cancel",onCancel);
    dialog.addEventListener("close",()=>{
      dialog.removeEventListener("cancel",onCancel);
      editor = null;
    },{once:true});
    target.addEventListener("change",()=>{
      onlyValidTypes(activeType);
      chooseTemplate();
      header();
    });
    type.addEventListener("change",()=>chooseTemplate());
    form.addEventListener("input",change);
    form.addEventListener("change",change);
    writable.disabled = !editable;
    writable.append(group("div","pgb-protocol-fields",
      ...(saved ? [] : [label("Protokollbezug",target)]),label("Protokollart",type),label("Status",status),
      label("Dokumenttitel",title),label("Protokolldatum",date),label("Erfasst von",author),label("Ort",place),label("Veranstaltung",event)),
      el("h4","Prüfpunkte und Befunde"),checks,...(editable ? [addCheck] : []),
      label("Zusammenfassung",notes),label("Folgemaßnahmen und Fristen",followUp),label("Zuständig für Folgemaßnahmen",owner),
      photos.element);
    form.append(heading,identity,reference,writable,notice,group("div","pgb-protocol-actions",save,copy,printOne,close));
    dialog.replaceChildren(form);
    editor = {print(){
      if (dirty || !saved) return message("Speichere das Protokoll vor der Druckausgabe.");
      return openPrint({report:"protocol",protocolData:{document:saved}});
    }};
    form.addEventListener("submit",async e=>{
      e.preventDefault();
      if (pending || preparingPhotos || !editable) return;
      const duplicate = e.submitter === copy;
      const body = {...(saved && (duplicate ? {copyOf:saved.id} : {id:saved.id,revision:saved.revision})),
        project:context.project,target:targets.get(target.value),type:type.value,status:status.value,title:title.value,day:date.value,author:author.value,
        event:event.value,place:place.value,notes:notes.value,followUp:followUp.value,followUpOwner:owner.value,
        checks:[...checks.children].map(row=>row.values()),photos:photos.values()};
      const key = JSON.stringify(body);
      if (cachedRequest?.key !== key) cachedRequest = {key,id:crypto.randomUUID()};
      pending = true;
      writable.disabled = true;
      updateActions();
      message("Protokoll wird gespeichert …");
      try {
        saved = await request("save",{...body,request:cachedRequest.id});
        cachedRequest = null;
        dirty = false;
        copy.hidden = true;
        heading.textContent = "Protokoll";
        target.closest("label")?.remove();
        header();
        message("Protokoll gespeichert.");
        void load();
      } catch (error) {
        if (error.status === 409 && saved) copy.hidden = false;
        message(error.message,true);
      } finally {
        pending = false;
        writable.disabled = false;
        updateActions();
      }
    });
    dirty = !saved;
    updateActions();
    dialog.showModal();
  }

  function print() {
    if (editor) return editor.print();
    if (resultsReady && current.length) return openPrint({report:"protocol-register",protocolData:{register:current}});
    setStatus("Für diese Auswahl sind keine Protokolle zum Drucken vorhanden.");
  }

  query.addEventListener("input",()=>{
    if (!access?.role) return;
    ++loadId;
    clearTimeout(timer);
    resetResults();
    timer = setTimeout(()=>load(),200);
  });
  for (const filter of [scope,kind]) filter.addEventListener("change",()=>{clearTimeout(timer);void load();});
  window.addEventListener("focus",()=>{
    if (access?.role && !host.closest("[hidden]") && !dialog.open && !inspection.dialog.open) void load(page);
  });
  controls();
  paging.hidden = true;
  return {open,print};
}
