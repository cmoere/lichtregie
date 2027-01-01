import {createLightkeyEngine} from "./lightkey-engine.mjs";
import {findNamed} from "./ai-words.mjs";
import {darkMoveView} from "./dark-move-view.mjs";
import {chooseFixtures} from "./ai-project.mjs";
import {attachIcon} from "./icons.mjs";

export const isDiagnosis=text=>/^(?:lichtdiagnose|gerätediagnose|lichtcheck|light check|fixture diagnosis)\b|^(?:warum|wieso|weshalb)\b.*(?:leuchtet|leuchten|dunkel|kein licht|hell|bleibt .* an)|^why\b.*(?:lit|dark|light|bright|glow)/i.test(text.trim());

export function inspectLight(facts,fixture,outputs) {
  const {program,runtime,universes,cues}=facts;
  const ids=Object.entries(program?.fixtures ?? {}).filter(([,info])=>info.fixture===fixture.id).map(([uuid])=>uuid);
  const stored=ids.length>0 && ids.every(id=>program.storage?.includes(id));
  const route=universes.find(item=>item.id===fixture.universe);
  const patched=fixture.start!=null && !!route;
  const sending=patched && route.kind!=="virtual" && runtime.output && (runtime.universeIds?.has(route.id) ?? true);
  const output=outputs?.get(fixture.id);
  const level=Number.isFinite(output?.level) ? Math.round(output.level*100) : null;
  const channels=sending ? output?.channels?.map(([number,value])=>number+"="+value) ?? [] : [];
  const active=cues.filter(cue=>cue.active && cue.fixtures.includes(fixture.id));
  const manual=runtime.design?.manual?.find(item=>item.id===fixture.id)?.words ?? [];
  const presets=Object.entries(program?.presets ?? {}).filter(([id,preset])=>runtime.presetIds?.has(id) && ids.some(uuid=>preset.fixtures?.[uuid] || preset.effects?.some(fx=>fx.fixtures?.includes(uuid)))).map(([,preset])=>preset.name);
  const dimmers=(runtime.design?.levels ?? []).filter(source=>active.some(cue=>cue.id===source.cue));
  const reasons=[];
  if (stored) reasons.push("storage");
  if (!patched) reasons.push("patch");
  else if (route.kind==="virtual") reasons.push("virtual");
  else if (!sending) reasons.push("offline");
  if (runtime.blackout) reasons.push("blackout");
  if (runtime.master===0) reasons.push("master");
  if (runtime.design?.blind) reasons.push("blind");
  if (runtime.design?.frozen) reasons.push("freeze");
  if (level===0) reasons.push("zero");
  return {id:fixture.id,name:fixture.name,channel:patched ? "U"+route.id+" · "+fixture.start+"–"+fixture.end : "—",
    route:route?.kind,dimmers,level,channels,sending,active,manual,presets,reasons,master:runtime.master};
}

export function lightChanges(previous,current) {
  const changes=[];
  for (const key of ["level","master","channel","route","reasons","manual","presets","active","channels"]) {
    const read=data=>key==="active" ? data.active.map(c=>c.name) : data[key];
    const before=read(previous),after=read(current);
    if (JSON.stringify(before)!==JSON.stringify(after)) changes.push({key,before,after});
  }
  return changes;
}

