"use strict";

const {createHash,randomUUID,randomBytes,scryptSync,timingSafeEqual} = require("node:crypto");
const {isDeepStrictEqual} = require("node:util");
const {gunzipSync,gzipSync} = require("node:zlib");
const firebaseConfig = require("./firebase-config.cjs");
const {storedPersistence} = require("./firebase-session-store.cjs");
const keyPattern = /^[A-Za-z0-9_-]{1,80}$/;
const uidPattern = /^[A-Za-z0-9_-]{1,128}$/;
// A Firestore document holds up to 1 MiB; drafts are stored gzip-compressed and base64-encoded.
const versionLimit = 960 * 1024;
const projectLimit = 32 * 1024 * 1024;
const partSize = 900 * 1024;
const inventoryLimit = 150 * 1024 * 1024;
const sessionLifetime = 8 * 60 * 60 * 1000;
const signInOver = /token-expired|invalid-user-token|invalid-refresh-token|revoked|user-disabled|user-not-found/i;
const rememberedLifetime = 30 * 24 * 60 * 60 * 1000;
const organizationRoles = ["admin","editor","viewer"];
const projectRoles = ["lead","programmer","editor","operator","viewer"];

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
const inventoryHeadPath=scope=>`${organizationPath(scope)}/pgbLightInventory/current`;
const scenePlanPath=scope=>`${organizationPath(scope)}/scenePlan/current`;
const relayPath=id=>`pgbLightRelay/${id}`;
const relayId=token=>createHash("sha256").update(String(token)).digest("hex");
/** Public HTTPS pages (GitHub Pages) for phones and the online scene plan. */
const siteUrl="https://cmoere.github.io/lichtregie";
/** Pages with an account, and how long a handed-over sign-in may wait for its page. */
const accountPages=["kabelplan","szenenplan"];
const webLoginLifetime=3*60*1000;
const inventoryPartsPath=scope=>`${organizationPath(scope)}/pgbLightInventoryParts`;
const requestsPath=scope=>`${organizationPath(scope)}/accessRequests`;
const scopeKey=scope=>`${scope.organization}/${scope.project}`;
const asMillis=value=>value?.toMillis?.();

function summary(value) {
  if (!value || value.schema!==1 || !Number.isSafeInteger(value.revision) || value.revision<1 ||
      typeof value.author!=="string" || typeof value.name!=="string" || typeof value.operation!=="string" ||
      !keyPattern.test(value.operation) || !Number.isFinite(asMillis(value.editedAt)) || !Number.isFinite(asMillis(value.metadata?.createdAt))) return null;
  const {revision,name,author,operation,ready,metadata}=value;
  return {revision,name,author,editedAt:asMillis(value.editedAt),operation,ready:ready===true,
    metadata:{...metadata,createdAt:asMillis(metadata.createdAt)}};
}

function encodePayload(json) {
  const raw=Buffer.from(json);
  if (raw.length>projectLimit) throw fault("Das Projekt ist größer als 32 MiB und kann nicht synchronisiert werden.",413);
  const payload=gzipSync(raw,{level:9}).toString("base64");
  if (payload.length>versionLimit) throw fault("Der Firestore-Entwurf überschreitet auch komprimiert 960 KiB.",413);
  return {payload,encoding:"gzip-base64"};
}

function decodePayload(value) {
  if (typeof value.payload!=="string" || value.payload.length>versionLimit) return null;
  if (value.encoding===undefined) return value.payload;
  if (value.encoding!=="gzip-base64") return null;
  return gunzipSync(Buffer.from(value.payload,"base64"),{maxOutputLength:projectLimit}).toString("utf8");
}

