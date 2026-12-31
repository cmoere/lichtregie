import {uiLanguage} from "./i18n.mjs";
import {ask} from "./ask-dialog.mjs";
import {records,clean,chatTitle,transcript,projectNotes,memories,sources,staleNote,exportNotes,importNotes,insertNotes,matchingPages,solvedFaults} from "./lumi-store.mjs";
import {matchProfiles} from "./photo-match.mjs";
import {manualHits} from "./ai-say.mjs";

const t=(de,en)=>uiLanguage==="en"?en:de;
const el=(tag,text="",props={})=>{
  const node=Object.assign(document.createElement(tag),{textContent:text,...props});
  node.dataset.localized="";
  return node;
};
const btn=(title,onclick)=>el("button",title,{type:"button",onclick});
const uid=()=>crypto.randomUUID();
const groups=uiLanguage==="en"?["Venue","Fixtures","Power","Scenes","Events","Solutions","Local notes"]:["Raum","Geräte","Strom","Szenen","Veranstaltungen","Lösungen","Besonderheiten"];
const noteLabel=t("Gedächtnis","Memory"),knowledge=t("Wissen","Knowledge"),chats=t("Chats","Chats");
export function mountLumiSpace({panel,root,head,title,host,restore,attach,detach,reply,chips,readChat,busy}){
  let id=uid(),scope="",generation=0,modelVersion=0,chatName="";
  const current=()=>host.memoryScope?.()||host.projectId();
  const bar=el("div","",{className:"lumi-toolbar"});
  const badge=el("button","LUMI",{type:"button",onclick:()=>host.openSettings()});
  badge.className="lumi-model";
  const alert=el("small");alert.setAttribute("role","status");
  const modal=el("dialog","",{className:"lp-local-dialog lumi-space"});
  root.append(modal);
  const close=()=>{generation++;modal.close();modal.replaceChildren();};
  modal.addEventListener("cancel",e=>{e.preventDefault();close();});
  modal.onkeydown=e=>e.stopPropagation();
  function fail(){alert.textContent=t("Lokaler Speicher nicht verfügbar","Local storage unavailable");}
  async function save(item){
    if(scope!==current())return false;
    const owner=scope;
    try{await records(owner,"put",item);alert.textContent="";return owner===current()&&owner===scope;}
    catch{fail();return false;}
  }
  function persist(){
    const messages=readChat();
    if(!messages.length)return;
    void save({kind:"chat",id,title:chatName||chatTitle(messages),custom:chatName,messages});
  }
  function reset(){
    close();scope=current();id=uid();chatName="";alert.textContent="";
  }
  async function model(){
    const version=++modelVersion;
    badge.textContent=t("Lokale Hilfe","Local help");
    try{
      const data=await host.model?.();
      if(version===modelVersion&&data?.installed){
        badge.textContent=[data.tier,data.model?.name].filter(Boolean).join(" · ");
        badge.title=data.loaded?t("Modell geladen","Model loaded"):t("Ausgewählt, lädt bei Bedarf","Selected, loads on demand");
      }
    }catch{}
  }
  function exportChat(item){
    const url=URL.createObjectURL(new Blob([transcript(item.messages)],{type:"text/markdown;charset=utf-8"}));
    el("a","",{href:url,download:"LUMI-"+item.title.replace(/[^\p{L}\p{N} -]/gu,"_").slice(0,55)+".md"}).click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  function edit(item={},after){
    const form=el("form"),name=el("input","",{value:item.title||"",maxLength:100,placeholder:t("Titel","Title")});
    const area=el("textarea","",{rows:8,maxLength:12000,required:true,value:item.text||"",placeholder:t("Was soll LUMI sich merken?","What should LUMI remember?")});
    const select=el("select");groups.forEach((g,i)=>select.add(new Option(g,String(i))));
    select.value=String(item.group??6);
    const note=!item.kind||item.kind==="note";
    const action=el("button",t("Speichern","Save"),{type:"submit"});
    const error=el("p");
    form.append(el("h3",note?noteLabel:t("Umbenennen","Rename")),name,...(note?[select,area]:[]),error,action,btn(t("Abbrechen","Cancel"),close));
    modal.replaceChildren(form);
    if(!modal.open)modal.showModal();
    name.focus();
    form.onsubmit=async e=>{
      e.preventDefault();
      const label=name.value.trim()||area.value.trim().slice(0,64);
      if(!label||note&&!area.value.trim())return;
      action.disabled=true;
      const next=note?{id:item.id||uid(),kind:"note",...(item.snapshot && area.value.trim()===item.text.trim() ? {snapshot:item.snapshot}:{}),group:Number(select.value),title:label,text:area.value.trim()}:{...item,title:label,...(item.kind==="chat"?{custom:label}:{})};
      if(await save(next)){
        if(next.id===id)chatName=label;
        close();after?.();
      }else{error.textContent=alert.textContent;action.disabled=false;}
    };
  }
  async function open(kind,initial=""){
    if(busy())return;
    if(scope!==current())return;
    const round=++generation;
    const header=el("div","",{className:"lumi-actions"}),search=el("input","",{type:"search",value:initial,placeholder:t("Titel und Inhalte durchsuchen","Search titles and content")});
    const body=el("section"),notice=el("small",t("Lokal in diesem Projekt. Chats enthalten Text, keine Originaldateien.","Local to this project. Chats store text, not original files."));
    header.append(el("h3",kind==="chat"?chats:kind==="doc"?knowledge:noteLabel),btn(t("Schließen","Close"),close));
    modal.replaceChildren(header,notice,search,body);
    if(!modal.open)modal.showModal();
    search.focus();
    const refresh=()=>open(kind,search.value);
    const add=(...nodes)=>body.append(...nodes);
    if(kind==="note")header.insertBefore(btn("+ "+t("Notiz","Note"),()=>edit({},refresh)),header.lastChild);
    if(kind==="chat")header.insertBefore(btn("+ "+t("Neuer Chat","New chat"),()=>{close();restore([]);}),header.lastChild);
    if(kind==="doc")header.insertBefore(btn("+ "+t("Dokument","Document"),()=>{close();attach();}),header.lastChild);
    let list;
    try{list=await records(scope,"list",kind);}
    catch{fail();body.textContent=alert.textContent;return;}
    if(round!==generation)return;
    const manual=kind==="doc"?await host.manual():null;
    if(kind==="note"){
      const file=el("input","",{type:"file",accept:".json",hidden:true});
      const download=btn(t("Exportieren","Export"),()=>{
        const url=URL.createObjectURL(new Blob([exportNotes(list)],{type:"application/json"}));
        el("a","",{href:url,download:"LUMI-notes.json"}).click();
        setTimeout(()=>URL.revokeObjectURL(url),5000);
      });
      const upload=btn(t("Importieren","Import"),()=>file.click());
      header.insertBefore(download,header.lastChild);
      header.insertBefore(upload,header.lastChild);
      header.append(file);
      file.onchange=async()=>{
        const source=file.files[0],owner=scope;
        file.value="";
        if(!source || round!==generation)return;
        try{
          if(source.size>16000000)throw Error();
          const additions=importNotes(await source.text(),list);
          if(round!==generation || owner!==current())return;
          if(!additions.length){notice.textContent=t("Keine neuen Notizen.","No new notes.");return;}
          if(!await ask(t("Neue Notizen in diesem Projekt ergänzen?","Add new notes to this project?")+" ("+additions.length+") "+
            additions.slice(0,4).map(n=>n.title).join(" · "),t("Hinzufügen","Add")))return;
          if(round!==generation || owner!==current())return;
          await insertNotes(owner,additions);
          if(round===generation)refresh();
        }catch{notice.textContent=t("Import fehlgeschlagen. Prüfe die LUMI-Datei, maximal 16 MB und 2.000 Notizen.","Import failed. Check the LUMI file, up to 16 MB and 2,000 notes.");}
      };
    }
    function draw(){
      if(round!==generation)return;
      body.replaceChildren();
      const term=clean(search.value.trim());
      const currentFacts=kind==="note"?projectNotes(host.facts()):[];
      if(kind==="note"){
        const info=el("details");
        info.append(el("summary",t("Aktueller Projektstand","Current project data")));
        for(const [key,text] of currentFacts){
          const group=["Raum","Geräte","Strom","Szenen"].indexOf(key);
          info.append(el("h4",groups[group]),el("pre",text),btn(t("Als Notiz vormerken","Draft a note"),()=>edit({group,snapshot:key,title:groups[group],text:text.slice(0,12000)},refresh)));
        }
        add(info);
      }
      if(kind==="doc"){
        add(el("p",t("Hänge PDF oder Text an und wähle „In Wissen speichern“. Ab drei Zeichen werden auch Handbuch und Profile durchsucht.","Attach a PDF or text file and choose Save to knowledge. Enter three characters to include the handbook and profiles.")));
        if(term.length>=3){
          for(const h of manualHits(term,manual))add(btn("PGB Light · "+h.title,()=>{close();host.openHelp(h.chapter);}));
          for(const p of (host.searchProfiles?.(term)??host.profiles().filter(p=>clean(p.manufacturer+" "+p.model).includes(term))).slice(0,8))
            add(btn([p.manufacturer,p.model].filter(Boolean).join(" "),()=>{close();host.openLibrary(p.model);}));
        }
      }
      const matches=list.filter(i=>clean([i.title,i.text,i.pages?.join(" "),i.messages&&transcript(i.messages)].join(" ")).includes(term));
      if(!matches.length)add(el("p",t("Keine passenden Einträge.","No matching entries.")));
      for(const item of matches){
        const card=el("article"),actions=el("div","",{className:"lumi-actions"});
        card.append(el("h4",item.title),el("small",[(kind==="note"?groups[item.group]:kind==="doc"?item.pages.length+t(" Seiten"," pages"):null),new Date(item.updated).toLocaleString()].filter(Boolean).join(" · ")));
        if(kind==="note"){
          if(staleNote(item,currentFacts)){
            card.append(el("strong",t("Projekt geändert · Diese Notiz wird für Antworten ausgelassen.","Project changed · This note is excluded from answers.")));
            const fresh=currentFacts.find(([key])=>key===item.snapshot)?.[1];
            if(fresh) actions.append(btn(t("Aktuellen Stand prüfen","Review latest data"),()=>edit({...item,text:fresh.slice(0,12000)},refresh)));
          }
          card.append(el("pre",item.text));
          actions.append(btn(t("Szenenentwurf","Scene draft"),()=>{close();host.openScene(item.text);}));
        }
        if(kind==="chat"){
          const details=el("details");details.append(el("summary",t("Verlauf","History")),el("pre",transcript(item.messages)));
          card.append(details);
          actions.append(btn(t("Öffnen","Open"),()=>{close();restore(item.messages);id=item.id;chatName=item.custom||"";}),btn("Export",()=>exportChat(item)));
        }
        if(kind==="doc"){
          const pages=term?matchingPages(item.pages,term):[{page:1,text:item.pages[0]?.slice(0,320)}];
          const renderPage=hit=>el("pre",(/\.docx$/i.test(item.title)?t("Haupttext","Document body"):t("Seite ","Page ")+hit.page)+" · "+hit.text);
          if(pages.length)card.append(renderPage(pages[0]));
          if(pages.length>1){
            const more=el("details");
            more.append(el("summary",t("Weitere Fundstellen","More matches")+" · "+(pages.length-1)));
            more.ontoggle=()=>{if(more.open && more.childElementCount===1)more.append(...pages.slice(1).map(renderPage));};
            card.append(more);
          }
          actions.append(btn(t("Im Chat verwenden","Use in chat"),()=>{close();attach({name:item.title,pages:item.pages,cut:item.cut,storedId:item.id});}));
        }
        actions.append(btn(kind==="note"?t("Bearbeiten","Edit"):t("Umbenennen","Rename"),()=>edit(item,refresh)),btn(t("Löschen","Delete"),async()=>{
          if(!await ask(t("Diesen lokalen Eintrag löschen?","Delete this local entry?"),t("Löschen","Delete"))||round!==generation)return;
          try{await records(scope,"remove",item);}catch{fail();return;}
          if(round!==generation)return;
          if(kind==="doc")detach(item.id);
          if(item.id===id){close();restore([]);}else refresh();
        }));
        card.append(actions);add(card);
      }
    }
    let timer;search.oninput=()=>{clearTimeout(timer);timer=setTimeout(draw,180);};draw();
  }
  async function respond(text,signal){
    const owner=scope,round=generation,venue=host.venueScope?.();
    const command=/^(?:merke (?:dir|dazu)|merk dir|remember)\s*[:,]?\s+(.+)/is.exec(text);
    if(command){
      reply(t("Prüfe die Notiz vor dem Speichern.","Review before saving."),chips([[noteLabel,()=>edit({text:command[1]})]]));return true;
    }
    if(/^(?:gedächtnis|memory|wissen|knowledge|chats)\??$/i.test(text)){
      const kind=/chat/i.test(text)?"chat":/wissen|knowledge/i.test(text)?"doc":"note";
      reply(t("Hier kannst du deine Einträge verwalten.","Manage your entries here."),chips([[text,()=>open(kind)]]));return true;
    }
    if(/(stromkreis|steckdose|power circuit|socket)/i.test(text)&&/^(welche|wo |wie viele|zeig|list|which|where)/i.test(text)){
      const row=projectNotes(host.facts()).find(([key])=>key==="Strom");
      const box=reply(row?t("Stromanschlüsse im Raumplan · Position in Metern","Power connections in plan · position in metres"):t("Im Raumplan sind keine Stromanschlüsse erfasst.","No power connections in the plan."));
      if(row)box.append(el("pre",row[1]));
      box.append(chips([[t("Raumplan","Room plan"),()=>host.open({kind:"view",id:"stage"})]]));
      return true;
    }
    if(/gelöst|repariert|frühere störungen|alte fehler|damals|solved|repaired|past incidents/i.test(text)){
      const hits=solvedFaults(text,host.facts().project.eventLog);
      if(hits.length){
        const box=reply(t("Als erledigt dokumentierte Störungen","Incidents marked as resolved"));
        for(const hit of hits){
          box.append(el("h3",hit.title),el("pre",hit.text),chips([
            [t("Als Lösung merken","Save solution"),()=>edit({group:5,title:hit.title,text:hit.text})],
            [t("Störungen","Incidents"),()=>host.open({kind:"view",id:"fault"})]
          ]));
        }
        return true;
      }
    }
    const technical=/wissen|handbuch|anleitung|manual|knowledge|dokument|kanal|channel|gerätetyp|datenblatt/i.test(text);
    const question=text.endsWith("?")||technical;
    let items;
    try{
      const data=await Promise.all([records(scope,"list","note"),...(question&&!host.live()?[records(scope,"list","doc")]:[]),
        ...(venue?[records(venue,"list","note").then(notes=>notes.map(note=>({...note,venue:true})))]:[])]);
      items=data.flat();
    }catch{fail();return false;}
    if(signal.aborted||owner!==current()||round!==generation||venue!==host.venueScope?.())return true;
    const notes=memories(text,items,items.some(n=>n.snapshot)?projectNotes(host.facts()):null),hits=question?sources(text,items):[];
    if(notes.length){
      const box=reply(t("Aus deinem Projektgedächtnis","From project memory"));
      for(const n of notes){
        const location=n.venue?t("Quelle · Veranstaltungsort, lokal","Source · venue, local"):t("Quelle · persönliches Projektgedächtnis","Source · personal project memory");
        box.append(el("h3",n.title),el("small",location),el("pre",n.text),chips([[t("Darauf aufbauen","Use for scene"),()=>host.openScene(n.text)],
          ...(n.venue ? [] : [[noteLabel,()=>open("note",n.title)]]) ]));
      }
    }
    if(hits.length){
      const box=reply(t("Fundstellen in deinem Wissen","From your knowledge base"));
      for(const h of hits.slice(0,3))box.append(el("h3",h.name+" · "+(/\.docx$/i.test(h.name)?t("Haupttext","Document body"):t("Seite ","Page ")+h.page)),el("pre",h.text));
      box.append(chips([[knowledge,()=>open("doc")]]));
    }
    if(technical && !host.live() && /[a-z][a-z-]*[ -]?\d/i.test(text)){
      const matches=matchProfiles(text,host.allProfiles?.()??host.profiles(),2);
      for(const {profile} of matches){
        const box=reply(t("Gerätebibliothek","Fixture library"));
        box.append(el("h3",[profile.manufacturer,profile.model].filter(Boolean).join(" ")),el("p",profile.modes.map(m=>m.name+" · "+m.footprint+" CH").join(" / ")));
        for(const ref of (profile.sources??[]).slice(0,3))box.append(el("p",ref.title+(ref.page?t(" · Seite "," · Page ")+ref.page:"")));
        box.append(chips([[t("Profil öffnen","Open profile"),()=>host.openLibrary(profile.model)]]));
      }
      if(matches.length&&question)return true;
    }
    if(notes.length||hits.length)return /^(bereite|plane|erstelle|prepare|plan|wie war|was war|was habe|erinner|laut |in meinem|nachschlagen|suche im wissen)/i.test(text)||text.endsWith("?");
    return false;
  }
  bar.append(btn(chats,()=>open("chat")),btn(noteLabel,()=>open("note")),btn(knowledge,()=>open("doc")),badge,alert);
  head.after(bar);
  const dock=btn("↗",()=>{
    if(panel.classList.toggle("lumi-floating"))position(50,90);
    else panel.style.removeProperty("left"),panel.style.removeProperty("top");
    dock.textContent=panel.classList.contains("lumi-floating")?"↙":"↗";
    dock.title=panel.classList.contains("lumi-floating")?t("Andocken","Dock"):t("Frei verschieben","Float panel");
    window.dispatchEvent(new Event("resize"));
  });
  dock.title=t("Frei verschieben","Float panel");title.after(dock);
  function position(x,y){
    panel.style.left=Math.max(0,Math.min(innerWidth-panel.offsetWidth,x))+"px";
    panel.style.top=Math.max(0,Math.min(innerHeight-panel.offsetHeight,y))+"px";
  }
  let drag;
  title.onpointerdown=e=>{
    if(!panel.classList.contains("lumi-floating"))return;
    title.setPointerCapture(e.pointerId);drag=[e.clientX-panel.offsetLeft,e.clientY-panel.offsetTop];
  };
  title.onpointermove=e=>{if(drag)position(e.clientX-drag[0],e.clientY-drag[1]);};
  title.onlostpointercapture=title.onpointercancel=title.onpointerup=()=>{drag=null;};
  window.addEventListener("resize",()=>{if(!panel.hidden&&panel.classList.contains("lumi-floating"))position(panel.offsetLeft,panel.offsetTop);});
  return {persist,reset,respond,model,close,dialogOpen:()=>modal.open,
    visionName(name){modelVersion++;badge.textContent=name||t("Bild-KI","Vision model");},
    changed:()=>scope!==current(),edit,
    async pin(doc){
      const kept=await save({kind:"doc",id:uid(),title:doc.name,pages:doc.pages,cut:doc.cut});
      return kept?t("Gespeichert","Saved"):t("Speichern fehlgeschlagen","Save failed");
    }};
}