export function lightDiagnostic({host,text,chips,raw,select,reply,fault,language}) {
  const t=(de,en)=>language==="en" ? en : de;
  const facts=host.facts(),chosen=chooseFixtures(text,facts).list;
  const options=chosen.length ? chosen : facts.fixtures.filter(item=>item.lamp);
  if (!options.length) return reply(t("Es sind keine Leuchten im Projekt.","There are no lights in this project."));
  const scope=host.projectId();
  const box=reply(t("Ich prüfe Pult und Patch. Strom, Kabel und die tatsächliche Helligkeit vor Ort kann ich nicht messen.","I can check the desk and patch. I cannot measure power, cables or the physical light."));
  const content=raw("div","");
  const labels={channels:t("Letzter DMX-Frame","Last DMX frame"),level:t("Pegel","Level"),channel:"DMX",route:t("Ausgang","Output"),master:"Master",manual:t("Manuell","Manual"),presets:"Presets",active:"Cues",reasons:t("Hinweise","Notes")};
  const notes={
    storage:t("Im Lager. Prüfe vor dem Zurückholen die laufenden Cues.","In storage. Check active cues before restoring."),
    patch:t("Adresse oder Universum fehlt.","Missing address or universe."),virtual:t("Virtuelles Universum ohne DMX-Ausgang.","Virtual universe without DMX output."),
    offline:t("Für dieses Universum läuft keine Ausgabe.","Output is off for this universe."),blackout:t("Blackout ist aktiv.","Blackout is active."),
    master:t("Master steht auf null.","Master is at zero."),blind:t("Blind ist aktiv. Änderungen können von der Ausgabe abweichen.","Blind mode is active. Edits may differ from output."),
    freeze:t("Das Pult ist eingefroren.","The desk is frozen."),zero:t("Der berechnete Pegel beträgt 0 %. Prüfe Dimmer und Shutter.","Calculated level is 0%. Check dimmer and shutter.")
  };
  let before;
  function show(id) {
    if (host.projectId()!==scope) return content.replaceChildren(raw("p",t("Projekt gewechselt. Starte die Diagnose neu.","Project changed. Restart the diagnosis.")));
    const live=host.facts(),fixture=live.fixtures.find(item=>item.id===id);
    if (!fixture) return content.replaceChildren(raw("p",t("Gerät nicht mehr vorhanden.","Fixture no longer available.")));
    const data=inspectLight(live,fixture,host.fixtureOutputs());
    const fmt=(key,value)=>value==null ? "—" : Array.isArray(value) ? value.map(v=>key==="reasons" ? notes[v] : v).join(", ") || "—" : String(value)+(["master","level"].includes(key) ? " %" : "");
    const row=(key,value)=>raw("p",labels[key]+" · "+fmt(key,value));
    content.replaceChildren(raw("h3",fixture.name+" · "+data.channel),
      raw("p",[data.route?.toUpperCase(),data.sending ? t("DMX aktiv","DMX active") : t("Vorschau","Preview"),fmt("level",data.level),"Master "+data.master+" %"].filter(Boolean).join(" · ")));
    const kinds={cuelist:t("Szenenliste","Cue list"),frame:t("Rahmen","Frame"),button:t("Taste","Button"),fader:"Fader",cue:"Cue"};
    for (const source of data.dimmers) {
      const cue=data.active.find(item=>item.id===source.cue);
      content.append(raw("p",`${cue.name} → ${kinds[source.kind] ?? "Dimmer"} „${source.name}“ · ${source.percent} %`));
    }
    for (const key of data.reasons) content.append(raw("p","• "+notes[key]));
    content.append(row("active",data.active.map(c=>c.name+(c.effects ? " · FX" : ""))),row("presets",data.presets),row("manual",data.manual));
    if (data.channels.length) {
      const details=raw("details","");
      details.append(raw("summary",labels.channels+" · "+data.channels.length),raw("p",data.channels.join("  ")));
      content.append(details);
    }
    if (before?.id===id) {
      const diff=lightChanges(before,data);
      content.append(raw("h4",diff.length ? t("Seit der letzten Prüfung","Since the last check") : t("Keine Änderung erkannt","No changes detected")));
      for (const {key,before,after} of diff) {
        if (key==="channels") {
          const old=new Map(before.map(pair=>pair.split("=")));
          const different=after.map(pair=>pair.split("=")).filter(([n,v])=>old.get(n)!==v);
          content.append(raw("p",labels.channels+" · "+(different.slice(0,12).map(([n,v])=>n+" = "+(old.get(n)??"–")+" → "+v).join(", ") || "—")+(different.length>12 ? " …" : "")));
        } else content.append(raw("p",labels[key]+" · "+fmt(key,before)+" → "+fmt(key,after)));
      }
    }
    before=data;
    const run=fn=>()=>host.projectId()===scope ? fn() : show(id);
    const buttons=[[t("Erneut vergleichen","Compare again"),()=>show(id)],["Patch",run(()=>host.open({kind:"fixture",id}))],
      [t("DMX-Ausgabe","DMX output"),run(()=>host.open({kind:"view",id:"outputs"}))],
      [t("Manuelle Werte","Manual values"),run(()=>host.open({kind:"design",id}))]];
    if (data.reasons.includes("storage")) buttons.push([t("Lager öffnen","Open storage"),run(()=>host.openStorage())]);
    for (const cue of data.active.slice(0,3)) buttons.push([cue.name,run(()=>host.open({kind:"cue",id:cue.id})),true]);
    buttons.push([t("Fehlersuche","Troubleshoot"),run(()=>fault({fixtures:[fixture],by:"one"}))]);
    content.append(chips(buttons));
  }
  const initial=chosen.length===1 ? chosen[0].id : "";
  box.append(select([["",t("Gerät wählen …","Select fixture …"),true],...options.map(f=>[f.id,f.name+" · U"+(f.universe??"–")+" / "+(f.start??"–"),true])],initial,"Gerät",id=>id ? show(id) : content.replaceChildren()),content);
  if (initial) show(initial);
}

