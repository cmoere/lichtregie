"use strict";

const {randomUUID,randomBytes} = require("node:crypto");
const {isDeepStrictEqual} = require("node:util");
const firebaseConfig = require("./firebase-config.cjs");
const keyPattern = /^[A-Za-z0-9_-]{1,80}$/;
const versionLimit = 960 * 1024;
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

const organizationPath=scope=>`pgbLightV7/${scope.organization}`;
const projectPath=scope=>`${organizationPath(scope)}/projects/${scope.project}`;
const draftPath=scope=>`${projectPath(scope)}/pgbLightDrafts/current`;
const releasesPath=scope=>`${projectPath(scope)}/pgbLightReleases`;
const receiptPath=(scope,operation)=>`${projectPath(scope)}/pgbLightReceipts/${operation}`;
const asMillis=value=>value?.toMillis?.();

function summary(value) {
  if (!value || value.schema!==1 || !Number.isSafeInteger(value.revision) || value.revision<1 ||
      typeof value.author!=="string" || typeof value.name!=="string" || typeof value.operation!=="string" ||
      !keyPattern.test(value.operation) || !Number.isFinite(asMillis(value.editedAt)) || !Number.isFinite(asMillis(value.metadata?.createdAt))) return null;
  const {revision,name,author,operation,ready,metadata}=value;
  return {revision,name,author,editedAt:asMillis(value.editedAt),operation,ready:ready===true,
    metadata:{...metadata,createdAt:asMillis(metadata.createdAt)}};
}

function cleanDraft(value) {
  const identity=summary(value);
  if (!identity || typeof value.payload!=="string" || Buffer.byteLength(value.payload)>versionLimit) return null;
  try {
    const project=JSON.parse(value.payload);
    if (!project || project.version!==2 || !Array.isArray(project.fixtures) || !Array.isArray(project.cues) || !Array.isArray(project.universes)) return null;
    return {...identity,project};
  } catch {return null;}
}

function cleanRelease(value) {
  const draft=cleanDraft(value);
  return draft && typeof value.approvedBy==="string" && Number.isFinite(asMillis(value.approvedAt)) ?
    {...draft,approvedBy:value.approvedBy,approvedAt:asMillis(value.approvedAt)} : null;
}

function timeLimit(promise,limit=8000) {
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(fault("Firestore antwortet im Moment nicht. Vorgemerkte Änderungen bleiben lokal gespeichert.",503)),limit);
    timer.unref();
  })]).finally(()=>clearTimeout(timer));
}

async function verifyPrivateFirestore(scope,fetcher=fetch) {
  const documents=`https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/`;
  const paths=[draftPath(scope),releasesPath(scope)+"?pageSize=1&mask.fieldPaths=revision"];
  const statuses=await Promise.all(paths.map(async path=>{
    try {
      const response=await fetcher(new URL(path,documents),{redirect:"error",signal:AbortSignal.timeout(6000)});
      await response.body?.cancel();
      return response.status;
    } catch {return 0;}
  }));
  if (statuses.some(status=>status>=200 && status<300)) {
    throw fault("Firestore erlaubt einen Projektabruf ohne Anmeldung. Die Synchronisation ist gesperrt.",403);
  }
  if (statuses.some(status=>status===404)) throw fault("Die Standarddatenbank in Firestore ist noch nicht eingerichtet.",503);
  if (statuses.some(status=>status!==401 && status!==403)) {
    throw fault("Der Firestore-Zugriffsschutz konnte nicht geprüft werden. Der Offline-Programmiermodus ist verfügbar.",503);
  }
}

