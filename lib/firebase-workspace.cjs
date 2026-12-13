"use strict";

const {randomUUID,randomBytes} = require("node:crypto");
const firebaseConfig = require("./firebase-config.cjs");
const keyPattern = /^[A-Za-z0-9_-]{1,80}$/;
const versionLimit = 1024 * 1024;
const sessionLifetime = 8 * 60 * 60 * 1000;

function fault(message,status = 400) {
  return Object.assign(Error(message),{status});
}

function scopeOf(value) {
  if (typeof value?.organization !== "string" || typeof value?.project !== "string" ||
      !keyPattern.test(value.organization) || !keyPattern.test(value.project)) {
    throw fault("Gültige Organisations- und Projekt-ID eingeben.");
  }
  return {organization:value.organization,project:value.project};
}

function cleanDraft(value) {
  if (!value || value.schema!==1 || !Number.isSafeInteger(value.revision) || value.revision<1 ||
      typeof value.payload!=="string" || Buffer.byteLength(value.payload)>versionLimit || typeof value.author!=="string" ||
      typeof value.operation!=="string" || !keyPattern.test(value.operation) || !Number.isFinite(value.editedAt)) return null;
  try {
    const project = JSON.parse(value.payload);
    if (!project || project.version!==2 || !Array.isArray(project.fixtures) || !Array.isArray(project.cues) || !Array.isArray(project.universes)) return null;
    return {revision:value.revision,name:value.name,author:value.author,editedAt:value.editedAt,operation:value.operation,project};
  } catch { return null; }
}

function timeLimit(promise,limit = 8000) {
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(fault("Firebase antwortet im Moment nicht. Eine zuvor gesendete Fassung bitte über die Cloud-Version abgleichen.",503)),limit);
    timer.unref();
  })]).finally(()=>clearTimeout(timer));
}

async function verifyPrivateDatabase(path, fetcher = fetch) {
  const url = new URL(path + ".json", firebaseConfig.databaseURL);
  url.searchParams.set("shallow", "true");
  let response;
  try {
    response = await fetcher(url, {redirect:"error", signal:AbortSignal.timeout(6000)});
    await response.body?.cancel();
  } catch {
    throw fault("Der Firebase-Zugriffsschutz konnte nicht geprüft werden. Die lokale Lichtsteuerung bleibt verfügbar.",503);
  }
  if (response.ok) {
    throw fault("Firebase erlaubt Lesen ohne Anmeldung. Die Cloud-Verwaltung bleibt gesperrt, bis die Datenbankregeln den Zugriff schützen.",403);
  }
  if (response.status !== 401 && response.status !== 403) {
    throw fault("Der Firebase-Zugriffsschutz konnte nicht geprüft werden. Die lokale Lichtsteuerung bleibt verfügbar.",503);
  }
}

async function connectFirebase(credentials, emulator) {
  const [apps, authApi, database] = await Promise.all([import("firebase/app"),import("firebase/auth"),import("firebase/database")]);
  const app = apps.initializeApp(firebaseConfig, "pgb-light-"+randomUUID());
  let auth;
  let db;
  async function close() {
    if (db) database.goOffline(db);
    try { if (auth?.currentUser) await authApi.signOut(auth); }
    finally { await apps.deleteApp(app); }
  }
  try {
    auth = authApi.initializeAuth(app, {persistence:authApi.inMemoryPersistence});
    db = database.getDatabase(app);
    if (emulator) {
      authApi.connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true});
      database.connectDatabaseEmulator(db,"127.0.0.1",9000);
    }
    const {user} = await timeLimit(authApi.signInWithEmailAndPassword(auth,credentials.email,credentials.password));
    const uid = user.uid;
    return {
      uid,
      async roles(scope) {
        const path = "pgbLightV5/"+scope.organization;
        const refs = ["/members/"+uid,"/projects/"+scope.project+"/members/"+uid];
        const [organization,project] = await timeLimit(Promise.all(refs.map(suffix=>database.get(database.ref(db,path+suffix)))));
        return {organization:organization.val(),project:project.val()};
      },
      observe(path,next,error) {
        return database.onValue(database.ref(db,path), snapshot=>next(snapshot.val()),error);
      },
      read: path=>timeLimit(database.get(database.ref(db,path)).then(snapshot=>snapshot.val())),
      update: (path,write)=>timeLimit(database.runTransaction(database.ref(db,path),write,{applyLocally:false})),
      stamp:()=>database.serverTimestamp(),
      close
    };
  } catch (error) {
    await close().catch(()=>{});
    throw error;
  }
}