function cueMentions(text, facts) {
  const hits=findNamed(text,facts.cues).filter(hit=>hit.score>=100).sort((a,b)=>a.at-b.at || b.length-a.length);
  const names=[];
  let end=-1;
  for (const hit of hits) {
    if (hit.at<end) continue;
    if (hits.filter(other=>other.at===hit.at && other.length===hit.length).length===1) names.push(hit.entry.id);
    end=hit.at+hit.length;
  }
  return names.slice(0, 2);
}

export function transitionQuery(text, facts) {
  if (!/(?:dunkelfahrt|move[ -]in[ -]black|übergang|uebergang|transition|wechsel|→|->)/i.test(text)) return null;
  const names = cueMentions(text, facts);
  return names.length === 2 || /dunkelfahrt|move[ -]in[ -]black|übergang|uebergang|transition/i.test(text) ? names : null;
}

export function comparisonQuery(text, facts) {
  if (!/^(?:vergleiche?\b|szenenvergleich|cue-vergleich|compare\b|scene comparison)/i.test(text.trim())) return null;
  const names = cueMentions(text, facts);
  return names.length >= 2 || /szene|cue|scene/i.test(text) ? names : null;
}

export function inspectTransition({host, ids, reply, chips, language}) {
  const t = (de, en) => language === "en" ? en : de;
  const scope = host.projectId();
  if (host.facts().cues.length < 2) return reply(t("Für die Übergangsprüfung brauchst du zwei Cues.", "You need two cues to check a transition."));
  const valid = () => scope === host.projectId();
  const box = reply();
  const heading = Object.assign(document.createElement("h3"), {textContent:t("Dunkelfahrt und Szenenwechsel prüfen", "Check move in black and scene transition")});
  box.append(attachIcon(heading, "moving"));
  box.append(darkMoveView({getProgram: () => host.facts().program, from: ids[0], to: ids[1], valid,
    buttons: (first, next) => chips([first, next].map(id => {
      const name = host.facts().cues.find(cue => cue.id === id)?.name ?? "";
      return [t("Öffnen · ", "Open · ") + name, () => { if (valid()) host.open({kind: "cue", id}); }, true, "arrowOut"];
    }))}));
}

// Each cue gets an isolated playback clock. No live engine state, MIDI or DMX.
export function compareLooks(facts,left,right,at=0) {
  const {program,fixtures}=facts;
  const frame=id=>{
    const preview=createLightkeyEngine(program,{now:()=>0});
    if (!preview.setCue(id,true,{fade:0})) return {};
    return preview.preview(at).values;
  };
  const a=frame(left),b=frame(right);
  const stored=new Set(program.storage ?? []);
  const byId=new Map(fixtures.map(item=>[item.id,item]));
  const rows=[];
  for (const [uuid,entry] of Object.entries(program.fixtures ?? {})) {
    const device=byId.get(entry.fixture);
    if (!device || stored.has(uuid)) continue;
    const before=a[uuid] ?? {},after=b[uuid] ?? {};
    const keys=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k]));
    if (keys.length) rows.push({device,before,after,keys});
  }
  return rows;
}