async function connectFirebase(credentials,emulator) {
  const [apps,authApi,firestore]=await Promise.all([import("firebase/app"),import("firebase/auth"),import("firebase/firestore")]);
  const app=apps.initializeApp(firebaseConfig,"pgb-light-"+randomUUID());
  let auth;
  let db;
  async function close() {
    try {if (db) await firestore.terminate(db);}
    finally {
      try {if (auth?.currentUser) await authApi.signOut(auth);}
      finally {await apps.deleteApp(app);}
    }
  }
  try {
    auth=authApi.initializeAuth(app,{persistence:authApi.inMemoryPersistence});
    db=firestore.getFirestore(app);
    if (emulator) {
      authApi.connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true});
      firestore.connectFirestoreEmulator(db,"127.0.0.1",8080);
    }
    const {user}=await timeLimit(authApi.signInWithEmailAndPassword(auth,credentials.email,credentials.password));
    const uid=user.uid;
    const ref=path=>firestore.doc(db,path);
    const value=snapshot=>snapshot.exists()?snapshot.data():null;
    const read=path=>timeLimit(firestore.getDocFromServer(ref(path)).then(value));
    const releases=path=>firestore.collection(db,path);
    return {
      uid,read,close,
      stamp:firestore.serverTimestamp,
      async roles(scope) {
        const [organization,project]=await Promise.all([read(`${organizationPath(scope)}/members/${uid}`),read(`${projectPath(scope)}/members/${uid}`)]);
        return {organization:organization?.role,project:project?.role};
      },
      observe(path,next,error) {
        return firestore.onSnapshot(ref(path),{includeMetadataChanges:true},snapshot=>next(value(snapshot),!snapshot.metadata.fromCache),error);
      },
      observeLatest(path,next,error) {
        const query=firestore.query(releases(path),firestore.orderBy("revision","desc"),firestore.limit(1));
        return firestore.onSnapshot(query,{includeMetadataChanges:true},snapshot=>{
          if (!snapshot.metadata.fromCache) next(snapshot.docs[0]?.data() ?? null);
        },error);
      },
      recent(path,after) {
        const query=firestore.query(releases(path),firestore.where("revision",">",after),firestore.orderBy("revision"),firestore.limit(10));
        return timeLimit(firestore.getDocsFromServer(query).then(snapshot=>snapshot.docs.map(doc=>doc.data())));
      },
      transact(work) {
        return timeLimit(firestore.runTransaction(db,tx=>work({
          get:path=>tx.get(ref(path)).then(value),
          set:(path,data)=>tx.set(ref(path),data)
        })));
      }
    };
  } catch (error) {
    await close().catch(()=>{});
    throw error;
  }
}

