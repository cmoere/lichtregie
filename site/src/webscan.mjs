import {openLocal,sendLocal} from "./local-transport.mjs";
import {measure,findMarker} from "../../public/webscan.mjs";
const en=new URLSearchParams(location.search).get("lang")==="en",t=(de,english)=>en?english:de;
document.documentElement.lang=en?"en":"de";
const $=s=>document.querySelector(s),text=(s,value)=>$(s).textContent=value;
const dimensions=["width","depth","height"],labels=en?["Width","Depth","Height"]:["Breite","Länge","Höhe"];
const canvas=$("canvas"),ctx=canvas.getContext("2d"),original=document.createElement("canvas");
const values=["","",""],parts=[[],[],[]];
let index=0,points=[],generation=0,busy=false;
function control(parent,label,action){
  const button=document.createElement("button");
  button.textContent=label;button.onclick=action;$(parent).append(button);return button;
}
const tabs=labels.map((label,i)=>control("nav",label,()=>{if(!busy&&save())step(i);}));
text("#photo",t("Foto aufnehmen","Take photo"));
text("#video",t("Video aufnehmen","Record video"));
text("#parts summary",t("Lange Strecke in Abschnitten messen","Measure in sections"));
text("#method",t("Markieren Sie kurze Teilstrecken auf einer geraden Linie ohne Lücken oder Überschneidungen. Erfassen Sie jede einzeln und fügen Sie den Wert hinzu. Weiter übernimmt die angezeigte Summe.","Mark short sections along one straight line with no gaps or overlap. Measure and add each section. Next uses the displayed sum."));
text("#add",t("Teilstrecke hinzufügen","Add section"));
text("#clear",t("Summe löschen","Clear sum"));
text("#gallery",t("Bild oder Video","Image or video"));
text("#size",t("Gemessene Außenkante des Markers (mm)","Measured outer edge of marker (mm)"));
$("#size").htmlFor="side";$("#entry").htmlFor="meters";
text("#undo",t("Punkt zurück","Undo point"));text("#reset",t("Neu markieren","Reset points"));
text("#next",t("Weiter","Next"));text("#review h1",t("Bitte prüfen Sie die Maße","Check dimensions"));
text("#send",t("An PGB Light senden","Send to PGB Light"));
text("footer",t("Nur die drei Maße werden im WLAN gesendet. Fotos und Videos bleiben auf diesem Gerät. Schätzwerte bitte nachmessen.","Only three dimensions are sent over Wi-Fi. Photos and videos stay on this device. Verify estimates on site."));
function showParts(){
  const p=parts[index],sum=Math.round(p.reduce((a,b)=>a+b,0)*100)/100;
  text("#sum",p.length?p.join(" + ")+" = "+sum+" m":"");
  $("#clear").disabled=!p.length;
  $("#next").textContent=p.length?t("Summe übernehmen","Use total"):t("Weiter","Next");
  $("#meters").min=p.length ? 0.01 : 2;
  $("#parts").open=!!p.length;
  return sum;
}
$("#parts").ontoggle=()=>{if(parts[index].length) $("#parts").open=true; $("#meters").min=$("#parts").open ? 0.01 : 2;};
$("#add").onclick=()=>{
  const number=$("#meters").valueAsNumber;
  if(busy||!Number.isFinite(number)||number<=0||!$("#meters").validity.valid)return $("#meters").reportValidity();
  parts[index].push(number);
  $("#meters").value="";$("#edit").hidden=true;points=[];showParts();
  text("#status",t("Abschnitt gespeichert. Nehmen Sie den nächsten auf oder tippen Sie auf Weiter.","Section saved. Capture another or tap Next."));
};
$("#clear").onclick=()=>{parts[index]=[];showParts();text("#status","");};
function step(i){
  generation++;index=i;points=[];$("#edit").hidden=true;
  $("#scan").hidden=false;$("#review").hidden=true;
  tabs.forEach((b,j)=>b.setAttribute("aria-current",String(j===i)));
  text("#status","");text("#scan h1",(i+1)+" / 3 · "+labels[i]);
  text("#guide",(i===2?t("Befestigen Sie den Marker flach an der Wand. Erfassen Sie Boden und Decke an dieser Wand.","Place the marker flat against the wall. Include the floor and ceiling on that wall."):
    t("Legen Sie den Marker flach auf den Boden. Erfassen Sie beide Enden der Strecke am Boden.","Place the marker flat on the floor. Include both ends of the line on the floor."))+
    t(" Halten Sie das Gerät ruhig. Der schwarze Rahmen muss vollständig sichtbar sein. Alternativ geben Sie das Maß direkt ein."," Hold steady. Include the entire black frame. You can also enter a measurement directly."));
  text("#entry",labels[i]+t(" in Metern · korrigierbar"," in metres · editable"));
  $("#meters").value=parts[i].length?"":values[i];showParts();$("#meters").max=i===2?60:200;
  window.scrollTo(0,0);
}
function save(){
  const field=$("#meters");
  if(parts[index].length && field.value){
    text("#status",t("Fügen Sie den Abschnitt zuerst hinzu oder leeren Sie das Eingabefeld.","Add the section first or clear the measurement."));
    return false;
  }
  const total=parts[index].length?showParts():field.valueAsNumber;
  values[index]=total>=2 && total<=Number(field.max)?String(Math.round(total*100)/100):"";
  return true;
}
function review(){
  if(values.includes(""))return step(values.indexOf(""));
  $("#scan").hidden=true;$("#review").hidden=false;$("#values").replaceChildren();
  values.forEach((v,i)=>control("#values",labels[i]+" · "+v+" m ✎",()=>{if(!busy)step(i);}));
  text("#status","");window.scrollTo(0,0);
}
$("#next").onclick=()=>{if(!busy&&save()){if(!values[index])return text("#status",t("Bitte prüfen Sie das Maß und den zulässigen Bereich.","Check the measurement and allowed range.")+" 2–"+$("#meters").max+" m");review();}};
$("#send").onclick=async()=>{
  if(busy)return;
  busy=true;$("#send").disabled=true;
  try{
    await sendLocal(JSON.stringify(Object.fromEntries(dimensions.map((k,i)=>[k,Number(values[i])]))));
    $("#review").hidden=true;text("#status",t("Übertragen. Bitte prüfen Sie den Entwurf am Computer.","Sent. Review the draft on your computer."));
  }catch(e){text("#status",e.message);$("#send").disabled=false;}
  finally{busy=false;}
};
function draw(){
  ctx.drawImage(original,0,0);
  const r=Math.max(5,canvas.width/65);
  ctx.strokeStyle="#00ffcb";ctx.lineWidth=r/4;
  points.forEach(({x,y},i)=>{
    ctx.beginPath();
    if(i===0||i===4)ctx.moveTo(x,y);else ctx.moveTo(points[i-1].x,points[i-1].y);
    ctx.lineTo(x,y);if(i===3)ctx.lineTo(points[0].x,points[0].y);ctx.stroke();
    ctx.fillStyle=i<4?"#09ffd0":"#ffcb51";ctx.beginPath();ctx.arc(x,y,r*.54,0,Math.PI*2);ctx.fill();
    ctx.font="bold "+Math.round(r*1.6)+"px system-ui";ctx.strokeStyle="black";ctx.strokeText(String(i+1),x+r,y);ctx.fillText(String(i+1),x+r,y);ctx.strokeStyle="#00ffcb";
  });
  const result=$("#side").validity.valid?measure(points,$("#side").valueAsNumber/1000):null;
  $("#meters").value=result?.meters??"";
  text("#tip",points.length<4?t("Tippen Sie die vier schwarzen Außenecken im Uhrzeigersinn an. Ecke ","Tap the four outer black corners clockwise. Corner ")+(points.length+1):
    points.length<6?t("Prüfen Sie den Rahmen. Tippen Sie auf ","Check the frame. Tap ")+(points.length===4?t("den Anfang der Strecke.","the start of the line."):t("das Ende der Strecke.","the end of the line.")):
    !result?t("Keine gültige Messung. Prüfen Sie die Punkte.","Invalid measurement. Check the points."):
    result.meters+" m · "+(result.caution?t("Hohe Unsicherheit. Bitte messen Sie nach.","High uncertainty. Measure again manually."):t("Schätzung prüfen","Check estimate")));
}
$("#side").oninput=draw;$("#undo").onclick=()=>{points.pop();draw();};$("#reset").onclick=()=>{points=[];draw();};
let drag=-1;
function position(e){
  const rect=canvas.getBoundingClientRect();
  return {x:Math.min(canvas.width,Math.max(0,(e.clientX-rect.left)*canvas.width/rect.width)),y:Math.min(canvas.height,Math.max(0,(e.clientY-rect.top)*canvas.height/rect.height))};
}
canvas.onpointerdown=e=>{
  if(!e.isPrimary||busy)return;
  const p=position(e);
  let nearest=Math.min(14*canvas.width/canvas.clientWidth,canvas.width*.025);
  drag=-1;
  points.forEach((a,i)=>{const d=Math.hypot(p.x-a.x,p.y-a.y);if(d<nearest){nearest=d;drag=i;}});
  if(drag<0 && points.length<6){drag=points.length;points.push(p);}
  canvas.setPointerCapture(e.pointerId);draw();
};
canvas.onpointermove=e=>{if(e.isPrimary&&drag>=0){points[drag]=position(e);draw();}};
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=()=>{drag=-1;};

