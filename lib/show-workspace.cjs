"use strict";

const {DatabaseSync} = require("node:sqlite");
const {randomUUID} = require("node:crypto");
const {cleanProjectName} = require("../public/project-name.mjs");

const fault = (message,status=400) => Object.assign(Error(message),{status});

function createShowWorkspace(path,{offlineShow,remoteOnly=false,isBusy=()=>false}={}) {
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=1000;
    CREATE TABLE IF NOT EXISTS workstation (key TEXT PRIMARY KEY,value TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS shows (id TEXT PRIMARY KEY, payload TEXT NOT NULL, revision INTEGER NOT NULL,
      created INTEGER NOT NULL, edited INTEGER NOT NULL, archived INTEGER, working TEXT) STRICT;
    CREATE TABLE IF NOT EXISTS versions (project TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL,
      at INTEGER NOT NULL, note TEXT NOT NULL, PRIMARY KEY(project,revision)) STRICT;
    CREATE TABLE IF NOT EXISTS cloud_queue (scope TEXT PRIMARY KEY, payload TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS released (organization TEXT NOT NULL, project TEXT NOT NULL, revision INTEGER NOT NULL,
      payload TEXT NOT NULL, applied INTEGER, PRIMARY KEY(organization,project,revision)) STRICT;
    CREATE TABLE IF NOT EXISTS firestore_releases (organization TEXT NOT NULL, project TEXT NOT NULL, revision INTEGER NOT NULL,
      payload TEXT NOT NULL, applied INTEGER, PRIMARY KEY(organization,project,revision)) STRICT;`);
  const get=key=>db.prepare("SELECT value FROM workstation WHERE key=?").get(key)?.value;
  const set=(key,value)=>db.prepare("INSERT INTO workstation VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key,value);
  if (!get("id")) set("id",randomUUID());
  function mode() {return remoteOnly || get("mode")==="remote" ? "remote":"local";}
  function requireIdle() {if (isBusy()) throw fault("Beende zuerst die laufende DMX-Ausgabe oder Anschlussprüfung.",409);}
  function assertPhysical() {
    if (mode()==="remote") throw fault("Physische DMX-Ausgabe ist im Remote-Programmiermodus gesperrt.",403);
    if (get("authorized")!=="yes") throw fault("Registriere diesen Veranstaltungsarbeitsplatz lokal unter Projekte.",403);
  }
  function status() {
    const active=db.prepare("SELECT id FROM shows WHERE id=? AND archived IS NULL").get(get("active") || "")?.id || null;
    return {mode:mode(),remoteOnly,authorized:get("authorized")==="yes",workstation:get("id"),active};
  }
  function local() {
    requireIdle();
    if (remoteOnly) throw fault("Dieser Prozess wurde ausdrücklich als Remote-Arbeitsplatz gestartet.",403);
    db.exec("BEGIN IMMEDIATE");
    try {set("authorized","yes");set("mode","local");db.exec("COMMIT");}
    catch(error) {db.exec("ROLLBACK");throw error;}
    return status();
  }
  function row(id) {
    const result=db.prepare("SELECT * FROM shows WHERE id=?").get(typeof id==="string"?id:"");
    if (!result) throw fault("Das Offline-Projekt wurde nicht gefunden.",404);
    return result;
  }
  const summary=record=>({id:record.id,name:JSON.parse(record.payload).projectName || "Unbenanntes Projekt",
    revision:record.revision,created:record.created,edited:record.edited,archived:record.archived});
  const load=record=>({...summary(record),project:JSON.parse(record.payload),working:record.working && JSON.parse(record.working)});
  const encode=value=>{
    const payload=JSON.stringify(offlineShow(value));
    if (Buffer.byteLength(payload)>1048576) throw fault("Das Projekt überschreitet die Größe eines synchronisierbaren Entwurfs.",413);
    return payload;
  };
  function cacheRelease(scope,entry) {
    const project=JSON.parse(encode(entry.project));
    db.prepare("INSERT OR IGNORE INTO firestore_releases (organization,project,revision,payload) VALUES (?,?,?,?)")
      .run(scope.organization,scope.project,entry.revision,JSON.stringify({...entry,project}));
  }
  const cursorKey=scope=>`firestore-release-cursor:${scope.organization}/${scope.project}`;
  function releaseCursor(scope) {return Number(get(cursorKey(scope)) || 0);}
  function saveReleaseCursor(scope,revision) {
    if (revision>releaseCursor(scope)) set(cursorKey(scope),String(revision));
  }
  function releaseRow(body) {
    if (typeof body.organization!=="string" || typeof body.project!=="string" || !Number.isSafeInteger(body.revision)) {
      throw fault("Die Kennung der Freigabe ist ungültig.");
    }
    const table=body.source==="rtdb" ? "released" : "firestore_releases";
    const result=db.prepare(`SELECT payload,applied FROM ${table} WHERE organization=? AND project=? AND revision=?`)
      .get(body.organization,body.project,body.revision);
    if (!result) throw fault("Diese Freigabe wurde noch nicht heruntergeladen.",404);
    return result;
  }
  function create(value) {
    const payload=encode(value);
    const time=Date.now();
    const id=randomUUID();
    db.prepare("INSERT INTO shows (id,payload,revision,created,edited) VALUES (?,?,1,?,?)").run(id,payload,time,time);
    set("active",id);
    return load(row(id));
  }
  function run(action,body={}) {
    if (action==="status") return status();
    if (action==="revoke") {requireIdle();set("authorized","no");return status();}
    if (action==="queue") {
      const {scope,value}=body;
      if (typeof scope!=="string" || scope.length>310 || !scope) throw fault("Der Synchronisationsbereich ist ungültig.");
      if (value) {
        const payload=JSON.stringify(value);
        if (Buffer.byteLength(payload)>4194304) throw fault("Die Synchronisationsdaten sind zu groß.",413);
        db.prepare("INSERT INTO cloud_queue VALUES (?,?) ON CONFLICT(scope) DO UPDATE SET payload=excluded.payload").run(scope,payload);
      }
      if (value===null) db.prepare("DELETE FROM cloud_queue WHERE scope=?").run(scope);
      return JSON.parse(db.prepare("SELECT payload FROM cloud_queue WHERE scope=?").get(scope)?.payload || "null");
    }
    if (action==="releases") return db.prepare(`
      SELECT 'firestore' AS source, organization,project,revision,applied,
        json_extract(payload,'$.name') AS name,json_extract(payload,'$.approvedAt') AS approvedAt FROM firestore_releases
      UNION ALL
      SELECT 'rtdb' AS source, organization,project,revision,applied,
        json_extract(payload,'$.name') AS name,json_extract(payload,'$.approvedAt') AS approvedAt FROM released
      ORDER BY approvedAt DESC`).all();
    if (action==="release") {
      const result=releaseRow(body);
      return {...JSON.parse(result.payload),applied:result.applied};
    }
    if (action==="applied") {
      assertPhysical();
      requireIdle();
      if (body.source==="rtdb") throw fault("Alte Realtime-Database-Fassungen sind als Projektdatei verfügbar.",403);
      releaseRow(body);
      db.prepare("UPDATE firestore_releases SET applied=? WHERE organization=? AND project=? AND revision=?")
        .run(Date.now(),body.organization,body.project,body.revision);
      return status();
    }
    if (action==="list") return db.prepare("SELECT * FROM shows ORDER BY archived IS NOT NULL, edited DESC").all().map(summary);
    if (action==="read") return load(row(body.id));
    if (action==="history") {
      row(body.id);
      return db.prepare("SELECT revision,at,note FROM versions WHERE project=? ORDER BY revision DESC").all(body.id);
    }
    if (action==="version") {
      const saved=db.prepare("SELECT payload FROM versions WHERE project=? AND revision=?").get(row(body.id).id,Number(body.revision));
      if (!saved) throw fault("Diese Projektversion ist nicht vorhanden.",404);
      return JSON.parse(saved.payload);
    }
    if (action==="remote") {requireIdle();set("mode","remote");return status();}
    if (mode()!=="remote") throw fault("Öffne zuerst den Remote-Programmiermodus.",403);
    if (action==="create") return create(body.project);
    const current=row(body.id);
    if (action==="duplicate") {
      const source=JSON.parse(current.payload);
      return create({...source,showId:randomUUID(),projectName:cleanProjectName(source.projectName || "Projekt", " – Kopie")});
    }
    if (action==="archive") {
      db.prepare("UPDATE shows SET archived=? WHERE id=?").run(body.archived===false?null:Date.now(),current.id);
      if (body.archived!==false && get("active")===current.id) set("active","");
      return status();
    }
    if (current.archived) throw fault("Das Projekt ist archiviert.",409);
    if (action==="open") {set("active",current.id);return load(current);}
    if (current.id!==get("active")) throw fault("Öffne das Projekt zuerst zur Bearbeitung.",409);
    if (body.base!==current.revision) throw fault("Die lokale Fassung wurde bereits geändert. Beide Arbeitsstände werden nicht automatisch überschrieben.",409);
    if (action==="save" || action==="restore" || action==="import-version") {
      let payload;
      let working=null;
      if (action==="restore") {
        const previous=db.prepare("SELECT payload FROM versions WHERE project=? AND revision=?").get(current.id,Number(body.revision));
        if (!previous) throw fault("Diese Projektversion ist nicht vorhanden.",404);
        payload=previous.payload;
      } else if (action==="import-version") {
        payload=encode(body.project);
        if (JSON.parse(payload).showId!==JSON.parse(current.payload).showId) {
          throw fault("Die Projektdatei hat eine andere Projekt-ID. Importiere sie als eigenes Offline-Projekt.",409);
        }
      } else {
        payload=encode(body.project);
        if (body.working?.lights) {
          const project=JSON.parse(payload);
          const draft=offlineShow({...project,cues:[{name:"Programmer",fade:0,lights:body.working.lights}]});
          const {name,fade,cue}=body.working;
          working=JSON.stringify({lights:draft.cues[0].lights,dirty:body.working.dirty===true,
            name:typeof name==="string"?name.slice(0,32):"",
            fade:Number.isFinite(fade) && fade>=0 && fade<=30?fade:1.5,
            cue:project.cues.some(item=>item.id===cue)?cue:null});
        }
      }
      if (current.payload===payload && current.working===working) return action==="save"?summary(current):load(current);
      db.exec("BEGIN IMMEDIATE");
      try {
        const time=Date.now();
        if (current.payload!==payload) {
          const note=action==="restore"?"Vor Wiederherstellung":action==="import-version"?"Vor Versionsimport":"Früherer Projektstand";
          db.prepare("INSERT OR IGNORE INTO versions VALUES (?,?,?,?,?)").run(current.id,current.revision,current.payload,time,note);
        }
        const update=db.prepare("UPDATE shows SET payload=?,working=?,revision=revision+1,edited=? WHERE id=? AND revision=? AND archived IS NULL")
          .run(payload,working,time,current.id,current.revision);
        if (!update.changes) throw fault("Die lokale Revision ist nicht mehr aktuell.",409);
        db.exec("COMMIT");
      } catch(error) {
        db.exec("ROLLBACK");
        throw error;
      }
      return action==="save"?summary(row(current.id)):load(row(current.id));
    }
    if (action==="checkpoint") {
      const note=typeof body.note==="string"?body.note.trim().slice(0,200):"";
      db.prepare("INSERT INTO versions VALUES (?,?,?,?,?) ON CONFLICT(project,revision) DO NOTHING").run(current.id,current.revision,current.payload,Date.now(),note);
      return summary(current);
    }
    throw fault("Unbekannte Projektaktion.",404);
  }
  return {run,status,local,assertPhysical,cacheRelease,releaseCursor,saveReleaseCursor,close:()=>db.close()};
}

module.exports={createShowWorkspace};
