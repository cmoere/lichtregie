const localKey="pgb-light-firebase-drafts-v1";
const dateTime = new Intl.DateTimeFormat("de-DE",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Berlin"});

function element(tag,label = "") {
  const node=document.createElement(tag);
  node.textContent=label;
  return node;
}

function readPending() {
  try {return JSON.parse(localStorage.getItem(localKey)) || {};} catch {return {};}
}

function setPending(key,value) {
  const data=readPending();
  if (value) data[key]=value;
  else delete data[key];
  localStorage.setItem(localKey,JSON.stringify(data));
}

export function mountFirebaseWorkspace(host,{request,getProject,acceptProject}) {
  const login=element("form");
  login.className="pgb-firebase-form";
  const sessionPanel=element("section");
  const connection=element("p","Firebase-Anmeldung erforderlich.");
  connection.setAttribute("role","status");
  const detail=element("p");
  const message=element("p");
  message.setAttribute("role","alert");
  const summary=element("section");
  const refresh=element("button","Cloud-Entwurf prüfen");
  const stage=element("button","Lokales Projekt vormerken");
  const publish=element("button","Vorgemerkten Entwurf senden");
  const cancel=element("button","Vormerkung entfernen");
  const accept=element("button","Geprüften Cloud-Entwurf lokal übernehmen");
  const logout=element("button","Firebase abmelden");
  const signIn=element("button","Bei Firebase anmelden");
  const fields={};
  let remoteDraft;
  let workspace;
  let token="";
  let poll;
  let running=false;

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
  login.append(signIn);
  for (const button of [refresh,stage,publish,cancel,accept,logout]) button.type="button";
  const actions=element("div");
  actions.className="pgb-overview-actions";
  actions.append(refresh,stage,publish,cancel,logout);
  sessionPanel.append(detail,actions,summary,accept);
  host.append(login,connection,sessionPanel,message);

  function key() {return workspace && [workspace.uid,workspace.scope.organization,workspace.scope.project].join(":");}
  function pending() {return key() && readPending()[key()];}
  function show() {
    login.hidden=Boolean(workspace);
    sessionPanel.hidden=!workspace;
    signIn.disabled=running;
    if (!workspace) return;
    const {connected,seen,writable,remote,problem,scope}=workspace;
    connection.textContent=problem || (connected ? "Firebase verbunden" : "Firebase-Verbindung ausstehend oder unterbrochen");
    const local=pending();
    detail.textContent=[
      scope.organization+" / "+scope.project,
      writable ? "Bearbeiten" : "Lesen",
      remote ? "Cloud-Revision "+remote.revision+" · "+dateTime.format(remote.editedAt)
        : seen ? "Noch kein Cloud-Entwurf" : "Auf erste Bestätigung warten",
      local ? "Eine lokale Fassung wartet auf Übertragung" : ""
    ].filter(Boolean).join(" · ");
    refresh.disabled=running || !connected || !seen || !remote;
    stage.disabled=running || !writable || Boolean(local) || !seen || Boolean(problem);
    publish.disabled=running || !local || !connected || !seen || !writable || Boolean(problem);
    cancel.disabled=running || !local;
    logout.disabled=running;
    accept.hidden=!remoteDraft;
    accept.disabled=running || !remoteDraft || remote?.revision!==remoteDraft.revision;
  }

  async function send(action,body={}) {
    return await request("/firebase/workspace",{action,body:{...body,token}});
  }
  function report(error) {message.textContent=error.message;}
  async function command(action) {
    if (running) return;
    running=true;
    message.textContent="";
    show();
    try {await action();}
    catch(error) {report(error);}
    finally {running=false;show();}
  }
  function refreshStatus() {
    if (!workspace || running) return;
    const previous=token;
    send("status").then(value=>{
      if (previous!==token || running) return;
      workspace=value;
      show();
    }).catch(error=>{
      if (previous!==token || running) return;
      if (error.status===401) {
        clearInterval(poll);
        workspace=null;
        token="";
        remoteDraft=null;
        summary.replaceChildren();
        connection.textContent="Firebase-Sitzung abgelaufen.";
        show();
        return;
      }
      workspace={...workspace,connected:false};
      show();
    });
  }
  login.addEventListener("submit",event=>{
    event.preventDefault();
    const body=Object.fromEntries(Object.entries(fields).map(([field,node])=>[field,node.value]));
    fields.password.value="";
    command(async()=>{
      const reply=await send("login",body);
      token=reply.token;
      workspace=reply;
      poll=setInterval(refreshStatus,2500);
    });
  });
  logout.addEventListener("click",()=>command(async()=>{
    clearInterval(poll);
    try {await send("logout");}
    finally {
      token="";
      workspace=null;
      summary.replaceChildren();
      remoteDraft=null;
      connection.textContent="Firebase abgemeldet.";
    }
  }));
  stage.addEventListener("click",()=>command(async()=>{
    setPending(key(),{operation:crypto.randomUUID(),base:workspace.remote?.revision || 0,project:getProject()});
    message.textContent="Projektentwurf lokal vorgemerkt.";
  }));
  cancel.addEventListener("click",()=>command(async()=>{
    if (!window.confirm("Diese lokale Vormerkung entfernen?")) return;
    setPending(key(),null);
  }));
  publish.addEventListener("click",()=>command(async()=>{
    const local=pending();
    if (!local) return;
    workspace=await send("publish",local);
    setPending(key(),null);
    message.textContent="Cloud-Entwurf als Revision "+workspace.remote.revision+" gespeichert.";
  }));
  refresh.addEventListener("click",()=>command(async()=>{
    remoteDraft=await send("read");
    if (!remoteDraft) throw Error("In Firebase liegt kein Entwurf vor.");
    const {project,revision}=remoteDraft;
    const heading=element("h3",project.projectName || "Cloud-Entwurf");
    summary.replaceChildren(heading,element("p",[
      "Revision "+revision,project.fixtures.length+" Patch-Geräte",project.universes.length+" Universen",project.cues.length+" Szenen"
    ].join(" · ")));
  }));
  accept.addEventListener("click",()=>command(async()=>{
    if (!remoteDraft) return;
    if (await acceptProject(remoteDraft.project)) message.textContent="Cloud-Entwurf lokal übernommen.";
  }));
  show();
}