function createFirebaseWorkspace({openClient=connectFirebase,verifyAccess=verifyPrivateFirestore,cacheRelease=()=>{},
  releaseCursor=()=>0,saveReleaseCursor=()=>{},workstationId=()=>"unregistered",now=Date.now,emulator=false}={}) {
  const sessions=new Map();
  let activeLogins=0;
  let loginTimes=[];
  let stopped=false;
  async function closeSession(token,session) {
    sessions.delete(token);
    for (const listener of session.listeners) listener();
    await session.client.close();
  }
  function status(session) {
    return {provider:"firestore",connected:session.connected,seen:session.seen,remote:session.remote,scope:session.scope,
      uid:session.uid,writable:session.writable,approver:session.approver,approved:session.approved,problem:session.problem,
      downloaded:releaseCursor(session.scope),emulator};
  }
  async function login(body) {
    if (stopped) throw fault("Firebase-Anbindung wird beendet.",503);
    if (typeof body?.email!=="string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) || body.email.length>254 ||
        typeof body?.password!=="string" || !body.password || body.password.length>256) throw fault("Prüfe E-Mail-Adresse und Passwort.");
    const scope=scopeOf(body);
    const time=now();
    for (const [token,session] of sessions) if (session.expires<time) void closeSession(token,session).catch(()=>{});
    loginTimes=loginTimes.filter(item=>item>=time-60000);
    if (loginTimes.length>=8 || activeLogins>=2 || sessions.size>=8) throw fault("Zu viele Anmeldungen. Warte kurz oder beende eine Cloud-Sitzung.",429);
    loginTimes.push(time);
    activeLogins++;
    let client;
    try {
      if (!emulator) await verifyAccess(scope);
      client=await openClient({email:body.email.trim(),password:body.password},emulator);
      const roles=await client.roles(scope);
      if (stopped) throw fault("Firebase-Anbindung wird beendet.",503);
      if (!["admin","editor","viewer"].includes(roles.organization) || !["editor","viewer","programmer","operator","lead"].includes(roles.project)) {
        throw fault("Für diese Organisation und dieses Projekt fehlt eine Mitgliedschaft in Firestore.",403);
      }
      const token=randomBytes(32).toString("base64url");
      const writable=roles.organization!=="viewer" && ["editor","programmer","lead"].includes(roles.project);
      const approver=writable && (roles.organization==="admin" || roles.project==="lead");
      const path=draftPath(scope),releases=releasesPath(scope);
      const session={client,expires:time+sessionLifetime,scope,path,releases,listeners:[],connected:false,seen:false,remote:null,
        approved:null,uid:client.uid,writable,approver,problem:null};
      session.listeners.push(client.observe(path,(value,server)=>{
        session.connected=server;
        if (!server) return;
        session.remote=summary(value);
        session.seen=true;
        session.problem=value!=null && !session.remote ? "Das Cloud-Projekt hat ein unbekanntes Format." : null;
      },()=>{
        session.problem="Der Firestore-Entwurf kann nicht mehr gelesen werden.";
        session.connected=false;
        session.seen=false;
        session.remote=null;
      }));
      session.listeners.push(client.observeLatest(releases,value=>{
        const latest=summary(value);
        session.approved=latest && {...latest,approvedBy:value.approvedBy,approvedAt:asMillis(value.approvedAt)};
      },()=>{session.approved=null;}));
      sessions.set(token,session);
      return {token,...status(session)};
    } catch(error) {
      if (client) await client.close().catch(()=>{});
      throw error;
    } finally {activeLogins--;}
  }
  async function publish(session,body) {
    if (!session.writable) throw fault("Dieses Cloud-Projekt ist nur lesbar.",403);
    if (!session.connected || !session.seen) throw fault("Die lokale Vormerkung bleibt gespeichert. Firestore ist noch nicht verbunden.",503);
    const {operation,base,project}=body;
    if (typeof operation!=="string" || !keyPattern.test(operation) || !Number.isSafeInteger(base) || base<0 || base>=1000000000) {
      throw fault("Ungültige lokale Änderungsfassung.");
    }
    const {offlineShow}=await import("../public/show-project.mjs");
    if (!Array.isArray(project?.fixtures)) throw fault("Ungültiger Projektentwurf.");
    const safe=offlineShow({master:100,blackout:true,active:-1,lights:project.fixtures.map(()=>({level:0,color:"#ffffff"})),...project});
    const payload=JSON.stringify(safe);
    if (Buffer.byteLength(payload)>versionLimit) throw fault("Der Firestore-Entwurf überschreitet 960 KiB.",413);
    const name=typeof safe.projectName==="string" && safe.projectName.trim() || "Unbenanntes Projekt";
    const receipt=receiptPath(session.scope,operation);
    await session.client.transact(async tx=>{
      const previousReceipt=await tx.get(receipt);
      if (previousReceipt?.author===session.uid) return;
      if (previousReceipt) throw fault("Diese Änderungs-ID ist bereits vergeben.",409);
      const current=await tx.get(session.path);
      if ((current?.revision ?? 0)!==base || (current!==null && !cleanDraft(current))) {
        throw fault("In Firestore liegt eine andere Revision. Sichere deinen Entwurf und prüfe die Cloud-Fassung.",409);
      }
      const metadata={baseRevision:base,workstation:workstationId(),
        description:typeof body.description==="string" && body.description.trim() ? body.description.trim().slice(0,200) : "Programmierung gespeichert",
        createdBy:current?.metadata?.createdBy || session.uid,createdAt:current?.metadata?.createdAt || session.client.stamp()};
      const identity={schema:1,revision:base+1,name,author:session.uid,editedAt:session.client.stamp(),operation,ready:body.ready===true,metadata};
      tx.set(session.path,{...identity,payload});
      tx.set(receipt,identity);
    });
    const confirmed=summary(await session.client.read(receipt));
    if (confirmed?.operation!==operation || confirmed.author!==session.uid) throw fault("Firestore hat die gesendete Revision noch nicht bestätigt.",503);
    if (!session.remote || session.remote.revision<=confirmed.revision) session.remote=confirmed;
    return {...status(session),receipt:confirmed};
  }
  async function approve(session,revision) {
    if (!session.approver) throw fault("Nur die berechtigte Lichttechnikleitung kann eine Version freigeben.",403);
    if (!Number.isSafeInteger(revision) || revision<1 || revision>1000000000) throw fault("Ungültige Freigaberevision.");
    if (!session.connected || !session.seen) throw fault("Firestore ist noch nicht verbunden.",503);
    const {offlineShow}=await import("../public/show-project.mjs");
    const path=`${session.releases}/${revision}`;
    await session.client.transact(async tx=>{
      if (await tx.get(path)) return;
      const value=await tx.get(session.path);
      const draft=cleanDraft(value);
      if (!draft?.ready || draft.revision!==revision) throw fault("Der vorgelegte Entwurf ist nicht mehr zur Freigabe bereit.",409);
      if (!isDeepStrictEqual(JSON.parse(JSON.stringify(offlineShow(draft.project))),draft.project)) {
        throw fault("Die vorgelegte Fassung enthält nicht freigabefähige Projektdaten. Öffne und synchronisiere den Entwurf erneut.");
      }
      tx.set(path,{...value,approvedBy:session.uid,approvedAt:session.client.stamp()});
    });
    const approved=cleanRelease(await session.client.read(path));
    if (!approved || approved.revision!==revision) throw fault("Die Freigabe wurde nicht bestätigt.",409);
    cacheRelease(session.scope,approved);
    return approved;
  }
  async function download(session) {
    if (!session.connected) throw fault("Firestore ist nicht verbunden.",503);
    const after=releaseCursor(session.scope);
    const page=await session.client.recent(session.releases,after);
    for (const value of page) {
      const release=cleanRelease(value);
      if (!release) throw fault("Eine gespeicherte Freigabe hat ein unbekanntes Format.",409);
      cacheRelease(session.scope,release);
    }
    const downloaded=Math.max(after,page.at(-1)?.revision ?? after);
    saveReleaseCursor(session.scope,downloaded);
    return {downloaded,count:page.length};
  }
  function readableError(error) {
    if (error.status) return error;
    const code=String(error.code || "").toLowerCase();
    if (code.includes("permission")) return fault("Firestore hat diesen Zugriff verweigert. Prüfe die Projektmitgliedschaft.",403);
    if (code.endsWith("operation-not-allowed")) return fault("Firebase-Anmeldung mit E-Mail ist für dieses Projekt nicht freigeschaltet.",403);
    if (/invalid-credential|invalid-login-credentials|wrong-password|user-not-found|invalid-email/.test(code)) return fault("Anmeldung fehlgeschlagen. Prüfe E-Mail-Adresse und Passwort.",401);
    if (code.includes("too-many-requests") || code.includes("resource-exhausted")) {
      return fault("Das Firebase-Nutzungslimit wurde erreicht. Der lokale Entwurf bleibt gespeichert.",429);
    }
    return fault("Firestore ist nicht erreichbar oder für dieses Projekt noch nicht eingerichtet.",503);
  }
  async function run(action,body={}) {
    try {
      if (action==="login") return await login(body);
      const session=typeof body?.token==="string" && sessions.get(body.token);
      if (!session || session.expires<now()) {
        if (session) void closeSession(body.token,session).catch(()=>{});
        throw fault("Melde dich für die Cloud-Verwaltung an.",401);
      }
      if (action==="status") return status(session);
      if (action==="logout") {await closeSession(body.token,session);return {loggedOut:true};}
      if (action==="read") {
        const value=await session.client.read(session.path);
        const draft=cleanDraft(value);
        if (value!=null && !draft) throw fault("Das Cloud-Projekt hat ein unbekanntes Format.",409);
        return draft;
      }
      if (action==="publish") return await publish(session,body);
      if (action==="approve") return await approve(session,body.revision);
      if (action==="releases") return await download(session);
      throw fault("Unbekannter Firebase-Vorgang.",404);
    } catch(error) {throw readableError(error);}
  }
  async function close() {
    stopped=true;
    await Promise.allSettled([...sessions].map(([token,session])=>closeSession(token,session)));
  }
  return {run,close};
}

module.exports={createFirebaseWorkspace,verifyPrivateFirestore};
