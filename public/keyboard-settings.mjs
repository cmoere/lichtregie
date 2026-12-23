import {ask} from "./ask-dialog.mjs";
import {uiLocale} from "./i18n.mjs";
import {commandDefinitions,defaultKeyboardProfile,keyboardProfile,keyboardShortcut,shortcutLabel} from "./commands.mjs";

const prefix = "pgb-light-keyboard-v1:";
const defaults = () => ({active:"standard",profiles:[defaultKeyboardProfile(),defaultKeyboardProfile({id:"live",name:"Live",liveKeys:true})]});

export function mountKeyboardSettings(host,{mac,onChange,onPrint,editName}) {
  const document = host.ownerDocument;
  const node = (tag,text="") => Object.assign(document.createElement(tag),{textContent:text});
  const action = (label,run) => {
    const button = node("button",label);
    button.type = "button";
    button.addEventListener("click",()=>attempt(run));
    return button;
  };
  let account = "lokal";
  let settings = read();
  let changes;
  const profileControl = node("select");
  profileControl.setAttribute("aria-label","Aktives Tastaturprofil");
  const filter = node("input");
  filter.type = "search";
  filter.placeholder = "Befehl oder Tastenkombination suchen";
  filter.setAttribute("aria-label","Tastaturbefehle suchen");
  const results = node("div");
  const keyMap = node("details");
  const mapRows = node("div");
  const layout = node("select");
  layout.setAttribute("aria-label","Darstellung der Tastatur");
  layout.append(new Option("QWERTZ","qwertz"),new Option("QWERTY","qwerty"));
  layout.addEventListener("change",()=>attempt(()=>update({...active(),layout:layout.value})));
  mapRows.className="pgb-key-map";
  keyMap.append(node("summary","Tastenübersicht"),layout,mapRows);
  const message = node("p");
  message.setAttribute("role","status");
  const updatedLabel = node("p");
  updatedLabel.className="lp-caption";
  const importFile = node("input");
  Object.assign(importFile,{type:"file",accept:"application/json,.json",hidden:true});
  const dialog = node("dialog");
  dialog.className = "lp-local-dialog";
  const heading = node("h3");
  const capture = node("input");
  capture.readOnly = true;
  capture.setAttribute("aria-label","Neue Tastenkombination drücken");
  const errorNote = node("p");
  errorNote.setAttribute("role","alert");
  dialog.append(heading,node("p","Drücke die gewünschte Tastenkombination."),capture,errorNote,
    action("Übernehmen",()=>{
      if (!changes?.key) return;
      const current = active();
      const keys = [...current.bindings[changes.id]];
      if (changes.slot && !keys.length) throw Error("Vergib zuerst die erste Belegung.");
      keys[changes.slot] = changes.key;
      update({...current,bindings:{...current.bindings,[changes.id]:keys}});
      dialog.close();
    }),action("Entfernen",()=>{
      const current = active();
      update({...current,bindings:{...current.bindings,[changes.id]:current.bindings[changes.id].filter((_,index)=>index!==changes.slot)}});
      dialog.close();
    }),action("Abbrechen",()=>dialog.close()));
  dialog.addEventListener("close",()=>{
    const previous=changes;
    changes=undefined;
    if (previous && !host.closest("[hidden]")) (Array.from(results.querySelectorAll("button")).find(button=>
      button.dataset.keyBinding===`${previous.id}:${previous.slot}`) || filter).focus();
  });
  capture.addEventListener("keydown",event=>{
    if (event.key === "Escape" || event.key === "Tab") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    const key = keyboardShortcut(event,mac);
    if (!key) return;
    changes.key = key;
    capture.value = shortcutLabel(key,mac);
    errorNote.textContent = "";
  });
  const toolbar = node("div");
  toolbar.className = "pgb-overview-actions";
  toolbar.append(profileControl,action("Duplizieren",()=>{
    const current = active();
    insert({...current,name:`${current.name.slice(0,51)} – Kopie`});
  }),action("Umbenennen",()=>editName(active().name,name=>update({...active(),name}))),action("Zurücksetzen",async()=>{
    if (await ask("Die Belegung dieses Profils auf die Standardwerte zurücksetzen?")) {
      update({...active(),bindings:defaultKeyboardProfile({liveKeys:active().id==="live"}).bindings});
    }
  }),action("Profil löschen",async()=>{
    if (settings.profiles.length < 2) throw Error("Mindestens ein Tastaturprofil muss verfügbar bleiben.");
    if (await ask(`Tastaturprofil „${active().name}“ löschen?`)) {
      const profiles=settings.profiles.filter(item=>item.id!==settings.active);
      save({active:profiles[0].id,profiles});
    }
  }),action("Importieren",()=>importFile.click()),action("Exportieren",()=>{
    const url = URL.createObjectURL(new Blob([JSON.stringify(active(),null,2)],{type:"application/json"}));
    const link = node("a");
    link.href=url;
    link.download="pgb-light-tastaturprofil.json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }),action("Druckvorschau",onPrint));
  host.append(node("h3","Tastatur & Controller"),node("p","Live-Kürzel werden in der lokalen Live-Ansicht für die laufende Sitzung freigegeben."),
    toolbar,updatedLabel,keyMap,filter,message,results,importFile,dialog);
  profileControl.addEventListener("change",()=>attempt(()=>save({...settings,active:profileControl.value})));
  filter.addEventListener("input",renderRows);
  importFile.addEventListener("change",async ()=>{
    const file=importFile.files[0];
    importFile.value="";
    if (!file) return;
    const owner=account;
    try {
      if (file.size > 64*1024) throw Error("Die Profil-Datei ist zu groß.");
      const imported=keyboardProfile(JSON.parse(await file.text()));
      if (account!==owner) throw Error("Das Benutzerkonto hat sich während des Imports geändert.");
      insert(imported);
      message.textContent="Tastaturprofil importiert.";
    } catch (error) { message.textContent=error.message; }
  });

  function read() {
    try {
      const value=JSON.parse(localStorage.getItem(prefix+account));
      if (!value || !Array.isArray(value.profiles) || !value.profiles.length || value.profiles.length>30) return defaults();
      const profiles=value.profiles.map(keyboardProfile);
      if (new Set(profiles.map(item=>item.id)).size!==profiles.length) return defaults();
      return {active:profiles.some(item=>item.id===value.active)?value.active:profiles[0].id,profiles};
    } catch { return defaults(); }
  }
  function attempt(run) {
    try { message.textContent=""; run(); }
    catch(error) { (dialog.open?errorNote:message).textContent=error.message; }
  }
  function active() { return settings.profiles.find(item=>item.id===settings.active); }
  function save(next) {
    localStorage.setItem(prefix+account,JSON.stringify(next));
    settings=next;
    render();
    onChange();
  }
  function update(value) {
    const updated=keyboardProfile({...value,updatedAt:new Date().toISOString()});
    save({...settings,profiles:settings.profiles.map(item=>item.id===updated.id?updated:item)});
  }
  function insert(value) {
    if (settings.profiles.length>=30) throw Error("Es sind bereits 30 Tastaturprofile vorhanden.");
    const added=keyboardProfile({...value,id:crypto.randomUUID(),updatedAt:new Date().toISOString()});
    save({active:added.id,profiles:[...settings.profiles,added]});
  }
  function learn(command,slot) {
    changes={id:command.id,slot,key:""};
    heading.textContent=command.label;
    capture.value="";
    errorNote.textContent="";
    dialog.setAttribute("aria-label",`Tastenkombination für ${command.label}`);
    dialog.showModal();
    capture.focus();
  }
  function renderRows() {
    const profile=active();
    const query=filter.value.trim().toLocaleLowerCase("de");
    results.replaceChildren();
    for (const category of new Set(commandDefinitions.map(item=>item.category))) {
      const matches=commandDefinitions.filter(item=>item.category===category &&
        [item.label,item.description,...profile.bindings[item.id].map(key=>shortcutLabel(key,mac))].join(" ").toLocaleLowerCase("de").includes(query));
      if (!matches.length) continue;
      const table=node("table");
      table.className="pgb-keyboard-table";
      const body=node("tbody");
      table.append(node("caption",category),body);
      for (const command of matches) {
        const row=node("tr");
        const label=node("th",command.label);
        label.scope="row";
        label.title=command.description;
        row.append(label);
        for (const slot of [0,1]) {
          const cell=node("td");
          const key=action(shortcutLabel(profile.bindings[command.id][slot],mac),()=>learn(command,slot));
          key.dataset.keyBinding=`${command.id}:${slot}`;
          key.setAttribute("aria-label",`${command.label}, Belegung ${slot+1}: ${key.textContent}`);
          cell.append(key);
          row.append(cell);
        }
        body.append(row);
      }
      results.append(table);
    }
    if (!results.childElementCount) results.append(node("p","Keine passenden Befehle."));
  }
  function render() {
    profileControl.replaceChildren(...settings.profiles.map(item=>new Option(item.name,item.id)));
    profileControl.value=settings.active;
    const profile=active();
    layout.value=profile.layout;
    updatedLabel.textContent=profile.updatedAt ? "Geändert am " + new Intl.DateTimeFormat(uiLocale,{
      dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Berlin"
    }).format(new Date(profile.updatedAt)) : "Vordefinierte Belegung";
    const mapped=commandDefinitions.flatMap(item=>profile.bindings[item.id].map((key,slot)=>[key,item,slot]));
    mapRows.replaceChildren(...[
      Array.from({length:12},(_,i)=>`F${i+1}`),Array.from({length:10},(_,i)=>`Digit${(i+1)%10}`),
      [...(profile.layout==="qwerty"?"QWERTYUIOP":"QWERTZUIOP")],[..."ASDFGHJKL"],
      [...(profile.layout==="qwerty"?"ZXCVBNM":"YXCVBNM"),"Space"],Array.from({length:10},(_,i)=>`Numpad${i}`)
    ].map(row=>{
      const line=node("div");
      for (const key of row) {
        const label=shortcutLabel(key,mac);
        const keys=mapped.filter(([binding])=>binding.split("+").at(-1)===key);
        const marker=keys.length===1 ? action(label,()=>learn(keys[0][1],keys[0][2])) : node("kbd",label);
        if (keys.length) {
          marker.dataset.bound="true";
          marker.title=keys.map(([binding,item])=>`${shortcutLabel(binding,mac)} · ${item.label}`).join("\n");
          marker.setAttribute("aria-label",marker.title.replaceAll("\n",", "));
        }
        line.append(marker);
      }
      return line;
    }));
    renderRows();
  }
  render();
  return {active,importProfile:insert,learning:()=>dialog.open,setAccount(id){
    if ((id||"lokal")===account) return;
    account=id||"lokal";
    if (dialog.open) dialog.close();
    settings=read();render();onChange();
  }};
}