export function compareScenes({host,ids,chips,raw,select,reply,language}) {
  const t=(de,en)=>language==="en" ? en : de;
  const facts=host.facts(),scope=host.projectId();
  if (facts.cues.length<2) return reply(t("Für einen Vergleich brauchst du zwei Cues.","You need two cues for comparison."));
  const box=reply(t("Ich berechne beide Cues einzeln, ohne Einblendzeit, Live-Regler oder Ausgabe. Geräte im Lager sind ausgeblendet.","I calculate both cues separately without fade-in, live controls or output. Stored fixtures are excluded."));
  const options=facts.cues.map(c=>[c.id,[c.page?.name,c.name].filter(Boolean).join(" · "),true]);
  const left=select(options,ids[0]??options[0][0],"Cue A",show);
  const right=select(options,ids[1]??options.find(([id])=>id!==left.value)[0],"Cue B",show);
  const time=select([0,1,2,5,10,30,60].map(sec=>[String(sec),sec+" s",true]),"0","Zeit",show);
  const result=raw("div","");
  box.append(left,right,time,result);
  const labels={intensity:t("Dimmer","Dimmer"),color:t("Farbe","Color"),white:t("Weiß","White"),pan:"Pan",tilt:"Tilt",zoom:"Zoom",cells:"Pixel",custom:"DMX"};
  function describe(values,keys) {
    return keys.map(k=>{
      const v=values[k];
      const word=v==null ? "—" : k==="color" && Array.isArray(v) ? "#"+v.map(c=>Math.round(Math.max(0,Math.min(1,c))*255).toString(16).padStart(2,"0")).join("") :
        typeof v!=="number" ? JSON.stringify(v).slice(0,80) : ["pan","tilt"].includes(k) ? Math.round(v*180/Math.PI)+"°" :
        ["intensity","white","zoom"].includes(k) ? Math.round(v*100)+" %" : String(v);
      return (labels[k]??k)+" "+word;
    }).join(" · ");
  }
  function show() {
    result.replaceChildren();
    if (host.projectId()!==scope) return result.append(raw("p",t("Projekt gewechselt. Starte den Vergleich neu.","Project changed. Restart the comparison.")));
    if (left.value===right.value) return result.append(raw("p",t("Wähle zwei verschiedene Cues.","Choose two different cues.")));
    const live=host.facts(),pair=[left,right].map(input=>live.cues.find(c=>c.id===input.value));
    if (pair.some(c=>!c)) return result.append(raw("p",t("Cue entfernt. Starte den Vergleich neu.","Cue removed. Restart the comparison.")));
    const rows=compareLooks(live,left.value,right.value,Number(time.value));
    const table=raw("table","");
    function line(tag,items) {
      const row=raw("tr","");
      row.append(...items.map(value=>raw(tag,value)));
      table.append(row);
    }
    line("th",[t("Gerät","Fixture"),...pair.map(c=>c.name)]);
    line("td",["Fade ↑ / ↓",...pair.map(c=>c.fadeIn+" / "+c.fadeOut+" s")]);
    for (const row of rows.slice(0,40)) line("td",[row.device.name,describe(row.before,row.keys),describe(row.after,row.keys)]);
    result.append(raw("p",t("Geräte mit Unterschieden","Fixtures with differences")+" · "+rows.length+(rows.length>40 ? t(" (erste 40)"," (first 40)") : "")),table,
      chips(pair.map(c=>[t("Öffnen · ","Open · ")+c.name,()=>{if(host.projectId()===scope) host.open({kind:"cue",id:c.id});},true])));
  }
  show();
}
