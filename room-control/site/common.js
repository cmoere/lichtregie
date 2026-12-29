const paths={speaker:'<path d="M3 9v6h4l5 4V5L7 9H3Z"/><path d="M15 8a6 6 0 0 1 0 8m2-11a10 10 0 0 1 0 14"/>',"speaker-off":'<path d="M3 9v6h4l5 4V5L7 9H3Z"/><path d="m16 9 5 6m0-6-5 6"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',layers:'<path d="m12 2 10 5-10 5L2 7l10-5ZM2 12l10 5 10-5M2 17l10 5 10-5"/>',zones:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h18M12 3v18"/>',tablet:'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M11 18h2"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><circle cx="12" cy="12" r="8"/>',activity:'<path d="M2 12h5l3-7 4 14 3-7h5"/>',server:'<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01M10 6.5h7M10 17.5h7"/>',network:'<rect x="8" y="2" width="8" height="5" rx="1"/><rect x="2" y="17" width="7" height="5" rx="1"/><rect x="15" y="17" width="7" height="5" rx="1"/><path d="M12 7v5M5.5 17v-5h13v5"/>',monitor:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',unlock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0M12 14v3"/>',sparkles:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3ZM20 2v4M18 4h4"/>',book:'<path d="M12 6c-3-3-6-4-10-3v15c4-1 7 0 10 3 3-3 6-4 10-3V3c-4-1-7 0-10 3Zm0 0v15"/>',moon:'<path d="M20.9 13.35A9 9 0 0 1 10.65 3.1a9 9 0 1 0 10.25 10.25Z"/>',music:'<path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/>',spot:'<path d="m4 8 8-5 5 8-8 5-5-8ZM12 14l7 6M16 12l6 3M5 8 2 9M9 16l-1 3"/>',people:'<circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 5"/>',power:'<path d="M12 2v10M6 5a8.5 8.5 0 1 0 12 0"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',plus:'<path d="M12 5v14M5 12h14"/>',edit:'<path d="m14 5 5 5M3 21l5-1L21 7l-4-4L4 16l-1 5Z"/>',trash:'<path d="M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V3H3v13h2"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',check:'<path d="m5 12 4 4L19 6"/>',chevron:'<path d="m9 6 6 6-6 6"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',wifi:'<path d="M2 9a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0M8 15a6 6 0 0 1 8 0M12 19h.01"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 4l-4 16"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',upload:'<path d="M12 15V3m-5 5 5-5 5 5M4 17v4h16v-4"/>',up:'<path d="m6 15 6-6 6 6"/>',down:'<path d="m6 9 6 6 6-6"/>',bulb:'<path d="M8 17h8m-7 4h6M8 14a6 6 0 1 1 8 0l-1 3H9l-1-3Z"/>',refresh:'<path d="M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5m-4 4a8 8 0 0 0 14 5l3-3m0 5v-5h-5"/>',color:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/>',link:'<path d="m9 15 6-6M6 16l-2-2a4 4 0 0 1 0-6l4-4a4 4 0 0 1 6 0l2 2m2 2 2 2a4 4 0 0 1 0 6l-4 4a4 4 0 0 1-6 0l-2-2"/>'};
const materialNames={"speaker":"volume_up","speaker-off":"volume_off","sun":"light_mode","grid":"dashboard","layers":"layers","zones":"view_quilt","tablet":"tablet_mac","settings":"settings","activity":"monitoring","server":"dns","network":"lan","monitor":"desktop_windows","lock":"lock","unlock":"lock_open","sparkles":"auto_awesome","book":"menu_book","moon":"dark_mode","music":"music_note","spot":"highlight","people":"groups","power":"power_settings_new","clock":"schedule","plus":"add","edit":"edit","trash":"delete","copy":"content_copy","search":"search","check":"check","chevron":"chevron_right","info":"info","wifi":"wifi","close":"close","code":"code","download":"download","upload":"upload","up":"keyboard_arrow_up","down":"keyboard_arrow_down","bulb":"lightbulb","refresh":"refresh","color":"palette","link":"link"};
const ico=(name,cls="")=>'<span class="icon '+cls+'" aria-hidden="true"><span class="material-symbols-outlined">'+(materialNames[name]||"light_mode")+'</span><svg viewBox="0 0 24 24">'+(paths[name]||paths.sun)+'</svg></span>';
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const color=v=>/^#[0-9a-f]{6}$/i.test(v||"")?v:"#a9caff";
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const clamp=v=>Math.min(100,Math.max(0,Number(v)||0));
const BERLIN_TZ="Europe/Berlin";
const berlinHour=new Intl.DateTimeFormat("de-DE",{timeZone:BERLIN_TZ,hour:"2-digit",hourCycle:"h23"});
const berlinClock=new Intl.DateTimeFormat("de-DE",{timeZone:BERLIN_TZ,hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
const berlinDate=new Intl.DateTimeFormat("de-DE",{timeZone:BERLIN_TZ,weekday:"short",day:"2-digit",month:"long",year:"numeric"});
const berlinFull=new Intl.DateTimeFormat("de-DE",{timeZone:BERLIN_TZ,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
const dayTheme=()=>{const h=Number(berlinHour.formatToParts(new Date()).find(p=>p.type==="hour")?.value);return h>=7&&h<19?"light":"dark"};
const fullDateTime=t=>{try{return berlinFull.format(new Date(t))}catch{return "–"}};
const tag=(txt,style="",dot=true)=>'<span class="tag '+style+'">'+(dot?'<span class="dot"></span>':'')+esc(txt)+'</span>';
const btn=(label,action,icon="",style="",id="",disabled=false)=>'<button type="button" class="btn '+style+'" data-action="'+action+'" '+(id?'data-id="'+esc(id)+'" ':'')+(disabled?'disabled ':'')+'>'+ (icon?ico(icon):"")+esc(label)+'</button>';
const iconBtn=(label,action,icon,id,disabled=false)=>'<button type="button" class="btn icon-only ghost" aria-label="'+esc(label)+'" title="'+esc(label)+'" data-action="'+action+'" data-id="'+esc(id)+'" '+(disabled?'disabled':'')+'>'+ico(icon)+'</button>';
const toggle=(on,action,id="",disabled=false,label="Umschalten")=>'<button type="button" class="toggle '+(on?"on":"")+'" role="switch" aria-label="'+esc(label)+'" aria-checked="'+!!on+'" data-action="'+action+'" data-id="'+esc(id)+'" '+(disabled?"disabled":"")+'></button>';
function slider(value,action,id="",disabled=false,max=100){return '<div class="slider-row"><input aria-label="'+(view==="room"?roomText("Helligkeit","Brightness"):"Helligkeit")+'" data-range="'+action+'" data-id="'+esc(id)+'" type="range" min="0" max="'+max+'" value="'+clamp(value)+'" '+(disabled?"disabled":"")+'><strong data-range-value>'+clamp(value)+'%</strong></div>'}
function cardHead(t,p="",right=""){return '<div class="card-head"><div><h2>'+esc(t)+'</h2>'+(p?'<p>'+esc(p)+'</p>':"")+'</div>'+right+'</div>'}
const field=(label,html,full=false)=>'<label class="field '+(full?"full":"")+'"><span>'+esc(label)+'</span>'+html+'</label>';
const inp=(name,value,type="text",extra="")=>'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'>';
const options=(list,val)=>list.map(([k,v])=>'<option value="'+esc(k)+'" '+(String(k)===String(val)?"selected":"")+'>'+esc(v)+'</option>').join("");
const sel=(name,list,val)=>'<select name="'+name+'">'+options(list,val)+'</select>';
const check=(name,value,label)=>'<label class="check"><input name="'+name+'" type="checkbox" '+(value?"checked":"")+'> '+esc(label)+'</label>';
const roomTranslations={"Saallicht":"Hall lighting","Reinigungslicht":"Cleaning lights","Gottesdienst":"Church service","Lobpreis":"Worship","Gebetsabend":"Prayer meeting","Bibelstunde":"Bible study","Bühnenlicht":"Stage lighting","Ambientelicht":"Ambient lighting","Bühne":"Stage","Helles Licht für den Alltag":"Bright everyday lighting","Maximale Ausleuchtung":"Maximum brightness","Warme Grundbeleuchtung":"Warm general lighting","Farbiges Bühnenlicht":"Coloured stage lighting","Gedämpfte Atmosphäre":"Dimmed lighting","Angenehmes Leselicht":"Comfortable reading light","Nur die Bühne beleuchten":"Stage lighting only","Indirekte Raumbeleuchtung":"Indirect room lighting"};
const itemText=(item,key="name")=>roomLanguage==="en"?(item?.[key+"En"]||roomTranslations[item?.[key]]||item?.[key]||""):(item?.[key]||"");
function calendarFlag(v){return v===true||v===1||["true","1","ja","yes","aktiv"].includes(String(v??"").toLowerCase().trim())}
function enabledFlag(v){return v&&typeof v==="object"?calendarFlag(v.enabled??v.active??v.isActive??v.cancelled??v.canceled):calendarFlag(v)}
function cleanString(v,max=160){return typeof v==="string"?v.trim().slice(0,max):""}
function validPanelKey(id){return typeof id==="string"&&id.length>0&&id.length<=120&&!/[.#$\[\]\/\x00-\x1f\x7f]/.test(id)}
function displayDefault(id){return {panelId:id,enabled:false,roomId:"",roomName:"",eventBrightness:100,standbyBrightness:22,beforeMinutes:30,afterMinutes:15,idleSeconds:45,updatedAt:0}}
function normalizedDisplay(id,p){
 const num=(v,d,min,max)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):d;
 return {panelId:id,enabled:p?.enabled===true,roomId:cleanString(p?.roomId,120),roomName:cleanString(p?.roomName,100),eventBrightness:num(p?.eventBrightness,100,20,100),standbyBrightness:num(p?.standbyBrightness,22,8,100),beforeMinutes:num(p?.beforeMinutes,30,0,180),afterMinutes:num(p?.afterMinutes,15,0,180),idleSeconds:num(p?.idleSeconds,45,15,600),updatedAt:num(p?.updatedAt,0,0,9e15)};
}
const firebaseProjects={
 calendar:{apiKey:"AIzaSyB0fmfjqC8aPyOEZxLjk1TfQal_s5xZFAM",authDomain:"philippusgemeindebie.firebaseapp.com",databaseURL:"https://philippusgemeindebie-default-rtdb.europe-west1.firebasedatabase.app",projectId:"philippusgemeindebie",storageBucket:"philippusgemeindebie.firebasestorage.app",messagingSenderId:"429968461937",appId:"1:429968461937:web:3c0f654404ec5d0e24cbd0",measurementId:"G-0Y54ZJ9WJK"},
 light:{apiKey:"AIzaSyBbZC-oklu9sFQYK4xDAXsDB3tHoGFNfuw",authDomain:"pgb-light.firebaseapp.com",databaseURL:"https://pgb-light-default-rtdb.firebaseio.com",projectId:"pgb-light",storageBucket:"pgb-light.firebasestorage.app",messagingSenderId:"500715403541",appId:"1:500715403541:web:46714959213e068b71911c",measurementId:"G-RJ220X3BQR"}
};
async function fbJson(url,options={},timeout=15000){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),timeout);
 try{
  const response=await fetch(url,{...options,signal:c.signal,cache:"no-store",referrerPolicy:"no-referrer"});
  let result;try{result=await response.json()}catch{result=null}
  if(!response.ok){const err=Error(response.status===401||response.status===403?"Keine Firebase-Berechtigung (Anmeldung / Security Rules)":String(result?.error?.message||result?.error||("HTTP "+response.status)).slice(0,200));err.status=response.status;throw err}return result;
 }finally{clearTimeout(timer)}
}
async function firebaseSignIn(kind,email,password){
 const cfg=firebaseProjects[kind];if(!cfg)throw Error("Unbekanntes Firebase-Projekt");
 const r=await fbJson("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+encodeURIComponent(cfg.apiKey),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});
 if(!r?.idToken||!r?.refreshToken||!r?.localId)throw Error("Keine gültige Firebase-Sitzung");
 fbSessions[kind]={uid:r.localId,idToken:r.idToken,refreshToken:r.refreshToken,expires:Date.now()+Number(r.expiresIn||3600)*1000};
 persistFb(kind);return fbSessions[kind];
}
async function firebaseToken(kind){
 const s=fbSessions[kind];if(!s)return null;
 if(s.idToken&&Date.now()<s.expires-90000)return s.idToken;
 if(fbRefreshes[kind])return fbRefreshes[kind];
 const p=(async()=>{try{const cfg=firebaseProjects[kind];const r=await fbJson("https://securetoken.googleapis.com/v1/token?key="+encodeURIComponent(cfg.apiKey),{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"refresh_token",refresh_token:s.refreshToken}).toString()});
 if(!r?.id_token)throw Error("Firebase-Sitzung nicht mehr gültig");
 fbSessions[kind]={uid:r.user_id||s.uid,idToken:r.id_token,refreshToken:r.refresh_token||s.refreshToken,expires:Date.now()+Number(r.expires_in||3600)*1000};persistFb(kind);return fbSessions[kind].idToken;
 }catch(e){if(e.status===400||e.status===401||e.status===403){delete fbSessions[kind];persistFb(kind)}throw e}})();
 fbRefreshes[kind]=p;try{return await p}finally{delete fbRefreshes[kind]}
}
async function fbDatabase(kind,path,method="GET",body,authRequired=false){
 const cfg=firebaseProjects[kind];
 if(kind==="calendar"&&method!=="GET")throw Error("Der Veranstaltungskalender ist nur lesbar.");
 if(kind==="light"&&!path.startsWith(DISPLAY_PATH+"/"))throw Error("Nicht erlaubter Firebase-Pfad.");
 const auth=await firebaseToken(kind);
 if((authRequired||method!=="GET")&&!auth)throw Error("Firebase-Anmeldung erforderlich.");
 const url=new URL(cfg.databaseURL.replace(/\/+$/,"")+"/"+path+".json");
 if(auth)url.searchParams.set("auth",auth);
 return fbJson(url,{method,headers:body!==undefined?{"Content-Type":"application/json"}:{},...(body!==undefined?{body:JSON.stringify(body)}:{})},25000);
}
function toEntries(o){return o&&typeof o==="object"?Object.entries(o).filter(x=>x[1]&&typeof x[1]==="object"):[]}
function formatRoomList(raw){return toEntries(raw).map(([id,r])=>({id,name:cleanString(r.raumname||r.name||r.localName||id,100),floor:cleanString(r.etage||r.Etage||"",40)})).filter(r=>r.id&&r.name).sort((a,b)=>a.name.localeCompare(b.name,"de"))}
function roomKey(value){const s=cleanString(value,120);return s&&calendarRooms.some(r=>r.id===s)?s:""}
function physicalRoom(v,allowLegacy=true){
 if(!v||typeof v!=="object")return "";
 let type=String(v.veranstaltungsort||v.locationType||v.ortTyp||v.typ||v.type||"").toLowerCase();
 let hybrid=String(v.hybrid_vorort_typ||v.hybridVorortTyp||v.hybrid?.vorort_typ||v.hybrid?.onSiteType||"").toLowerCase();
 let id=roomKey(v.raum||v.room||v.raumId||v.roomId||v.ort);
 if(["online","digital","ort","extern","adresse"].includes(type))return "";
 if(type==="hybrid"&&hybrid==="ort")return "";
 if(type==="raum"||type==="hybrid")return id;
 if(type==="inherit")return "";
 return allowLegacy&&!calendarFlag(v.digital)?id:"";
}
function eventRoom(e){
 const r=e.ersatzort;
 if(r&&typeof r==="object"&&!Array.isArray(r)){
  if(("enabled" in r||"active" in r)&&!enabledFlag(r))return physicalRoom(e);
  if(r.typ||r.type||r.veranstaltungsort||r.raum||r.ort)return physicalRoom(r);
 }else if(cleanString(r)||cleanString(e.ersatzortHybridRaum)||cleanString(e.ersatzOrt)){
  const type=String(e.ersatzortType||"").toLowerCase();
  if(["online","digital","ort","adresse","extern"].includes(type))return "";
  if(type==="hybrid"&&String(e.ersatzortHybridVorortTyp||"").toLowerCase()==="ort")return "";
  const id=roomKey(e.ersatzortHybridRaum||r||e.ersatzOrt);
  if(id)return id;
  if(cleanString(r))return ""; // Ersatzort extern oder unbekannt
 }
 return physicalRoom(e);
}
function eventCancelled(e){
 if(!e||calendarFlag(e.trash)||calendarFlag(e.deleted)||e.findetStatt===false||e.findet_statt===false)return true;
 return [e.cancel,e.cancellation,e.absage,e.status?.cancel,e.status?.cancellation,e.cancelled,e.canceled,e.abgesagt,e.entfaellt,e["entfällt"],e.entfallen,e.ausfall,e.ausgefallen,e.isCancelled].some(enabledFlag)||[e.status,e.eventStatus,e.terminStatus,e.zeitstatus].some(v=>typeof v==="string"&&/^(entf(a|ä|ae)llt|entfallen|abgesagt|ausgefallen|cancelled|canceled|ausfall)$/i.test(v.trim()));
}
const ISO_DATE=/^\d{4}-\d{2}-\d{2}$/; const CLOCK_TIME=/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
const dtFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
function parseBerlin(date,time,end=false){
 if(!ISO_DATE.test(String(date))||!CLOCK_TIME.test(String(time)))return NaN;
 const [y,m,d]=date.split("-").map(Number),[h,mi,se=0]=time.split(":").map(Number);const nominal=Date.UTC(y,m-1,d,h,mi,se),candidates=[];
 // Resolve actual local time, including the repeated hour at the autumn DST transition.
 for(let offset of [60,120]){const v=nominal-offset*60000;const f=Object.fromEntries(dtFormat.formatToParts(new Date(v)).filter(x=>x.type!=="literal").map(x=>[x.type,Number(x.value)]));if(f.year===y&&f.month===m&&f.day===d&&f.hour===h&&f.minute===mi&&f.second===se)candidates.push(v)}
 return candidates.length?(end?Math.max(...candidates):Math.min(...candidates)):NaN;
}
function shiftDay(date,n){if(!ISO_DATE.test(String(date)))return "";let t=Date.parse(date+"T12:00:00Z");if(!Number.isFinite(t))return "";return new Date(t+n*86400000).toISOString().slice(0,10)}
function pickDate(...v){return v.find(x=>ISO_DATE.test(String(x||"")))||""}
function pickTime(...v){return v.find(x=>CLOCK_TIME.test(String(x||"")))||""}
function eventFields(e){
 const delay=e.delay&&typeof e.delay==="object"?e.delay:null,active=!delay||!("enabled" in delay||"active" in delay)||enabledFlag(delay);
 const baseStart=pickDate(e.start_datum,e.startDatum,e.startDate,e.date);
 const baseEnd=pickDate(e.ende_datum,e.endeDatum,e.end_datum,e.endDate,e.endDatum,baseStart);
 const sd=active?pickDate(delay?.start?.date,delay?.startDate,e.Verspaetungsanfangsdatum,e.verspaetungsanfangsdatum):"";
 const ed=active?pickDate(delay?.end?.date,delay?.endDate,e.Verspaetungsenddatum,e.verspaetungsenddatum):"";
 const st=active?pickTime(delay?.start?.time,delay?.startTime,e.Verspaetungsanfangsuhrzeit,e.verspaetungsanfangsuhrzeit):"";
 const et=active?pickTime(delay?.end?.time,delay?.endTime,e.Verspaetungsenduhrzeit,e.verspaetungsenduhrzeit):"";
 let startDate=sd||baseStart,endDate=ed||baseEnd;if(sd&&!ed&&baseStart&&baseEnd){const shift=Math.round((Date.parse(sd+"T12:00:00Z")-Date.parse(baseStart+"T12:00:00Z"))/86400000);endDate=shiftDay(baseEnd,shift)}
 return {baseStart,startDate,endDate,startTime:st||pickTime(e.start_uhrzeit,e.startUhrzeit,e.startZeit,e.startTime),endTime:et||pickTime(e.ende_uhrzeit,e.end_uhrzeit,e.endeUhrzeit,e.endeZeit,e.endTime),st,et,ed};
}
function safeEventTitle(e){const visible=calendarFlag(e.sichtbar)||["öffentlich","public","sichtbar"].includes(String(e.sichtbar||"").toLowerCase());return visible?cleanString(e.titel||e.title||"Veranstaltung",80)||"Veranstaltung":"Veranstaltung"}
function buildSlot(id,e,room,date,from,endDate,to){
 if(!room||!date)return null;const allDay=calendarFlag(e.ganztag);let start=parseBerlin(date,allDay?"00:00":from),end=parseBerlin(allDay?shiftDay(endDate||date,1):endDate||date,allDay?"00:00":to,true);
 if(!Number.isFinite(start))return null;if(!Number.isFinite(end)&&Number(e.basisDurationMin)>0&&Number(e.basisDurationMin)<=1440)end=start+Number(e.basisDurationMin)*60000;
 if(Number.isFinite(end)&&end<start&&endDate===date&&to)end=parseBerlin(shiftDay(date,1),to,true);
 if(!Number.isFinite(end)||end<=start)return null;
 const admission=pickTime(e.einlassUhrzeit);let entry=admission?parseBerlin(date,admission):NaN;if(Number.isFinite(entry)&&entry>start)entry=NaN;
 return {id,roomId:room,start,end,title:safeEventTitle(e),setup:Math.max(0,Math.min(720,Number(e.aufbauMin)||0)),teardown:Math.max(0,Math.min(720,Number(e.abbauMin)||0)),admission:Number.isFinite(entry)?entry:null};
}
function normalizeCalendar(raw){
 const cutoff=Date.now()-3*86400000, horizon=Date.now()+14*86400000,slots=[];
 for(const [id,e] of toEntries(raw)){
  if(eventCancelled(e))continue;const f=eventFields(e);const baseRoom=eventRoom(e);
  const md=e.mehrtaegig;let days=md&&(!("enabled" in md)||calendarFlag(md.enabled))&&md.tage?Object.values(md.tage).filter(d=>d&&ISO_DATE.test(d.date)).sort((a,b)=>a.date.localeCompare(b.date)):[];
  if(days.length){
   const delta=f.baseStart&&f.startDate?Math.round((Date.parse(f.startDate+"T12:00:00Z")-Date.parse(f.baseStart+"T12:00:00Z"))/86400000):0;
   days.forEach((day,i)=>{if(eventCancelled(day))return;const st=day.status||{};if(enabledFlag(st.cancel))return;
    const date=shiftDay(day.date,delta),delay=enabledFlag(st.delay)?st.delay:{};
    const hasReplacement=enabledFlag(st.replacement),place=hasReplacement?st.replacement?.location:day.location;
    let room=baseRoom;
    if(place&&typeof place==="object"&&(hasReplacement||((place.veranstaltungsort||place.locationType||place.raum||place.room)&&String(place.veranstaltungsort||place.locationType||"").toLowerCase()!=="inherit")))room=physicalRoom(place);
    const start=pickTime(delay.start,i===0?f.st:"",day.start,f.startTime);
    const finish=pickTime(delay.end,i===days.length-1?f.et:"",day.end,f.endTime);
    const endDate=i===days.length-1&&f.ed?f.ed:date;
    const x=buildSlot(id+"-"+i,e,room,date,start,endDate,finish);if(x&&x.end>=cutoff&&x.start<=horizon)slots.push(x);
   })
  }else{const x=buildSlot(id,e,baseRoom,f.startDate,f.startTime,f.endDate,f.endTime);if(x&&x.end>=cutoff&&x.start<=horizon)slots.push(x)}
 }
 return slots.sort((a,b)=>a.start-b.start);
}
function eventWindow(s,p){return {start:Math.min(s.start-Math.max(p.beforeMinutes,s.setup)*60000,s.admission??Infinity),end:s.end+Math.max(p.afterMinutes,s.teardown)*60000}}
function scheduleInfo(p=getDisplayProfile(),now=Date.now()){
 if(!p.enabled||!p.roomId)return {state:"disabled",current:null,next:null};
 if(networkOffline||calendarError||!calendarFetched||now-calendarFetched>CALENDAR_STALE)return {state:"unknown",current:null,next:null};
 const relevant=calendarSlots.filter(s=>s.roomId===p.roomId&&eventWindow(s,p).end>=now);
 const active=relevant.filter(s=>{const w=eventWindow(s,p);return w.start<=now&&now<=w.end});
 const next=relevant.find(s=>eventWindow(s,p).start>now)||null;
 if(active.length){let end=Math.max(...active.map(s=>eventWindow(s,p).end));return {state:"active",current:active[0],end,next}}
 return {state:"idle",current:null,next};
}
function profilePath(id){if(!validPanelKey(id))throw Error("Ungültige iPad-ID");return DISPLAY_PATH+"/"+encodeURIComponent(id)}
