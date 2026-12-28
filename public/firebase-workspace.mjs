import {ask} from "./ask-dialog.mjs";
import {uiLocale} from "./i18n.mjs";
import {mergeShows} from "./show-merge.mjs";
import {packShow} from "./show-project.mjs";

const dateTime=new Intl.DateTimeFormat(uiLocale,{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Berlin"});
function element(tag,label="") {
  return Object.assign(document.createElement(tag),{textContent:label});
}
const preview=value=>value===undefined?"Nicht vorhanden":JSON.stringify(value,null,2).slice(0,3200);

const organizationRoleNames={admin:"Administrator",editor:"Bearbeiter",viewer:"Lesen"};
/** Where this community keeps its data; filled in when nobody has signed in here before. */
export const homeScope=Object.freeze({organization:"philippus",project:"gottesdienst"});
const scopeKey="pgb-cloud-scope";
const usedScope=()=>{
  try {
    const saved=JSON.parse(localStorage.getItem(scopeKey) || "null");
    if (typeof saved?.organization==="string" && saved.organization && typeof saved.project==="string" && saved.project) return saved;
  } catch {/* Then the usual ones. */}
  return homeScope;
};
const projectRoleNames={lead:"Lichttechnikleitung",programmer:"Programmierung",editor:"Bearbeitung",operator:"Bedienung vor Ort",viewer:"Lesen"};

export function mountFirebaseWorkspace(host,{request,getProject,openDraft,onStatus,onReleases,getInventoryToken=()=>"",onInventoryReplaced=()=>{},onUser=()=>{}}) {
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
  // Organisation and project are filled in by themselves: last used, or else the ones of this community.
  const place=element("details"),placeHint=element("p","Beides ist schon ausgefüllt. Ändere es nur, wenn du zu einer anderen Organisation gehörst.");
  place.className="pgb-firebase-place";
  place.append(element("summary","Organisation und Projekt ändern"),placeHint);
  for (const [key,label,type,completion,length] of [
    ["email","Benutzername oder E-Mail-Adresse","text","username",254],["password","Passwort","password","current-password",256],
    ["organization","Organisations-ID","text","off",80],["project","Projekt-ID","text","off",80]
  ]) {
    const control=element("input");
    Object.assign(control,{type,autocomplete:completion,maxLength:length,required:true});
    control.id="pgb-cloud-"+key;
    const caption=element("label",label);
    caption.htmlFor=control.id;
    fields[key]=control;
    if (key in homeScope) { control.value=usedScope()[key]; place.append(caption,control); } else login.append(caption,control);
  }
  // A field that is empty must be visible, otherwise the browser cannot point to it.
  for (const key of Object.keys(homeScope)) fields[key].addEventListener("invalid",()=>{place.open=true;});
  const rememberBox=element("input");
  Object.assign(rememberBox,{type:"checkbox",id:"pgb-cloud-remember",checked:true});
  const rememberLabel=element("label","Angemeldet bleiben");
  rememberLabel.htmlFor=rememberBox.id;
  const rememberRow=element("div");
  rememberRow.className="pgb-firebase-remember";
  rememberRow.append(rememberBox,rememberLabel);
  fields.email.autocapitalize="none";
  fields.email.spellcheck=false;
  const signIn=element("button","Anmelden");
  const requestAccess=element("button","Zugang beantragen");
  requestAccess.type="button";
  // Shown when the account is right but not yet a member.
  const requestFields=element("div");
  requestFields.className="pgb-firebase-request";
  const requestName=Object.assign(element("input"),{type:"text",maxLength:80}),requestNote=Object.assign(element("input"),{type:"text",maxLength:300});
  for (const [label,control] of [["Dein Name für die Anfrage",requestName],["Kurze Nachricht an die Verwaltung (optional)",requestNote]]) {
    const wrap=element("label",label);
    wrap.append(control);
    requestFields.append(wrap);
  }
  const offerRequest=on=>{requestAccess.hidden=requestFields.hidden=!on;};
  offerRequest(false);
  login.append(rememberRow,signIn,place,requestFields,requestAccess);
  let rememberAvailable=false;
  let lastAttempt=null;
  const membersView=element("details");
  membersView.className="pgb-firebase-members";
  const inventoryView=element("details");
  inventoryView.className="pgb-firebase-inventory";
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
    const {revision}=remoteDraft;
    if (!await ask("Revision "+revision+" unveränderlich freigeben? Die lokale Installation übernimmt sie erst nach einer Prüfung vor Ort.")) return;
    const release=await send("approve",{revision});
    message.textContent="Revision "+release.revision+" ist jetzt in der Cloud freigegeben.";
    onReleases();
  });
  const retry=button("Übertragung erneut versuchen",async()=>{cooldown=0;await pump();});
  const releases=button("Freigaben herunterladen",downloadReleases);
  const cancel=button("Vormerkung entfernen",async()=>{
    if (!await ask("Ausstehende Übertragung verwerfen? Das lokal gespeicherte Projekt bleibt erhalten.")) return;
    await updateJournal({...journal,pending:null,conflict:null,blocked:false});
    renderConflicts();
  });
  const logout=button("Abmelden",async()=>{
    try {await send("logout");}
    finally {
      token="";workspace=null;offlineScope="";journal={};remoteDraft=null;downloaded=0;
      localStorage.removeItem("pgb-last-sync-workspace");
      summary.replaceChildren();renderConflicts();renderAccount();membersView.replaceChildren();inventoryView.replaceChildren();
    }
  });
  actions.append(review,stage,ready,retry,cancel,releases,logout);
  const accountView=element("section");
  accountView.className="pgb-firebase-account";
  panel.append(accountView,details,note,actions,summary,open,approve,conflictView,inventoryView,membersView);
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
  // Who is signed in, for the lock of the desk; somebody who stays signed in counts before the connection is there.
  let expected=null;
  const user=()=>workspace ? {email:workspace.email,name:workspace.loginName || workspace.email,...workspace.scope} : expected;
  function show() {
    onUser(user());
    const connected=workspace?.connected===true;
    const pending=journal.pending;
    const state=!navigator.onLine ? "Offline" : connected ? "Cloud verbunden" : workspace ? "Verbindung zur Cloud ausstehend" : "Anmeldung erforderlich";
    const sync=journal.conflict ? "Konflikt vorhanden" : pending ? "Synchronisation ausstehend" :
      journal.syncedAt ? "Synchronisiert · "+dateTime.format(journal.syncedAt) : "";
    connection.textContent=workspace?.problem || state;
    details.textContent=[workspace && workspace.scope.organization+" / "+workspace.scope.project,
      workspace?.remote && "Cloud-Revision "+workspace.remote.revision+(workspace.remote.ready?" · Zur Freigabe bereit":" · Entwurf"),
      workspace?.approved && "Freigegeben · Revision "+workspace.approved.revision,sync].filter(Boolean).join(" · ");
    // Cloud sync is optional: without a sign-in the status bar stays quiet instead of asking for one.
    onStatus(workspace || offlineScope || pending ? [state,sync].filter(Boolean).join(" · ") : "");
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
    rememberRow.hidden=!rememberAvailable;
    membersView.hidden=!workspace?.manager;
    inventoryView.hidden=!workspace;
  }
  let idle=Promise.resolve();
  async function command(task,{background=false,wait=!background}={}) {
    // What the person does, and the sign-in at the start, waits for a running task instead of getting lost.
    if (running) {
      if (!wait) return;
      while (running) await idle;
    }
    let free;
    idle=new Promise(resolve=>{free=resolve;});
    running=true;
    if (!background) message.textContent="";
    show();
    try {await task();}
    catch(error) {message.textContent=error.message;}
    finally {running=false;free();show();}
  }
  async function readDraft() {
    remoteDraft=await send("read");
    if (!remoteDraft) {
      summary.replaceChildren(element("p","In der Cloud liegt noch kein Entwurf."));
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
      if (receipt?.operation!==pending.operation) throw Error("Die Cloud hat die erwartete Änderung noch nicht bestätigt.");
      await updateJournal({...journal,syncedAt:Date.now(),base:{...receipt,project:pending.project},
        pending:null,conflict:null,blocked:false,known:true});
      message.textContent="Cloud-Revision "+receipt.revision+" ist gespeichert.";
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
      if (workspace.remembered) {
        try {await adopt(await send("restore",workspace.scope));return;}
        catch {/* fall through to a manual sign-in */}
      }
      offlineScope=key();
      token="";workspace=null;remoteDraft=null;
      throw Error("Die Anmeldung ist abgelaufen. Melde dich erneut an, um ausstehende Änderungen zu übertragen.");
    }
    try {
      if (workspace.connected && workspace.approved?.revision>downloaded) await downloadReleases();
    } finally {await pump();}
  }
  async function adopt(next) {
      workspace=next;
      token=workspace.token;
      delete workspace.token;
      offlineScope=key();
      localStorage.setItem("pgb-last-sync-workspace",offlineScope);
      try {localStorage.setItem(scopeKey,JSON.stringify(workspace.scope));} catch {/* Only the suggestion is missing next time. */}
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
      membersView.open=false;inventoryView.open=false;
      renderMembers(null);
      renderInventory(null);
      renderAccount();
  }
  login.addEventListener("submit",event=>{
    event.preventDefault();
    const body={...Object.fromEntries(Object.entries(fields).map(([field,node])=>[field,node.value])),remember:rememberAvailable && rememberBox.checked};
    fields.password.value="";
    offerRequest(false);
    void command(async()=>{
      try {await adopt(await send("login",body));lastAttempt=null;}
      catch (error) {
        lastAttempt=error.canRequest ? body : null;
        offerRequest(error.canRequest===true);
        throw error;
      }
    });
  });
  requestAccess.addEventListener("click",()=>{
    const attempt=lastAttempt;
    if (!attempt) return;
    void command(async()=>{
      await send("request-access",{...attempt,name:requestName.value,message:requestNote.value});
      lastAttempt=null;
      offerRequest(false);
      message.textContent="Zugang beantragt. Eine Administratorin oder ein Administrator schaltet dich im Synchronisationszentrum frei.";
    });
  });

  // User name for the sign-in, next to the e-mail address
  const nameField=(value,label)=>{
    const control=Object.assign(element("input"),{type:"text",maxLength:30,value:value || "",placeholder:"Benutzername",autocapitalize:"none",spellcheck:false,autocomplete:"off"});
    control.setAttribute("aria-label",label);
    return control;
  };
  function renderAccount() {
    accountView.hidden=!workspace;
    if (!workspace) return accountView.replaceChildren();
    const field=nameField(workspace.loginName,"Dein Benutzername"),mail=element("span",workspace.email),wrap=element("label","Dein Benutzername");
    mail.dataset.localized="";
    wrap.append(field);
    const mayWrite=workspace.roles?.organization!=="viewer";
    field.disabled=!mayWrite;
    accountView.replaceChildren(element("h4","Dein Konto"),mail,wrap,...(mayWrite ? [button("Benutzername speichern",async()=>{
      const {loginName}=await send("set-login-name",{name:field.value});
      workspace.loginName=loginName;
      message.textContent=loginName ? `Du kannst dich jetzt auch mit „${loginName}“ und deinem Passwort anmelden.` : "Benutzername entfernt.";
      renderAccount();
    })] : []),element("p",mayWrite ? "Damit meldest du dich in der App und auf den Webseiten ohne E-Mail-Adresse an. Das Passwort bleibt gleich." : "Deinen Benutzernamen legt die Administration der Organisation fest."));
  }

  // Members and roles
  async function loadMembers() {
    renderMembers(await send("members"));
  }
  function roleSelect(names,value,label) {
    const select=element("select");
    select.setAttribute("aria-label",label);
    select.add(new Option("Keine Rolle",""));
    for (const [role,name] of Object.entries(names)) select.add(new Option(name,role));
    select.value=value || "";
    return select;
  }
  function renderMembers(data) {
    membersView.replaceChildren(element("summary","Mitglieder und Rollen"));
    if (!data) {
      membersView.append(button("Mitglieder laden",loadMembers));
      return;
    }
    const change=(level,member,role,extra={})=>command(async()=>{
      if (!role && !await ask(`Rolle von ${member.email || member.uid} entfernen?`)) return;
      renderMembers(await send("set-role",{level,uid:member.uid,role:role || null,email:member.email,name:member.name,...extra}));
    });
    if (data.requests.length) {
      membersView.append(element("h4","Beitrittsanfragen"));
      for (const entry of data.requests) {
        const row=element("div");
        row.className="pgb-member-row";
        const organization=roleSelect(organizationRoleNames,"viewer","Organisationsrolle");
        const project=roleSelect(projectRoleNames,entry.project===workspace.scope.project ? "operator" : "","Projektrolle");
        row.append(element("span",`${entry.name || entry.email} · ${entry.email}${entry.message ? " · „"+entry.message+"“" : ""}`),organization,project,
          button("Freischalten",async()=>{
            await send("set-role",{level:"organization",uid:entry.uid,role:organization.value || "viewer",email:entry.email,name:entry.name});
            renderMembers(project.value ? await send("set-role",{level:"project",uid:entry.uid,role:project.value,email:entry.email,name:entry.name,resolveRequest:true})
              : await send("dismiss-request",{uid:entry.uid}));
          }),
          button("Ablehnen",async()=>renderMembers(await send("dismiss-request",{uid:entry.uid}))));
        membersView.append(row);
      }
    }
    for (const [level,title,list,names] of [["organization","Organisation",data.organization,organizationRoleNames],["project","Projekt",data.project,projectRoleNames]]) {
      if (level==="organization" && !data.admin) continue;
      membersView.append(element("h4",title));
      if (!list.length) membersView.append(element("p","Keine Einträge."));
      for (const member of list) {
        const row=element("div");
        row.className="pgb-member-row";
        const select=roleSelect(names,member.role,`Rolle von ${member.email || member.uid}`);
        select.addEventListener("change",()=>void change(level,member,select.value));
        const people=[select];
        if (level==="organization") {
          const field=nameField(member.loginName,`Benutzername von ${member.email || member.uid}`);
          field.addEventListener("change",()=>void command(async()=>{
            try { await send("set-login-name",{uid:member.uid,name:field.value}); message.textContent="Benutzername gespeichert."; }
            finally { renderMembers(await send("members")); }
          }));
          people.unshift(field);
        }
        row.append(element("span",(member.name || member.email || member.uid)+(member.uid===data.self ? " (du)" : "")+(member.email && member.name ? " · "+member.email : "")),...people);
        membersView.append(row);
      }
    }
    membersView.append(element("p","Neue Personen melden sich mit ihrem Konto an und stellen dort eine Beitrittsanfrage."),button("Aktualisieren",loadMembers));
  }

  // Inventory, inspections and protocols
  async function loadInventory() {
    renderInventory(await send("inventory-status") ?? {revision:0});
  }
  function renderInventory(state) {
    inventoryView.replaceChildren(element("summary","Inventar und Protokolle in der Cloud"));
    inventoryView.append(element("p","Inventar, Prüfungen, Protokolle und Fotos werden als vollständiger, geprüfter Stand übertragen. Bei der Übernahme ersetzt der Cloud-Stand das lokale Inventar; die bisherige Datenbank wird vorher gesichert."));
    if (!state) { inventoryView.append(button("Cloud-Stand prüfen",loadInventory)); return; }
    inventoryView.append(element("p",state.revision ? `Cloud-Stand ${state.revision} · ${dateTime.format(state.editedAt)} · ${state.authorEmail || state.author} · ${state.counts?.assets ?? 0} Objekte · ${state.counts?.protocols ?? 0} Protokolle · ${state.description}` : "In der Cloud liegt noch kein Inventarstand."));
    if (workspace?.inventoryWritable) {
      inventoryView.append(button("Lokales Inventar hochladen",async()=>{
        if (!await ask("Das lokale Inventar mit allen Protokollen und Fotos als neuen Cloud-Stand hochladen?")) return;
        renderInventory(await send("inventory-upload",{base:state.revision,inventoryToken:getInventoryToken(),description:note.value.trim()}));
        message.textContent="Inventar hochgeladen.";
      }));
    }
    if (state.revision) {
      inventoryView.append(button("Cloud-Stand übernehmen",async()=>{
        if (!await ask(`Cloud-Stand ${state.revision} übernehmen? Das lokale Inventar wird ersetzt; vorher legt PGB Light eine Sicherung an.`)) return;
        const result=await send("inventory-download",{revision:state.revision,inventoryToken:getInventoryToken()});
        message.textContent=`Cloud-Stand ${result.revision} übernommen. Sicherung: ${result.backup}`;
        onInventoryReplaced();
      }));
    }
    inventoryView.append(button("Aktualisieren",loadInventory));
  }
  try {offlineScope=localStorage.getItem("pgb-last-sync-workspace") || "";} catch {}
  let again=null;
  /** The remembered sign-in, right after the start. Without a connection it tries again until it works or somebody signs in. */
  async function signInAgain(scope) {
    clearTimeout(again);
    again=null;
    if (workspace) return;
    await command(async()=>{
      if (workspace) return;
      try {await adopt(await send("restore",scope));message.textContent="";}
      catch (error) {
        const over=[401,403,404].includes(error.status);
        if (over) expected=null;
        if (!over) again=setTimeout(()=>void signInAgain(scope),20000);
        throw Error(over ? "Automatische Anmeldung nicht möglich: "+error.message : "Du bleibst angemeldet. Die Verbindung zur Cloud wird gleich noch einmal versucht.");
      }
    },{background:true,wait:true});
  }
  void (async()=>{
    if (offlineScope) await command(async()=>{journal=await local(offlineScope) || {};renderConflicts();},{background:true,wait:true});
    try {
      const remembered=await request("/firebase/workspace",{action:"remembered",body:{}});
      rememberAvailable=remembered.available;
      const preferred=remembered.entries.find(entry=>offlineScope.endsWith(`:${entry.organization}:${entry.project}`)) ?? remembered.entries[0];
      if (preferred) {
        fields.organization.value=preferred.organization;
        fields.project.value=preferred.project;
        fields.email.value=preferred.email ?? "";
        const scope={organization:preferred.organization,project:preferred.project};
        expected={email:preferred.email,name:preferred.email,...scope};
        window.addEventListener("online",()=>{if (again) void signInAgain(scope);});
        await signInAgain(scope);
      }
    } catch {/* Without the desktop app there is no remembered sign-in. */}
    show();
  })();
  setInterval(()=>{if (workspace) void command(poll,{background:true});},3000);
  window.addEventListener("offline",show);
  window.addEventListener("online",()=>{show();if (workspace) void command(poll,{background:true});});
  show();
}
