"use strict";
/* Lichtsteuerung Gemeindesaal: Oberfläche für das fest installierte iPad.
   Spricht nur mit der REST-API von PGB Light Room Control (Raspberry Pi) und sendet selbst kein DMX.
   Einrichtung: Adresse mit ?setup=1 öffnen und den Code aus der Verwaltung eintragen. */
const view="room",$=s=>document.querySelector(s),root=$("#app"),modal=$("#modal");
const keep={
 get(key){try{return localStorage.getItem(key)}catch{return null}},
 set(key,value){try{localStorage.setItem(key,value);return true}catch{return false}},
 remove(key){try{localStorage.removeItem(key)}catch{}},
 json(key,empty){try{return JSON.parse(localStorage.getItem(key)||"null")??empty}catch{return empty}}
};
/*COMMON*/
const CONNECTION="pgb-room-device-connection-v1",TOKEN="pgb-room-device-token",DEFAULT_SERVER="https://licht.local";
/* Dieselbe Seite liegt auch auf dem Lichtserver selbst. Dort steht die Adresse schon fest und es braucht kein Internet. */
const servedByServer=document.documentElement.dataset.server==="self";
let connection={base:"",enabled:false,panel:"",...keep.json(CONNECTION,{})};
if(servedByServer)connection={...connection,base:location.origin,enabled:true};
/* Früher galt der Token nur bis zum Schließen der Seite. Ein fest installiertes iPad braucht ihn auch nach einem Neustart. */
try{const old=sessionStorage.getItem(TOKEN);if(old){keep.set(TOKEN,old);sessionStorage.removeItem(TOKEN)}}catch{}
const token=()=>keep.get(TOKEN)||"";
const panelParam=new URLSearchParams(location.search).get("panel")||"";
let roomAppearance=keep.get("pgb-light-room-appearance")||"",roomLanguage=keep.get("pgb-light-room-language")==="en"?"en":"de";
const roomText=(de,en)=>roomLanguage==="en"?en:de;