function createFirebaseWorkspace({openClient = connectFirebase, verifyAccess = verifyPrivateDatabase, now = Date.now, emulator = false} = {}) {
  const sessions = new Map();
  let activeLogins = 0;
  let loginTimes = [];
  let stopped = false;
  function closeSession(token, session) {
    sessions.delete(token);
    for (const listener of session.listeners) listener();
    return session.client.close();
  }
  async function login(body) {
    if (stopped) throw fault("Firebase-Anbindung wird beendet.",503);
    if (typeof body?.email!=="string" || !/^[^\s@]+@[^\s@]+$/.test(body.email) || body.email.length>254 ||
        typeof body?.password!=="string" || !body.password || body.password.length>256) throw fault("Prüfe E-Mail-Adresse und Passwort.");
    const scope = scopeOf(body);
    const time = now();
    for (const [token,session] of sessions) if (session.expires<time) closeSession(token,session).catch(()=>{});
    loginTimes = loginTimes.filter(item=>item>=time-60000);
    if (loginTimes.length>=8 || activeLogins>=2 || sessions.size>=8) throw fault("Zu viele Anmeldungen. Warte kurz oder beende eine Cloud-Sitzung.",429);
    loginTimes.push(time);
    activeLogins++;
    let client;
    try {
      const path="pgbLightV5/"+scope.organization+"/projects/"+scope.project+"/draft";
      if (!emulator) await verifyAccess(path);
      client=await openClient({email:body.email.trim(),password:body.password},emulator);
      const roles=await client.roles(scope);
      if (stopped) throw fault("Firebase-Anbindung wird beendet.",503);
      if (!["admin","editor","viewer"].includes(roles.organization) || !["editor","viewer"].includes(roles.project)) {
        throw fault("Für diese Organisation und dieses Projekt fehlt eine Firebase-Freigabe.",403);
      }
      const token=randomBytes(32).toString("base64url");
      const session={client,expires:time+sessionLifetime,scope,path,listeners:[],connected:false,seen:false,remote:null,uid:client.uid,
        writable:roles.organization!=="viewer" && roles.project==="editor",problem:null};
      sessions.set(token,session);
      session.listeners.push(client.observe(".info/connected",online=>{session.connected=online===true;}));
      session.listeners.push(client.observe(path,value=>{
        session.remote=summary(cleanDraft(value));
        session.seen=true;
        session.problem=value!=null && !session.remote ? "Das Cloud-Projekt hat ein unbekanntes Format." : null;
      },()=>{session.problem="Cloud-Projekt kann nicht mehr gelesen werden.";session.seen=false;session.remote=null;}));
      return {token,...status(session)};
    } catch (error) {
      if (client) await client.close().catch(()=>{});
      throw error;
    } finally { activeLogins--; }
  }
  function summary(value) {
    if (!value) return null;
    const {revision,name,author,editedAt,operation}=value;
    return {revision,name,author,editedAt,operation};
  }
  function status(session) {
    return {connected:session.connected,seen:session.seen,remote:session.remote,scope:session.scope,
      uid:session.uid,writable:session.writable,problem:session.problem,emulator};
  }
  async function publish(session,body) {
    if (!session.writable) throw fault("Dieses Cloud-Projekt ist nur lesbar.",403);
    if (!session.connected || !session.seen) throw fault("Die lokale Vormerkung bleibt gespeichert. Firebase ist noch nicht verbunden.",503);
    const {operation,base,project} = body;
    if (typeof operation!=="string" || !keyPattern.test(operation) || !Number.isSafeInteger(base) || base<0 || base>=1000000000) {
      throw fault("Ungültige lokale Änderungsfassung.");
    }
    const payload = JSON.stringify(project);
    if (typeof payload!=="string" || Buffer.byteLength(payload)>versionLimit || !cleanDraft({schema:1,revision:base+1,payload,
      name:"Prüfung",author:session.uid,editedAt:now(),operation})) throw fault("Ungültiger oder zu großer Projektentwurf.");
    if (!emulator) await verifyAccess(session.path);
    const name=typeof project.projectName==="string" && project.projectName.trim() ? project.projectName.trim().slice(0,80) : "Unbenanntes Projekt";
    const observed=await session.client.read(session.path);
    if (observed?.operation===operation && observed.author===session.uid) {
      session.remote=summary(cleanDraft(observed));
      if (session.remote) return status(session);
    }
    if ((observed?.revision ?? 0)!==base || (observed!==null && !cleanDraft(observed))) {
      throw fault("In Firebase liegt eine andere Revision. Sichere deinen Entwurf und prüfe die Cloud-Fassung.",409);
    }
    const next={schema:1,revision:base+1,payload,name,author:session.uid,editedAt:session.client.stamp(),operation};
    const run=await session.client.update(session.path,current=>{
      if (current?.operation===operation) return;
      if ((current?.revision ?? 0)!==base || (current!==null && !cleanDraft(current))) return;
      return next;
    });
    let remote=cleanDraft(run.snapshot.val());
    if (!run.committed && !remote && base>0) remote=cleanDraft(await session.client.read(session.path));
    if (remote?.operation===operation && remote.author===session.uid) {
      session.remote=summary(remote);
      return status(session);
    }
    throw fault("In Firebase liegt eine andere Revision. Sichere deinen Entwurf und prüfe die Cloud-Fassung.",409);
  }
  function readableError(error) {
    if (error.status) return error;
    const code = String(error.code || "").toLowerCase();
    if (code.includes("permission")) return fault("Firebase hat diesen Zugriff verweigert.",403);
    if (code.endsWith("operation-not-allowed")) return fault("Firebase-Anmeldung mit E-Mail ist für dieses Projekt nicht freigeschaltet.",403);
    if (/invalid-credential|invalid-login-credentials|wrong-password|user-not-found|invalid-email/.test(code)) return fault("Anmeldung fehlgeschlagen. Prüfe E-Mail-Adresse und Passwort.",401);
    if (code.includes("too-many-requests")) return fault("Firebase begrenzt derzeit Anmeldeversuche.",429);
    return fault("Firebase ist nicht erreichbar oder die Anmeldung ist für dieses Projekt nicht verfügbar.",503);
  }
  async function run(action,body={}) {
    try {
      if (action==="login") return await login(body);
      const session=typeof body?.token==="string" && sessions.get(body.token);
      if (!session || session.expires<now()) {
        if (session) closeSession(body.token,session).catch(()=>{});
        throw fault("Melde dich für die Cloud-Verwaltung an.",401);
      }
      if (action==="status") return status(session);
      if (action==="logout") { await closeSession(body.token,session);return {loggedOut:true}; }
      if (action==="read") {
        if (!emulator) await verifyAccess(session.path);
        const value=await session.client.read(session.path);
        const draft=cleanDraft(value);
        if (value!=null && !draft) throw fault("Das Cloud-Projekt hat ein unbekanntes Format.",409);
        return draft;
      }
      if (action==="publish") return await publish(session,body);
      throw fault("Unbekannter Firebase-Vorgang.",404);
    } catch (error) { throw readableError(error); }
  }
  async function close() {
    stopped=true;
    await Promise.allSettled([...sessions].map(([token,session])=>closeSession(token,session)));
  }
  return {run,close};
}

module.exports={createFirebaseWorkspace,verifyPrivateDatabase};
