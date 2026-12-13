"use strict";

const {readFile,stat,writeFile,rename,appendFile,rm} = require("node:fs/promises");
const {createHash,randomUUID} = require("node:crypto");

function createIncidentControl({planPath,intentPath,logPath,output,restrictions,authorize}) {
  let intent;
  let loaded;
  let changing=false;

  async function loadIntent() {
    if (!loaded) loaded=(async()=>{
      try {
        const value=JSON.parse(await readFile(intentPath,"utf8"));
        if (!["incident","neutral"].includes(value?.mode) || !/^[a-f0-9]{64}$/.test(value?.fingerprint)) {
          throw Error("Der lokale Wiederanlaufzustand ist ungültig.");
        }
        intent=value;
      } catch(error) {
        if (error.code!=="ENOENT") throw error;
      }
    })();
    await loaded;
    return intent;
  }
  async function status() {
    const current=await loadIntent();
    const available=await stat(planPath).then(file=>file.isFile()).catch(error=>{
      if (error.code==="ENOENT") return false;
      throw error;
    });
    return {available,mode:current?.mode || "show",version:current?.version || null};
  }
  async function loadPlan(context) {
    const file=await stat(planPath).catch(()=>{
      throw Error("Für diese Anlage ist kein zusätzlich geprüfter Notfallplan hinterlegt.");
    });
    if (!file.isFile() || file.size>2*1024*1024) throw Error("Der Notfallplan ist zu groß oder ungültig.");
    const raw=await readFile(planPath);
    const fingerprint=createHash("sha256").update(raw).digest("hex");
    const {parseIncidentPlan,assertIncidentSession}=await import("../public/universe-output.mjs");
    const plan=parseIncidentPlan(JSON.parse(raw),await restrictions());
    assertIncidentSession(plan,context);
    return {plan,fingerprint};
  }
  async function restore(context) {
    const current=await loadIntent();
    if (!current) return {};
    const {plan,fingerprint}=await loadPlan(context);
    if (fingerprint!==current.fingerprint) throw Error("Der aktive Notfallplan wurde auf der Festplatte geändert. Stelle die geprüfte Fassung wieder her.");
    return {incidentPlan:plan,incidentMode:current.mode};
  }
  async function store(next,event) {
    const temp=intentPath+"."+randomUUID()+".tmp";
    try {
      if (next) {
        await writeFile(temp,JSON.stringify(next),{mode:0o600});
        await rename(temp,intentPath);
      } else {
        await rm(intentPath,{force:true});
      }
    } finally { await rm(temp,{force:true}).catch(()=>{}); }
    await appendFile(logPath,JSON.stringify(event)+"\n",{mode:0o600});
  }
  async function run(action, id, context, token) {
    if (changing) throw Error("Der vorherige Wechsel ist noch in Bearbeitung.");
    if (!context || context.id!==id || !output.busy) throw Error("Die DMX-Ausgabe ist unterbrochen.");
    changing=true;
    try {
      const current=await loadIntent();
      const actor=await authorize(token,action);
      if (action==="activate" && current?.mode==="incident") throw Error("Der zusätzliche Notfallmodus ist bereits aktiv.");
      if (action==="release" && current?.mode!=="incident") throw Error("Der zusätzliche Notfallmodus ist nicht aktiv.");
      if (action==="resume" && current?.mode!=="neutral") throw Error("Stelle zuerst die freigegebene Übergangsszene her.");
      const {plan,fingerprint}=await loadPlan(context);
      if (current && current.fingerprint!==fingerprint) throw Error("Die freigegebene Notfallkonfiguration wurde seit der Aktivierung geändert.");
      const nextMode=action==="activate"?"incident":action==="release"?"neutral":null;
      intent=nextMode ? {mode:nextMode,version:plan.version,fingerprint} : null;
      const event={at:new Date().toISOString(),actor:actor.username,action,version:plan.version};
      const persist=store(intent,event).then(()=>null,()=>"Der lokale Wiederanlaufzustand oder das Protokoll konnte nicht gespeichert werden.");
      try {
        const result=action==="activate" ? await output.activateIncident(id,plan)
          : action==="release" ? await output.releaseIncident(id) : await output.resumeShow(id);
        const warning=await persist;
        return {...result,warning};
      } catch(error) {
        if (action!=="activate") {
          await persist;
          intent=current;
          await store(current,{...event,action:"failed-"+action}).catch(()=>{});
        }
        throw error;
      }
    } finally {changing=false;}
  }
  return {status,restore,run};
}

module.exports={createIncidentControl};