function frame(source,w,h){
  const scale=Math.min(1,1440/Math.max(w,h)),out=document.createElement("canvas");
  out.width=Math.round(w*scale);out.height=Math.round(h*scale);
  const c=out.getContext("2d");c.drawImage(source,0,0,out.width,out.height);
  const corners=findMarker(c.getImageData(0,0,out.width,out.height));
  return {out,corners,score:corners?Math.hypot(corners[0].x-corners[2].x,corners[0].y-corners[2].y):0};
}
async function extract(file){
  if(!file.type.startsWith("video/")){
    const image=await createImageBitmap(file);
    try{return frame(image,image.width,image.height);}finally{image.close();}
  }
  const v=document.createElement("video"),url=URL.createObjectURL(file);
  v.muted=true;v.playsInline=true;v.preload="auto";
  const wait=event=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error("Video")),8000);
    v["on"+event]=()=>{clearTimeout(timer);resolve();};v.onerror=()=>{clearTimeout(timer);reject(Error("Video"));};
  });
  try{
    const ready=wait("loadedmetadata");v.src=url;await ready;
    let best;
    for(let i=0;i<6;i++){
      const seek=wait("seeked");v.currentTime=v.duration*(i+.5)/6;await seek;
      const shot=frame(v,v.videoWidth,v.videoHeight);
      if(!best||shot.score>best.score)best=shot;
    }
    return best;
  }finally{v.removeAttribute("src");v.load();URL.revokeObjectURL(url);}
}
for(const [trigger,input] of [["#photo","#camera"],["#video","#record"],["#gallery","#files"]]){
  $(trigger).onclick=()=>{if(!busy)$(input).click();};
  $(input).onchange=async()=>{
    const file=$(input).files[0];$(input).value="";
    if(!file||busy)return;
    const run=generation;busy=true;text("#status",t("Suche Messmarker …","Looking for marker …"));
    try{
      const {out,corners}=await extract(file);
      if(run!==generation)return;
      original.width=canvas.width=out.width;original.height=canvas.height=out.height;
      original.getContext("2d").drawImage(out,0,0);
      points=corners??[];$("#edit").hidden=false;draw();
      text("#status",corners?t("Rahmen erkannt. Verschieben Sie die Punkte bei Bedarf.","Frame detected. Drag to correct."):t("Markieren Sie den Rahmen von Hand.","Mark the frame manually."));
      $("#edit").scrollIntoView();
    }catch{text("#status",t("Datei nicht lesbar. Bitte versuchen Sie ein Foto.","Unable to read file. Try a photo."));}
    finally{busy=false;}
  };
}
openLocal().then(data=>{if(data.kind==="webscan")step(0);else text("#status",t("Falscher Link.","Wrong link."));},e=>text("#status",e.message));
