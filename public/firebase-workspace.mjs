import {uiLocale} from "./i18n.mjs";
import {mergeShows} from "./show-merge.mjs";
import {packShow} from "./show-project.mjs";

const dateTime=new Intl.DateTimeFormat(uiLocale,{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Berlin"});
function element(tag,label="") {
  return Object.assign(document.createElement(tag),{textContent:label});
}
const preview=value=>value===undefined?"Nicht vorhanden":JSON.stringify(value,null,2).slice(0,3200);

export function mountFirebaseWorkspace(host,{request,getProject,openDraft,onStatus,onReleases}) {
  const login=element("form");
  login.className="pgb-firebase-form";
  const panel=element("section");
  const connection=element("p");
  connection.setAttribute("role","status");
  const details=element("p");
  const message=element("p");
  message.setAttribute("role","alert");
  const summary=element("section");
  const conflictView=element("section");
  conflictView.className="pgb-sync-conflicts";
  const actions=element("div");
  actions.className="pgb-overview-actions";
  const note=element("input");
  Object.assign(note,{type:"text",maxLength:200,placeholder:"Änderungsbeschreibung"});
  note.setAttribute("aria-label","Änderungsbeschreibung");
  let token="";
  let workspace;
  let journal={};
  let remoteDraft;
  let running=false;
  let cooldown=0;
  let downloaded=0;
  let choices={};
  let offlineScope="";

  function button(label,task) {
    const control=element("button",label);
    control.type="button";
    control.addEventListener("click",()=>void command(task));
    return control;
  }
  const fields={};
  for (const [key,label,type,completion,length] of [
    ["organization","Organisations-ID","text","off",80],["project","Projekt-ID","text","off",80],
    ["email","Firebase-E-Mail-Adresse","email","username",254],["password","Passwort","password","current-password",256]
  ]) {
    const control=element("input");
    Object.assign(control,{type,autocomplete:completion,maxLength:length,required:true});
    control.id="pgb-cloud-"+key;
    const caption=element("label",label);
    caption.htmlFor=control.id;
    fields[key]=control;
    login.append(caption,control);
  }
  const signIn=element("button","Bei Firebase anmelden");
  login.append(signIn);
  const review=button("Cloud-Entwurf prüfen",readDraft);
  const open=button("Cloud-Entwurf als Offline-Projekt öffnen",async()=>{
    if (journal.pending) throw Error("Löse zuerst die ausstehende Synchronisation.");
    await openDraft(remoteDraft.project);
    await updateJournal({...journal,base:remoteDraft,known:true,writable:workspace.writable});
    message.textContent="Entwurf geöffnet. Die physische DMX-Ausgabe ist gesperrt.";
  });
  const stage=button("Entwurf synchronisieren",()=>enqueue(false));
  const ready=button("Zur Freigabe vorlegen",()=>enqueue(true));
  const approve=button("Geprüfte Revision freigeben",async()=>{
    if (!confirm("Revision "+remoteDraft.revision+" unveränderlich freigeben? Die lokale Installation übernimmt sie erst nach einer Prüfung vor Ort.")) return;
    const release=await send("approve",{revision:remoteDraft.revision});
    message.textContent="Revision "+release.revision+" wurde von Firebase als freigegeben bestätigt.";
    onReleases();
  });
  const retry=button("Übertragung erneut versuchen",async()=>{cooldown=0;await pump();});
  const releases=button("Freigaben herunterladen",downloadReleases);
  const cancel=button("Vormerkung entfernen",async()=>{
    if (!confirm("Ausstehende Übertragung verwerfen? Das lokal gespeicherte Projekt bleibt erhalten.")) return;
    await updateJournal({...journal,pending:null,conflict:null,blocked:false});
    renderConflicts();
  });
  const logout=button("Firebase abmelden",async()=>{
    try {await send("logout");}
    finally {
      token="";workspace=null;offlineScope="";journal={};remoteDraft=null;downloaded=0;
      localStorage.removeItem("pgb-last-sync-workspace");
      summary.replaceChildren();renderConflicts();
    }
  });
  actions.append(review,stage,ready,retry,cancel,releases,logout);
  panel.append(details,note,actions,summary,open,approve,conflictView);
  host.append(login,connection,panel,message);

  function key() {
    return workspace ? ["firestore",workspace.uid,workspace.scope.organization,workspace.scope.project].join(":") : offlineScope;
  }
  async function local(scope,value) {
    return request("/show-workspace",{action:"queue",body:{scope,value}});
  }
  async function updateJournal(value) {
    await local(key(),value);
    journal=value;
  }
  async function send(action,body={}) {
    return request("/firebase/workspace",{action,body:{...body,token}});
  }
  function show() {
    const connected=workspace?.connected===true;
    const pending=journal.pending;
    const state=!navigator.onLine ? "Offline" : connected ? "Firestore verbunden" : workspace ? "Firestore-Verbindung ausstehend" : "Firebase-Anmeldung erforderlich";
    const sync=journal.conflict ? "Konflikt vorhanden" : pending ? "Synchronisation ausstehend" :
      journal.syncedAt ? "Synchronisiert · "+dateTime.format(journal.syncedAt) : "";
    connection.textContent=workspace?.problem || state;
    details.textContent=[workspace && workspace.scope.organization+" / "+workspace.scope.project,
      workspace?.remote && "Cloud-Revision "+workspace.remote.revision+(workspace.remote.ready?" · Zur Freigabe bereit":" · Entwurf"),
      workspace?.approved && "Freigegeben · Revision "+workspace.approved.revision,sync].filter(Boolean).join(" · ");
    onStatus([state,sync].filter(Boolean).join(" · "));
    login.hidden=Boolean(workspace);
    panel.hidden=!workspace && !offlineScope;
    signIn.disabled=running;
    const canStage=key().startsWith("firestore:") && (workspace?.writable ?? journal.writable) && !pending && !workspace?.problem;
    stage.disabled=ready.disabled=running || !canStage;
    review.disabled=releases.disabled=running || !connected;
    retry.disabled=running || !connected || !pending || Boolean(journal.conflict);
    cancel.disabled=running || !pending;
    open.hidden=!remoteDraft;
    open.disabled=running || Boolean(pending);
    approve.hidden=!workspace?.approver || !remoteDraft?.ready || workspace.approved?.revision===remoteDraft?.revision;
    approve.disabled=running || !connected || workspace?.remote?.revision!==remoteDraft?.revision;
    logout.disabled=running;
    logout.hidden=!workspace;
  }
  async function command(task,{background=false}={}) {
    if (running) return;
    running=true;
    if (!background) message.textContent="";
    show();
    try {await task();}
    catch(error) {message.textContent=error.message;}
    finally {running=false;show();}
  }
  async function readDraft() {
    remoteDraft=await send("read");
    if (!remoteDraft) {
      summary.replaceChildren(element("p","In Firebase liegt noch kein Entwurf vor."));
      return;
    }
    const {project,revision}=remoteDraft;
    summary.replaceChildren(element("h3",project.projectName || "Cloud-Entwurf"),element("p",
      "Revision "+revision+" · "+project.fixtures.length+" Patch-Geräte · "+project.cues.length+" Szenen · "+project.presets.length+" Presets"),
      element("p",[dateTime.format(remoteDraft.editedAt),remoteDraft.author,remoteDraft.metadata?.description].filter(Boolean).join(" · ")));
  }
  async function enqueue(toApprove) {
    const project=packShow(await getProject()).project;
    const base=journal.base;
    const canUseBase=base?.project.showId===project.showId;
    const pending={operation:crypto.randomUUID(),base:canUseBase?base.revision:0,project,ready:toApprove,description:note.value.trim()};
    await updateJournal({...journal,pending,conflict:null,blocked:false});
    note.value="";
    message.textContent="Übertragung dauerhaft vorgemerkt.";
    cooldown=0;
    await pump();
  }
  async function captureConflict(local) {
    const remote=await send("read");
    if (!remote) throw Error("Die Cloud-Fassung konnte noch nicht bestätigt werden. Der lokale Entwurf bleibt gespeichert.");
    choices={};
    const baseRevision=journal.base?.revision===local.base ? local.base : null;
    await updateJournal({...journal,conflict:{baseRevision,remote}});
    const result=calculateConflict();
    if (!result.conflicts.length) {
      await resolveConflict(result.project);
      return;
    }
    renderConflicts();
  }
  function calculateConflict() {
    const {baseRevision,remote}=journal.conflict;
    const base=journal.base?.revision===baseRevision ? journal.base : null;
    if (base) return mergeShows(base.project,journal.pending.project,remote.project,choices);
    const key="whole-project";
    const local=journal.pending.project;
    if (choices[key]) return {project:choices[key]==="remote"?remote.project:local,conflicts:[]};
    return {project:local,conflicts:[{key,path:["Projekt ohne gemeinsamen Ausgangsstand"],local,remote:remote.project}]};
  }
  function renderConflicts() {
    conflictView.replaceChildren();
    if (!journal.conflict) return;
    const {conflicts}=calculateConflict();
    conflictView.append(element("h3","Synchronisationskonflikt"),element("p",
      "Der lokale Entwurf und Cloud-Revision "+journal.conflict.remote.revision+" sind gespeichert. Wähle für jede Abweichung die gewünschte Fassung."));
    for (const conflict of conflicts) {
      const row=element("fieldset");
      row.append(element("legend",conflict.path.join(" / ")));
      const choice=element("select");
      choice.setAttribute("aria-label",conflict.path.join(" / "));
      for (const [value,label] of [["","Fassung auswählen"],["local","Lokalen Wert behalten"],["remote","Cloud-Wert übernehmen"]]) {
        choice.add(new Option(label,value));
      }
      choice.value=choices[conflict.key] || "";
      choice.addEventListener("change",()=>{choices[conflict.key]=choice.value;});
      for (const [label,value] of [["Ausgangsfassung",conflict.before],["Lokaler Entwurf",conflict.local],["Cloud-Fassung",conflict.remote]]) {
        const sample=element("details");
        sample.append(element("summary",label),element("pre",preview(value)));
        row.append(sample);
      }
      row.append(choice);
      conflictView.append(row);
    }
    conflictView.append(button("Zusammenführung bestätigen",async()=>{
      const result=calculateConflict();
      if (result.conflicts.length) throw Error("Wähle für jede markierte Abweichung eine Fassung.");
      await resolveConflict(result.project);
      await pump();
    }));
  }
  async function resolveConflict(project) {
    const validated=packShow(project).project;
    const base=journal.conflict.remote;
    const pending={...journal.pending,operation:crypto.randomUUID(),base:base.revision,project:validated};
    await openDraft(validated);
    await updateJournal({...journal,base,pending,conflict:null,blocked:false});
    renderConflicts();
    message.textContent="Zusammenführung als Offline-Entwurf gespeichert. Die Übertragung steht aus.";
  }
  async function pump() {
    const pending=journal.pending;
    if (!workspace?.connected || !workspace.seen || !workspace.writable || workspace.problem || !pending ||
        journal.conflict || cooldown>Date.now()) return;
    try {
      const {receipt,...next}=await send("publish",pending);
      workspace=next;
      if (receipt?.operation!==pending.operation) throw Error("Firestore hat die erwartete Änderung noch nicht bestätigt.");
      await updateJournal({...journal,syncedAt:Date.now(),base:{...receipt,project:pending.project},
        pending:null,conflict:null,blocked:false,known:true});
      message.textContent="Cloud-Revision "+receipt.revision+" wurde von Firestore bestätigt.";
    } catch (error) {
      cooldown=Date.now()+([400,403,413,429].includes(error.status) ? 60000 : 10000);
      if (error.status!==409 || error.paused) throw error;
      await captureConflict(pending);
      if (!journal.conflict) cooldown=0;
    }
  }
  async function downloadReleases() {
    const saved=await send("releases");
    downloaded=Math.max(downloaded,saved.downloaded);
    if (saved.count) onReleases();
  }
  async function poll() {
    if (!workspace) return;
    try {workspace=await send("status");downloaded=Math.max(downloaded,workspace.downloaded);}
    catch (error) {
      if (error.status!==401) {workspace={...workspace,connected:false};return;}
      offlineScope=key();
      token="";workspace=null;remoteDraft=null;
      throw Error("Firebase-Sitzung abgelaufen. Melde dich erneut an, um ausstehende Änderungen zu übertragen.");
    }
    try {
      if (workspace.connected && workspace.approved?.revision>downloaded) await downloadReleases();
    } finally {await pump();}
  }
  login.addEventListener("submit",event=>{
    event.preventDefault();
    const body=Object.fromEntries(Object.entries(fields).map(([field,node])=>[field,node.value]));
    fields.password.value="";
    void command(async()=>{
      workspace=await send("login",body);
      token=workspace.token;
      delete workspace.token;
      offlineScope=key();
      localStorage.setItem("pgb-last-sync-workspace",offlineScope);
      journal=await local(key()) || {};
      if (!journal.legacyImported && !journal.pending && workspace.writable) {
        const oldKey=[workspace.uid,workspace.scope.organization,workspace.scope.project].join(":");
        const older=await local(oldKey);
        let previous={};
        try {previous=JSON.parse(localStorage.getItem("pgb-light-firebase-drafts-v1") || "{}") || {};} catch {}
        const old=older?.pending || previous[oldKey];
        if (old) journal.pending={...old,base:0,ready:false,project:packShow(old.project).project};
        journal.legacyImported=true;
      }
      await updateJournal({...journal,writable:workspace.writable});
      downloaded=workspace.downloaded;cooldown=0;choices={};remoteDraft=null;
      renderConflicts();
    });
  });
  try {offlineScope=localStorage.getItem("pgb-last-sync-workspace") || "";} catch {}
  if (offlineScope) void command(async()=>{journal=await local(offlineScope) || {};renderConflicts();},{background:true});
  setInterval(()=>{if (workspace) void command(poll,{background:true});},3000);
  window.addEventListener("offline",show);
  window.addEventListener("online",()=>{show();if (workspace) void command(poll,{background:true});});
  show();
}
