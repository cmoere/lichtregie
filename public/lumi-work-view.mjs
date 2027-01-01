import {uiLanguage} from "./i18n.mjs";
import {records, clean} from "./lumi-store.mjs";
import {addressEvidence, contextualFixture, handoverText, normalizeLumiWork} from "./lumi-work.mjs";
import {attachIcon} from "./icons.mjs";

const t = (de, en) => uiLanguage === "en" ? en : de;
const el = (tag, text = "") => Object.assign(document.createElement(tag), {textContent: text});
const button = (label, run, icon) => attachIcon(Object.assign(el("button", label), {type: "button", onclick: run}),icon);
const label = (name, control) => {const node = el("label", name); node.append(control); return node;};
const input = (value, limit, type = "text") => Object.assign(el("input"), {value, type, maxLength: limit});
const today = () => new Date().toISOString().slice(0, 10);

export function mountLumiWork({root, host}) {
  const panel = Object.assign(el("dialog"), {className:"lp-local-dialog lumi-space lumi-work"});
  root.append(panel);
  const close = () => panel.close();
  panel.addEventListener("keydown", event => event.stopPropagation());
  let round = 0;
  panel.addEventListener("close", () => { if (!panel.open) round++; });
  let owner = null, view = "tasks", previous = null;
  const current = () => host.projectId();
  const valid = () => owner === current();
  const work = () => normalizeLumiWork(host.work?.());
  const write = run => {
    if (!valid()) throw Error(t("Projekt gewechselt. Öffne das Teamboard erneut.", "Project changed. Open the team board again."));
    const before = work(), data = structuredClone(before);
    run(data);
    host.writeWork(data);
    previous = {owner, before, version:JSON.stringify(work())};
  };
  function edit(kind, item = {}) {
    const form = el("form"), title = input(item.title ?? "",150), detail = Object.assign(el("textarea"), {value:item.detail ?? "", rows:4, maxLength:kind==="tasks"?1500:3000});
    const ownerField = input(item.owner ?? "",80), due = input(item.due ?? "",10,"date");
    const jump = el("select");
    const choices = [
      ["",t("Ohne Verknüpfung","No link")],["order",t("Ablaufentwurf","Running order draft")],
      ["events",t("Veranstaltungen und Checkliste","Events and checklist")],["inventory",t("Inventar","Inventory")],
      ["patch",t("Patch","Patch")],["live","Live"],["outputs",t("DMX-Ausgabe","DMX output")],["storage",t("Gerätelager","Fixture storage")]
    ];
    if (item.target?.kind === "view" && !choices.some(([key])=>key===item.target.id)) choices.push([item.target.id,item.target.id]);
    if (item.target && item.target.kind !== "view") choices.push(["existing",t("Bestehende Verknüpfung","Existing link")]);
    for (const [key,name] of choices) jump.add(new Option(name,key));
    jump.value = item.target?.kind==="view"?item.target.id:item.target?"existing":"";
    const scope = el("select");
    const projectOption = new Option(t("Im Teamprojekt","In shared project"),"team");
    scope.append(projectOption);
    if (!item.id && host.venueScope?.()) scope.append(new Option(t("Am Veranstaltungsort · lokal","At this venue · local"),"venue"));
    title.required = true;
    const save = el("button",t("Speichern","Save"));
    const error = el("p"); error.setAttribute("role","alert");
    form.append(el("h3",kind==="tasks"?t("Aufgabe","Task"):t("Wissenseintrag","Knowledge entry")),
      label(t("Titel","Title"),title),label(t("Beschreibung","Description"),detail));
    if (kind==="tasks") form.append(label(t("Zuständig","Assigned to"),ownerField),label(t("Fällig am","Due on"),due),
      label(t("Verknüpfung","Link"),jump));
    else form.append(label(t("Geltungsbereich","Scope"),scope));
    form.append(error,save,button(t("Zurück","Back"),render));
    panel.replaceChildren(form);
    title.focus();
    form.onsubmit = async ev => {
      ev.preventDefault();
      if (!valid() || !title.value.trim()) return;
      save.disabled = true;
      const venue = host.venueScope?.(), editOwner = owner;
      const row = {...item, id:item.id ?? crypto.randomUUID(), title:title.value, detail:detail.value};
      try {
        if (kind==="notes" && scope.value==="venue" && venue) {
          if (!detail.value.trim()) throw Error(t("Ergänze die Beschreibung.","Add a description."));
          await records(venue,"put",{id:row.id,kind:"note",title:title.value.trim(),text:detail.value.trim(),group:6});
          if (editOwner===current() && panel.open) render();
          return;
        }
        if (kind==="tasks") Object.assign(row,{owner:ownerField.value,due:due.value,
          target:jump.value==="existing"?item.target:jump.value?{kind:"view",id:jump.value}:null});
        else if (item.detail !== row.detail || item.title !== row.title) row.confirmed = "";
        write(data => {
          if (item.id && JSON.stringify(data[kind].find(entry=>entry.id===item.id))!==JSON.stringify(item)) {
            throw Error(t("Der Eintrag wurde inzwischen geändert. Öffne ihn erneut.","The entry changed. Reopen it before editing."));
          }
          if (!item.id && data[kind].length >= (kind==="tasks"?200:100)) throw Error(t("Die Liste ist voll.","The list is full."));
          data[kind] = [...data[kind].filter(entry=>entry.id!==row.id),row];
        });
        render();
      } catch (problem) { error.textContent = problem.message; save.disabled = false; }
    };
  }
  function update(run, output) {
    try { write(run); render(); }
    catch (error) { output.textContent = error.message; }
  }
  function render() {
    const token = ++round;
    const data = work(), bar = el("header"), error = el("p"); error.setAttribute("role","alert");
    const selected = el("section");
    const tab = (name,id,icon) => {
      const control = button(name,()=>{view=id;render();},icon);
      control.setAttribute("aria-pressed",String(view===id));
      return control;
    };
    bar.append(el("h3",t("LUMI Teamboard","LUMI team board")),tab(t("Aufgaben","Tasks"),"tasks","check"),tab(t("Teamwissen","Team knowledge"),"notes","library"),
      tab(t("Übergabe","Handover"),"handover","send"),button(t("Schließen","Close"),close,"close"));
    if (previous?.owner===owner && previous.version===JSON.stringify(data)) bar.append(button(t("Rückgängig","Undo"),()=>{
      try {
        if (!valid() || previous?.owner!==owner || previous.version!==JSON.stringify(work())) throw Error(t("Das Teamboard wurde inzwischen geändert.","The team board changed."));
        host.writeWork(previous.before); previous=null; render();
      } catch (problem) {error.textContent=problem.message;}
    }));
    panel.replaceChildren(bar, el("small", t("Aufgaben und Teamwissen gehören zur Projektdatei und gehen bei Projektfreigaben mit.","Tasks and team knowledge are part of the project file and travel with shared project revisions.")), error, selected);
    if (!valid()) return;
    if (view === "handover") {
      const draft = handoverText(data, host.facts().project?.projectName, uiLanguage);
      const note = Object.assign(el("textarea"),{value:draft,rows:10,readOnly:true});
      const download = button(t("Übergabe herunterladen","Download handover"),()=>{
        const url = URL.createObjectURL(new Blob([draft],{type:"text/markdown"}));
        Object.assign(el("a"),{href:url,download:"PGB-Light-Uebergabe.md"}).click();
        setTimeout(()=>URL.revokeObjectURL(url),2000);
      });
      const open = button(t("Als Protokollentwurf öffnen","Open draft log entry"),()=>{
        if (!valid()) return;
        try { host.allowed(); host.openHandover?.(draft); close(); }
        catch (problem) { error.textContent = problem.message; }
      });
      const checklist = button(t("Als Technikcheck öffnen","Open draft technical checklist"),()=>{
        if (!valid()) return;
        try {
          host.allowed();
          const tasks = data.tasks.filter(row=>!row.done).map(row=>"- "+row.title+(row.owner?" · "+row.owner:"")+(row.detail?" · "+row.detail:""));
          if (!tasks.length) throw Error(t("Es gibt keine offenen Aufgaben für den Technikcheck.","There are no open tasks for the technical checklist."));
          host.openHandover?.(tasks.join("\n"),"check");
          close();
        } catch (problem) { error.textContent = problem.message; }
      });
      selected.append(note,download,open,checklist);
      return;
    }
    const kind = view;
    selected.append(button(kind==="tasks"?t("Aufgabe hinzufügen","Add task"):t("Wissen hinzufügen","Add knowledge"),()=>edit(kind)));
    const list = kind==="tasks" ? [...data.tasks].sort((a,b)=>Number(a.done)-Number(b.done)) : data.notes;
    if (!list.length) selected.append(el("p", t("Hier gibt es noch keine Einträge.","There are no entries yet.")));
    for (const row of list) {
      const card = el("article"); card.append(el("h4",row.title),el("p",row.detail));
      const meta = [row.owner,row.due,row.source,kind==="notes"&&row.confirmed?t("Bestätigt am ","Confirmed on ")+row.confirmed:""].filter(Boolean);
      if (meta.length) card.append(el("small",meta.join(" · ")));
      if (kind==="tasks") {
        const check = Object.assign(el("input"),{type:"checkbox",checked:row.done});
        check.onchange = () => {
          const wanted = check.checked;
          check.checked = row.done;
          update(next=>{const task = next.tasks.find(item=>item.id===row.id); if(task) task.done=wanted;},error);
        };
        card.append(label(t("Erledigt","Done"),check));
      } else card.append(button(t("Heute bestätigen","Confirm today"),()=>update(next=>{
        const note=next.notes.find(item=>item.id===row.id); if(note) note.confirmed=today();
      },error)));
      card.append(button(t("Bearbeiten","Edit"),()=>edit(kind,row)));
      if (row.target) card.append(button(t("Zur Stelle","Go to item"),()=>{ if (valid()) { host.openWorkTarget(row.target); close(); }}));
      card.append(button(t("Entfernen","Remove"),()=>update(next=>{next[kind]=next[kind].filter(entry=>entry.id!==row.id);},error)));
      selected.append(card);
    }
    if (kind==="notes" && host.venueScope?.()) {
      const venue = host.venueScope();
      void records(venue,"list","note").then(notes=>{
        if (!valid() || token!==round || !panel.open || venue!==host.venueScope()) return;
        if (notes.length) selected.append(el("h4",t("Veranstaltungsort · lokal","Venue · local")));
        for (const note of notes) {
          const card=el("article");card.append(el("h4",note.title),el("p",note.text),
            button(t("Entfernen","Remove"),async()=>{
              if (!valid() || venue!==host.venueScope()) return;
              try {await records(venue,"remove",note); render();} catch (problem) {error.textContent=problem.message;}
            }));
          selected.append(card);
        }
      }).catch(()=>{});
    }
  }
  function open(tab = "tasks", entry) {
    if (!current()) return;
    owner = current(); view = tab;
    if (!panel.open) panel.showModal();
    if (entry) edit(tab,entry); else render();
  }
  return {open,close,isOpen:()=>panel.open};
}

