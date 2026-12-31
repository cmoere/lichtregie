import {uiLanguage} from "./i18n.mjs";
import {takeWebScan} from "./phone-photo.mjs";
import {markerPDF,scanDimensions,compareScans} from "./webscan.mjs";

export function openWebScan({apply,hasWalls}){
  const t=(de,en)=>uiLanguage==="en"?en:de;
  const node=(tag,label="",props={})=>Object.assign(document.createElement(tag),{textContent:label},props);
  const button=(label,onclick)=>node("button",label,{type:"button",onclick});
  const dialog=node("dialog","",{className:"lp-local-dialog ws-dialog"});
  dialog.setAttribute("aria-label","LUMI WebScan");
  const form=node("form"),preview=node("section"),options=node("div","",{className:"ws-fields"}),message=node("p");
  message.setAttribute("role","status");
  const file=node("input","",{type:"file",accept:".json,.ply,.obj",hidden:true});
  const label=(title,field)=>{const l=node("label",title);l.append(field);return l;};
  const select=choices=>{
    const f=node("select");
    for(const [text,value] of choices) f.add(new Option(text,value));
    return f;
  };
  const up=select([["Y ↑","y"],["Z ↑","z"]]),unit=select([["m","1"],["cm",".01"],["mm",".001"]]);
  const angle=node("input","",{type:"number",min:-180,max:180,value:0,step:"any"});
  options.append(label(t("Hochachse","Up axis"),up),label(t("Einheit","Unit"),unit),label(t("Drehung (°)","Rotation (°)"),angle));
  options.hidden=true;
  const keys=["width","depth","height"];
  const fields=keys.map((k,i)=>node("input","",{type:"number",min:2,max:i===2?60:200,step:.01,required:true}));
  const sizes=node("div","",{className:"ws-fields"});
  fields.forEach((f,i)=>sizes.append(label(t(["Breite (m)","Länge (m)","Höhe (m)"][i],["Width (m)","Depth (m)","Height (m)"][i]),f)));
  const plan=node("canvas","",{width:840,height:320});
  plan.setAttribute("aria-label",t("Grundriss in der Vorschau","Floor plan preview"));
  const geometry=node("input","",{type:"checkbox"}),add=label("",geometry),what=node("span");
  add.className="ws-choice";add.append(what);
  const trace=node("input","",{type:"checkbox"});
  const traceLabel=label("",trace);
  traceLabel.className="ws-choice";
  traceLabel.append(node("span",t("Punkte als Grundriss speichern (ersetzt vorhandenes Bild)","Save points as floor plan (replaces existing image)")));
  function pointImage(size){
    const image=node("canvas"),scale=1500/Math.max(size.width,size.depth);
    image.width=Math.round(size.width*scale);image.height=Math.round(size.depth*scale);
    const context=image.getContext("2d");
    context.fillStyle="white";context.fillRect(0,0,image.width,image.height);
    context.fillStyle="#193c57";
    for(const [x,y] of draft.points)context.fillRect(x*(image.width-2),y*(image.height-2),2,2);
    return image.toDataURL("image/png");
  }
  const submit=node("button",t("Entwurf übernehmen","Apply draft"),{type:"submit"});
  let reference=null;
  const comparison=node("p"), info=node("p");
  const measured=()=>scanDimensions(Object.fromEntries(keys.map((k,i)=>[k,fields[i].valueAsNumber])));
  const pin=button(t("Als Vergleich merken","Use as reference"),()=>{
    try{reference=measured();draw();}catch{form.reportValidity();}
  });
  const clear=button(t("Vergleich entfernen","Clear reference"),()=>{reference=null;draw();});
  const compareTools=node("div","",{className:"pgb-venue-actions"});
  compareTools.append(pin,clear);
  function compare(){
    clear.hidden=!reference;
    comparison.textContent="";
    if(!reference)return;
    try{
      const {delta,issues,swapped}=compareScans(reference,measured());
      const axis=t(["Breite","Länge","Höhe"],["Width","Depth","Height"]);
      const differences=keys.map((key,i)=>axis[i]+" "+(delta[key]>0?"+":"")+delta[key]+" cm");
      const summary=swapped?t("Breite und Länge möglicherweise vertauscht.","Width and depth may be reversed."):
        issues.length?t("Abweichung über 2 % und 5 cm. Bitte nachmessen.","Difference exceeds both 2% and 5 cm. Please remeasure."):
        t("Maße ähnlich. Die Genauigkeit bleibt unbekannt.","Similar measurements. Accuracy is unknown.");
      comparison.textContent=summary+" "+differences.join(" · ");
    }catch{comparison.textContent=t("Prüfe die Maße.","Check dimensions.");}
  }
  preview.append(info,plan,sizes,compareTools,comparison,add,traceLabel,node("small",t("Bitte vor Ort nachmessen. Vorhandene Objekte bleiben erhalten. Außerhalb liegende Geräte werden an den Rand verschoben.","Verify on site. Existing objects are kept. Fixtures outside the new room move to the edge.")));
  let draft,worker,timer;
  function stop(){clearTimeout(timer);worker?.terminate();worker=null;}
  function reset(){
    stop();draft=null;preview.hidden=submit.hidden=true;message.textContent="";
    fields.forEach(f=>f.disabled=true);
  }
  reset();
  function draw(){
    compare();
    const [w,d]=fields.map(f=>f.valueAsNumber),c=plan.getContext("2d");
    c.fillStyle="#101d2a";c.fillRect(0,0,840,320);
    if(!draft||!(w>=2&&w<=200&&d>=2&&d<=200))return;
    const k=Math.min(776/w,274/d);
    c.save();c.translate((840-w*k)/2,(320-d*k)/2);
    c.strokeStyle="#768da0";c.lineWidth=2;c.strokeRect(0,0,w*k,d*k);
    c.fillStyle="#73b3df";
    for(const [x,y] of draft.points??[])c.fillRect(x*w*k,y*d*k,2,2);
    if(geometry.checked){
      c.strokeStyle="#51e2c0";c.lineWidth=4;
      if(!draft.objects)c.strokeRect(0,0,w*k,d*k);
      for(const o of draft.objects??[]){
        c.save();c.translate(o.cx*k,o.cy*k);c.rotate(o.rotation*Math.PI/180);
        c.fillStyle=o.kind==="wall"?"#51e2c0":o.kind==="door"?"#ffc669":"#7fafff";
        c.fillRect(-o.w*k/2,-o.d*k/2,Math.max(o.w*k,4),Math.max(o.d*k,4));c.restore();
      }
    }
    c.restore();
  }
  function show(result,source){
    draft=result;
    preview.hidden=submit.hidden=false;
    fields.forEach((f,i)=>{f.disabled=false;f.value=draft.room[keys[i]];});
    geometry.checked=!hasWalls;trace.checked=false;traceLabel.hidden=!result.points;
    what.textContent=draft.objects?t("Bauteile ergänzen","Add structural elements"):t("Rechteckige Außenwände ergänzen","Add rectangular walls");
    info.textContent=source+" · "+(draft.objects?draft.objects.length+t(" Bauteile mit Originalmaßen"," elements at original scale"):
      draft.points?t("Begrenzung der Punktwolke. Ausreißer können Maße verfälschen. Kein Import des 3D-Netzes.","Point bounds. Outliers affect dimensions. The mesh itself is not imported."):
      t("Schätzung aus drei Messstrecken","Estimate from three distances"));
    message.textContent="";draw();
  }
  fields.forEach(f=>f.oninput=draw);geometry.onchange=draw;
  function read(){
    reset();
    const f=file.files[0];if(!f)return;
    options.hidden=/\.json$/i.test(f.name);
    const error=()=>{stop();message.textContent=t("Import fehlgeschlagen. Prüfe Format, Einheit und Achse. Raumgrenzen 2–200 m, Höhe 2–60 m.","Import failed. Check format, units and axis. Room bounds 2–200 m, height 2–60 m.");};
    if(f.size>64000000||!angle.validity.valid)return error();
    message.textContent=t("Scan wird lokal berechnet …","Processing scan locally …");
    try{
      worker=new Worker(new URL("./webscan-import.mjs",import.meta.url),{type:"module"});
      worker.onerror=error;
      worker.onmessage=({data})=>{stop();if(data.error)error();else show(data,f.name);};
      timer=setTimeout(error,30000);
      worker.postMessage({file:f,options:{up:up.value,scale:Number(unit.value),angle:angle.valueAsNumber||0}});
    }catch{error();}
  }
  file.onchange=read;up.onchange=unit.onchange=angle.onchange=read;
  const scan=button(t("QR-Code für Handy oder Tablet","Phone or tablet QR code"),async()=>{
    const result=await takeWebScan();
    if(!dialog.open||!result)return;
    reset();options.hidden=true;file.value="";
    show({room:scanDimensions(result)},"WebScan");
  });
  const pdf=button(t("A4-Messmarker (PDF)","A4 marker (PDF)"),()=>{
    const url=URL.createObjectURL(new Blob([markerPDF()],{type:"application/pdf"}));
    node("a","",{href:url,download:"LUMI-WebScan-A4.pdf"}).click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  });
  const actions=node("div","",{className:"lp-dialog-actions"});
  actions.append(button(t("Schließen","Close"),()=>dialog.close()),submit);
  const tools=node("div","",{className:"pgb-venue-actions"});
  tools.append(pdf,scan,button(t("LiDAR-Datei öffnen","Open LiDAR file"),()=>file.click()));
  form.append(node("h2","✦ LUMI WebScan"),node("p",t("Drucke den Marker bei 100 % auf A4. Prüfe die 100-mm-Linie und die Außenkante (180 mm). Öffne den QR-Code im selben WLAN und folge den drei Schritten.","Print at 100% on A4. Check the 100 mm line and 180 mm outer edge. Open the QR code on the same Wi-Fi and follow the three steps.")),
    tools,file,node("small",t("LiDAR-Import bis 64 MB · RoomPlan-JSON mit Wänden (bis 8 MB), OBJ oder PLY für Raummaße.","LiDAR import up to 64 MB · RoomPlan JSON with walls (up to 8 MB), OBJ or PLY for room dimensions.")),
    options,message,preview,actions);
  form.onsubmit=e=>{
    e.preventDefault();if(!draft)return;
    try{
      const size=measured();
      const objects=geometry.checked?[...(draft.objects??[])]:[];
      if(objects.length&&keys.some(k=>size[k]<draft.room[k]))throw Error(t("Für kleinere Maße deaktiviere die Bauteile oder korrigiere den Scan.","To reduce dimensions, deselect elements or correct the scan."));
      apply({size,objects,background:trace.checked&&draft.points?pointImage(size):undefined,outerWalls:geometry.checked&&!draft.objects});
      dialog.close();
    }catch(error){message.textContent=error.message;}
  };
  dialog.append(form);document.querySelector("#lps").append(dialog);
  dialog.onclose=()=>{stop();dialog.remove();};
  dialog.showModal();
}
