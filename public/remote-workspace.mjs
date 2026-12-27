import {ask} from "./ask-dialog.mjs";
import {uiLocale} from "./i18n.mjs";
import {packShow} from "./show-project.mjs";

const berlin=new Intl.DateTimeFormat(uiLocale,{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Berlin"});
const download = (name,data) => {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const link=document.createElement("a");
  link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
function versionDifferences(previous,current) {
  const rows=[];
  const fields={projectName:"Projektname",fixtures:"Geräte und Patch",universes:"Universen",catalogue:"Profilversionen",
    cues:"Szenen der gewählten Cue-Liste",cueLists:"Weitere Cue-Listen",cueListName:"Cue-Liste",presets:"Presets",
    overlays:"Bühnenobjekte",cablePlan:"Kabelplan",macros:"Programmiermakros",shortcutProfile:"Tastenprofil",musicShow:"Musikshow und Zeitachse"};
  const text=value=>value===undefined?"Nicht vorhanden":JSON.stringify(value,null,2);
  for (const [field,label] of Object.entries(fields)) {
    const before=previous[field],after=current[field];
    if (JSON.stringify(before)===JSON.stringify(after)) continue;
    if (Array.isArray(before) && Array.isArray(after) &&
      [...before,...after].every(item=>item && typeof item.id==="string")) {
      const old=new Map(before.map(item=>[item.id,item]));
      const now=new Map(after.map(item=>[item.id,item]));
      for (const id of new Set([...old.keys(),...now.keys()])) {
        const left=old.get(id),right=now.get(id);
        if (JSON.stringify(left)!==JSON.stringify(right)) rows.push([`${label} · ${right?.name || left?.name || id}`,text(left),text(right)]);
      }
      const oldOrder=before.map(item=>item.id),newOrder=after.map(item=>item.id);
      if (JSON.stringify(oldOrder)!==JSON.stringify(newOrder)) rows.push([`${label} · Reihenfolge`,text(oldOrder),text(newOrder)]);
    } else rows.push([label,text(before),text(after)]);
  }
  return rows;
}

export function mountRemoteWorkspace(host,{request,localAuthorization,getProject,emptyProject,getWorking,activate,onStatus,applyRelease}) {
  const el=(tag,text="")=>Object.assign(document.createElement(tag),{textContent:text});
  const send=(action,body)=>request("/show-workspace",{action,body});
  const mode=el("p");mode.setAttribute("role","status");
  const issue=el("p");issue.setAttribute("role","alert");
  const list=el("div");
  const history=el("div");
  const comparison=el("div");
  comparison.className="pgb-sync-conflicts";
  const releases=el("div");
  const actions=el("div");actions.className="pgb-overview-actions";
  const file=el("input");Object.assign(file,{type:"file",accept:".pgblight,.json,application/json",hidden:true});
  let workstation;
  let current;
  let waiting;
  let timer;
  let saving;
  let editing=false;
  let versionImport=false;
  let lastSnapshot="";
  let saveError="";
  const button=(label,action)=>{
    const control=el("button",label);control.type="button";
    control.addEventListener("click",()=>perform(action));return control;
  };
  const remote=button("Vorbereitungsmodus öffnen (ohne Licht)",async()=>{
    workstation=await send("remote");
    await loadActive();
  });
  const local=button("Zurück zum normalen Betrieb",async()=>{
    await flush();
    const result=await localAuthorization?.();
    if (result) {workstation=result;current=null;activate(null,null);}
  });
  const revoke=button("Arbeitsplatzregistrierung entfernen",async()=>{
    if (await ask("Die lokale Freigabe zur DMX-Ausgabe auf diesem Rechner entfernen?")) workstation=await send("revoke");
  });
  const copy=button("Kopie dieser Show als Entwurf öffnen",async()=>{
    await flush();
    const project=packShow(getProject());
    if (workstation.mode!=="remote") workstation=await send("remote");
    activateRecord(await send("create",{project}));
  });
  const importFile=button("Projektdatei importieren",()=>{versionImport=false;file.click();});
  const importVersion=button("Projektdatei als neue Revision",()=>{versionImport=true;file.click();});
  file.addEventListener("change",()=>{
    const chosen=file.files[0];file.value="";
    if (!chosen) return;
    void perform(async()=>{
      if (chosen.size>2*1024*1024) throw Error("Die Projektdatei ist zu groß.");
      const project=packShow(JSON.parse(await chosen.text()));
      await flush();
      if (versionImport && current) {
        if (!await ask("Den geöffneten Entwurf durch die importierte Fassung ersetzen? Der bisherige Stand wird gesichert.")) return;
        activateRecord(await send("import-version",{id:current.id,base:current.revision,project}));
        return;
      }
      if (workstation.mode!=="remote") workstation=await send("remote");
      activateRecord(await send("create",{project}));
    });
  });
  const checkpoint=button("Version sichern",async()=>{
    await flush();
    if (!current) return;
    current=await send("checkpoint",{id:current.id,base:current.revision,note:"Lokaler Zwischenstand"});
  });
  const exportFile=button(".pgblight exportieren",()=>exportCurrent());
  const retry=button("Speichern erneut versuchen",async()=>{await flush();});
  actions.append(remote,local,revoke,copy,importFile,importVersion,exportFile,checkpoint,retry);
  host.append(mode,actions,file,issue,list,history,comparison,releases);

  function describe() {
    const remote=workstation?.mode==="remote";
    const description=remote ? `Vorbereitungsmodus (ohne Licht) · ${current ? (saveError ? "Speicherung blockiert" : waiting || saving ? "Speicherung ausstehend" : `gespeichert · Stand ${current.revision}`) : "kein Projekt geöffnet"}`
      : workstation?.authorized ? "Lichtpult-Betrieb" : "Lichtpult-Betrieb · noch nicht freigegeben";
    mode.textContent=workstation?.workstation ? `${description} · Arbeitsplatz ${workstation.workstation}` : description;
    onStatus({workstation,current,saving:Boolean(waiting || saving),problem:saveError,description});
    remoteButtonState(remote);
  }
  function remoteButtonState(inRemote) {
    remote.hidden=inRemote;
    local.hidden=!localAuthorization || workstation?.remoteOnly || !inRemote && workstation?.authorized;
    revoke.hidden=inRemote || !workstation?.authorized;
    checkpoint.hidden=!inRemote;
    checkpoint.disabled=editing || !current;
    importVersion.hidden=!inRemote || !current;
    importVersion.disabled=editing;
    retry.hidden=!saveError;
    copy.disabled=editing;
    importFile.disabled=editing;
  }
  function activateRecord(record) {
    current=record;
    saveError="";
    waiting=null;
    lastSnapshot="";
    comparison.replaceChildren();
    activate(record?.project || null,record?.working || null);
  }
  async function loadActive() {
    if (workstation.mode!=="remote") return;
    activateRecord(workstation.active ? await send("read",{id:workstation.active}) : await send("create",{project:emptyProject()}));
  }
  async function perform(task) {
    if (editing || !workstation) return;
    editing=true;
    issue.textContent="";describe();
    try {await task();await refresh();}
    catch(error) {issue.textContent=error.message;}
    finally {editing=false;describe();}
  }
  function schedule() {
    if (workstation?.mode!=="remote" || !current) return;
    clearTimeout(timer);
    timer=setTimeout(()=>{void flush().catch(error=>{issue.textContent=error.message;});},350);
    waiting=true;
    describe();
  }
  async function flush() {
    clearTimeout(timer);
    if (saving) await saving;
    if (!waiting || !current) return;
    waiting=false;
    const data={id:current.id,base:current.revision,project:getProject(),working:getWorking()};
    const snapshot=JSON.stringify([data.project,data.working]);
    if (snapshot===lastSnapshot) {describe();return;}
    saving=send("save",data).then(record=>{
      current=record;
      saveError="";
      lastSnapshot=snapshot;
    }).catch(error=>{
      waiting=true;
      saveError=error.message;
      throw error;
    }).finally(()=>{saving=null;describe();});
    describe();
    await saving;
    if (waiting) await flush();
  }
  function exportCurrent() { download("PGB-Light-Projekt.pgblight",packShow(getProject())); }
  async function refresh() {
    workstation=await send("status");
    const projects=await send("list");
    list.replaceChildren(el("h3","Offline-Projekte"));
    for (const project of projects) {
      const row=el("div");row.className="pgb-overview-actions";
      row.append(el("span",`${project.name} · Revision ${project.revision}${project.archived?" · Archiviert":""}`));
      if (workstation.mode==="remote") {
        if (!project.archived) row.append(button("Öffnen",async()=>{await flush();activateRecord(await send("open",{id:project.id}));}));
        row.append(button("Duplizieren",async()=>{await flush();activateRecord(await send("duplicate",{id:project.id}));}),
          button(project.archived?"Archivierung aufheben":"Archivieren",async()=>{
            await flush();
            if (!project.archived && !await ask(`„${project.name}“ archivieren?`)) return;
            workstation=await send("archive",{id:project.id,archived:!project.archived});
            if (current?.id===project.id && !project.archived) await loadActive();
          }));
      }
      list.append(row);
    }
    history.replaceChildren();
    releases.replaceChildren(el("h3","Heruntergeladene Freigaben"));
    const downloaded=await send("releases");
    if (!downloaded.length) releases.append(el("p","Auf diesem Arbeitsplatz liegt keine heruntergeladene Freigabe vor."));
    for (const {source,organization,project,revision,name,approvedAt,applied} of downloaded) {
      const row=el("div");row.className="pgb-overview-actions";
      const scope={source,organization,project,revision};
      const inRemote=workstation.mode==="remote";
      row.append(el("span",`${name} · ${organization}/${project} · R${revision} · ${berlin.format(approvedAt)}${source==="rtdb"?" · Ältere RTDB-Fassung":applied?" · Lokal übernommen":""}`));
      row.append(button("Projektdatei exportieren",async()=>download(`PGB-Light-R${revision}.pgblight`,packShow((await send("release",scope)).project))));
      if (inRemote || (source==="firestore" && workstation.authorized)) row.append(button(inRemote?"Als Entwurf öffnen":"Kompatibilität prüfen und übernehmen",async()=>{
        const release=await send("release",scope);
        if (inRemote) {await openProject(release.project);return;}
        if (await applyRelease(release)) await send("applied",scope);
      }));
      releases.append(row);
    }
    if (!current) return;
    history.append(el("h3","Lokale Versionen"));
    for (const item of await send("history",{id:current.id})) {
      const row=el("div");row.className="pgb-overview-actions";
      row.append(el("span",`Revision ${item.revision} · ${berlin.format(item.at)}${item.note?` · ${item.note}`:""}`),
        button("Exportieren",async()=>download(`PGB-Light-R${item.revision}.pgblight`,packShow(await send("version",{id:current.id,revision:item.revision})))),
        button("Mit aktuellem Stand vergleichen",async()=>{
          await flush();
          const previous=await send("version",{id:current.id,revision:item.revision});
          const changed=versionDifferences(previous,packShow(getProject()).project);
          comparison.replaceChildren(el("h3",`Revision ${item.revision} und aktueller Stand`),
            button("Vergleich schließen",()=>comparison.replaceChildren()));
          if (!changed.length) comparison.append(el("p","Keine Unterschiede in den Projektwerten."));
          for (const [name,before,after] of changed) {
            const details=el("details");
            details.append(el("summary",name),el("strong","Gespeicherte Version"),el("pre",before),el("strong","Aktueller Stand"),el("pre",after));
            comparison.append(details);
          }
        }),
        button("Wiederherstellen",async()=>{
          if (!await ask(`Revision ${item.revision} als neuen Arbeitsstand übernehmen?`)) return;
          await flush();
          activateRecord(await send("restore",{id:current.id,base:current.revision,revision:item.revision}));
        }));
      history.append(row);
    }
  }
  async function openProject(project) {
    const validated=packShow(project);
    await flush();
    workstation=await send("remote");
    activateRecord(await send("create",{project:validated}));describe();
  }
  return {schedule,flush,exportCurrent,openProject,refresh:()=>perform(async()=>{}),
    /** Back to normal operation on this computer (same as "Veranstaltungsarbeitsplatz anmelden"). */
    leaveRemote(){ if (!workstation?.remoteOnly) local.click(); },
    async initialize(){
    workstation=await send("status");await loadActive();describe();
  }};
}