/* ---------- Zustand ---------- */
const POLL=2000,FRESH=9000;
let liveData=null,problem="",failures=0,lastAnswer=0,polling=false,epoch=0,busy=false,timer=null;
let networkOffline=navigator.onLine===false,reloadPending=false,reloadAttempt=0,reloadTimer=null;
const configured=()=>!!(connection.enabled&&connection.base&&token());
const currentPanel=()=>liveData?.panel||null;
const activeScene=()=>liveData?.owner==="room"&&!liveData.held?liveData.scenes.find(s=>s.id===liveData.active)||null:null;
const ready=()=>roomAvailability().kind==="ready";
const canRoom=()=>ready()&&!busy;
const applyTheme=()=>{const p=currentPreference(),t=p==="light"||p==="dark"?p:dayTheme();document.documentElement.dataset.theme=t;$('meta[name="theme-color"]')?.setAttribute("content",t==="light"?"#f2f2f4":"#1c1c1e")};
const currentPreference=()=>["auto","light","dark"].includes(roomAppearance)?roomAppearance:currentPanel()?.theme||"auto";
const calendarDate=t=>(roomLanguage==="en"?berlinDateEn:berlinDate).format(new Date(t));
const berlinDateEn=new Intl.DateTimeFormat("en-GB",{timeZone:BERLIN_TZ,weekday:"short",day:"2-digit",month:"long",year:"numeric"});
const berlinShort=new Intl.DateTimeFormat("de-DE",{timeZone:BERLIN_TZ,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const dateTime=t=>{try{return berlinClock.format(new Date(t))}catch{return "–"}};
const shortTime=t=>{try{return berlinShort.format(new Date(t))}catch{return "–"}};
function notify(message){const t=$("#toast");(modal.open?modal:document.body).appendChild(t);t.textContent=message;t.classList.add("show");clearTimeout(timer);timer=setTimeout(()=>t.classList.remove("show"),3600)}
const CHURCH_LOGO="/*LOGO*/";
function roomHeading(){return roomText("Lichtsteuerung Gemeindesaal","Main hall lighting control")}

/* ---------- Verbindung zum Lichtserver ---------- */
async function req(path,method="GET",body,{base=connection.base,key=token(),wait=6500}={}){
 const ctrl=new AbortController(),limit=setTimeout(()=>ctrl.abort(),wait);
 try{
  const r=await fetch((base||"").replace(/\/+$/,"")+path,{method,mode:"cors",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:ctrl.signal,
   headers:{Accept:"application/json","X-PGB-Client":"panel",...(body!==undefined?{"Content-Type":"application/json"}:{}),...(key?{Authorization:"Bearer "+key}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  let answer=null;try{answer=await r.json()}catch{}
  if(!r.ok){const e=Error(answer?.error?.message||"HTTP "+r.status);e.status=r.status;e.code=answer?.error?.code||"";throw e}
  return answer;
 }finally{clearTimeout(limit)}
}
function validStatus(r){return !!r&&["room","foh"].includes(r.owner)&&Number.isFinite(r.brightness)&&typeof r.locked==="boolean"&&Array.isArray(r.scenes)&&Array.isArray(r.zones)&&!!r.panel&&Array.isArray(r.panel.scenes)}
/* Fragt den tatsächlichen Zustand ab. Eine Antwort, die vor einem Befehl angefordert wurde, zählt danach nicht mehr. */
let latestPoll=0;
async function refreshLive(force=false){
 if(!configured()||(polling&&!force))return false;
 polling=true;const mine=epoch,attempt=++latestPoll;
 try{
  const r=await req("/api/v1/room/status");
  if(mine!==epoch||attempt!==latestPoll)return false;
  if(!validStatus(r)){const e=Error("contract");e.code="contract";throw e}
  networkOffline=false;liveData=r;problem="";failures=0;lastAnswer=Date.now();
  if(connection.panel!==r.panel.id){connection.panel=r.panel.id;saveConnection()}
  if(r.panel.display)takeServerProfile(r.panel.id,r.panel.display);
  if(!ready())PgbNotices.cancel();
  if(modal.open&&modal.dataset.kind==="light"&&!ready())modal.close();
  flushAudit();return true;
 }catch(e){
  if(mine!==epoch||attempt!==latestPoll)return false;
  failures++;problem=e.status===401?"access":e.code==="contract"||e.status===404?"contract":"network";
  /* Alte Werte nie weiter als aktuellen Zustand zeigen. */
  liveData=null;PgbNotices.cancel();if(modal.open&&modal.dataset.kind==="light")modal.close();return false;
 }finally{if(attempt===latestPoll){polling=false;render()}}
}
const saveConnection=()=>keep.set(CONNECTION,JSON.stringify({base:connection.base,enabled:connection.enabled,panel:connection.panel}));
/* Ein Lichtbefehl wird genau einmal gesendet und nie später nachgeholt. */
async function command(path,method,body,success){
 if(!canRoom())return;
 busy=true;epoch++;render();
 try{
  await req(path,method,{...body,panelId:currentPanel().id});
  epoch++;
  if(!await refreshLive(true))throw Error("unconfirmed");
  notify(success);
 }catch(e){
  const known={locked:roomText("Die Bedienung ist gesperrt.","Controls are locked."),foh_active:roomText("Die Veranstaltungstechnik steuert das Licht.","The technical team is in control."),forbidden:roomText("Das ist für dieses iPad nicht freigegeben.","This is not enabled for this iPad."),too_many_requests:roomText("Bitte kurz warten und noch einmal tippen.","Please wait a moment and tap again.")};
  notify(known[e.code]||roomText("Nicht bestätigt. Bitte noch einmal versuchen.","Not confirmed. Please try again."));
  if(e.message!=="unconfirmed"){epoch++;await refreshLive(true)}
 }finally{busy=false;render()}
}

function beforeLight(item,apply){
 if(item.kind==="off"){apply();return}
 const related=item.zones||[];
 const notes=PgbNotices.matching(currentPanel()?.notices,[item,...related,...liveData.zones.filter(z=>related.includes(z.id))]);
 const session=epoch;
 PgbNotices.show(notes,roomLanguage==="en",()=>{if(session===epoch&&canRoom())apply()});
}

/* ---------- Anzeige ---------- */
let lastHtml="",touching=false,touchTimer=null,renderPending=false,lastRoomAvailability="";
function roomAvailability(){
 const p=currentPanel(),d=liveData;
 if(networkOffline)return {kind:"offline",icon:"wifi",title:roomText("Keine WLAN-Verbindung","Wi-Fi disconnected"),message:roomText("Die Lichtsteuerung ist nicht verfügbar. Die Verbindung wird automatisch wiederhergestellt.","Lighting controls will become available again when Wi-Fi reconnects.")};
 if(!configured())return {kind:"offline",state:"setup",icon:"tablet",title:roomText("Lichtsteuerung nicht eingerichtet","Lighting control not set up"),message:roomText("Dieses Gerät ist noch nicht mit dem Lichtcontroller verbunden. Bitte wenden Sie sich an die Veranstaltungstechnik.","This device is not connected to the lighting controller yet. Please contact the technical team.")};
 if(d&&Date.now()-lastAnswer>FRESH||!d&&problem==="network"&&failures>1)return {kind:"offline",state:"server",icon:"server",title:roomText("Keine Verbindung zum Lichtcontroller","No connection to the lighting controller"),message:roomText("Das Licht bleibt, wie es ist. Die Verbindung wird automatisch wiederhergestellt.","The lights will stay as they are while we reconnect.")};
 if(!d&&problem==="access")return {kind:"locked",state:"access",icon:"lock",title:roomText("Zugang nicht mehr gültig","Access no longer valid"),message:roomText("Dieses iPad wurde in der Verwaltung abgemeldet. Bitte wenden Sie sich an die Veranstaltungstechnik.","An administrator has signed this iPad out. Please contact the technical team.")};
 if(!d&&problem==="contract")return {kind:"offline",state:"contract",icon:"server",title:roomText("Lichtcontroller antwortet nicht richtig","Unexpected answer from the lighting controller"),message:roomText("Bitte wenden Sie sich an die Veranstaltungstechnik.","Please contact the technical team.")};
 if(!d)return {kind:"connecting",icon:"refresh",title:roomText("Verbindung wird hergestellt","Connecting"),message:roomText("Die Bedienung ist gleich verfügbar.","Controls will be available in a moment.")};
 if(d.owner==="foh")return {kind:"foh",icon:"monitor",title:roomText("FOH hat die Steuerung übernommen","FOH is in control"),message:roomText("Die Beleuchtung wird derzeit durch die Veranstaltungstechnik gesteuert. Die Raumsteuerung ist vorübergehend eingeschränkt.","The lighting is currently controlled by the technical team. Room control is temporarily restricted.")};
 if(!p.enabled)return {kind:"locked",state:"profile",icon:"tablet",title:roomText("iPad-Profil deaktiviert","iPad profile disabled"),message:roomText("Dieses iPad ist in der Verwaltung ausgeschaltet. Bitte wenden Sie sich an die Veranstaltungstechnik.","An administrator has disabled this iPad. Please contact the technical team.")};
 if(d.locked)return {kind:"locked",icon:"lock",title:roomText("Lichtsteuerung gesperrt","Lighting control locked"),message:roomText("Die Bedienung wurde gesperrt. Bitte wenden Sie sich an die Veranstaltungstechnik.","Controls have been locked. Please contact the technical team.")};
 return {kind:"ready",icon:"check",title:roomText("Bedienung freigegeben","Controls available"),message:""};
}
const standalone=()=>window.navigator.standalone===true||window.matchMedia("(display-mode: standalone)").matches||window.matchMedia("(display-mode: fullscreen)").matches&&!document.fullscreenElement;
const percentText=v=>Math.round(clamp(v))+" %";
function roomSlider(value,max,disabled,blank){return '<div class="slider-row"><input aria-label="'+roomText("Helligkeit","Brightness")+'" aria-valuetext="'+(blank?roomText("unbekannt","unknown"):Math.round(clamp(value))+roomText(" Prozent"," percent"))+'" data-range="brightness" type="range" min="0" max="'+max+'" value="'+(blank?0:clamp(value))+'" '+(disabled?"disabled":"")+'><strong data-range-value>'+(blank?"–":percentText(value))+'</strong></div>'}
function roomHtml(){
 const d=liveData,p=currentPanel(),a=roomAvailability(),on=a.kind==="ready",s=activeScene(),can=p?.functions||{},limit=p?.maxBrightness??100,unclear=!d||d.owner==="foh"||d.held||a.state==="server";
 const scenes=d&&can.scenes!==false?d.scenes.filter(x=>x.visible&&!(x.kind==="off"&&can.off!==false)):[],zones=d?d.zones.filter(z=>z.visible):[],off=can.off!==false;
 const heading=!d?roomText("Nicht verfügbar","Unavailable"):d.owner==="foh"?roomText("Veranstaltungstechnik","Technical team"):d.held?roomText("Licht der Veranstaltungstechnik","Lighting set by the technical team"):s?itemText(s):d.brightness===0?roomText("Alles aus","All off"):roomText("Einzelne Lichtbereiche","Individual zones");
 const hint=on&&d.muted?roomText("Das Lichtpult ist ausgefallen. Wählen Sie eine Szene, um das Licht wieder zu steuern.","The lighting console is offline. Select a scene to regain control."):on&&d.held?roomText("Das Licht steht noch so, wie es die Veranstaltungstechnik hinterlassen hat. Wählen Sie eine Szene, wenn Sie die Beleuchtung ändern möchten.","The previous lighting settings are still active. Select a scene to change the lighting."):"";
 return '<main class="room-shell"><header class="room-top"><div class="brand church-brand"><img class="church-logo" src="'+CHURCH_LOGO+'" alt="Philippus-Gemeinde Bielefeld"></div><h1 id="display-room-name" class="room-heading">'+esc(roomHeading())+'</h1><div class="room-top-right"><div class="room-clock"><span id="clock"></span><span id="calendar-date"></span></div></div></header>'+
 (on?"":'<div class="room-block '+a.kind+'" role="alert">'+ico(a.icon)+'<div><h2>'+esc(a.title)+'</h2><p>'+esc(a.message)+'</p>'+(a.state==="setup"&&(servedByServer||standalone())?'<button type="button" class="btn primary room-setup" data-action="room-api">'+roomText("Einrichten","Set up")+'</button>':"")+'</div></div>')+

 (hint?'<div class="notice'+(d.muted?" warn":"")+'" role="status">'+ico("info")+'<span>'+esc(hint)+'</span></div>':"")+
 '<div class="room-content '+(on?"":"room-unavailable")+'"><section><div class="section-title"><h2>'+roomText("Lichtszenen","Lighting scenes")+'</h2>'+(on?'<span role="status">'+tag(a.title,"green")+'</span>':"")+'</div><div class="room-scenes">'+scenes.map(sc=>{const active=!unclear&&d.active===sc.id;return '<button class="room-tile '+(active?"active":"")+'" type="button" aria-pressed="'+active+'" data-action="activate" data-id="'+esc(sc.id)+'" '+(on?"":"disabled")+'><span class="room-tile-top">'+ico(sc.icon,"tile-icon")+(active?'<span class="active-check">'+ico("check")+roomText("Aktiv","Active")+'</span>':"")+'</span><span><strong>'+esc(itemText(sc))+'</strong>'+(itemText(sc,"description")?'<small>'+esc(itemText(sc,"description"))+'</small>':"")+'</span></button>'}).join("")+'</div>'+(scenes.length?"":'<div class="empty">'+(d?roomText("Keine Szenen freigegeben.","No scenes available."):roomText("Die Szenen erscheinen, sobald der Lichtcontroller erreichbar ist.","Scenes appear as soon as the lighting controller is available."))+'</div>')+'</section>'+
 '<div class="room-side"><section class="card">'+cardHead(roomText("Helligkeit","Brightness"))+'<div class="room-active"><div class="room-now">'+ico(s?.icon||(unclear?"bulb":d.brightness>0?"bulb":"power"))+'<div><div class="small">'+roomText("Aktuelle Beleuchtung","Current lighting")+'</div><h2>'+esc(heading)+'</h2></div></div>'+(p?.brightness?roomSlider(d.brightness,limit,!on||unclear||d.brightness===0&&!s,unclear):'<strong class="room-level">'+(unclear?"–":percentText(d.brightness))+'</strong>')+'</div>'+
 (d&&!unclear&&(d.deadline||can.autoOff)?'<div class="room-zone room-timer">'+ico("clock")+'<span>'+(d.deadline?roomText("Automatisch aus um ","Automatically off at ")+esc(shortTime(d.deadline)):roomText("Kein Abschalttimer","No switch-off timer"))+'</span><span class="spacer"></span>'+(can.autoOff?'<button type="button" class="btn" data-action="timer" '+(on&&d.brightness>0?"":"disabled")+'>'+roomText("Ändern","Change")+'</button>':"")+'</div>':"")+'</section>'+
 (p?.zoneControl?'<section class="card">'+cardHead(roomText("Lichtbereiche","Lighting zones"))+(zones.map(z=>{const known=z.light?.available!==false&&!(d.owner==="foh"&&unclear),state=z.on?percentText(z.brightness):roomText("Aus","Off");return '<div class="room-zone">'+ico(z.icon)+'<span>'+esc(itemText(z))+'</span><span class="spacer"></span><span class="zone-level">'+(d.owner==="foh"?"–":esc(state))+'</span>'+(z.colorable?'<button type="button" class="room-tint" data-action="tint" data-id="'+esc(z.id)+'" aria-label="'+esc(itemText(z)+roomText(": Farbe wählen",": choose colour"))+'" '+(on&&known?"":"disabled")+'><i style="background:'+color(z.light?.color||"#ffffff")+'"></i></button>':"")+toggle(z.on&&d.owner!=="foh","zone-power",z.id,!on||!known,itemText(z)+roomText(" ein- oder ausschalten"," on or off"))+'</div>'}).join("")||'<p class="small">'+roomText("Keine Bereiche freigegeben.","No zones available.")+'</p>')+'</section>':"")+
 (off?'<button type="button" class="room-off" data-action="blackout" '+(on?"":"disabled")+'>'+ico("power")+roomText("Alles ausschalten","Switch all lights off")+'</button>':"")+'</div></div>'+
 '<footer class="room-footer"><div class="room-footer-info"><span id="screen-status">'+esc(screenStatus())+'</span><span id="calendar-status">'+esc(scheduleText())+'</span><span class="connection-note">'+ico(d&&a.state!=="server"&&!networkOffline?"check":"wifi")+(d&&a.state!=="server"&&!networkOffline?roomText("Verbunden","Connected"):a.kind==="connecting"?roomText("Verbindet …","Connecting …"):roomText("Nicht verbunden","Not connected"))+'</span></div>'+roomAppearanceControls()+'<small class="room-version">PGB Light · V43</small></footer></main>';
}
function tickClock(){const now=Date.now(),clock=$("#clock"),day=$("#calendar-date");if(clock)clock.textContent=dateTime(now);if(day&&day.textContent!==calendarDate(now))day.textContent=calendarDate(now)}
/* Baut die Seite nur neu auf, wenn sich etwas geändert hat, und nie unter einem Finger. */
function render(){
 applyTheme();
 if(touching){renderPending=true;return}
 renderPending=false;
 const kind=roomAvailability().kind,html=roomHtml();
 if(lastRoomAvailability&&lastRoomAvailability!==kind){clearDim();$("#toast").classList.remove("show");window.scrollTo(0,0)}lastRoomAvailability=kind;
 if(roomSpeechActive&&roomSpeechAvailability!==kind)stopRoomSpeech();
 if(html===lastHtml){tickClock();return}
 lastHtml=html;
 const focus=document.activeElement,mark=root.contains(focus)?focus.dataset:null,where=mark?.action?'[data-action="'+mark.action+'"]'+(mark.id?'[data-id="'+CSS.escape(mark.id)+'"]':""):mark?.range?"input[data-range]":"";
 document.documentElement.lang=roomLanguage;document.title=roomHeading();
 root.innerHTML=html;tickClock();
 if(where)root.querySelector(where)?.focus({preventScroll:true});
}
function touchStart(){touching=true;clearTimeout(touchTimer);touchTimer=setTimeout(touchEnd,15000)}
function touchEnd(){clearTimeout(touchTimer);touchTimer=setTimeout(()=>{touching=false;if(renderPending)render()},220)}
for(const type of ["pointerdown"])document.addEventListener(type,touchStart,{capture:true,passive:true});
for(const type of ["pointerup","pointercancel"])document.addEventListener(type,touchEnd,{capture:true,passive:true});

/* ---------- Dialoge und Bedienung ---------- */
let modalTimer=null;
function openModal(title,body,kind="light"){
 modal.innerHTML='<div class="card-head"><h2 id="modal-title">'+esc(title)+'</h2>'+iconBtn(roomText("Schließen","Close"),"close-modal","close","")+'</div>'+body;modal.dataset.kind=kind;modal.setAttribute("aria-labelledby","modal-title");
 if(!modal.open)modal.showModal();
 /* Ein vergessener Dialog darf das Abdunkeln und Neuladen nicht dauerhaft verhindern. */
 clearTimeout(modalTimer);modalTimer=setTimeout(()=>{if(modal.open)modal.close()},kind==="light"?30000:600000);
}
modal.addEventListener("close",()=>{document.body.appendChild($("#toast"));lastActivity=Date.now();render()});
function confirm(title,description,label,fn){
 openModal(title,'<p class="inline-info room-question">'+esc(description)+'</p><div class="form-footer room-answers">'+btn(roomText("Abbrechen","Cancel"),"close-modal","","ghost")+'<button class="btn danger" id="confirm-btn" type="button">'+esc(label)+'</button></div>');
 $("#confirm-btn").onclick=()=>{modal.close();fn()};
}
const tones=[["","Weiß","White"],["#ffb46b","Warmweiß","Warm white"],["#ff8a00","Bernstein","Amber"],["#ff2a1a","Rot","Red"],["#ff3d9a","Rosa","Pink"],["#8a3dff","Violett","Violet"],["#2450ff","Blau","Blue"],["#17b6e6","Eisblau","Ice blue"],["#1f9c8f","Petrol","Teal"],["#27c24c","Grün","Green"]];
function action(a,id){
 switch(a){
  case"close-modal":modal.close();return;
  case"room-api":if(!configured()||id==="setup")openSetup();return;
  case"room-theme":if(["auto","light","dark"].includes(id)){roomAppearance=id;keep.set("pgb-light-room-appearance",id);render()}return;
  case"room-language":if(["de","en"].includes(id)){if(roomSpeechActive)stopRoomSpeech();roomLanguage=id;keep.set("pgb-light-room-language",id);$("#toast").classList.remove("show");render();const overlay=$("#screen-dimmer");if(overlay){overlay.setAttribute("aria-label",roomText("Bildschirm aufhellen","Brighten display"));overlay.innerHTML='<span>'+roomText("Zum Aufhellen antippen","Tap to brighten")+'</span>'}}return;
  case"room-speech":if(roomSpeechActive)stopRoomSpeech();else startRoomSpeech();return;
  case"fb-signin":firebaseLoginModal(id);return;
  case"fb-signout":delete fbSessions[id];persistFb(id);if(id==="light")cloudProfiles={};notify(roomText("Abgemeldet","Signed out"));openSetup();return;
 }
 if(!canRoom())return;
 const d=liveData,s=d.scenes.find(x=>x.id===id),z=d.zones.find(x=>x.id===id);
 switch(a){
  case"activate":{if(!s)return;const go=()=>beforeLight(s,()=>{recordUI(a,id);command("/api/v1/scenes/"+encodeURIComponent(id)+"/activate","POST",{},roomText("Szene aktiviert: ","Scene activated: ")+itemText(s))});if(s.confirm)confirm(roomText("Szene einschalten?","Activate scene?"),itemText(s),roomText("Einschalten","Activate"),go);else go();return}
  case"zone-power":if(z){const apply=()=>{recordUI(a,id);command("/api/v1/zones/"+encodeURIComponent(id),"PATCH",{on:!z.on},itemText(z)+(z.on?roomText(": ausgeschaltet",": switched off"):roomText(": eingeschaltet",": switched on")))};if(z.on)apply();else beforeLight(z,apply)}return;
  case"blackout":confirm(roomText("Alles ausschalten?","Switch all lights off?"),roomText("Die freigegebene Raum- und Bühnenbeleuchtung wird ausgeschaltet. Sicherheits- und Notbeleuchtung bleibt an, sie gehört nicht zu dieser Steuerung.","This turns off the hall and stage lights controlled by this iPad. Safety and emergency lighting will stay on."),roomText("Alles ausschalten","Switch all off"),()=>{recordUI("confirm");command("/api/v1/blackout","POST",{confirm:true},roomText("Beleuchtung ausgeschaltet","Lights switched off"))});return;
  case"timer":openModal(roomText("Automatisch ausschalten","Switch off automatically"),'<div class="room-choices">'+[[30,"in 30 Minuten","in 30 minutes"],[60,"in 1 Stunde","in 1 hour"],[120,"in 2 Stunden","in 2 hours"],[180,"in 3 Stunden","in 3 hours"],[240,"in 4 Stunden","in 4 hours"],[0,"Nicht automatisch","Not automatically"]].map(([m,de,en])=>btn(roomText(de,en),"set-timer","","",String(m))).join("")+'</div>');return;
  case"set-timer":modal.close();command("/api/v1/light","PATCH",{autoOff:Number(id)},Number(id)?roomText("Abschalttimer gestellt","Timer set"):roomText("Abschalttimer aus","Timer off"));return;
  case"tint":if(z)openModal(roomText("Farbe: ","Colour: ")+itemText(z),'<div class="room-tones">'+tones.map(([value,de,en])=>'<button type="button" data-action="set-tint" data-id="'+esc(z.id+"|"+value)+'"><i style="background:'+(value||"#ffffff")+'"></i>'+esc(roomText(de,en))+'</button>').join("")+'</div>');return;
  case"set-tint":{const [zoneId,value]=id.split("|"),item=d.zones.find(x=>x.id===zoneId);modal.close();if(item){const apply=()=>{recordUI(a,id);command("/api/v1/zones/"+encodeURIComponent(zoneId),"PATCH",{color:value||null,...(item.on?{}:{on:true})},roomText("Farbe geändert","Colour changed"))};if(item.on)apply();else beforeLight(item,apply)}return}
 }
}
document.addEventListener("click",e=>{const b=e.target.closest?.("[data-action]");if(!b||b.disabled)return;e.preventDefault();if(!["activate","zone-power","set-tint"].includes(b.dataset.action))recordUI(b.dataset.action,b.dataset.id||"");action(b.dataset.action,b.dataset.id||"")});
document.addEventListener("input",e=>{const t=e.target;if(t.matches("input[data-range]"))t.parentElement.querySelector("[data-range-value]").textContent=percentText(t.value)});
document.addEventListener("change",e=>{const t=e.target;if(!t.matches("input[data-range]")||!canRoom())return;const value=Math.min(clamp(t.value),currentPanel().maxBrightness);recordUI("brightness",String(value));lastHtml="";command("/api/v1/brightness","PATCH",{brightness:value},roomText("Helligkeit geändert","Brightness changed"))});
document.addEventListener("submit",e=>{const f=e.target;if(!f.dataset.form)return;e.preventDefault();if(f.dataset.form==="screen")applyScreenConfig(f);else if(f.dataset.form==="device")applyDeviceConfig(f);else if(f.dataset.form==="firebase-login")firebaseFormLogin(f)});

/* ---------- Versteckte Einrichtung (?setup=1) ---------- */
function openSetup(){
 const linked=configured(),address=servedByServer?"":field(roomText("Adresse des Lichtcontrollers","Address of the lighting controller"),inp("base",connection.base||DEFAULT_SERVER,"url",'required placeholder="'+DEFAULT_SERVER+'" autocapitalize="off" spellcheck="false"'),true);
 openModal(roomText("iPad einrichten","Set up iPad"),'<p class="inline-info">'+roomText("Den Code zeigt die Verwaltung unter „iPad-Verwaltung“ an. Er gilt 10 Minuten.","The administration shows the code under “iPad-Verwaltung”. It is valid for 10 minutes.")+'</p>'+
 '<form data-form="device" class="room-setup-form"><div class="form-grid">'+address+field(roomText("Code (8 Ziffern)","Code (8 digits)"),inp("code","","text",'inputmode="numeric" autocomplete="one-time-code" maxlength="9" placeholder="0000 0000"'),true)+'</div><details><summary>'+roomText("Stattdessen einen Gerätetoken eintragen","Enter a device token instead")+'</summary>'+field(roomText("Gerätetoken","Device token"),inp("token","","password",'autocomplete="off"'),true)+'</details><p class="small" role="status" data-setup-state>'+(linked?esc(roomText("Verbunden mit ","Connected to ")+connection.base):"")+'</p><div class="form-footer"><button class="btn primary" type="submit">'+roomText("Verbinden","Connect")+'</button></div></form>'+screenSetupHTML()+firebaseSetupHTML(),"setup");
}
async function applyDeviceConfig(form){
 const fd=new FormData(form),say=message=>{const node=form.querySelector("[data-setup-state]");if(node)node.textContent=message},code=String(fd.get("code")||"").replace(/\D/g,"");let base=servedByServer?location.origin:String(fd.get("base")||"").trim(),key=String(fd.get("token")||"").trim();
 try{const u=new URL(base);if(u.protocol!=="https:"&&!(u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname))||u.username||u.password||u.search||u.hash)throw Error();base=u.origin}catch{say(roomText("Bitte eine Adresse mit https:// eingeben.","Please enter an address with https://."));return}
 if(!key&&code.length!==8){say(roomText("Bitte den Code mit 8 Ziffern eingeben.","Please enter the 8-digit code."));return}
 say(roomText("Verbindung wird hergestellt …","Connecting …"));
 try{
  if(!key){const answer=await req("/api/v1/pair","POST",{code,bearer:true},{base,key:""});if(!answer?.token){const e=Error();e.code="contract";throw e}key=answer.token}
  const status=await req("/api/v1/room/status","GET",undefined,{base,key});if(!validStatus(status)){const e=Error();e.code="contract";throw e}
  connection={base,enabled:true,panel:status.panel.id};
  if(!keep.set(TOKEN,key)||!saveConnection()){say(roomText("Safari darf hier nichts speichern. Bitte den privaten Modus ausschalten.","Safari may not store data here. Please turn off private browsing."));return}
  epoch++;problem="";failures=0;liveData=status;lastAnswer=Date.now();modal.close();lastHtml="";render();notify(roomText("Verbunden als „","Connected as “")+status.panel.name+roomText("“","”"));refreshLive(true);getCloudProfile();
 }catch(e){
  say(e.status===401||e.code==="wrong_code"||e.code==="invalid_code"?roomText("Der Code ist falsch oder abgelaufen.","The code is wrong or has expired."):e.code==="contract"||e.status===404?roomText("Unter dieser Adresse antwortet kein passender Lichtcontroller.","No suitable lighting controller answers at this address."):e.status?e.message:roomText("Der Lichtcontroller ist nicht erreichbar. Ist das Zertifikat auf dem iPad installiert und als vertrauenswürdig eingestellt?","The lighting controller cannot be reached. Is the certificate installed and trusted on the iPad?"));
 }
}

/* ---------- Fußzeile, Vorlesen, Abdunkeln, Bewegung ---------- */
function roomAppearanceControls(){
 const p=currentPreference(),themeOptions=[["auto","clock",roomText("Auto","Auto")],["light","sun",roomText("Hell","Light")],["dark","moon",roomText("Dunkel","Dark")]];
 const flag=(lang)=>lang==="de"?'<svg class="flag" viewBox="0 0 30 20" aria-hidden="true"><path fill="#161616" d="M0 0h30v7H0z"/><path fill="#d00000" d="M0 7h30v7H0z"/><path fill="#ffc400" d="M0 14h30v6H0z"/></svg>':'<svg class="flag" viewBox="0 0 30 20" aria-hidden="true"><path fill="#21446e" d="M0 0h30v20H0z"/><path stroke="#fff" stroke-width="4" d="M0 0l30 20M30 0L0 20"/><path stroke="#c8102e" stroke-width="1.5" d="M0 0l30 20M30 0L0 20"/><path stroke="white" stroke-width="7" d="M15 0v20M0 10h30"/><path stroke="#c8102e" stroke-width="4" d="M15 0v20M0 10h30"/></svg>';
 return '<div class="room-controls"><div class="room-segment" role="group" aria-label="'+roomText("Darstellung","Appearance")+'">'+themeOptions.map(([id,ic,label])=>'<button type="button" class="room-option '+(p===id?"chosen":"")+'" aria-pressed="'+(p===id)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" data-action="room-theme" data-id="'+id+'">'+ico(ic)+'</button>').join("")+'</div><div class="room-segment" role="group" aria-label="'+roomText("Sprache","Language")+'">'+["de","en"].map(lang=>'<button type="button" class="room-option '+(roomLanguage===lang?"chosen":"")+'" aria-label="'+(lang==="de"?"Deutsch":"English")+'" title="'+(lang==="de"?"Deutsch":"English")+'" aria-pressed="'+(roomLanguage===lang)+'" data-action="room-language" data-id="'+lang+'">'+flag(lang)+'</button>').join("")+'</div>'+roomSpeechButton()+'</div>';
}
/* Vorlesen ist eine bewusste Benutzeraktion. Keine Aufnahme, kein Mikrofon. */
let roomSpeechActive=false,roomSpeechGeneration=0,roomSpeechQueue=[],roomSpeechAvailability="";
function roomSpeechButton(){
 const label=roomSpeechActive?roomText("Vorlesen stoppen","Stop reading"):roomText("Oberfläche vorlesen","Read screen aloud");
 return '<button type="button" class="room-option room-speech '+(roomSpeechActive?"chosen":"")+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" aria-pressed="'+roomSpeechActive+'" data-action="room-speech" data-id="'+(roomSpeechActive?"stop":"start")+'">'+ico(roomSpeechActive?"speaker-off":"speaker")+'</button>';
}
function updateRoomSpeechButton(){
 const b=document.querySelector('[data-action="room-speech"]');
 if(!b)return;
 const label=roomSpeechActive?roomText("Vorlesen stoppen","Stop reading"):roomText("Oberfläche vorlesen","Read screen aloud");
 b.setAttribute("aria-label",label);b.setAttribute("title",label);b.setAttribute("aria-pressed",String(roomSpeechActive));
 b.dataset.id=roomSpeechActive?"stop":"start";b.classList.toggle("chosen",roomSpeechActive);b.innerHTML=ico(roomSpeechActive?"speaker-off":"speaker");
}
function stopRoomSpeech(){
 roomSpeechGeneration++;
 roomSpeechActive=false;roomSpeechQueue=[];roomSpeechAvailability="";
 try{window.speechSynthesis?.cancel()}catch{}
 updateRoomSpeechButton();
}
function roomSpeechLines(){
 const a=roomAvailability(),d=liveData,p=currentPanel(),s=activeScene();
 const parts=[roomHeading()+".",a.title+"."];if(a.message)parts.push(a.message);
 // In an unavailable state do not read stale lighting values or invite light commands.
 if(a.kind==="ready"&&liveData){
  parts.push(roomText("Aktuelle Beleuchtung: ","Current lighting: ")+(d.held?roomText("Licht der Veranstaltungstechnik","lighting of the technical team"):s?itemText(s):d.brightness===0?roomText("alles aus","all off"):roomText("einzelne Lichtbereiche","individual zones"))+".");
  if(!d.held)parts.push(roomText("Helligkeit: ","Brightness: ")+Math.round(clamp(d.brightness))+roomText(" Prozent."," percent."));
  if(d.deadline)parts.push(roomText("Das Licht geht um ","The lights switch off automatically at ")+shortTime(d.deadline)+roomText(" Uhr automatisch aus.","."));
  const scenes=p.functions?.scenes===false?[]:d.scenes.filter(x=>x.visible&&x.kind!=="off");
  if(scenes.length){parts.push(roomText("Verfügbare Lichtszenen:","Available lighting scenes:"));for(const sc of scenes)parts.push(itemText(sc)+(itemText(sc,"description")?". "+itemText(sc,"description"):"")+".")}
  else parts.push(roomText("Keine Szenen freigegeben.","No scenes available."));
  if(p.zoneControl){const zones=d.zones.filter(z=>z.visible);if(zones.length){parts.push(roomText("Lichtbereiche:","Lighting zones:"));for(const z of zones)parts.push(itemText(z)+", "+(z.on?Math.round(clamp(z.brightness))+roomText(" Prozent"," percent"):roomText("aus","off"))+".")}}
  if(p.functions?.off!==false)parts.push(roomText("Mit der großen Schaltfläche „Alles ausschalten“ schalten Sie die Beleuchtung vollständig aus.","Use the large button “Switch all lights off” to turn everything off."));
 }
 return parts.filter(Boolean);
}
function startRoomSpeech(){
 if(roomSpeechActive)return;
 const synth=window.speechSynthesis,Utterance=window.SpeechSynthesisUtterance;
 if(!synth||typeof Utterance!=="function"){notify(roomText("Vorlesen wird von diesem Browser nicht unterstützt.","Reading aloud is not supported by this browser."));return}
 const lang=roomLanguage==="en"?"en-GB":"de-DE";
 let voice=null;
 try{const matching=synth.getVoices().filter(v=>v.lang.toLowerCase().split(/[-_]/)[0]===lang.slice(0,2));voice=matching.find(v=>v.localService&&v.lang.toLowerCase()===lang.toLowerCase())||matching.find(v=>v.localService)||matching.find(v=>v.lang.toLowerCase()===lang.toLowerCase())||matching[0]||null}catch{}
 // Enqueue a few short utterances synchronously in the trusted tap, rather than one long one.
 const chunks=[];let chunk="";
 for(const line of roomSpeechLines()){if(chunk&&chunk.length+line.length>230){chunks.push(chunk);chunk=""}chunk+=(chunk?" ":"")+line}
 if(chunk)chunks.push(chunk);
 const generation=++roomSpeechGeneration;
 roomSpeechActive=true;roomSpeechAvailability=roomAvailability().kind;updateRoomSpeechButton();
 try{
  roomSpeechQueue=chunks.map((part,index)=>{
   const u=new Utterance(part);u.lang=lang;u.rate=.93;if(voice)u.voice=voice;
   u.onend=()=>{if(generation===roomSpeechGeneration&&index===chunks.length-1){roomSpeechActive=false;roomSpeechQueue=[];roomSpeechAvailability="";updateRoomSpeechButton()}};
   u.onerror=(e)=>{if(generation!==roomSpeechGeneration)return;stopRoomSpeech();if(!["canceled","interrupted"].includes(e?.error))notify(roomText("Vorlesen nicht möglich. Prüfen Sie die Sprachausgabe des Geräts.","Reading aloud failed. Please check the speech settings on this iPad."))};
   return u;
  });
  const queued=[...roomSpeechQueue];
  for(const u of queued){if(!roomSpeechActive||generation!==roomSpeechGeneration)break;synth.speak(u)}
 }catch{stopRoomSpeech();notify(roomText("Vorlesen nicht möglich.","Reading aloud failed."))}
}

/* Optionale lokale Aktivierung; keine Aufnahme, keine Übermittlung von Kamerabildern. */
const SCREEN_KEY="pgb-light-ipad-screen-mode-v1";
let screenPrefs={mode:"touch",idleSeconds:45,dimPercent:22};
screenPrefs={...screenPrefs,...keep.json(SCREEN_KEY,{})};
let camStream=null,camVideo=null,camCanvas=null,camCtx=null,camTimer=null,camOpening=false,camGeneration=0,previousFrame=null,lastActivity=Date.now(),screenDimmed=false,sensorMessage="";
function screenStatus(){
 if(screenPrefs.mode==="off")return "";
 if(screenPrefs.mode==="camera")return camStream?roomText("Kamera aktiv · lokale Bewegungserkennung","Camera active · local motion detection"):roomText("Kamera aus – Freigabe erforderlich","Camera off – permission required");
 return roomText("Inaktivitätsdimmung","Idle dimming");
}
function updateScreenStatus(){const node=document.querySelector("#screen-status");if(node)node.textContent=screenStatus()}
// One visual dimmer for both calendar and local idle modes.
// The first interaction wakes the interface and is never passed through to lighting controls.
let wakeShield=false,wakeReleaseTimer=null;
function roomDimmingPlan(){
 const p=getDisplayProfile(),schedule=scheduleInfo(p);
 const delay=Math.max(15,Math.min(600,Number(p.idleSeconds)||45));
 if(schedule.state==="active")return {percent:Math.max(20,Math.min(100,Number(p.eventBrightness)||100)),delay,source:"event"};
 if(schedule.state==="idle")return {percent:Math.max(8,Math.min(100,Number(p.standbyBrightness)||22)),delay,source:"standby"};
 if(screenPrefs.mode==="off")return {percent:100,delay:45,source:"off"};
 /* Ohne Kalender gelten trotzdem die Werte, die in der Verwaltung für dieses iPad stehen. */
 if(p.updatedAt>0)return {percent:Math.max(8,Math.min(100,Number(p.standbyBrightness)||22)),delay,source:"profile"};
 return {percent:Math.max(8,Math.min(100,Number(screenPrefs.dimPercent)||22)),delay:Math.max(15,Math.min(600,Number(screenPrefs.idleSeconds)||45)),source:"local"};
}
function clearDim(){
 lastActivity=Date.now();screenDimmed=false;
 const overlay=document.querySelector("#screen-dimmer");
 if(overlay){overlay.classList.remove("dimmed");overlay.classList.toggle("waking",wakeShield);overlay.setAttribute("aria-hidden","true");overlay.tabIndex=-1}
}
function releaseWakeShield(){
 clearTimeout(wakeReleaseTimer);wakeReleaseTimer=null;wakeShield=false;
 const overlay=document.querySelector("#screen-dimmer");if(overlay)overlay.classList.remove("waking");
}
function dimScreen(percent=roomDimmingPlan().percent){
 if(screenDimmed||wakeShield||PgbNotices.open||modal.open||document.hidden||roomSpeechActive||busy||touching||percent>=100)return;
 const overlay=document.querySelector("#screen-dimmer");if(!overlay)return;
 screenDimmed=true;window.scrollTo(0,0);overlay.style.setProperty("--dim-opacity",String(1-Math.max(8,Math.min(100,percent))/100));overlay.classList.remove("waking");overlay.classList.add("dimmed");overlay.setAttribute("aria-hidden","false");overlay.tabIndex=0;
}
function consumeWakeEvent(e){
 if(e.cancelable!==false)e.preventDefault();e.stopImmediatePropagation();
}
function beginWake(e){
 if(!screenDimmed&&!wakeShield){lastActivity=Date.now();return}
 clearTimeout(wakeReleaseTimer);wakeReleaseTimer=null;wakeShield=true;
 // Keep the transparent overlay hit-testable until the complete gesture has ended.
 clearDim();consumeWakeEvent(e);
 const overlay=document.querySelector("#screen-dimmer");
 if(e.pointerId!==undefined)try{overlay?.setPointerCapture(e.pointerId)}catch{}
}
function finishWake(e){
 if(!wakeShield){lastActivity=Date.now();return}
 consumeWakeEvent(e);clearDim();
 clearTimeout(wakeReleaseTimer);wakeReleaseTimer=setTimeout(releaseWakeShield,350);
}
function tickDimming(){
 const plan=roomDimmingPlan();
 if(plan.percent>=100){if(screenDimmed)clearDim();return}
 if(Date.now()-lastActivity>=plan.delay*1000)dimScreen(plan.percent);
}
function installDimmer(){
 const overlay=document.createElement("button");overlay.type="button";overlay.id="screen-dimmer";overlay.setAttribute("aria-label",roomText("Bildschirm aufhellen","Brighten display"));overlay.setAttribute("aria-hidden","true");overlay.tabIndex=-1;
 overlay.innerHTML='<span>'+roomText("Zum Aufhellen antippen","Tap to brighten")+'</span>';document.body.appendChild(overlay);
 const captive={capture:true,passive:false};
 if("PointerEvent" in window){
  document.addEventListener("pointerdown",beginWake,captive);
  document.addEventListener("pointerup",finishWake,captive);
  document.addEventListener("pointercancel",finishWake,captive);
 }else{
  document.addEventListener("touchstart",beginWake,captive);
  document.addEventListener("touchend",finishWake,captive);
  document.addEventListener("touchcancel",finishWake,captive);
  document.addEventListener("mousedown",beginWake,captive);
  document.addEventListener("mouseup",finishWake,captive);
 }
 // Also catches keyboard/assistive clicks and delayed synthetic touch clicks.
 document.addEventListener("click",e=>{if(screenDimmed||wakeShield){consumeWakeEvent(e);clearDim();releaseWakeShield()}else lastActivity=Date.now()},captive);
 document.addEventListener("keydown",e=>{if(screenDimmed||wakeShield){consumeWakeEvent(e);clearDim();releaseWakeShield()}else lastActivity=Date.now()},captive);
 document.addEventListener("pointermove",e=>{if(!screenDimmed&&!wakeShield&&(e.buttons||e.pointerType==="touch"))lastActivity=Date.now()},{passive:true});
 window.addEventListener("blur",()=>{if(wakeShield)releaseWakeShield()});
 setInterval(tickDimming,1000);
}

function stopCamera(){
 camGeneration++;
 clearInterval(camTimer);camTimer=null;previousFrame=null;
 if(camStream)camStream.getTracks().forEach(t=>t.stop());camStream=null;
 if(camVideo){camVideo.srcObject=null;camVideo.remove();camVideo=null}
 camCanvas=null;camCtx=null;clearDim();updateScreenStatus();
}
function sampleMotion(){
 if(!camVideo||!camCtx||camVideo.readyState<2||document.hidden)return;
 try{
  const w=64,h=48;camCtx.drawImage(camVideo,0,0,w,h);
  const rgba=camCtx.getImageData(0,0,w,h).data;let frame=new Uint8Array(w*h),mean=0;
  for(let i=0;i<frame.length;i++){let j=i*4;frame[i]=Math.round(rgba[j]*.30+rgba[j+1]*.59+rgba[j+2]*.11);mean+=frame[i]}
  mean/=frame.length;
  if(previousFrame){
   let changed=0,tested=0;const globalShift=mean-previousFrame.mean;
   // Compare central field only and compensate for illumination changes.
   for(let y=8;y<h-8;y++)for(let x=10;x<w-10;x++){const i=y*w+x;tested++;if(Math.abs(frame[i]-previousFrame.pixels[i]-globalShift)>20)changed++}
   if(changed/tested>.075)clearDim();
  }
  previousFrame={pixels:frame,mean}; // replaces previous frame; never persisted
 }catch{}
}
async function startCamera(){
 if(camOpening||camStream)return !!camStream;
 if(!navigator.mediaDevices?.getUserMedia){sensorMessage="Kamera in diesem Browser nicht verfügbar";updateScreenStatus();return false}
 camOpening=true;const generation=++camGeneration;let stream=null;
 try{
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"user"},width:{ideal:320},height:{ideal:240},frameRate:{ideal:4,max:10}},audio:false});
  if(generation!==camGeneration||screenPrefs.mode!=="camera"){stream.getTracks().forEach(t=>t.stop());return false}
  camVideo=document.createElement("video");camVideo.muted=true;camVideo.autoplay=true;camVideo.playsInline=true;camVideo.setAttribute("playsinline","");camVideo.className="sensor-video";camVideo.setAttribute("aria-hidden","true");document.body.appendChild(camVideo);camVideo.srcObject=stream;
  await camVideo.play();if(generation!==camGeneration){stream.getTracks().forEach(t=>t.stop());return false}
  camStream=stream;camCanvas=document.createElement("canvas");camCanvas.width=64;camCanvas.height=48;camCtx=camCanvas.getContext("2d",{willReadFrequently:true});if(!camCtx)throw Error("Bildanalyse nicht verfügbar");
  camStream.getVideoTracks().forEach(t=>t.addEventListener("ended",()=>{sensorMessage="Kamera wurde beendet";stopCamera()}));
  camTimer=setInterval(sampleMotion,400);sensorMessage="";clearDim();updateScreenStatus();return true;
 }catch(e){if(stream)stream.getTracks().forEach(t=>t.stop());sensorMessage="Kamera nicht freigegeben oder nicht verfügbar";stopCamera();updateScreenStatus();return false}
 finally{camOpening=false}
}
function saveScreenPrefs(){
 keep.set(SCREEN_KEY,JSON.stringify(screenPrefs));
 updateScreenStatus()
}
async function applyScreenConfig(form){
 const fd=new FormData(form),mode=String(fd.get("screenMode")||"off");
 stopCamera();screenPrefs={mode:["off","touch","camera"].includes(mode)?mode:"off",idleSeconds:Math.max(15,Math.min(600,Number(fd.get("idleSeconds"))||45)),dimPercent:Math.max(8,Math.min(70,Number(fd.get("dimPercent"))||22))};
 saveScreenPrefs();clearDim();
 if(screenPrefs.mode==="camera"){
  // A deliberate setup interaction is required before requesting camera access.
  const granted=await startCamera();
  if(!granted){notify(roomText("Kamera nicht aktiviert. Bitte die Kamerafreigabe in Safari prüfen.","Camera unavailable. Please check Safari’s camera permissions."));return}
 }
 notify(roomText("Bildschirm gespeichert","Display settings saved"));
}
async function resumeCameraIfGranted(){
 if(screenPrefs.mode!=="camera"||camStream||camOpening||document.hidden)return;
 try{const permission=await navigator.permissions?.query({name:"camera"});if(permission?.state==="granted"){await startCamera();return}}catch{}
 sensorMessage="Kamera aus – Freigabe erforderlich";updateScreenStatus();
}
function screenSetupHTML(){
 return '<div class="sensor-config">'+cardHead(roomText("Bildschirm und Anwesenheit","Display and motion detection"),roomText("Optional, gilt nur für dieses iPad","Optional, for this iPad only"))+
 '<p class="inline-info">'+roomText("Die Frontkamera vergleicht nur, ob sich vor dem iPad etwas bewegt. Es werden keine Bilder gespeichert oder übertragen und keine Personen erkannt. Abgedunkelt wird nur diese Seite, nicht die Beleuchtung des iPad-Bildschirms.","The front camera only checks whether something moves in front of the iPad. No pictures are stored or sent and nobody is identified. Only this page is dimmed, not the backlight of the iPad.")+'</p>'+
 '<form data-form="screen" class="room-setup-form"><div class="form-grid">'+field(roomText("Abdunkeln","Dimming"),sel("screenMode",[["off",roomText("Aus","Off")],["touch",roomText("Nach Inaktivität (ohne Kamera)","When idle (no camera)")],["camera",roomText("Nach Inaktivität, Bewegung hellt auf (Frontkamera)","Dim when idle and brighten when motion is detected (front camera)")]],screenPrefs.mode),true)+field(roomText("Inaktivität (Sekunden)","Idle time (seconds)"),inp("idleSeconds",screenPrefs.idleSeconds,"number",'min="15" max="600" required'))+field(roomText("Resthelligkeit (%)","Brightness when dimmed (%)"),inp("dimPercent",screenPrefs.dimPercent,"number",'min="8" max="70" required'))+'</div><p class="small">'+roomText("Sind in der Verwaltung Anzeigewerte für dieses iPad gespeichert, gelten diese.","Display settings saved by an administrator take priority on this iPad.")+'</p><div class="form-footer"><button class="btn" type="submit">'+roomText("Bildschirm speichern","Save display settings")+'</button></div></form></div>';
}
function initPresence(){
 installDimmer();if(screenPrefs.mode==="camera")resumeCameraIfGranted();
 document.addEventListener("visibilitychange",()=>{if(document.hidden){releaseWakeShield();stopCamera()}else{clearDim();resumeCameraIfGranted()}});
 window.addEventListener("pagehide",()=>{releaseWakeShield();stopCamera();if(roomSpeechActive)stopRoomSpeech()});
 document.addEventListener("visibilitychange",()=>{if(document.hidden&&roomSpeechActive)stopRoomSpeech()});
}

/* ---------- Bedienprotokoll: nur senden, nie auf dem iPad anzeigen ---------- */
const LOG_TTL=30*24*60*60*1000,AUDIT_KEY="pgb-room-ui-events-v3";
let auditEntries=keep.json(AUDIT_KEY,[]),auditBusy=false,auditRetry=0;
auditEntries=(Array.isArray(auditEntries)?auditEntries:[]).filter(e=>e&&e.source==="ipad"&&e.mode==="live"&&e.delivery!=="sent");
function saveAudit(){
 auditEntries=auditEntries.filter(e=>Date.now()-Date.parse(e.time)<LOG_TTL).slice(-3000);
 if(!keep.set(AUDIT_KEY,JSON.stringify(auditEntries))){auditEntries=auditEntries.slice(-300);keep.set(AUDIT_KEY,JSON.stringify(auditEntries))}
}
function recordUI(act,id=""){
 const light=["activate","blackout","confirm","zone-power","brightness","set-timer","set-tint"];
 if(!light.includes(act)&&!["room-language","room-theme","room-speech"].includes(act)||light.includes(act)&&!canRoom())return;
 const item=[...(liveData?.scenes||[]),...(liveData?.zones||[])].find(x=>x.id===id.split("|")[0]),name=item?.name||"",nameEn=item?.nameEn||roomTranslations[name]||name,off=item?.on;
 const [text,textEn]={
  activate:["Lichtszene gewählt: "+name,"Lighting scene selected: "+nameEn],blackout:["Alles ausschalten angetippt","Switch all lights off tapped"],confirm:["Alles ausschalten bestätigt","Switch all lights off confirmed"],
  "zone-power":["Lichtbereich "+(off?"ausgeschaltet: ":"eingeschaltet: ")+name,"Lighting zone switched "+(off?"off: ":"on: ")+nameEn],brightness:["Helligkeit: "+Math.round(id)+" %","Brightness: "+Math.round(id)+" %"],
  "set-timer":["Abschalttimer: "+(Number(id)?id+" Minuten":"aus"),"Timer: "+(Number(id)?id+" minutes":"off")],"set-tint":["Farbe geändert: "+name,"Colour changed: "+nameEn],
  "room-language":["Sprache: "+(id==="en"?"Englisch":"Deutsch"),"Language: "+(id==="en"?"English":"German")],"room-theme":["Darstellung: "+({auto:"Automatik",light:"Hell",dark:"Dunkel"}[id]||id),"Appearance: "+id],"room-speech":[id==="stop"?"Vorlesen beendet":"Vorlesen gestartet",id==="stop"?"Reading aloud stopped":"Reading aloud started"]
 }[act];
 auditEntries.push({id:uid(),text,textEn,source:"ipad",kind:"ui_click",action:act,targetId:item?.id,panelId:selectedDisplayId(),time:new Date().toISOString(),mode:"live",delivery:"pending"});saveAudit();flushAudit();
}
async function flushAudit(){
 if(auditBusy||!liveData||networkOffline||!auditEntries.length||Date.now()<auditRetry)return;
 auditBusy=true;const part=auditEntries.slice(0,50);
 try{await req("/api/v1/logs/events","POST",{events:part.map(({mode,delivery,panelId,...event})=>event)});const sent=new Set(part.map(e=>e.id));auditEntries=auditEntries.filter(e=>!sent.has(e.id));saveAudit()}
 catch(e){auditRetry=Date.now()+30000;if(e.status===400){auditEntries=auditEntries.slice(part.length);saveAudit()}}
 finally{auditBusy=false}
}

/* ---------- Anzeigeprofil und Veranstaltungskalender ---------- */
const DISPLAY_PATH="roomControl/v1/displayProfiles",DISPLAY_LOCAL="pgb-room-display-profiles-v1",CALENDAR_POLL=300000,PROFILE_POLL=60000,CALENDAR_STALE=12*60000;
let fbSessions={},fbRefreshes={},displayProfiles=keep.json(DISPLAY_LOCAL,{}),cloudProfiles={},serverProfiles={},calendarRooms=[],calendarSlots=[],calendarFetched=0,calendarRoomFetched=0,calendarError="",calendarBusy=false,profileBusy=false,scheduleState="disabled",lastScheduleSignature="";
const firebaseSessionKey=kind=>"pgb-firebase-session-"+kind+"-device";
for(const kind of ["calendar","light"]){const saved=keep.json(firebaseSessionKey(kind),null);if(saved?.refreshToken&&saved?.uid)fbSessions[kind]=saved}
function persistFb(kind){if(fbSessions[kind])keep.set(firebaseSessionKey(kind),JSON.stringify(fbSessions[kind]));else keep.remove(firebaseSessionKey(kind))}
function selectedDisplayId(){return currentPanel()?.id||connection.panel||panelParam||"ipad"}
/* Das neuere Profil gilt: vom Lichtserver oder aus Firebase. Ohne beide gilt das zuletzt gespeicherte. */
function getDisplayProfile(id=selectedDisplayId()){const found=[cloudProfiles[id],serverProfiles[id]].filter(Boolean).sort((a,b)=>b.updatedAt-a.updatedAt)[0]||displayProfiles[id]||{};return {...displayDefault(id),...found,panelId:id}}
function saveLocalProfile(id){displayProfiles={[id]:getDisplayProfile(id)};keep.set(DISPLAY_LOCAL,JSON.stringify(displayProfiles))}
function takeServerProfile(id,value){const next=normalizedDisplay(id,value);if(JSON.stringify(serverProfiles[id])===JSON.stringify(next))return;serverProfiles[id]=next;saveLocalProfile(id);updateSchedule(true);if(getDisplayProfile(id).enabled)refreshCalendar()}
async function getCloudProfile(id=selectedDisplayId()){
 if(!fbSessions.light||!validPanelKey(id)||networkOffline||profileBusy)return;
 profileBusy=true;
 try{const p=await fbDatabase("light",profilePath(id));if(p&&typeof p==="object"){cloudProfiles[id]=normalizedDisplay(id,p);saveLocalProfile(id)}else delete cloudProfiles[id]}
 catch{/* das zuletzt gespeicherte Profil gilt weiter */}
 finally{profileBusy=false}
 updateSchedule(true);if(getDisplayProfile(id).enabled&&Date.now()-calendarFetched>CALENDAR_POLL)refreshCalendar();
}
async function refreshCalendar(force=false){
 const wanted=getDisplayProfile().enabled;
 if((!wanted&&!force)||networkOffline||calendarBusy)return;
 calendarBusy=true;
 try{
  if(!calendarRoomFetched||Date.now()-calendarRoomFetched>=CALENDAR_POLL||force){let rr=await fbDatabase("calendar","rooms");calendarRooms=formatRoomList(rr);calendarRoomFetched=Date.now()}
  // Existing database has no usable room/date indexes. Read the existing collection as
  // the information screen does, discard raw rows immediately and retain only time/room metadata.
  const raw=await fbDatabase("calendar","veranstaltungen");calendarSlots=normalizeCalendar(raw);
  calendarFetched=Date.now();calendarError="";
 }catch(e){calendarError=e.message}
 finally{calendarBusy=false}
 updateSchedule(true);
}
function scheduleText(info=scheduleInfo()){
 if(info.state==="disabled")return "";
 if(info.state==="unknown")return roomText("Kalender nicht verfügbar","Calendar unavailable");
 if(info.state==="active")return (roomText("Veranstaltungsbetrieb bis ","Event mode until "))+shortTime(info.end);
 if(info.next)return (roomText("Bereitschaft · nächste Belegung ","Standby · next booking "))+fullDateTime(info.next.start).replace(/:\d\d$/,"");
 return roomText("Bereitschaft · keine kommende Belegung","Standby · no upcoming booking");
}
function updateSchedule(force=false){
 const p=getDisplayProfile(),info=scheduleInfo(p),sig=[info.state,info.end,info.next?.id,info.next?.start,p.updatedAt].join("|");
 if(sig===lastScheduleSignature&&!force)return;
 if(info.state!==scheduleState)clearDim();scheduleState=info.state;lastScheduleSignature=sig;render();
}
function firebaseLoginModal(kind){
 if(!firebaseProjects[kind])return;
 openModal(kind==="light"?"PGB Light · Firebase":roomText("Gemeindekalender · Firebase","Church calendar · Firebase"),'<p class="inline-info">'+roomText("Nur ein eigenes Lesekonto für dieses iPad verwenden, nie ein Administrator-Konto. Das Passwort wird nicht gespeichert.","Only use a separate read-only account for this iPad, never an administrator account. The password is not stored.")+'</p><form data-form="firebase-login" data-id="'+esc(kind)+'" class="room-setup-form"><div class="form-grid">'+field("E-Mail",inp("email","","email",'required autocomplete="username"'),true)+field(roomText("Passwort","Password"),inp("password","","password",'required autocomplete="current-password"'),true)+'</div><div class="form-footer">'+btn(roomText("Abbrechen","Cancel"),"close-modal","","ghost")+'<button class="btn primary" type="submit">'+roomText("Anmelden","Sign in")+'</button></div></form>',"setup");
}
async function firebaseFormLogin(f){
 const fd=new FormData(f),kind=f.dataset.id;
 try{await firebaseSignIn(kind,String(fd.get("email")||""),String(fd.get("password")||""));modal.close();notify(roomText("Angemeldet","Signed in"));await getCloudProfile();await refreshCalendar(true)}
 catch{notify(roomText("Anmeldung fehlgeschlagen. Bitte E-Mail und Passwort prüfen.","Sign-in failed. Please check e-mail and password."))}
}
function firebaseSetupHTML(){return '<details class="sensor-config"><summary>'+roomText("Firebase (nur wenn nötig)","Firebase (only if required)")+'</summary><p class="inline-info">'+roomText("iPad-ID: ","iPad ID: ")+'<strong>'+esc(selectedDisplayId())+'</strong>. '+roomText("Raum, Helligkeit und Zeiten kommen normalerweise vom Lichtserver. Eine Anmeldung ist nur nötig, wenn die Profile über Firebase verteilt werden oder der Kalender nicht öffentlich lesbar ist.","Room, brightness and times normally come from the lighting server. Signing in is only needed if profiles are distributed through Firebase or the calendar is not publicly readable.")+'</p><div class="actions">'+btn(fbSessions.light?roomText("PGB Light abmelden","Sign out of PGB Light"):roomText("PGB Light anmelden","Sign in to PGB Light"),fbSessions.light?"fb-signout":"fb-signin","lock","","light")+btn(fbSessions.calendar?roomText("Kalender abmelden","Sign out of calendar"):roomText("Kalender anmelden","Sign in to calendar"),fbSessions.calendar?"fb-signout":"fb-signin","lock","ghost","calendar")+'</div></details>'}

/* ---------- Dauerbetrieb ---------- */
function scheduleReload(delay=1500){
 clearTimeout(reloadTimer);
 reloadTimer=setTimeout(async()=>{
  if(!reloadPending||networkOffline)return;
  if(busy||PgbNotices.open||modal.open||touching||wakeShield||roomSpeechActive||!screenDimmed&&Date.now()-lastActivity<10000){scheduleReload(3000);return}
  try{
   /* Erst prüfen, ob die Seite erreichbar ist: ohne Internet bleibt die laufende Seite stehen und steuert das Licht weiter. */
   const probe=new URL(location.href);probe.searchParams.set("_reconnect",String(Date.now()));probe.hash="";
   const controller=new AbortController(),limit=setTimeout(()=>controller.abort(),6000);let response;
   try{response=await fetch(probe,{cache:"no-store",credentials:"omit",signal:controller.signal})}finally{clearTimeout(limit)}
   if(!response.ok||!(await response.text()).includes("Lichtsteuerung Gemeindesaal"))throw Error("not ready");
   if(networkOffline||busy||PgbNotices.open||modal.open||touching){scheduleReload(3000);return}
   reloadPending=false;location.reload();
  }catch{reloadAttempt++;scheduleReload(Math.min(60000,2000*2**Math.min(reloadAttempt,5)))}
 },delay);
}
function initReload(){
 setInterval(()=>{reloadPending=true;reloadAttempt=0;if(!networkOffline)scheduleReload()},30*60*1000);
 window.addEventListener("offline",()=>{PgbNotices.cancel();networkOffline=true;reloadPending=true;reloadAttempt=0;clearTimeout(reloadTimer);epoch++;liveData=null;problem="network";if(modal.open&&modal.dataset.kind==="light")modal.close();render()});
 window.addEventListener("online",()=>{epoch++;liveData=null;networkOffline=false;failures=0;problem="";render();refreshLive(true);getCloudProfile();refreshCalendar(true);reloadPending=true;reloadAttempt=0;scheduleReload(4000)});
}
function initWallMode(){
 let gestureArmed=false,wakeLock=null;
 const inFullscreen=()=>!!(document.fullscreenElement||document.webkitFullscreenElement)||standalone();
 const keepAwake=async()=>{if(document.visibilityState!=="visible"||!navigator.wakeLock||wakeLock)return;try{wakeLock=await navigator.wakeLock.request("screen");wakeLock.addEventListener("release",()=>{wakeLock=null})}catch{}};
 async function requestFull(){
  if(inFullscreen())return true;
  const el=document.documentElement,fn=el.requestFullscreen||el.webkitRequestFullscreen||el.webkitRequestFullScreen;if(!fn)return false;
  try{await fn.call(el);return true}catch{return false}
 }
 /* Safari verlangt für Vollbild und Wachbleiben eine Berührung: dann beim nächsten Antippen. */
 document.addEventListener("click",()=>{keepAwake();if(gestureArmed&&!modal.open){gestureArmed=false;requestFull()}},{capture:true,passive:true});
 setTimeout(async()=>{keepAwake();if(!await requestFull())gestureArmed=true},8000);
 for(const type of ["fullscreenchange","webkitfullscreenchange"])document.addEventListener(type,()=>{if(!inFullscreen())gestureArmed=true});
 function resumeRoom(){
  if(document.hidden)return;
  keepAwake();
  if(!configured())return;
  PgbNotices.cancel();epoch++;liveData=null;render();refreshLive(true);
 }
 document.addEventListener("visibilitychange",resumeRoom);
 window.addEventListener("pageshow",event=>{if(event.persisted)resumeRoom()});
 setInterval(keepAwake,30000);
}
document.fonts?.load('400 24px "Material Symbols Outlined"',"light_mode").then(f=>{if(f.length)document.documentElement.classList.add("material-ready")}).catch(()=>{});
if(servedByServer&&"serviceWorker" in navigator)navigator.serviceWorker.register("/licht-sw.js",{scope:"/licht"}).catch(()=>{});
initWallMode();initPresence();initReload();render();refreshLive();getCloudProfile();refreshCalendar();
setInterval(()=>{tickClock();applyTheme();if(liveData&&Date.now()-lastAnswer>FRESH)render()},1000);
setInterval(()=>refreshLive(),POLL);
setInterval(()=>getCloudProfile(),PROFILE_POLL);setInterval(()=>refreshCalendar(),CALENDAR_POLL);setInterval(()=>updateSchedule(),1000);
{const u=new URL(location.href);if(u.searchParams.get("setup")==="1"){u.searchParams.delete("setup");history.replaceState(null,"",u.href);openSetup()}}