function cleanDraft(value) {
  const identity=summary(value);
  if (!identity) return null;
  try {
    const json=decodePayload(value);
    if (json===null) return null;
    const project=JSON.parse(json);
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

/** Salted hash of a password that Firebase has just accepted, so that the lock of the desk also opens without internet. */
const secretOptions={N:32768,r:8,p:1,maxmem:64*1024*1024};
function hashSecret(password,salt=randomBytes(16)) {
  return {salt:salt.toString("base64"),hash:scryptSync(password,salt,32,secretOptions).toString("base64")};
}
function matchesSecret(secret,password) {
  if (typeof secret?.salt!=="string" || typeof secret?.hash!=="string") return false;
  const expected=Buffer.from(secret.hash,"base64"),actual=scryptSync(password,Buffer.from(secret.salt,"base64"),32,secretOptions);
  return expected.length===actual.length && timingSafeEqual(expected,actual);
}

/** Reads one directory entry before the sign-in, as the web pages do. */
async function readPublicEntry(path,{emulator=false,fetcher=fetch}={}) {
  const host=emulator ? "http://127.0.0.1:8080" : "https://firestore.googleapis.com";
  const response=await fetcher(new URL(`${host}/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/${path}`),
    {redirect:"error",signal:AbortSignal.timeout(8000)});
  if (response.status===404) { await response.body?.cancel(); return null; }
  if (!response.ok) throw fault("Der Benutzername konnte nicht geprüft werden. Versuche es noch einmal oder nimm die E-Mail-Adresse.",503);
  return (await response.json()).fields?.open?.stringValue ?? null;
}

async function connectFirebase(credentials,emulator,{persistence}={}) {
  const [apps,authApi,firestore]=await Promise.all([import("firebase/app"),import("firebase/auth"),import("firebase/firestore")]);
  const app=apps.initializeApp(firebaseConfig,"pgb-light-"+randomUUID());
  let auth;
  let db;
  async function close({keep=false}={}) {
    try {if (db) await firestore.terminate(db);}
    finally {
      try {if (auth?.currentUser && !keep) await authApi.signOut(auth);}
      finally {await apps.deleteApp(app);}
    }
  }
  try {
    auth=authApi.initializeAuth(app,{persistence:persistence ?? authApi.inMemoryPersistence});
    db=firestore.getFirestore(app);
    if (emulator) {
      authApi.connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true});
      firestore.connectFirestoreEmulator(db,"127.0.0.1",8080);
    }
    let user;
    if (credentials.restore) {
      await timeLimit(auth.authStateReady());
      user=auth.currentUser;
      if (!user) throw fault("Die gespeicherte Anmeldung ist abgelaufen. Melde dich erneut an.",401);
      await timeLimit(user.getIdToken(true));
    } else ({user}=await timeLimit(authApi.signInWithEmailAndPassword(auth,credentials.email,credentials.password)));
    const uid=user.uid;
    const email=user.email ?? "";
    const ref=path=>firestore.doc(db,path);
    const value=snapshot=>snapshot.exists()?snapshot.data():null;
    const read=path=>timeLimit(firestore.getDocFromServer(ref(path)).then(value));
    const releases=path=>firestore.collection(db,path);
    const collection=path=>firestore.collection(db,path);
    return {
      uid,email,read,close,
      // For the sign-in on the own web pages: the signed-in user as Firebase stores it.
      async account() { await timeLimit(user.getIdToken()); return user.toJSON(); },
      stamp:firestore.serverTimestamp,
      time:millis=>firestore.Timestamp.fromMillis(millis),
      write:(path,data)=>timeLimit(firestore.setDoc(ref(path),data)),
      remove:path=>timeLimit(firestore.deleteDoc(ref(path))),
      list:(path,{field,equals,order,max=200}={})=>{
        const constraints=[];
        if (field) constraints.push(firestore.where(field,"==",equals));
        if (order) constraints.push(firestore.orderBy(order));
        constraints.push(firestore.limit(max));
        return timeLimit(firestore.getDocsFromServer(firestore.query(collection(path),...constraints))
          .then(snapshot=>snapshot.docs.map(doc=>({id:doc.id,...doc.data()}))),20000);
      },
      batch:(entries)=>{
        const batch=firestore.writeBatch(db);
        for (const [path,data] of entries) data===null ? batch.delete(ref(path)) : batch.set(ref(path),data);
        return timeLimit(batch.commit(),60000);
      },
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
          set:(path,data)=>tx.set(ref(path),data),
          delete:path=>tx.delete(ref(path))
        })));
      }
    };
  } catch (error) {
    await close().catch(()=>{});
    throw error;
  }
}