export function evidenceCard({host, message, context, reply, chips}) {
  const facts = host.facts(), scope = host.projectId();
  const contents = clean(message);
  const addTarget = (box, id, type = "fixture") => box.append(chips([[t("Quelle öffnen","Open source"),()=>{
    if (host.projectId()===scope) host.openWorkTarget({kind:type,id});
  }, false, "arrowOut"]]));
  if (/^(?:was|welch|zeig|list|which|what).*(?:im lager|in storage)/i.test(contents)) {
    const items = (facts.program?.storage ?? []).map(id=>facts.program.fixtures?.[id]?.name || id);
    const box = reply(items.length?t("Geräte im Lager","Fixtures in storage"):t("Im Projekt ist kein Gerät im Lager.","No fixtures are in storage for this project."));
    if (items.length) box.append(el("p",items.join(" · ")));
    box.append(el("small",t("Quelle · Projekt, Lagerstatus","Source · project, storage status")));
    addTarget(box,"storage","view");
    return true;
  }
  if (/letzte[rsn]? dmx.frame|last dmx frame/i.test(contents)) {
    const fixture = contextualFixture(context,facts);
    if (!fixture) return false;
    const frame = facts.runtime?.output ? host.fixtureOutputs?.().get(fixture.id)?.channels : null;
    const box = reply(fixture.name);
    box.append(el("p",frame?.length ? frame.map(([channel,value])=>channel+"="+value).join(" · ") :
      t("Für dieses Gerät liegt kein ausgegebener DMX-Frame vor.","No sent DMX frame is available for this fixture.")));
    box.append(el("small",frame?.length?t("Quelle · letzter gesendeter DMX-Frame am Pult","Source · last DMX frame sent by the console"):t("Quelle · Ausgabestatus des Pults","Source · console output status")));
    addTarget(box,"outputs","view");
    return true;
  }
  if (/\b(adresse|address|dmx-adresse)\b/i.test(contents) && /^(?:passt|stimmt|welche|prüfe|prufe|check|is|what)/i.test(contents)) {
    const explicit = facts.fixtures.filter(row=>row.name && clean(row.name).length>=3 &&
      (" "+contents.replace(/[^\p{L}\p{N}]+/gu," ").trim()+" ").includes(" "+clean(row.name).replace(/[^\p{L}\p{N}]+/gu," ").trim()+" "));
    const fixture = explicit.length===1 ? explicit[0] : !explicit.length ? contextualFixture(context,facts) : null;
    const result = fixture && addressEvidence(facts,fixture.id);
    if (!result) return false;
    const box = reply(fixture.name);
    box.append(el("p",fixture.start == null ? t("Im Patch fehlt die Startadresse.","The patch has no start address.") :
      "DMX U" + fixture.universe + " · " + fixture.start + "–" + fixture.end));
    if (result.peers.length) box.append(el("p",t("Mitbenutzte DMX-Adressen · ","Shared DMX addresses · ")+result.peers.map(row=>
      row.name+(row.shared&&fixture.shared?t(" (gemeinsam gepatcht)"," (shared patch)"):"")).join(", ")));
    else if (fixture.start != null) box.append(el("p",t("Im Projekt ist keine Adressüberschneidung erkennbar. Prüfe den DMX-Modus am Gerät.","No address overlap is visible in the project. Verify the fixture's DMX mode on the device.")));
    box.append(el("small",t("Quelle · Patch im geöffneten Projekt","Source · patch in the open project")));
    addTarget(box,fixture.id);
    return true;
  }
  const query = contents.replace(/^(?:was weisst du uber|was wissen wir uber|teamwissen|team knowledge(?: about)?)\s*/,"").replace(/[?!.]+$/,"").trim();
  if (query!==contents && /^(?:was weisst du uber|was wissen wir uber|teamwissen|team knowledge)/.test(contents)) {
    const notes = normalizeLumiWork(host.work?.()).notes.filter(note=>!query || clean(note.title+" "+note.detail).includes(query)).slice(0,6);
    const box = reply(notes.length?t("Aus dem Teamwissen","From team knowledge"):t("Dazu gibt es keinen Eintrag im Teamwissen.","There is no matching entry in team knowledge."));
    for (const note of notes) box.append(el("b",note.title),el("p",note.detail),el("small",
      [t("Quelle · Teamprojekt","Source · shared project"),note.source,note.confirmed?t("Zuletzt bestätigt ","Last confirmed ")+note.confirmed:t("Bestätigung offen","Confirmation pending")].filter(Boolean).join(" · ")));
    return true;
  }
  return false;
}
