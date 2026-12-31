import {uiLanguage} from "./i18n.mjs";
import {frameColors} from "./ambient-colors.mjs";
import {pictureOf,jpegData,readPhotoText} from "./ai-tools.mjs";
import {matchProfiles,readDisplay} from "./photo-match.mjs";

const t=(de,en)=>uiLanguage==="en"?en:de;
const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const label=profile=>[profile.manufacturer,profile.model].filter(Boolean).join(" ");
export function inspectViews(views,profiles){
  const read=views.map(v=>[v.text,v.device?.manufacturer,v.device?.model].filter(Boolean).join(" "));
  const matches=matchProfiles(read.join(" "),profiles,4);
  const individual=read.map(text=>matchProfiles(text,profiles,1)[0]?.profile);
  const addresses=new Set(),modes=new Set(),ratings=new Set();
  const evidence={addresses:[],modes:[]};
  for(const [index,view] of views.entries()){
    const record=(key,value)=>{
      const rows=evidence[key], image=view.name || "#"+(index+1);
      const row=rows.find(item=>item.value===value);
      if(!row)rows.push({value,images:[image]});
      else if(!row.images.includes(image))row.images.push(image);
      (key==="addresses"?addresses:modes).add(value);
    };
    // Do not mistake product numbers (MPX-405) or mains ratings for a DMX address.
    for(const line of view.text.split(/\r?\n/)){
      const {address,channels}=readDisplay(line);
      const marked=line.matchAll(/\b(?:adresse|address|addr|adr|start|dmx|a|d)\s*[.:=-]?\s*\d{1,3}\b(?!\s*(?:ch|v|w|hz)\b)/gi);
      for(const match of marked){
        const explicit=readDisplay(match[0]).address;
        if(explicit)record("addresses",explicit);
      }
      if(address && /^\s*\d{3}\s*$/.test(line))record("addresses",address);
      if(channels)record("modes",channels);
      for(const match of line.matchAll(/\b\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+)?\s*(?:V(?:AC|DC)?|W|Hz|mA|A|kW)\b/gi))ratings.add(match[0]);
    }
  }
  const different=new Set(individual.filter(Boolean).map(label)).size>1||addresses.size>1||modes.size>1;
  return {matches,evidence,ratings:[...ratings],addresses:[...addresses],modes:[...modes],different};
}
const questions={
  ports:()=>t("Welche Steckverbinder und Kabelenden sind sichtbar? Beschreibe Bauform, Anzahl der Kontakte, Stecker/Buchse und lesbare Beschriftungen einzeln. Trenne Beobachtung und Vermutung. Leite weder Pinbelegung noch elektrische Kompatibilität ab.","Identify visible connectors and cable ends. Describe shape, pin count, plug/socket and markings. Separate observations from guesses. Do not infer pinout or electrical compatibility."),
  inventory:()=>t("Erfasse jedes sichtbare Gerät einzeln. Je Zeile Position, Gerätetyp, lesbarer Hersteller und Modell, erkennbare Anzahl und Unsicherheit. Keine erfundenen Daten.","List each visible device. One row per position, type, readable brand and model, count and uncertainty. Do not invent details."),
  room:()=>t("Liste erkennbare Raumelemente, Möbel, Beleuchtung und Technik mit ungefähren Positionen auf. Markiere Unsicherheit. Keine Maße schätzen.","List visible architectural features, furniture, lights and equipment with relative locations. Mark uncertainty. Do not estimate dimensions.")
};
export function photoActions({images,host,bubble,chips,reply,guard,thinking,during,paint,keepDocument,message,visionName}){
  const multi=images.length>1;
  const action=(title,run)=>[title,guard(async()=>during(async()=>{
    host.assertIdle();
    await run();
  }))];
  const analyse=kind=>async()=>{
    const available=await thinking(()=>host.vision().catch(()=>null),t("Prüfe Bild-KI …","Checking vision model …"));
    if(kind!=="device"&&!available?.installed){
      reply(t("Für diese Auswertung benötigst du die lokale Bild-KI.","Install the local vision model for this analysis."),chips([[t("KI-Einstellungen","AI settings"),()=>host.openSettings()]]));return;
    }
    if(available?.installed)visionName(available.model?.name);
    const views=[];
    for(const file of images){
      host.assertIdle();
      const view={name:file.name,text:"",issues:[]};
      const canvas=await thinking(()=>pictureOf(file,1920),file.name);
      if(kind==="device"){
        try{
          const answer=await thinking(options=>readPhotoText(canvas,async part=>host.request("ocr",{data:await jpegData(part),words:false},options),host.assertIdle),t("Lese Aufdruck und Display …","Reading labels and display …"));
          view.text=answer.text?.trim()||"";
        }catch(e){if(e.gone)throw e;view.issues.push(e.message);}
      }
      if(available?.installed){
        host.assertIdle();
        try{
          const answer=await thinking(async options=>host.request("look",{data:await jpegData(await pictureOf(file,1280)),kind:kind==="device"?"device":"question",...(kind==="device"?{}:{question:questions[kind]()})},options),t("Vergleiche Bilddetails …","Checking visual details …"));
          if(kind==="device")view.device=answer;
          else view.text=answer.text;
        }catch(e){if(e.gone)throw e;view.issues.push(e.message);}
      }
      views.push(view);
    }
    message(images.map(file=>file.name).join(" · "));
    const box=bubble("is-card");
    box.append(node("h3",t("Vorschläge · bitte am Gerät prüfen","Suggestions · verify on the device")));
    const rows=node("table","");
    for(const v of views){
      const tr=node("tr","");
      const details=[v.device&&label(v.device),v.device?.description,v.text,...v.issues].filter(Boolean);
      tr.append(node("th",v.name),node("td",details.join("\n")||t("Nicht lesbar","Unreadable")));rows.append(tr);
    }
    box.append(rows);
    if(kind==="device"){
      const {matches,ratings,addresses,modes,different,evidence}=inspectViews(views,host.allProfiles?.()??host.profiles());
      if(different)box.append(node("p",t("Widersprüchliche Hinweise. Prüfe, ob die Aufnahmen dasselbe Gerät zeigen.","Conflicting evidence. Check that the photos show the same device.")));
      for(const [key,unit] of [["addresses","DMX"],["modes","CH"]]) for(const entry of evidence[key]){
        box.append(node("p",unit+" "+entry.value+" · "+entry.images.join(", ")));
      }
      if(!available?.installed)box.append(node("p",t("Nur Texterkennung aktiv.","Text recognition only.")));
      if(ratings.length)box.append(node("p",t("Gelesene Nennwerte","Detected ratings")+" · "+ratings.join(" · ")));
      if(addresses.length||modes.length)box.append(node("p",t("Mögliche Anzeige","Possible display")+" · DMX "+(addresses.join(" / ")||"?")+" · "+(modes.join(" / ")||"?")+" CH"));
      if(matches.length){
        box.append(node("p",t("Ähnliche Profile in der Bibliothek","Similar library profiles")),chips(matches.map(({profile})=>[label(profile),()=>host.openLibrary(profile.model),true])));
      }
      const text=views.map(v=>v.text).filter(Boolean).join("\n");
      if(text)box.append(chips([[t("Profilentwurf aus Aufdruck","Draft profile from label"),()=>host.openProfile({text})]]));
    }else{
      const pages=views.map(v=>v.text||"");
      if(pages.some(Boolean))box.append(chips([[t("Als Arbeitsnotiz öffnen","Open as working note"),()=>keepDocument({name:t("Bildanalyse · ","Image analysis · ")+images[0].name,pages,cut:false})]]));
    }
  };
  const palette=async()=>{
    const colors=new Set();
    for(const file of images){
      const canvas=await thinking(()=>pictureOf(file,300),file.name);
      const data=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
      for(const color of frameColors(data,canvas.width))colors.add(color);
    }
    if(!colors.size)return reply(t("Keine deutlichen Buntfarben erkannt.","No distinct chromatic colours found."));
    message(images.map(file=>file.name).join(" · "));
    const box=reply(t("Wähle eine Farbe für die Vorschau. Die Helligkeit startet bei 50 %.","Choose a colour for the preview. Brightness starts at 50%."));
    box.append(node("p",[...colors].join(" · ")));
    const palette=chips([...colors].map(hex=>[hex,()=>paint({change:{color:{hex,name:hex},level:{set:.5}},fixtures:host.facts().fixtures,text:t("Fotolicht ","Photo scene ")+hex}),true]));
    [...palette.children].forEach((b,i)=>{const swatch=node("span","");swatch.className="lumi-swatch";swatch.style.backgroundColor=[...colors][i];b.prepend(swatch);});
    box.append(palette);
  };
  const menu=bubble("is-card");
  menu.append(node("h3",multi?t("Bilder gemeinsam auswerten","Analyse images together"):images[0].name),
    chips([action(multi?t("Dasselbe Gerät","Same device"):t("Typenschild & Display","Label & display"),analyse("device")),
      action(t("Anschlüsse & Kabel","Ports & cables"),analyse("ports")),action(t("Inventarliste","Inventory list"),analyse("inventory")),
      action(t("Raum","Room"),analyse("room")),action(t("Lichtfarben","Lighting colours"),palette)]));
}