function createFirebaseWorkspace({openClient=connectFirebase,verifyAccess=verifyPrivateFirestore,readEntry=readPublicEntry,cacheRelease=()=>{},
  releaseCursor=()=>0,saveReleaseCursor=()=>{},workstationId=()=>"unregistered",now=Date.now,emulator=false,
  sessionStore=null,inventory=null}={}) {
  let store=sessionStore;
  let inventoryBridge=inventory;
  const sessions=new Map();
  let activeLogins=0;
  let loginTimes=[];
  let stopped=false;
  async function closeSession(token,session,{keep=session.remembered}={}) {
    sessions.delete(token);
    for (const listener of session.listeners) listener();
    await session.client.close({keep});
  }
  function status(session) {
    return {provider:"firestore",connected:session.connected,seen:session.seen,remote:session.remote,scope:session.scope,
      uid:session.uid,email:session.email,writable:session.writable,approver:session.approver,approved:session.approved,problem:session.problem,
      downloaded:releaseCursor(session.scope),emulator,remembered:session.remembered,roles:session.roles,
      loginName:session.loginName ?? "",manager:session.manager,admin:session.admin,inventoryWritable:session.inventoryWritable};
  }
  function rememberable() {
    try {return Boolean(store?.available());} catch {return false;}
  }
  function checkCredentials(body) {
    if (typeof body?.email!=="string" || !body.email.trim() || body.email.length>254 ||
        typeof body?.password!=="string" || !body.password || body.password.length>256) throw fault("Prüfe Benutzername oder E-Mail-Adresse und Passwort.");
  }
  // User names: two small entries in the relay collection, name → e-mail and account → name. They carry
  // an expiry because the rules ask for one; only the hand-over of forms checks it, reading does not.
  const loginNames=()=>import("../public/login-name.mjs");
  const wrongLogin=()=>fault("Anmeldung fehlgeschlagen. Prüfe Benutzername oder E-Mail-Adresse und Passwort.",401);
  const parseEntry=text=>{ try { return JSON.parse(text ?? ""); } catch { return null; } };
  async function loginEmail(value,{organization}) {
    const {cleanLoginName,isEmail,nameEntry}=await loginNames();
    const text=value.trim();
    if (text.includes("@")) { if (isEmail(text)) return text; throw fault("Prüfe Benutzername oder E-Mail-Adresse und Passwort."); }
    const name=cleanLoginName(text);
    if (!name) throw wrongLogin();
    const entry=parseEntry(await readEntry(relayPath(relayId(nameEntry(organization,name))),{emulator}));
    if (!isEmail(String(entry?.email ?? ""))) throw wrongLogin();
    return entry.email;
  }
  async function loginNameOf(session,uid) {
    const {accountEntry}=await loginNames();
    return parseEntry((await session.client.read(relayPath(relayId(accountEntry(session.scope.organization,uid)))))?.open)?.name ?? "";
  }
  /** Sets, changes or removes a user name: the own one, or as administrator that of a member. */
  async function setLoginName(session,body) {
    const {cleanLoginName,isEmail,nameEntry,accountEntry}=await loginNames();
    const uid=body?.uid ?? session.uid;
    if (typeof uid!=="string" || !uidPattern.test(uid)) throw fault("Ungültige Firebase-UID.");
    if (!["admin","editor"].includes(session.roles.organization) || (uid!==session.uid && !session.admin)) throw fault("Benutzernamen für andere legt die Administration der Organisation fest.",403);
    const {organization}=session.scope,wanted=String(body?.name ?? "").trim(),name=cleanLoginName(wanted);
    if (wanted && !name) throw fault("Ein Benutzername hat 3 bis 30 Zeichen: Buchstaben, Ziffern, Punkt, Strich und Unterstrich.");
    const email=uid===session.uid ? session.email : (await session.client.read(`${organizationPath(session.scope)}/members/${uid}`))?.email;
    if (name && !isEmail(String(email ?? ""))) throw fault("Für dieses Mitglied ist keine E-Mail-Adresse gespeichert.",409);
    const accountPath=relayPath(relayId(accountEntry(organization,uid))),namePath=relayPath(relayId(nameEntry(organization,name)));
    const old=await loginNameOf(session,uid);
    if (name && name!==old && await session.client.read(namePath)) throw fault("Dieser Benutzername ist schon vergeben.",409);
    // The rules only know creating and deleting here, no changing.
    if (old) await session.client.batch([[relayPath(relayId(nameEntry(organization,old))),null],[accountPath,null]]);
    if (name) {
      const entry=open=>({org:organization,createdBy:session.uid,createdAt:session.client.stamp(),expiresAt:session.client.time(now()+webLoginLifetime),
        open:JSON.stringify(open),receipt:null,error:null});
      await session.client.batch([[namePath,entry({v:1,email})],[accountPath,entry({v:1,name})]]);
    }
    if (uid===session.uid) session.loginName=name;
    return {uid,loginName:name};
  }
  async function login(body) {
    if (stopped) throw fault("Firebase-Anbindung wird beendet.",503);
    const restoring=body?.restore===true;
    if (!restoring) checkCredentials(body);
    const scope=scopeOf(body);
    const remember=restoring || body.remember===true;
    if (remember && !rememberable()) throw fault("Dieser Rechner kann die Anmeldung nicht verschlüsselt speichern. Melde dich ohne „Angemeldet bleiben“ an.",409);
    const saved=restoring ? store.get(scopeKey(scope)) : null;
    if (restoring && !saved) throw fault("Für dieses Projekt ist keine Anmeldung gespeichert.",404);
    const values=restoring ? {...saved.values} : {};
    let ready=false;
    const persist=()=>{
      // Without a user in it the entry is worth nothing; the last good one stays.
      if (!ready || !Object.keys(values).length) return;
      try {store.set(scopeKey(scope),{email:session?.email ?? saved?.email ?? body.email,organization:scope.organization,project:scope.project,values,...(session?.secret ? {secret:session.secret} : {})});}
      catch {/* The session keeps working; it is only not remembered. */}
    };
    let session;
    const time=now();
    for (const [token,session] of sessions) if (session.expires<time) void closeSession(token,session).catch(()=>{});
    loginTimes=loginTimes.filter(item=>item>=time-60000);
    if (loginTimes.length>=8 || activeLogins>=2 || sessions.size>=8) throw fault("Zu viele Anmeldungen. Warte kurz oder beende eine Cloud-Sitzung.",429);
    loginTimes.push(time);
    activeLogins++;
    let client;
    try {
      if (!emulator) await verifyAccess(scope);
      const persistence=remember ? storedPersistence(values,persist) : undefined;
      client=await openClient(restoring ? {restore:true} : {email:await loginEmail(body.email,scope),password:body.password},emulator,{persistence});
      const roles=await client.roles(scope);
      if (stopped) throw fault("Firebase-Anbindung wird beendet.",503);
      if (!organizationRoles.includes(roles.organization) || !projectRoles.includes(roles.project)) {
        throw Object.assign(fault("Für diese Organisation und dieses Projekt fehlt eine Mitgliedschaft in Firestore. Du kannst den Zugang in PGB Light beantragen.",403),{canRequest:true});
      }
      const token=randomBytes(32).toString("base64url");
      const writable=roles.organization!=="viewer" && ["editor","programmer","lead"].includes(roles.project);
      const approver=writable && (roles.organization==="admin" || roles.project==="lead");
      const path=draftPath(scope),releases=releasesPath(scope);
      session={client,expires:time+(remember ? rememberedLifetime : sessionLifetime),scope,path,releases,listeners:[],connected:false,seen:false,remote:null,
        approved:null,uid:client.uid,email:client.email,writable,approver,problem:null,remembered:remember,roles,
        admin:roles.organization==="admin",manager:roles.organization==="admin" || (roles.project==="lead" && roles.organization!=="viewer"),
        inventoryWritable:["admin","editor"].includes(roles.organization),secret:restoring ? saved.secret ?? null : hashSecret(body.password),stopPersisting:()=>{ready=false;}};
      if (remember) { ready=true; persist(); }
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
      session.loginName=await loginNameOf(session,client.uid).catch(()=>"");
      return {token,...status(session)};
    } catch(error) {
      if (client) await client.close({keep:restoring && error.status!==401}).catch(()=>{});
      // Only a sign-in that Firebase itself declares over is forgotten. A bad connection right after the start, a
      // sign-in page of the Wi-Fi or a busy server must not sign anybody out.
      if (restoring && (error.canRequest || signInOver.test(String(error.code || "")))) store.remove(scopeKey(scope));
      throw error;
    } finally {activeLogins--;}
  }
  /** Whether the password of an account can be checked here without internet. */
  function secretOf(scope,email) {
    const session=[...sessions.values()].find(item=>item.email===email && scopeKey(item.scope)===scopeKey(scope) && item.secret);
    const entry=rememberable() ? store.get(scopeKey(scope)) : null;
    return session?.secret ?? (entry?.email===email ? entry.secret : null) ?? null;
  }
  /** Is this the password of the account? For the lock of the desk; signs nobody in or out. */
  async function checkPassword(body) {
    const scope=scopeOf(body);
    checkCredentials(body);
    const time=now();
    loginTimes=loginTimes.filter(item=>item>=time-60000);
    if (loginTimes.length>=8) throw fault("Zu viele Versuche. Warte kurz.",429);
    loginTimes.push(time);
    const known=secretOf(scope,body.email);
    if (known && matchesSecret(known,body.password)) return {valid:true};
    let client;
    try {client=await openClient({email:body.email,password:body.password},emulator,{});}
    catch (error) {
      if (/credential|password|user-not-found/i.test(String(error.code || ""))) throw fault("Das Passwort ist falsch.",401);
      if (known) throw fault("Das Passwort ist falsch. Hast du es gerade geändert, brauchst du einmal Internet.",401);
      throw error;
    }
    await client.close({keep:false}).catch(()=>{});
    const secret=hashSecret(body.password);
    for (const session of sessions.values()) if (session.email===body.email && scopeKey(session.scope)===scopeKey(scope)) session.secret=secret;
    const entry=rememberable() ? store.get(scopeKey(scope)) : null;
    if (entry?.email===body.email) { try {store.set(scopeKey(scope),{...entry,secret});} catch {/* Only the check without internet is missing. */} }
    return {valid:true};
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
    const json=JSON.stringify(safe);
    const encoded=encodePayload(json);
    try {return await commitDraft(session,body,operation,base,safe,encoded);}
    catch (error) {
      // Firestore rules from before 0.15 reject the compressed form; small projects still go through uncompressed.
      if (!/permission/i.test(String(error.code || "")) || Buffer.byteLength(json)>versionLimit) throw error;
      return commitDraft(session,body,operation,base,safe,{payload:json});
    }
  }
  async function commitDraft(session,body,operation,base,safe,encoded) {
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
      tx.set(session.path,{...identity,...encoded});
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
  // Members and access requests
  function memberEntry(id,value) {
    return {uid:id,role:typeof value.role==="string" ? value.role : null,email:typeof value.email==="string" ? value.email : "",
      name:typeof value.name==="string" ? value.name : "",updatedAt:asMillis(value.updatedAt) ?? null};
  }
  async function members(session) {
    if (!session.manager) throw fault("Mitglieder verwalten dürfen Administratoren der Organisation und die Lichttechnikleitung.",403);
    const organization=organizationPath(session.scope),project=projectPath(session.scope);
    const [organizationMembers,projectMembers,requests]=await Promise.all([
      session.admin ? session.client.list(`${organization}/members`) : Promise.resolve([]),
      session.client.list(`${project}/members`),
      session.admin ? session.client.list(requestsPath(session.scope)) : Promise.resolve([])
    ]);
    const names=new Map(await Promise.all(organizationMembers.map(async({id})=>[id,await loginNameOf(session,id).catch(()=>"")])));
    return {organization:organizationMembers.map(item=>({...memberEntry(item.id,item),loginName:names.get(item.id)})),project:projectMembers.map(item=>memberEntry(item.id,item)),
      requests:requests.map(item=>({uid:item.id,email:String(item.email ?? ""),name:String(item.name ?? ""),message:String(item.message ?? ""),
        project:String(item.project ?? ""),createdAt:asMillis(item.createdAt) ?? null})),admin:session.admin,self:session.uid};
  }
  function cleanLabel(value,limit) {
    return typeof value==="string" ? value.trim().slice(0,limit) : "";
  }
  async function setRole(session,body) {
    const level=body?.level;
    if (!["organization","project"].includes(level)) throw fault("Ungültiger Bereich.");
    if (typeof body.uid!=="string" || !uidPattern.test(body.uid)) throw fault("Ungültige Firebase-UID.");
    const allowed=level==="organization" ? organizationRoles : projectRoles;
    const role=body.role===null ? null : body.role;
    if (role!==null && !allowed.includes(role)) throw fault("Ungültige Rolle.");
    if (level==="organization" ? !session.admin : !session.manager) throw fault("Für diese Rollenänderung fehlt die Berechtigung.",403);
    if (body.uid===session.uid && ((level==="organization" && role!=="admin") || (level==="project" && !session.admin && role!=="lead"))) {
      throw fault("Du kannst dir die eigene Verwaltungsrolle nicht entziehen. Bitte eine andere berechtigte Person darum.",409);
    }
    const path=`${level==="organization" ? organizationPath(session.scope) : projectPath(session.scope)}/members/${body.uid}`;
    if (role===null) {
      if (level==="organization") await setLoginName(session,{uid:body.uid,name:""}).catch(()=>{});
      await session.client.remove(path);
    } else {
      const entry={role,updatedBy:session.uid,updatedAt:session.client.stamp()};
      const email=cleanLabel(body.email,254),name=cleanLabel(body.name,80);
      if (email) entry.email=email;
      if (name) entry.name=name;
      await session.client.write(path,entry);
    }
    if (body.resolveRequest===true && session.admin) await session.client.remove(`${requestsPath(session.scope)}/${body.uid}`).catch(()=>{});
    return members(session);
  }
  async function dismissRequest(session,uid) {
    if (!session.admin) throw fault("Anfragen bearbeiten dürfen Administratoren der Organisation.",403);
    if (typeof uid!=="string" || !uidPattern.test(uid)) throw fault("Ungültige Firebase-UID.");
    await session.client.remove(`${requestsPath(session.scope)}/${uid}`);
    return members(session);
  }
  async function requestAccess(body) {
    checkCredentials(body);
    const scope=scopeOf(body);
    if (!emulator) await verifyAccess(scope);
    const client=await openClient({email:await loginEmail(body.email,scope),password:body.password},emulator);
    try {
      await client.write(`${requestsPath(scope)}/${client.uid}`,{email:client.email,name:cleanLabel(body.name,80) || client.email,
        message:cleanLabel(body.message,300),project:scope.project,createdAt:client.stamp()});
      return {requested:true,uid:client.uid};
    } finally {await client.close().catch(()=>{});}
  }

  // Inventory, inspections and protocols as verified revisions
  function inventorySummary(value) {
    if (!value || value.schema!==1 || !Number.isSafeInteger(value.revision)) return null;
    return {revision:value.revision,upload:value.upload,parts:value.parts,size:value.size,sha256:value.sha256,author:value.author,
      authorEmail:value.authorEmail ?? "",workstation:value.workstation,description:value.description,editedAt:asMillis(value.editedAt) ?? null,
      counts:value.counts ?? null};
  }
  async function inventoryStatus(session) {
    return inventorySummary(await session.client.read(inventoryHeadPath(session.scope)));
  }
  async function inventoryUpload(session,body) {
    if (!session.inventoryWritable) throw fault("Für das Hochladen des Inventars ist die Organisationsrolle Bearbeiter oder Administrator nötig.",403);
    if (!inventoryBridge) throw fault("Das lokale Inventar ist nicht verfügbar.",503);
    const exported=await inventoryBridge.exportDatabase(body?.inventoryToken);
    if (exported.data.length>inventoryLimit) throw fault("Die Inventardatenbank ist größer als 150 MiB.",413);
    const compressed=gzipSync(exported.data,{level:9});
    const encoded=compressed.toString("base64");
    const parts=Math.ceil(encoded.length/partSize);
    if (parts>200) throw fault("Das Inventar ist auch komprimiert zu groß für Firebase.",413);
    const head=await session.client.read(inventoryHeadPath(session.scope));
    const base=head?.revision ?? 0;
    if (Number.isSafeInteger(body?.base) && body.base!==base) throw fault("In Firebase liegt inzwischen ein neuerer Inventarstand. Lade ihn zuerst herunter.",409);
    const upload=randomUUID().replaceAll("-","");
    const sha256=createHash("sha256").update(compressed).digest("hex");
    const partsPath=inventoryPartsPath(session.scope);
    for (let start=0;start<parts;start+=8) {
      const entries=[];
      for (let index=start;index<Math.min(parts,start+8);index++) {
        entries.push([`${partsPath}/${upload}-${index}`,{upload,index,data:encoded.slice(index*partSize,(index+1)*partSize),author:session.uid}]);
      }
      await session.client.batch(entries);
    }
    const description=cleanLabel(body?.description,200) || "Inventar gesichert";
    await session.client.transact(async tx=>{
      const current=await tx.get(inventoryHeadPath(session.scope));
      if ((current?.revision ?? 0)!==base) throw fault("In Firebase liegt inzwischen ein neuerer Inventarstand. Lade ihn zuerst herunter.",409);
      tx.set(inventoryHeadPath(session.scope),{schema:1,revision:base+1,upload,previousUpload:current?.upload ?? "",parts,size:exported.data.length,
        sha256,author:session.uid,authorEmail:session.email || "",workstation:workstationId(),description,editedAt:session.client.stamp(),
        counts:exported.counts ?? {}});
    });
    // Older uploads are removed; the previous one stays until the next upload.
    const keep=new Set([upload,head?.upload].filter(Boolean));
    const stale=(await session.client.list(partsPath,{max:400})).filter(item=>!keep.has(item.upload));
    for (let start=0;start<stale.length;start+=200) await session.client.batch(stale.slice(start,start+200).map(item=>[`${partsPath}/${item.id}`,null])).catch(()=>{});
    return inventoryStatus(session);
  }
  async function inventoryDownload(session,body) {
    if (!inventoryBridge) throw fault("Das lokale Inventar ist nicht verfügbar.",503);
    const head=inventorySummary(await session.client.read(inventoryHeadPath(session.scope)));
    if (!head) throw fault("In Firebase liegt noch kein Inventarstand.",404);
    if (Number.isSafeInteger(body?.revision) && body.revision!==head.revision) throw fault("In Firebase liegt inzwischen ein anderer Inventarstand. Prüfe ihn erneut.",409);
    const parts=(await session.client.list(inventoryPartsPath(session.scope),{field:"upload",equals:head.upload,max:head.parts}))
      .sort((a,b)=>a.index-b.index);
    if (parts.length!==head.parts || parts.some((part,index)=>part.index!==index || typeof part.data!=="string")) {
      throw fault("Der Inventarstand in Firebase ist unvollständig.",409);
    }
    const compressed=Buffer.from(parts.map(part=>part.data).join(""),"base64");
    if (createHash("sha256").update(compressed).digest("hex")!==head.sha256) throw fault("Die Prüfsumme des Inventarstands stimmt nicht.",409);
    const data=gunzipSync(compressed,{maxOutputLength:inventoryLimit});
    if (data.length!==head.size) throw fault("Die Größe des Inventarstands stimmt nicht.",409);
    const result=await inventoryBridge.importDatabase(data,body?.inventoryToken);
    return {...result,revision:head.revision};
  }

  function readableError(error) {
    if (error.status) return error;
    const code=String(error.code || "").toLowerCase();
    if (code.includes("permission")) return fault("Firestore hat diesen Zugriff verweigert. Prüfe die Projektmitgliedschaft. Für Mitgliederverwaltung, große Projekte und das Inventar müssen die Firestore-Regeln ab PGB Light 0.15 eingespielt sein.",403);
    if (code.endsWith("operation-not-allowed")) return fault("Firebase-Anmeldung mit E-Mail ist für dieses Projekt nicht freigeschaltet.",403);
    if (/invalid-credential|invalid-login-credentials|wrong-password|user-not-found|invalid-email/.test(code)) return fault("Anmeldung fehlgeschlagen. Prüfe Benutzername oder E-Mail-Adresse und Passwort.",401);
    if (code.includes("too-many-requests") || code.includes("resource-exhausted")) {
      return fault("Das Firebase-Nutzungslimit wurde erreicht. Der lokale Entwurf bleibt gespeichert.",429);
    }
    return fault("Firestore ist nicht erreichbar oder für dieses Projekt noch nicht eingerichtet.",503);
  }
  async function run(action,body={}) {
    try {
      if (action==="login") return await login(body);
      if (action==="restore") return await login({...body,restore:true});
      if (action==="check-password") return await checkPassword(body);
      if (action==="secret-known") return {known:Boolean(secretOf(scopeOf(body),body.email))};
      if (action==="remembered") return {available:rememberable(),entries:rememberable() ? store.list() : []};
      if (action==="forget") {
        const key=scopeKey(scopeOf(body));
        for (const session of sessions.values()) if (scopeKey(session.scope)===key) { session.stopPersisting(); session.remembered=false; }
        if (rememberable()) store.remove(key);
        return {forgotten:true};
      }
      if (action==="request-access") return await requestAccess(body);
      const session=typeof body?.token==="string" && sessions.get(body.token);
      if (!session || session.expires<now()) {
        if (session) void closeSession(body.token,session).catch(()=>{});
        throw fault("Melde dich für die Cloud-Verwaltung an.",401);
      }
      if (action==="status") return status(session);
      if (action==="logout") {
        session.stopPersisting();
        if (session.remembered && rememberable()) store.remove(scopeKey(session.scope));
        await closeSession(body.token,session,{keep:false});
        return {loggedOut:true};
      }
      if (action==="members") return await members(session);
      if (action==="set-role") return await setRole(session,body);
      if (action==="set-login-name") return await setLoginName(session,body);
      if (action==="dismiss-request") return await dismissRequest(session,body.uid);
      if (action==="inventory-status") return await inventoryStatus(session);
      if (action==="inventory-upload") return await inventoryUpload(session,body);
      if (action==="inventory-download") return await inventoryDownload(session,body);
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
  // Sessions for work that is not tied to one window: the newest signed-in session with the role.
  function sessionWith(roles) {
    let found=null;
    for (const session of sessions.values()) {
      if (session.expires<now() || !roles.includes(session.roles?.organization)) continue;
      if (!found || (session.started ?? 0)>=(found.started ?? 0)) found=session;
    }
    return found;
  }
  const editorSession=()=>sessionWith(["admin","editor"]);

  // Phone inspections over HTTPS. The phone writes into pgbLightRelay; this computer picks the
  // protocol up, stores it in the local inventory and writes the receipt back for the phone.
  const relays=new Map();
  let relayTimer=0;
  let polling=false;
  function scheduleRelays() {
    if (relays.size && !relayTimer) {
      relayTimer=setInterval(()=>{void pollRelays();},4000);
      relayTimer.unref?.();
    } else if (!relays.size && relayTimer) { clearInterval(relayTimer); relayTimer=0; }
  }
  async function clearRelay(client,id,{keepHead=false}={}) {
    const parts=await client.list(`${relayPath(id)}/parts`,{max:40}).catch(()=>[]);
    await Promise.allSettled(parts.map(part=>client.remove(`${relayPath(id)}/parts/${part.id}`)));
    await client.remove(`${relayPath(id)}/submission/current`).catch(()=>{});
    if (!keepHead) await client.remove(relayPath(id)).catch(()=>{});
  }
  /** page: public page that opens the link. receive(text): takes the submission; default is an inspection for the inventory. */
  async function relayPublish({token,open,expires,page="pruefung",receive=null}) {
    const session=editorSession();
    if (!session) throw fault(receive ? "Dafür ist die Anmeldung im Synchronisationszentrum nötig (Rolle Administrator oder Bearbeitung)." : "Für Prüf-Links über HTTPS im Synchronisationszentrum anmelden (Rolle Administrator oder Bearbeitung).",401);
    const id=relayId(token);
    const until=Math.min(Number.isFinite(expires) ? expires : now()+7200000,now()+10500000);
    await session.client.write(relayPath(id),{org:session.scope.organization,createdBy:session.uid,createdAt:session.client.stamp(),
      expiresAt:session.client.time(until),open:JSON.stringify(open ?? {}),receipt:null,error:null});
    relays.set(id,{token,expires:until,client:session.client,receive});
    scheduleRelays();
    return {url:`${siteUrl}/${page}/#${token}`,expires:until};
  }
  async function relayRemove(token) {
    const id=relayId(token);
    const entry=relays.get(id);
    relays.delete(id);
    scheduleRelays();
    const client=entry?.client ?? editorSession()?.client;
    if (client) await clearRelay(client,id);
  }
  async function pollRelays() {
    if (polling || stopped) return;
    polling=true;
    try {
      for (const [id,entry] of relays) {
        const client=[...sessions.values()].some(session=>session.client===entry.client) ? entry.client : editorSession()?.client;
        if (!client) continue;
        if (entry.done) {
          if (now()-entry.done>600000) { relays.delete(id); await clearRelay(client,id); }
          continue;
        }
        if (entry.expires<now()) { relays.delete(id); await clearRelay(client,id); continue; }
        if (entry.account) continue;
        const submission=await client.read(`${relayPath(id)}/submission/current`).catch(()=>null);
        if (!submission) continue;
        const head=await client.read(relayPath(id));
        if (!head) { relays.delete(id); continue; }
        try {
          const parts=(await client.list(`${relayPath(id)}/parts`,{max:40})).filter(part=>part.id.startsWith(`${submission.attempt}-`))
            .sort((a,b)=>Number(a.id.split("-")[1])-Number(b.id.split("-")[1]));
          if (parts.length!==submission.parts) throw fault("Die Übertragung ist unvollständig. Bitte erneut speichern.");
          const text=parts.map(part=>part.data).join("");
          if (createHash("sha256").update(text).digest("hex")!==submission.sha256) throw fault("Die Übertragung ist beschädigt. Bitte erneut speichern.");
          if (!entry.receive && !inventoryBridge?.submitInspection) throw fault("Das Inventar auf dem Lichtregie-Rechner ist nicht bereit.");
          const receipt=entry.receive ? await entry.receive(text) : await inventoryBridge.submitInspection({token:entry.token,form:JSON.parse(text)});
          await client.write(relayPath(id),{...head,receipt:JSON.stringify({id:receipt.id}),error:null});
          await clearRelay(client,id,{keepHead:true});
          entry.done=now();
        } catch(error) {
          // The phone may correct the form and send it again.
          await clearRelay(client,id,{keepHead:true});
          await client.write(relayPath(id),{...head,receipt:null,error:String(error.message || "Die Übertragung wurde nicht angenommen.").slice(0,500)}).catch(()=>{});
        }
      }
    } finally {
      polling=false;
      scheduleRelays();
    }
  }

  // Online scene plan (replaces the former external plan service).
  async function planRead() {
    const session=sessionWith(["admin","editor","viewer"]);
    if (!session) throw fault("Für den Online-Szenenplan im Synchronisationszentrum anmelden.",401);
    const value=await session.client.read(scenePlanPath(session.scope));
    if (!value) return {revision:0,fixtures:[],scenes:[],organization:session.scope.organization};
    const json=decodePayload(value);
    if (json===null) throw fault("Der Online-Szenenplan hat ein unbekanntes Format.",409);
    const plan=JSON.parse(json);
    return {revision:value.revision,fixtures:Array.isArray(plan.fixtures)?plan.fixtures:[],scenes:Array.isArray(plan.scenes)?plan.scenes:[],
      organization:session.scope.organization,history:await planHistory(plan)};
  }
  async function planSave(plan) {
    const session=editorSession();
    if (!session) throw fault("Zum Speichern des Online-Szenenplans ist die Rolle Administrator oder Bearbeitung nötig.",403);
    const {revision,content}=await planContent(session);
    const {planUpToDate}=await import("../public/ai-shared.mjs");
    if (!planUpToDate(content,revision,plan?.revision)) throw fault("Der Online-Plan wurde inzwischen geändert. Übernimm zuerst den aktuellen Plan.",409);
    // Changes made on the web page stay until the app has fetched them.
    const waiting=content.stage && !isDeepStrictEqual(content.stage,content.stageSent ?? content.stage);
    const stage=waiting || !plan.stage ? {stage:content.stage,stageSent:content.stageSent} : {stage:plan.stage,stageSent:plan.stage};
    return writePlan(session,revision,{fixtures:plan.fixtures ?? [],scenes:plan.scenes ?? [],...(plan.profiles ? {profiles:plan.profiles} : {}),...(content.ai ? {ai:content.ai} : {}),...stage},content);
  }
  /** Changes of the online plan in the last 180 days; they travel with the plan itself. */
  async function planHistory(content) {
    const {cleanPlanHistory}=await import("../public/change-log.mjs");
    return cleanPlanHistory(content?.history,now());
  }
  async function planContent(session) {
    const value=await session.client.read(scenePlanPath(session.scope));
    if (!value) return {revision:0,content:{fixtures:[],scenes:[]},updatedAt:null};
    const json=decodePayload(value);
    if (json===null) throw fault("Der Online-Szenenplan hat ein unbekanntes Format.",409);
    return {revision:value.revision,content:JSON.parse(json),updatedAt:asMillis(value.updatedAt) ?? null};
  }
  async function writePlan(session,revision,next,before) {
    const {extendPlanHistory}=await import("../public/change-log.mjs");
    const history=extendPlanHistory(before,next,{who:session.email || session.name || "",source:"app",at:now()});
    const {history:_old,...plain}=next, content={...plain,...(history.length ? {history} : {})};
    const encoded=encodePayload(JSON.stringify(content));
    if (encoded.payload.length>921600) throw fault("Der Online-Szenenplan ist zu groß.",413);
    await session.client.write(scenePlanPath(session.scope),{revision:revision+1,...encoded,updatedBy:session.uid,updatedAt:session.client.stamp()});
    return {revision:revision+1};
  }
  /** Stage and cable plan on the web. sent: the copy this app stored last; stage: as it is now, with the changes from the web. */
  async function stageRead() {
    const session=sessionWith(["admin","editor","viewer"]);
    if (!session) throw Object.assign(fault("Melde dich zuerst im Synchronisationszentrum an.",401),{signIn:true});
    const {revision,content,updatedAt}=await planContent(session);
    return {revision,stage:content.stage ?? null,sent:content.stageSent ?? content.stage ?? null,updatedAt,history:await planHistory(content),...cloudStatus()};
  }
  async function stageSave({revision,stage}={}) {
    const session=editorSession();
    if (!session) throw fault("Zum Hochladen des Plans ist die Rolle Administrator oder Bearbeitung nötig.",403);
    const {readPlan}=await import("../public/plan-edit.mjs");
    const plan=JSON.parse(JSON.stringify(readPlan(stage)));
    const current=await planContent(session);
    const {planUpToDate}=await import("../public/ai-shared.mjs");
    if (!planUpToDate(current.content,current.revision,revision)) throw fault("Der Online-Plan wurde inzwischen geändert. Öffne „Online-Plan …“ noch einmal.",409);
    return writePlan(session,current.revision,{...current.content,stage:plan,stageSent:plan},current.content);
  }
  /** What the AI helper learned: joined with the list of the organisation. Only roles that may edit store it. */
  async function learnedSync(mine={}) {
    const session=sessionWith(["admin","editor","viewer"]);
    if (!session) return {signedIn:false};
    const {mergeLearned,sameLearned,withLearned}=await import("../public/ai-shared.mjs");
    for (let attempt=0;;attempt++) {
      const {revision,content}=await planContent(session),merged=mergeLearned(content.ai,mine),stored=sameLearned(mergeLearned(content.ai),merged);
      const answer={signedIn:true,organization:session.scope.organization,items:merged.items,gone:merged.gone};
      if (stored) return {...answer,stored:true};
      if (!editorSession()) return {...answer,stored:false};
      try { await writePlan(session,revision,withLearned(content,revision,merged),content); return {...answer,stored:true}; }
      catch (error) {
        // Somebody else saved the plan in the same moment: read again and join once more.
        if (attempt===2 || (await planContent(session)).revision===revision) throw error;
      }
    }
  }

  /**
   * "Mit PGB Light Software anmelden": hands the sign-in of this computer to an own web page. It is
   * encrypted with a new secret that only stands in the address, works once and for three minutes.
   */
  async function webLogin({page}={}) {
    if (!accountPages.includes(page)) throw fault("Unbekannte Seite.");
    let session=editorSession();
    if (!session && rememberable()) for (const {organization,project} of store.list()) {
      try { await login({organization,project,restore:true}); } catch {/* The next one, or the sign-in form. */}
      if ((session=editorSession())) break;
    }
    if (!session) {
      if (sessionWith(["viewer"])) throw fault("Dein Konto darf nur lesen. Melde dich auf der Webseite mit Benutzername oder E-Mail und Passwort an.",403);
      throw Object.assign(fault("Melde dich zuerst im Synchronisationszentrum an.",401),{signIn:true});
    }
    const {sealText}=await import("../public/photo-envelope.mjs");
    const token=randomBytes(32).toString("base64url"),id=relayId(token),expires=now()+webLoginLifetime;
    const account=JSON.stringify({user:await session.client.account(),organization:session.scope.organization});
    await session.client.write(relayPath(id),{org:session.scope.organization,createdBy:session.uid,createdAt:session.client.stamp(),
      expiresAt:session.client.time(expires),open:JSON.stringify({v:1,account:await sealText(token,account,"account")}),receipt:null,error:null});
    relays.set(id,{token,expires,client:session.client,account:true});
    scheduleRelays();
    return {url:`${siteUrl}/${page}/#pgb=${token}`,expires,email:session.email,organization:session.scope.organization};
  }
  function cloudStatus() {
    const session=sessionWith(["admin","editor","viewer"]);
    return {signedIn:Boolean(session),editor:Boolean(editorSession()),organization:session?.scope.organization ?? null,email:session?.email ?? null,site:siteUrl};
  }

  async function close() {
    stopped=true;
    if (relayTimer) clearInterval(relayTimer);
    await Promise.allSettled([...sessions].map(([token,session])=>closeSession(token,session)));
  }
  return {run,close,
    relay:{publish:relayPublish,remove:relayRemove,poll:pollRelays},
    plan:{read:planRead,save:planSave,stage:stageRead,saveStage:stageSave,learned:learnedSync},
    webLogin,
    cloudStatus,
    setSessionStore(next) { store=next; },
    setInventory(next) { inventoryBridge=next; }};
}

module.exports={accountPages,createFirebaseWorkspace,verifyPrivateFirestore,encodePayload,decodePayload,relayId,siteUrl};
