import {ask} from "./ask-dialog.mjs";
import {importMusicAnalysis,normalizeMusic, selectedMusicProfile, eventNames, musicModes, musicTransports, musicSections, generators, palettes, musicPalette,
  movementPatterns,pixelPatterns,markersByKind,limit} from "./music-model.mjs";
import {createMusicEngine,prepareMusicRig} from "./music-engine.mjs";
import {musicAudio,createMidiClock,createMidiTimecode} from "./music-audio.mjs";
import {formatTimecode,parseTimecode,timecodeRates} from "./timecode.mjs";
import {localize} from "./i18n.mjs";
import {attachIcon,attachFixtureIcon} from "./icons.mjs";
import {profileMode} from "./patch-model.mjs";

const el=(tag,text="")=>Object.assign(document.createElement(tag),{textContent:text});
const setText=(node,text)=>{const label=localize(text);if (node.textContent!==label) node.textContent=label;};
const stash=(key,fallback)=>{try {return JSON.parse(localStorage.getItem(key)) || fallback;} catch {return fallback;}};
const preferencesKey="pgb-music-preferences-v1";
const midiKey="pgb-music-midi-v1";
const inputKinds=[["file","Lokale Musikdatei"],["input","Mikrofon, Line-in oder Loopback-Gerät"]];
const audioModes=new Set(["auto","assisted","sound","beat"]);

export function mountMusicWorkspace(host,{getState,save,canLive,beforeLive,approved,platform,systemAudioCapture,dialog,calcPreview,request,visible,
  hasOutput,canBlackout,blackout,emergency}) {
  host.classList.add("music-desk");
  const controls={};
  const clock=createMidiClock();
  const mtc=createMidiTimecode();
  const liveEngine=createMusicEngine(),previewEngine=createMusicEngine();
  let music=normalizeMusic();
  let rig=null;
  let live=false,preview=false,paused=false,frozen=false,movePaused=false;
  let inputs=[],midi=null,sourceKind="file",mediaUrl=null,loadedFile=null,peaks=null,audioListening=false;
  let audioRequest=0,audioConnecting=false,systemAudio=null;
  let signal={level:0,energy:0,confidence:0,audible:false};
  let midiMaps=stash(midiKey,{});
  let midiLearn=null;
  let tempoTaps=[];
  let midiStopped=false;
  let osc={port:null,bpm:null,position:null};
  let oscRead=false,oscAt=0;
  let output=null;
  let proposal;
  const settings=el("section");
  settings.className="music-settings";
  const consoleBar=el("div");
  consoleBar.className="music-transport";
  const meters=el("div");
  meters.className="music-meters";
  const status=el("p");status.setAttribute("role","status");
  const problem=el("p");problem.setAttribute("role","alert");
  const destinations=el("p");
  const stage=el("div");
  stage.className="music-stage";
  stage.setAttribute("aria-label","Berechnete Lichtvorschau");
  const map=new Map();
  const meter=el("meter");Object.assign(meter,{max:1,min:0,value:0});meter.setAttribute("aria-label","Audiopegel");
  const bpm=el("strong","– BPM");
  const beat=el("strong","Beat –");
  const section=el("span","Kein Audiosignal");
  meters.append(bpm,beat,meter,section);
  const audio=el("audio");
  audio.controls=true;
  audio.preload="metadata";
  audio.hidden=true;
  const audioInput=musicAudio(audio,{onEnded:()=>{
    audioRequest++;
    audioListening=audioConnecting=false;
    renderSource();
    setText(audioStatus,"Die Audiofreigabe wurde beendet.");
  }});
  const file=el("input");
  Object.assign(file,{type:"file",accept:"audio/*,.wav,.mp3,.flac,.aiff,.m4a,.ogg"});
  file.setAttribute("aria-label","Lokale Audiodatei wählen");
  let runtimeProfile=selectedMusicProfile(music);
  function config(){return runtimeProfile;}
  function tell(error) {setText(problem,error?.message || String(error));}
  function button(label,run,icon) {
    const node=el("button",label);
    node.type="button";
    node.addEventListener("click",event=>{
      try {Promise.resolve(run(event)).catch(tell);}
      catch(error) {tell(error);}
    });
    if (icon) attachIcon(node,icon);
    return node;
  }
  function field(label,control) {
    const item=el("label",label);
    item.append(control);
    return item;
  }
  function choices(entries) {
    const select=el("select");
    select.replaceChildren(...entries.map(([key,text])=>new Option(text,key)));
    return select;
  }
  function number(min,max,step=1,type="number") {
    return Object.assign(el("input"),{type,min,max,step});
  }
  function options(select,entries,value) {
    select.replaceChildren(...entries.map(([key,text])=>new Option(text,key)));
    if (entries.some(([key])=>key===value)) select.value=value;
  }
  function setProfile(patch,{redraw=false}={}) {
    const updated={...config(),...patch};
    music=normalizeMusic({...music,profiles:{...music.profiles,[music.active]:updated}});
    runtimeProfile=selectedMusicProfile(music);
    save(music);
    if (redraw) renderSettings();
  }
  function setMusic(value) {
    music=normalizeMusic(value);
    runtimeProfile=selectedMusicProfile(music);
    save(music);
    renderSettings();
  }
  function population() {
    const state=getState();
    const groups=[...new Set(state.fixtures.flatMap(fixture=>fixture.groups || []))].sort((a,b)=>a.localeCompare(b,"de"));
    return [["@all","Alle geeigneten Geräte"],...groups.map(name=>["g:"+name,"Gruppe · "+name]),
      ...state.fixtures.map(fixture=>["f:"+fixture.id,fixture.name])];
  }
  const pa=()=>[...Object.entries(palettes).map(([key,[name]])=>[key,name]),...Object.entries(music.palettes).map(([key,p])=>[key,p.name])]
    .map(([key,name])=>[key,music.favorites.includes(key)?"★ "+name:name]);
  const names=()=>Object.entries({...eventNames,...Object.fromEntries(Object.entries(music.profiles).map(([key,item])=>[key,item.name]))});
  const profileSelect=choices([]);
  profileSelect.addEventListener("change",()=>{stop();setMusic({...music,active:profileSelect.value});setText(status,"Veranstaltungsprofil gewählt.");});
  const mode=choices(Object.entries(musicModes));
  mode.addEventListener("change",()=>{stop();setProfile({mode:mode.value});renderSettings();});
  const palette=choices([]);
  palette.addEventListener("change",()=>setProfile({palette:palette.value}));
  const targets=choices([]);
  targets.multiple=true;targets.size=4;
  targets.addEventListener("change",()=>{
    if (live) stop();
    setProfile({targets:Array.from(targets.selectedOptions,option=>option.value)});
    if (preview) {rig=prepareMusicRig(getState(),config(),{virtual:true});previewEngine.reset();}
    updateStatus();
  });
  const hot=[["energy","Energie",0,100,1],["brightness","Helligkeitsgrenze",0,100,1],["speed","Effektgeschwindigkeit",.25,2,.05]];
  const hotControls=el("div");hotControls.className="music-control-grid";
  for (const [key,label,min,max,step] of hot) {
    const slider=number(min,max,step,"range");
    const display=el("output");
    const wrapper=field(label,slider);wrapper.append(display);hotControls.append(wrapper);
    slider.addEventListener("input",()=>{
      setProfile({[key]:slider.valueAsNumber});
      display.value=key==="speed"?slider.valueAsNumber.toFixed(2)+"×":slider.value+" %";
    });
    controls[key]={slider,display};
  }
  const advanced=el("details");
  advanced.append(el("summary","Tempo, Übergänge und Bewegung"));
  const detailed=el("div");detailed.className="music-control-grid";advanced.append(detailed);
  const detailSpecs=[["bpm","Festes BPM",30,240,.1],["beats","Beats pro Effekt",1,128,1],["bars","Takte pro Effekt · 0 = Beats",0,32,1],
    ["meter","Beats pro Takt",2,12,1],["minimum","Mindestdauer · s",1,120,.5],["maximum","Höchstdauer · s",1,240,.5],
    ["fade","Überblendzeit · s",.5,20,.25],["chance","Wechselwahrscheinlichkeit · %",0,100,1],["repeat","Wiederholungssperre",0,7,1],
    ["fallback","Grundlicht bei Ausfall · %",0,100,1],["movement","Bewegungsintensität · %",0,100,1],
    ["paletteSpeed","Farbwechselgeschwindigkeit",.25,2,.05]];
  for (const [key,caption,min,max,step] of detailSpecs) {
    const input=number(min,max,step);detailed.append(field(caption,input));
    input.addEventListener("change",()=>{setProfile({[key]:input.valueAsNumber});renderSettings();});
    controls[key]=input;
  }
  for (const [key,caption,entries] of [
    ["movementPattern","Bewegungsmuster",movementPatterns],["pixelPattern","Pixelmuster",pixelPatterns]
  ]) {
    const input=choices(Object.entries(entries));detailed.append(field(caption,input));controls[key]=input;
    input.addEventListener("change",()=>setProfile({[key]:input.value}));
  }
  const weights=el("div");
  weights.className="music-control-grid";
  ["Ruhig","Farbwelle","Gruppenlauf","Kreuzbewegung","Akzentfolge"].forEach((caption,index)=>{
    const input=number(0,10);controls["weight"+index]=input;
    input.addEventListener("change",()=>{
      const values=[...config().weights];values[index]=input.valueAsNumber;
      setProfile({weights:values});input.value=config().weights[index];
    });
    weights.append(field(caption,input));
  });
  advanced.append(el("h3","Effektgewichtung"),weights);
  const layers=el("div");
  layers.className="music-layers";
  const layerSettings=el("details");
  layerSettings.append(el("summary","Effektgeneratoren"),layers,button("Generator ergänzen",()=>{
    if (live) throw Error("Stoppe die laufende AutoShow vor der Änderung der Generatorzuordnung.");
    if (config().layers.length>=24) throw Error("Dieses Profil enthält bereits 24 Generatoren.");
    dialog("Effektgenerator hinzufügen",[["kind","Generator","color",Object.entries(generators)]],values=>{
      setProfile({layers:[...config().layers,{id:crypto.randomUUID(),kind:values.kind,enabled:true,priority:50,amount:45,division:8,targets:[]}]},{redraw:true});
    });
  },"plus"));
  const top=el("div");top.className="music-control-grid";
  const favorite=button("Palette als Favorit",()=>{
    const favorites=new Set(music.favorites);
    if (favorites.has(config().palette)) favorites.delete(config().palette);
    else favorites.add(config().palette);
    setMusic({...music,favorites:[...favorites]});
  });
  const editPalette=button("Palette bearbeiten oder kopieren",()=>{
    const key=config().palette;
    const editing=Object.hasOwn(music.palettes,key);
    const original=musicPalette(music,key);
    dialog(editing?"Eigene Palette bearbeiten":"Eigene Palette erstellen",[
      ["name","Name",editing?original.name:original.name+" · Kopie",{required:true,maxLength:60}],
      ["colors","2–12 HEX-Farben mit Leerzeichen",original.colors.join(" "),{required:true,maxLength:100}]
    ],({name,colors})=>{
      const values=colors.trim().split(/[\s,]+/);
      if (!name.trim() || values.length<2 || values.length>12 || values.some(value=>!/^#[a-f0-9]{6}$/i.test(value))) {
        throw Error("Gib einen Namen und 2 bis 12 RGB-Farben wie #47C8FC ein.");
      }
      if (!editing && Object.keys(music.palettes).length>=32) throw Error("Dieses Projekt enthält 32 eigene Paletten.");
      const next=editing?key:crypto.randomUUID();
      setMusic({...music,palettes:{...music.palettes,[next]:{name,colors:values}},profiles:{...music.profiles,[music.active]:{...config(),palette:next}}});
    });
  });
  const colorPreview=el("div");colorPreview.className="music-swatches";
  palette.addEventListener("change",renderPalette);
  top.append(field("Veranstaltungsprofil",profileSelect),field("Betriebsart",mode),field("Farbpalette",palette));
  const setupTools=el("div");setupTools.className="music-row";
  setupTools.append(button("Profil als Kopie speichern",()=>{
    if (Object.keys(music.profiles).length>=64) throw Error("Dieses Projekt enthält 64 gespeicherte Profile.");
    dialog("Veranstaltungsprofil kopieren",[["name","Profilname",config().name+" · Kopie",{required:true,maxLength:60}]],({name})=>{
      const key=crypto.randomUUID();
      stop();
      setMusic({...music,active:key,profiles:{...music.profiles,[key]:{...config(),name}}});
    });
  },"plus"),favorite,editPalette,colorPreview);
  settings.append(top,setupTools,field("Gerätefreigabe für diese Show",targets),destinations,hotControls,advanced,layerSettings);
  function renderLayers() {
    layers.replaceChildren(...config().layers.map(layer=>{
      const row=el("fieldset");
      row.append(el("legend",generators[layer.kind]));
      const on=el("input");on.type="checkbox";on.checked=layer.enabled;
      const priority=number(0,100);priority.value=layer.priority;
      const amount=number(0,100);amount.value=layer.amount;
      const division=choices([1,2,4,8,16,32].map(value=>[String(value),value+" Beats"]));division.value=String(layer.division);
      const group=choices(population());group.multiple=true;group.size=3;
      for (const opt of group.options) opt.selected=layer.targets.includes(opt.value);
      function update() {
        setProfile({layers:config().layers.map(item=>item.id===layer.id?{...item,enabled:on.checked,priority:priority.valueAsNumber,
          amount:amount.valueAsNumber,division:Number(division.value),targets:Array.from(group.selectedOptions,option=>option.value)}:item)});
      }
      for (const control of [on,priority,amount,division,group]) control.addEventListener("change",update);
      const remove=button("Entfernen",()=>{
        if (config().layers.length<2) throw Error("Mindestens ein Generator bleibt im Profil. Du kannst ihn deaktivieren.");
        setProfile({layers:config().layers.filter(item=>item.id!==layer.id)},{redraw:true});
      });
      row.append(field("Aktiv",on),field("Priorität bei gleicher Funktion",priority),field("Intensität · %",amount),field("Zeitteilung",division),
        field("Geräte · leer = Profilfreigabe",group),remove);
      return row;
    }));
  }
  function renderPalette() {
    favorite.setAttribute("aria-pressed",String(music.favorites.includes(config().palette)));
    colorPreview.replaceChildren(...musicPalette(music,config().palette).colors.map(color=>{
      const swatch=el("span");swatch.title=color;swatch.style.backgroundColor=color;return swatch;
    }));
  }

  const sourcePanel=el("section");
  sourcePanel.className="music-sources";
  const source=choices([...inputKinds,...(!platform && navigator.mediaDevices?.getDisplayMedia?
    [["tab","Audio aus einem Browser-Tab"]]:[])]);
  const audioHint=el("p");
  audioHint.className="lp-caption";
  const audioStatus=el("p");
  audioStatus.setAttribute("role","status");
  const device=choices([["","System-Standard"]]);
  const devicesLabel=field("Audioeingang",device);
  async function refreshInputs() {
    if (sourceKind!=="input" || !navigator.mediaDevices?.enumerateDevices) return;
    const found=(await navigator.mediaDevices.enumerateDevices().catch(()=>[])).filter(item=>item.kind==="audioinput");
    if (sourceKind!=="input") return;
    inputs=found;
    options(device,[["","System-Standard"],...inputs.filter(item=>item.deviceId && item.deviceId!=="default")
      .map((item,i)=>[item.deviceId,item.label || "Audioeingang "+(i+1)])],device.value);
  }
  const connect=button("Audioquelle verbinden",async()=>{
    const attempt=++audioRequest,kind=sourceKind;
    audioListening=false;
    audioConnecting=true;
    renderSource();
    setText(audioStatus,"Warten auf Audiofreigabe …");
    try {
      if (!await audioInput.listen(kind,device.value) || attempt!==audioRequest) return;
      audioListening=true;
      setText(problem,"");
      setText(audioStatus,"Audioquelle verbunden. Starte die Wiedergabe im Player und prüfe den Pegel.");
      if (kind==="input") await refreshInputs();
    } catch (error) {
      if (attempt!==audioRequest) return;
      setText(audioStatus,"Audioquelle nicht verbunden.");
      if (kind==="system" || kind==="tab") {
        tell(systemAudio==="macos"?
          "Der Systemton konnte nicht verbunden werden. Prüfe in macOS die Freigabe für Bildschirm- und Systemaudio oder wähle ein virtuelles Audiogerät.":
          "Der geteilte Ton konnte nicht verbunden werden. Prüfe die Audiofreigabe oder wähle einen Loopback-Eingang.");
      } else tell(error);
    } finally {
      if (attempt===audioRequest) {audioConnecting=false;renderSource();}
    }
  },"play");
  const disconnect=button("Audioanalyse trennen",()=>{
    audioRequest++;
    audioListening=audioConnecting=false;
    audioInput.stop();
    setText(audioStatus,"Audioanalyse getrennt.");
    renderSource();
  },"stop");
  source.addEventListener("change",()=>{
    if (live) stop();
    audioRequest++;
    audioListening=audioConnecting=false;
    audioInput.stop();
    sourceKind=source.value;
    if (sourceKind!=="file") audio.pause();
    setText(audioStatus,"");
    renderSource();
    void refreshInputs();
  });
  device.addEventListener("change",()=>{
    if (!audioListening && !audioConnecting) return;
    disconnect.click();
    setText(audioStatus,"Audioeingang geändert. Verbinde die Quelle erneut.");
  });
  const sourceActions=el("div");sourceActions.className="music-row";
  sourceActions.append(field("Audioquelle",source),devicesLabel,connect,disconnect,file);
  sourcePanel.append(el("h3","Lokales Audio"),sourceActions,audioHint,audioStatus,audio);
  if (systemAudioCapture) void systemAudioCapture().then(mode=>{
    if (!["windows","macos"].includes(mode)) return;
    systemAudio=mode;
    source.add(new Option(localize("Ton vom selben Rechner (Systemaudio)"),"system"));
    renderSource();
  }).catch(()=>{});
  function renderSource() {
    devicesLabel.hidden=sourceKind!=="input";
    connect.hidden=sourceKind==="file";
    disconnect.hidden=sourceKind==="file";
    connect.disabled=audioConnecting || audioListening;
    disconnect.disabled=!audioConnecting && !audioListening;
    device.disabled=audioConnecting;
    file.hidden=sourceKind!=="file";
    audio.hidden=sourceKind!=="file" || !mediaUrl;
    audioHint.hidden=sourceKind==="file";
    if (sourceKind==="system") setText(audioHint,
      "Starte Spotify oder einen anderen Player auf demselben Rechner. Gib den Systemton frei und lass die Musik im Player weiterlaufen.");
    else if (sourceKind==="tab") setText(audioHint,
      "Wähle im Browser den Tab mit der Musikwiedergabe und aktiviere die Audiofreigabe dieses Tabs.");
    else if (sourceKind==="input") setText(audioHint,
      "Für Musik vom selben Rechner kannst du ein vorhandenes Loopback-Gerät als Audioeingang wählen.");
  }
  file.addEventListener("change",async()=>{
    const chosen=file.files[0];file.value="";
    if (!chosen) return;
    if (chosen.size>1024*1024*1024) {tell("Die Audiodatei ist größer als 1 GiB.");return;}
    if (live) stop();
    const attempt=++audioRequest;
    audioConnecting=audioListening=false;
    audio.pause();
    audioInput.stop();
    peaks=null;
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    loadedFile=chosen;
    mediaUrl=URL.createObjectURL(chosen);
    audio.src=mediaUrl;
    renderSource();updateButtons();drawWave();
    try {
      if (await audioInput.listen("file") && attempt===audioRequest) {audioListening=true;setText(problem,"");}
    } catch(error) {if (attempt===audioRequest) tell(error);}
  });
  audio.addEventListener("error",()=>{
    if (sourceKind==="file") {
      audioListening=false;
      tell("Diese Audiodatei kann auf diesem Arbeitsplatz nicht abgespielt werden.");
    }
  });
  audio.addEventListener("seeked",()=>{
    previewEngine.reset();
    if (live && config().mode==="timeline") liveEngine.reset();
  });

  const ext=el("details");ext.append(el("summary","MIDI Clock und Controller"));
  const midiInput=choices([["","MIDI-Eingang wählen"]]);
  const learn=choices([["energy","Energie"],["brightness","Helligkeit"],["speed","Geschwindigkeit"]]);
  const midiAssignment=el("p");
  const midiCommand=button("MIDI-Geräte suchen",async()=>{
    if (!navigator.requestMIDIAccess) throw Error("Dieser Arbeitsplatz stellt kein Web MIDI bereit.");
    midi ||= await navigator.requestMIDIAccess({sysex:false});
    midi.onstatechange=relistMidi;
    relistMidi();
  },"refresh");
  ext.append(midiCommand,field("MIDI-Eingang",midiInput),field("CC-Ziel für Drehregler oder Fader",learn),
    button("Regler zuordnen",()=>{
      if (!midiInput.value) throw Error("Wähle zuerst einen angeschlossenen MIDI-Eingang.");
      midiLearn=learn.value;setText(midiAssignment,"Bewege den Regler auf dem gewählten MIDI-Eingang.");
    }),button("CC-Zuordnungen löschen",()=>{
      midiLearn=null;midiMaps={};localStorage.setItem(midiKey,"{}");mapInfo();
    }),midiAssignment);
  function mapInfo() {
    setText(midiAssignment,Object.entries(midiMaps).map(([key,target])=>key+" → "+hot.find(item=>item[0]===target)?.[1]).join(" · ") || "Keine MIDI-Regler zugeordnet.");
  }
  function selectMidi() {
    clock.reset();
    mtc.reset();
    midiStopped=false;
    if (!midi) return;
    for (const input of midi.inputs.values()) input.onmidimessage=input.id===midiInput.value?handleMidi:null;
  }
  function relistMidi() {
    const before=midiInput.value;
    options(midiInput,[["","MIDI-Eingang wählen"],...Array.from(midi.inputs.values()).filter(input=>input.state==="connected")
      .map(input=>[input.id,input.name || "MIDI-Eingang"])],before);
    if (midiInput.value!==before) selectMidi();
    else if (before && !midi.inputs.get(before)?.onmidimessage) selectMidi();
  }
  midiInput.addEventListener("change",selectMidi);
  let midiSaveTimer;
  function flushControls() {
    clearTimeout(midiSaveTimer);
    midiSaveTimer=null;
    save(music);
  }
  function handleMidi(event) {
    const [status,channel,value]=event.data;
    const time=performance.now()/1000;
    clock.receive(status,time);
    mtc.receive(status,channel,time);
    if (status===0xfa || status===0xfb) midiStopped=false;
    if (status===0xfc) midiStopped=true;
    if ((status & 0xf0)!==0xb0 || event.data.length<3) return;
    const key=`K${(status & 0x0f)+1} CC${channel}`;
    if (midiLearn) {
      midiMaps={...midiMaps,[key]:midiLearn};
      localStorage.setItem(midiKey,JSON.stringify(midiMaps));midiLearn=null;mapInfo();return;
    }
    const target=midiMaps[key];
    const spec=hot.find(item=>item[0]===target);
    if (!spec || (!live && !preview) || !visible()) return;
    const [, ,min,max]=spec;
    const next=min+(max-min)*value/127;
    music=normalizeMusic({...music,profiles:{...music.profiles,[music.active]:{...config(),[target]:next}}});
    runtimeProfile=selectedMusicProfile(music);
    renderHot();
    clearTimeout(midiSaveTimer);midiSaveTimer=setTimeout(flushControls,220);
  }

  const oscPanel = el("details");
  oscPanel.append(el("summary", "DJ-Anbindung · OS2L, Ableton Link und OSC"));
  const protocol = choices([["os2l", "VirtualDJ / OS2L"], ["link", "Ableton Link"], ["osc", "OSC"]]);
  protocol.setAttribute("aria-label", localize("DJ-Protokoll"));
  const oscPort = number(1024, 65535); oscPort.value = 49171;
  const address = choices([["127.0.0.1", "Auf diesem Rechner"]]);
  address.setAttribute("aria-label", localize("Netzwerkadresse des Lichtrechners"));
  const peer = el("input");
  Object.assign(peer, {type: "text", maxLength: 15, placeholder: "192.168.1.50"});
  const announce = el("input");
  Object.assign(announce, {type: "checkbox", checked: true});
  const portField = field("Port", oscPort), networkField = field("Netzwerkadresse des Lichtrechners", address),
    peerField = field("IP-Adresse des DJ-Rechners", peer), announceField = field("OS2L im Netzwerk ankündigen", announce);
  const sourceGuide = el("p"), oscLabel = el("p");
  oscLabel.setAttribute("role", "status");
  let changingDjInput = false, djGeneration = 0;
  const activeInput = () => Boolean(osc.port || osc.running);

  function showOsc() {
    const running = activeInput(), controlsLocked = running || changingDjInput;
    for (const control of [protocol, oscPort, address, peer, announce]) control.disabled = controlsLocked;
    startDj.disabled = controlsLocked;
    stopDj.disabled = changingDjInput || (!running && !osc.problem);
    const mode = protocol.value;
    const lan = mode === "os2l" && address.value !== "127.0.0.1";
    portField.hidden = mode === "link";
    networkField.hidden = mode !== "os2l";
    peerField.hidden = announceField.hidden = !lan;
    setText(sourceGuide, mode === "link" ? "Aktiviere Link in deiner Musiksoftware. PGB Light verwendet den lokalen Python-Helfer mit aalink."
      : mode === "osc" ? "OSC empfängt Tempo, Beat und Zeitposition von lokalen Zuspielern."
      : lan ? "Das Pult akzeptiert nur den eingetragenen DJ-Rechner. Für die automatische Erkennung aktiviere OS2L in VirtualDJ."
      : "Für VirtualDJ auf diesem Rechner trage 127.0.0.1 und den gewählten Port ein.");
    const label = [];
    if (!running) label.push(localize(osc.problem || "Musikeingang aus"));
    else {
      label.push(osc.protocol === "link" ? "Ableton Link" :
        (osc.protocol === "os2l" ? "OS2L · TCP" : "OSC · UDP") + " · " + (osc.address || "127.0.0.1") + ":" + osc.port);
      if (osc.protocol === "link") label.push(localize("Teilnehmer") + " " + (osc.peers || 0));
      if (osc.protocol === "os2l") {
        label.push(localize(osc.connected ? "DJ-Rechner verbunden" : "Warte auf DJ-Rechner"));
        if (osc.discovery) label.push(localize({active: "Erkennung aktiv", unavailable: "Erkennung nicht verfügbar", starting: "Erkennung startet …", off: "Erkennung aus"}[osc.discovery]));
      }
      label.push(osc.bpm ? Number(osc.bpm.toFixed(2)) + " BPM" : localize("Warte auf Tempo"));
      if (osc.pos != null) label.push(localize("Beat") + " " + osc.pos);
    }
    setText(oscLabel, label.filter(Boolean).join(" · "));
  }

  async function changeInput(action) {
    changingDjInput = true;
    djGeneration++;
    showOsc();
    tell("");
    try {
      osc = await request("/music/osc", {action, port: oscPort.valueAsNumber, protocol: protocol.value,
        address: address.value, peer: peer.value.trim(), discover: announce.checked});
      oscAt = performance.now() / 1000;
    } finally { changingDjInput = false; showOsc(); }
  }
  const startDj = button("DJ-Eingang öffnen", () => changeInput("start"));
  const stopDj = button("Eingang schließen", () => changeInput("stop"));

  protocol.addEventListener("change", () => {
    if (protocol.value === "os2l" && oscPort.value === "49170") oscPort.value = "49171";
    if (protocol.value === "osc" && oscPort.value === "49171") oscPort.value = "49170";
    showOsc();
  });
  address.addEventListener("change", showOsc);
  oscPanel.append(el("p", "Wähle DJ-Synchronisation als Tempoquelle und starte die Musikshow wie gewohnt am Pult."),
    field("DJ-Protokoll", protocol), portField, networkField, peerField, announceField, sourceGuide, startDj, stopDj, oscLabel);
  oscPanel.addEventListener("toggle", () => {
    if (!oscPanel.open) return;
    const generation = djGeneration;
    void Promise.all([request("/music/osc"), request("/music/dj-interfaces")]).then(([source, {interfaces}]) => {
      if (changingDjInput || generation !== djGeneration) return;
      osc = source;
      oscAt = performance.now() / 1000;
      const previous = source.address || address.value;
      address.replaceChildren(new Option(localize("Auf diesem Rechner"), "127.0.0.1"),
        ...interfaces.map(({name, address}) => new Option(name + " · " + address, address)));
      address.value = interfaces.some(entry => entry.address === previous) ? previous : "127.0.0.1";
      if (activeInput()) {
        protocol.value = source.protocol || "osc";
        if (source.port) oscPort.value = source.port;
        peer.value = source.peer ?? "";
        announce.checked = source.discovery !== "off";
      }
      showOsc();
    }).catch(tell);
  });
  showOsc();

  const timeline=el("details");
  timeline.append(el("summary","Musik-Zeitachse"));
  const drawing=el("div");drawing.className="music-waveform";
  const cursor=number(0,21600,.01);
  const markerKind=choices(Object.entries(markersByKind));
  const reference=choices([]);
  const transport=choices(Object.entries(musicTransports));
  const timecodeRate=choices(Object.keys(timecodeRates).map(rate=>[rate,rate==="29.97df"?"29,97 fps · Drop-frame":rate+" fps"]));
  const offset=Object.assign(el("input"),{type:"text",maxLength:11,placeholder:"01:00:00:00"});
  const timecodeDisplay=el("output","–");
  timecodeDisplay.setAttribute("aria-label","Timecode");
  const ltcChannel=choices([["0","Links / Mono"],["1","Rechts"]]);
  const timing=el("div");timing.className="music-control-grid";
  const ltcTools=el("div");ltcTools.className="music-row";
  timing.append(field("Timecode-Anzeigeformat",timecodeRate),field("Show-Start im Timecode",offset),field("Aktueller Timecode",timecodeDisplay));
  ltcTools.append(field("LTC-Audiokanal",ltcChannel),button("LTC-Empfang starten",async()=>{
    if (sourceKind!=="input") throw Error("Wähle für SMPTE LTC einen separaten Audioeingang.");
    await audioInput.listenLtc(config().timecodeRate,config().ltcChannel);
    setText(problem,"");
  }),button("LTC-Empfang beenden",()=>audioInput.stopLtc()));
  transport.addEventListener("change",()=>{
    stop();audioInput.stopLtc();
    setProfile({transport:transport.value});renderSettings();
  });
  timecodeRate.addEventListener("change",()=>{
    stop();audioInput.stopLtc();
    setProfile({timecodeRate:timecodeRate.value});renderSettings();
  });
  ltcChannel.addEventListener("change",()=>{
    audioInput.stopLtc();
    setProfile({ltcChannel:Number(ltcChannel.value)});
  });
  offset.addEventListener("change",()=>{
    const seconds=parseTimecode(offset.value,config().timecodeRate || "25");
    if (seconds===null) {tell("Gib einen gültigen Timecode im ausgewählten Bildratenformat ein.");return;}
    stop();
    setProfile({timecodeOffset:seconds});setText(problem,"");
  });
  const fade=number(.5,20,.25);fade.value=2;
  const markerRows=el("div");markerRows.className="music-marker-list";
  const ruler=el("p");ruler.className="lp-caption";
  const timelineTools=el("div");timelineTools.className="music-row";
  const analysisFile=Object.assign(el("input"),{type:"file",accept:".json,application/json",hidden:true});
  analysisFile.addEventListener("change",async()=>{
    const file=analysisFile.files[0];analysisFile.value="";
    if (!file) return;
    try {
      if (live) throw Error("Stoppe die laufende Musikshow vor dem Import.");
      if (file.size>512*1024) throw Error("Die Analysedatei ist größer als 512 KiB.");
      const {analysis,markers}=importMusicAnalysis(JSON.parse(await file.text()));
      const kept=music.markers.filter(item=>item.source!=="model");
      if (kept.length+markers.length>400) throw Error("Die Analyse überschreitet die Kapazität der Zeitachse.");
      if (!await ask("Modellvorschläge und ermittelte Beats importieren? Bestätigte Markierungen bleiben erhalten.")) return;
      if (live) throw Error("Stoppe die laufende Musikshow vor dem Import.");
      setMusic({...music,markers:[...kept,...markers],analysis});
      setText(problem,"");
    } catch (error) {tell(error);}
  });
  const waveformButton=button("Wellenform berechnen",async()=>{
    if (hasOutput()) throw Error("Beende die DMX-Ausgabe vor der Wellenformberechnung.");
    if (!loadedFile || !audio.duration) throw Error("Wähle zuerst eine abspielbare lokale Audiodatei.");
    const selected=loadedFile;
    const measured=await audioInput.measure(selected);
    if (selected!==loadedFile) return;
    peaks=measured;
    if (!peaks) throw Error("Für die Wellenform werden Dateien bis 32 MiB und 60 Minuten unterstützt.");
    drawWave();
  });
  timelineTools.append(waveformButton,button("Lokale Musikanalyse importieren",()=>analysisFile.click()),button("Aktuelle Position übernehmen",()=>{
    const position=config().transport==="audio" ? audio.currentTime : timelineTime(performance.now()/1000);
    if (position===null) throw Error("Die Zeitquelle liefert noch keine Position innerhalb der Show.");
    cursor.value=position.toFixed(2);
  }),
    button("Zur Position springen",()=>{
      if (!mediaUrl || !Number.isFinite(cursor.valueAsNumber)) throw Error("Öffne eine Audiodatei und gib eine Zeit ein.");
      audio.currentTime=limit(cursor.valueAsNumber,0,audio.duration,0);
    }),button("Markierung setzen",()=>{
      if (!reference.value || !Number.isFinite(cursor.valueAsNumber) || !Number.isFinite(fade.valueAsNumber)) {
        throw Error("Wähle ein Ziel und gib Zeit und Überblendung ein.");
      }
      if (music.markers.length>=400) throw Error("Die Zeitachse enthält bereits 400 Markierungen.");
      setMusic({...music,markers:[...music.markers,{id:crypto.randomUUID(),at:cursor.valueAsNumber,
        kind:markerKind.value,ref:reference.value,fade:fade.valueAsNumber}]});
    },"plus"));
  const markerForm=el("div");markerForm.className="music-control-grid";
  markerForm.append(field("Zeitquelle",transport),field("Zeit in Sekunden",cursor),field("Markierungstyp",markerKind),
    field("Ziel",reference),field("Überblendung · s",fade));
  timeline.append(drawing,ruler,markerForm,timing,ltcTools,timelineTools,analysisFile,markerRows);
  markerKind.addEventListener("change",renderMarkerTargets);
  audio.addEventListener("loadedmetadata",drawWave);
  audio.addEventListener("timeupdate",()=>{
    if (audio.duration>0) drawing.style.setProperty("--playhead",100*audio.currentTime/audio.duration+"%");
    setText(ruler,mediaUrl?`${audio.currentTime.toFixed(2)} / ${Number.isFinite(audio.duration)?audio.duration.toFixed(2):"–"} s · Beat-Raster bei ${config().bpm} BPM`:"Beat-Raster folgt dem eingestellten BPM-Wert.");
  });
  function markerEntries(kind) {
    const state=getState();
    if (kind==="palette") return pa();
    if (kind==="generator") return config().layers.map(layer=>[layer.id,generators[layer.kind]]);
    if (kind==="section") return Object.entries(musicSections);
    if (kind==="preset") return state.presets.map(item=>[item.id,item.name]);
    if (kind==="list") return [[state.cueListId,state.cueListName],...(state.cueLists || []).map(item=>[item.id,item.name])];
    return [...state.cues,...(state.cueLists || []).flatMap(item=>item.cues)].map(item=>[item.id,item.name]);
  }
  function renderMarkerTargets() {options(reference,markerEntries(markerKind.value),reference.value);}
  function renderMarkers() {
    renderMarkerTargets();
    markerRows.replaceChildren(...music.markers.map(marker=>{
      const row=el("div");row.className="music-row";
      const name=markerEntries(marker.kind).find(([key])=>key===marker.ref)?.[1] || "Ziel fehlt";
      row.append(button(marker.at.toFixed(2)+" s",()=>{
        cursor.value=marker.at;
        if (mediaUrl && Number.isFinite(audio.duration)) audio.currentTime=Math.min(marker.at,audio.duration);
      }),el("span",`${localize(markersByKind[marker.kind])} · ${localize(name)}${marker.source==="model"?" · "+localize("Modellvorschlag ohne Konfidenzwert"):""}`),button("Bearbeiten",()=>{
        dialog("Zeitmarkierung bearbeiten",[
          ["at","Zeit · s",marker.at,{type:"number",min:0,max:21600,step:.01,required:true}],
          ["fade","Überblendung · s",marker.fade,{type:"number",min:.5,max:20,step:.25,required:true}],
          ["ref","Ziel",marker.ref,markerEntries(marker.kind)]
        ],next=>setMusic({...music,markers:music.markers.map(item=>item.id===marker.id?{...item,...next,source:undefined}:item)}));
      }),button("Entfernen",()=>setMusic({...music,markers:music.markers.filter(item=>item.id!==marker.id)})));
      if (marker.source==="model") row.append(button("Abschnitt bestätigen",()=>setMusic({
        ...music,markers:music.markers.map(item=>item.id===marker.id?{...item,source:undefined}:item)
      })));
      return row;
    }));
    drawWave();
  }
  function drawWave() {
    if (!mediaUrl || !Number.isFinite(audio.duration) || audio.duration<=0) {
      drawing.replaceChildren();drawing.classList.remove("has-wave");return;
    }
    const canvas=el("canvas");
    Object.assign(canvas,{width:960,height:100});
    canvas.dataset.waveform=peaks?"ready":"grid";
    canvas.setAttribute("aria-label","Audio-Wellenform, Beat-Raster und Zeitmarkierungen");
    const ctx=canvas.getContext("2d");
    if (!ctx) return;
    const width=canvas.width,height=canvas.height;
    const style=getComputedStyle(host);
    const color=key=>style.getPropertyValue(key).trim() || "#8194a8";
    ctx.fillStyle=color("--inset");
    ctx.fillRect(0,0,width,height);
    const step=60/config().bpm;
    const total=Math.ceil(audio.duration/step);
    const sampling=Math.max(1,Math.ceil(total/500));
    if (music.analysis?.beats.length) {
      const stride=Math.max(1,Math.ceil(music.analysis.beats.length/500));
      ctx.fillStyle=color("--line");
      for (let index=0;index<music.analysis.beats.length;index+=stride) {
        ctx.fillRect(music.analysis.beats[index]/audio.duration*width,0,1,height);
      }
      ctx.fillStyle=color("--muted");
      const bars=music.analysis.downbeats;
      const barStride=Math.max(1,Math.ceil(bars.length/250));
      for (let index=0;index<bars.length;index+=barStride) ctx.fillRect(bars[index]/audio.duration*width,0,1,height);
    } else if (total<=12000) {
      for (let index=0;index<total;index+=sampling) {
        ctx.fillStyle=color(index%config().meter===0?"--muted":"--line");
        ctx.fillRect(index*step/audio.duration*width,0,1,height);
      }
    }
    if (peaks) {
      ctx.fillStyle=color("--accent");
      const spacing=width/peaks.length;
      peaks.forEach((value,i)=>ctx.fillRect(i*spacing,height/2-value*height/2,Math.max(1,spacing-1),value*height));
    }
    for (const item of music.markers) {
      if (item.at>audio.duration) continue;
      ctx.fillStyle=color("--ink");
      ctx.fillRect(item.at/audio.duration*width,0,2,height);
    }
    canvas.addEventListener("click",event=>{
      const bounds=canvas.getBoundingClientRect();
      const position=audio.duration*(event.clientX-bounds.left)/bounds.width;
      cursor.value=position.toFixed(2);
      audio.currentTime=position;
    });
    drawing.replaceChildren(canvas);
    drawing.classList.add("has-wave");
  }

  const localLearning=el("details");
  localLearning.append(el("summary","Bewertungen und lokale Vorschläge"));
  const learningText=el("p");
  const proposedText=el("p");
  const acceptProposal=button("Vorschlag als Profilentwurf speichern",()=>{
    if (!proposal || live) return;
    if (Object.keys(music.profiles).length>=64) throw Error("Dieses Projekt enthält 64 gespeicherte Profile.");
    const key=crypto.randomUUID();
    setMusic({...music,active:key,profiles:{...music.profiles,[key]:{...config(),...proposal,name:config().name+" · Vorschlag"}}});
    proposal=null;acceptProposal.hidden=true;
    setText(proposedText,"Profilentwurf gespeichert.");
  });
  acceptProposal.hidden=true;
  const ratings=()=>stash(preferencesKey,[]);
  function remember(vote) {
    const defaults=config();
    const entry={profile:music.active,at:Date.now(),vote,palette:defaults.palette,energy:defaults.energy,
      speed:defaults.speed,brightness:defaults.brightness,movement:defaults.movement,movementPattern:defaults.movementPattern,
      pixelPattern:defaults.pixelPattern,note:vote===0?"Manuell bestätigte Korrektur":""};
    const records=[entry,...ratings()].slice(0,100);
    localStorage.setItem(preferencesKey,JSON.stringify(records));
    setText(learningText,records.length+" lokal gespeicherte Bewertungen und Korrekturen.");
  }
  function showProposal(value) {
    proposal=value;
    acceptProposal.hidden=false;
    setText(proposedText,`${musicPalette(music,value.palette).name} · Energie ${value.energy} % · Helligkeitsgrenze ${value.brightness} % · Bewegung ${value.movement} %`);
  }
  localLearning.append(button("Gefällt mir",()=>remember(1)),button("Gefällt mir nicht",()=>remember(-1)),
    button("Einstellung als Korrektur bestätigen",()=>remember(0)),button("Aus bestätigten Vorlieben vorschlagen",()=>{
      const relevant=ratings().filter(item=>item.profile===music.active);
      const scores=new Map();
      for (const item of relevant) scores.set(item.palette,(scores.get(item.palette) || 0)+(item.vote===0?2:item.vote));
      const picked=[...scores].sort((a,b)=>b[1]-a[1]).find(([,count])=>count>0)?.[0];
      const preferred=relevant.find(item=>item.palette===picked && item.vote>=0);
      if (!preferred) throw Error("Bestätige zunächst eine bevorzugte Einstellung für dieses Profil.");
      showProposal({palette:preferred.palette,energy:preferred.energy,brightness:preferred.brightness,
        movement:preferred.movement,speed:preferred.speed,movementPattern:preferred.movementPattern,pixelPattern:preferred.pixelPattern});
    }),button("Vorschlag mit lokalem Ollama",async()=>{
      if (hasOutput()) throw Error("Beende die DMX-Ausgabe vor einer lokalen KI-Anfrage.");
      const ready=await request("/local-assistant/status");
      if (!ready.selected) throw Error("Starte Ollama und installiere ein lokales Modell für Vorschläge.");
      const preferences=ratings().filter(item=>item.profile===music.active).slice(0,6);
      setText(proposedText,"Lokales Modell erstellt einen Entwurf …");
      const reply=await request("/local-assistant/chat",{model:ready.selected,
        question:"Entwirf eine stroboskopfreie Lichtstimmung. Antworte nur als JSON-Objekt mit palette (exakte Kennung aus der Liste), energy, brightness, movement (je 0 bis 100). "+
          "Veranstaltungsart: "+config().name+". Paletten: "+JSON.stringify(pa())+". Bestätigtes lokales Feedback: "+JSON.stringify(preferences)});
      const code=reply.content.match(/\{[\s\S]*\}/)?.[0];
      if (!code) throw Error("Die lokale KI lieferte keinen strukturierten Vorschlag.");
      const draft=JSON.parse(code);
      if (!pa().some(([id])=>id===draft.palette) || [draft.energy,draft.brightness,draft.movement].some(value=>!Number.isFinite(value))) {
        throw Error("Der Vorschlag enthält ungültige Lichtwerte.");
      }
      showProposal({palette:draft.palette,energy:limit(draft.energy,0,100,config().energy),
        brightness:limit(draft.brightness,0,config().brightness,config().brightness),
        movement:limit(draft.movement,0,config().movement,config().movement)});
    },"spark"),learningText,proposedText,acceptProposal);

  function renderHot() {
    for (const [key] of hot) {
      const {slider,display}=controls[key];
      slider.value=config()[key];
      display.value=key==="speed"?config()[key].toFixed(2)+"×":config()[key]+" %";
    }
  }
  function renderSettings() {
    options(profileSelect,names(),music.active);
    options(palette,pa(),config().palette);
    options(targets,population());
    for (const opt of targets.options) opt.selected=config().targets.includes(opt.value);
    mode.value=config().mode;
    transport.value=config().transport;
    timing.hidden=!["ltc","mtc"].includes(config().transport);
    ltcTools.hidden=config().transport!=="ltc";
    timecodeRate.value=config().timecodeRate || "25";
    offset.value=formatTimecode(config().timecodeOffset ?? 0,timecodeRate.value);
    ltcChannel.value=String(config().ltcChannel || 0);
    renderHot();
    for (const [key] of detailSpecs) controls[key].value=config()[key];
    for (const key of ["movementPattern","pixelPattern"]) controls[key].value=config()[key];
    config().weights.forEach((value,i)=>controls["weight"+i].value=value);
    renderPalette();
    renderLayers();
    renderMarkers();
    setText(learningText,ratings().length+" lokal gespeicherte Bewertungen und Korrekturen.");
    renderSource();
    mapInfo();
    updateStatus();
  }
  function tap() {
    const now=performance.now()/1000;
    if (tempoTaps.length && now-tempoTaps.at(-1)>2) tempoTaps=[];
    tempoTaps.push(now);
    if (tempoTaps.length>7) tempoTaps.shift();
    const tracked=tapTempo();
    if (tracked) setText(status,`Tap Tempo erfasst · ${tracked.bpm.toFixed(1)} BPM`);
  }
  function tapTempo() {
    if (tempoTaps.length<3) return null;
    const intervals=tempoTaps.slice(1).map((value,index)=>value-tempoTaps[index]).filter(value=>value>=.24 && value<=2);
    if (intervals.length<2) return null;
    const bpm=60/(intervals.reduce((sum,value)=>sum+value,0)/intervals.length);
    return bpm>=30 && bpm<=240 ? {bpm,origin:tempoTaps.at(-1)} : null;
  }
  function activeTempo(now) {
    if (config().mode==="tap") return tapTempo();
    if (config().mode==="midi") return midiStopped?null:clock.tempo(now);
    if (config().mode==="osc" && osc.bpm && now-oscAt<1) {
      return {bpm:osc.bpm,origin:osc.beatAge===null?null:oscAt-osc.beatAge/1000};
    }
    return null;
  }
  function incomingTimecode(now) {
    if (config().transport==="mtc") {
      if (config().timecodeRate && config().timecodeRate!==mtc.rate(now)) return null;
      return mtc.time(now);
    }
    if (config().transport==="ltc") return audioInput.ltc(now)?.seconds ?? null;
    return null;
  }
  function timelineTime(now) {
    if (["mtc","ltc"].includes(config().transport)) {
      const position=incomingTimecode(now);
      const origin=config().timecodeOffset || 0;
      return position!==null && position>=origin ? position-origin : null;
    }
    if (config().transport==="osc") return now-oscAt<1 ? osc.position : null;
    return mediaUrl && !audio.paused && !audio.ended ? audio.currentTime : null;
  }
  function baseFrame(engine,now) {
    const state=getState();
    if (config().mode==="manual") return {lights:state.lights,fallback:false,effect:"Manuell",beat:0,active:0,bpm:config().bpm};
    const position=timelineTime(now);
    return engine.tick({now,state,music,profile:config(),rig,analysis:signal,tempo:activeTempo(now),position:position ?? 0,
      sequencePlaying:position!==null,pause:paused,freeze:frozen,pauseMove:movePaused});
  }
  function liveLights(now) {
    if (!live || !canLive()) return null;
    output=baseFrame(liveEngine,now);
    return output.lights;
  }
  function stop() {
    if (midiSaveTimer) flushControls();
    live=preview=paused=frozen=movePaused=false;
    rig=null;output=null;
    liveEngine.reset();previewEngine.reset();
    if (stage.childNodes.length) {stage.replaceChildren();map.clear();}
    updateStatus();
  }
  function updateButtons() {
    const allowed=canLive();
    liveStart.disabled=!allowed || live || config().mode==="manual";
    previewStart.disabled=live;
    stopButton.disabled=!live && !preview;
    pauseButton.disabled=freezeButton.disabled=moveButton.disabled=stopButton.disabled;
    previousButton.disabled=nextButton.disabled=stopButton.disabled;
    pauseButton.setAttribute("aria-pressed",String(paused));
    freezeButton.setAttribute("aria-pressed",String(frozen));
    moveButton.setAttribute("aria-pressed",String(movePaused));
    waveformButton.disabled=!mediaUrl || hasOutput();
    blackoutButton.disabled=!canBlackout();
  }
  function updateStatus() {
    const active=live?"Lokale Musikshow":preview?"Virtuelle Vorschau":"Manuelle Lichtsteuerung";
    const text=[active,output?.fallback?"Grundzustand · Tempo oder Audiosignal fehlt":output?.effect,paused?"Pausiert":frozen?"Eingefroren":"",
      rig?.selected.length?rig.selected.length+" Geräte freigegeben":""].filter(Boolean).join(" · ");
    setText(status,text);
    const skipped=rig?.skipped || [];
    setText(destinations,skipped.length ? skipped.map(item=>item.name+": "+item.reasons.join(", ")).join(" · ") :
      "Es werden nur passend profilierte Geräte aus der ausgewählten Freigabe gesteuert.");
    updateButtons();
  }
  function startPreview() {
    if (live) return false;
    stop();
    rig=prepareMusicRig(getState(),config(),{virtual:true});
    preview=true;
    setText(problem,"");
    updateStatus();
    return true;
  }
  function readyForLive() {
    const configured=prepareMusicRig(getState(),config(),{approved});
    if (!configured.selected.length) throw Error("Für die physische Musikshow sind keine geeigneten Geräte und Ausgänge freigegeben.");
    const now=performance.now()/1000;
    if (audioModes.has(config().mode) && !signal.audible) throw Error("Verbinde zuerst eine laufende Musikquelle oder wähle Festes BPM.");
    if (["midi","osc","tap"].includes(config().mode) && !activeTempo(now)) throw Error("Es liegt noch kein gültiges Tempo für diese Betriebsart vor.");
    if (config().mode==="timeline" && timelineTime(now)===null) throw Error("Starte zuerst die ausgewählte Zeitquelle.");
    return configured;
  }
  // A native confirm() would freeze this page, and with it the DMX frames it sends. The output watchdog then ends the session.
  function startLive() {
    if (!canLive() || live || config().mode==="manual") return false;
    const ids=rigged=>rigged.selected.map(({fixture})=>fixture.id).join("\n");
    const offered=readyForLive();
    dialog(`Musikshow für ${offered.selected.length} freigegebene Geräte vor Ort starten?`,[],()=>{
      if (live) return true;
      if (!canLive() || config().mode==="manual") throw Error("Die DMX-Ausgabe ist nicht mehr für die Musikshow bereit.");
      const configured=readyForLive();
      if (ids(configured)!==ids(offered)) throw Error("Die Gerätefreigabe hat sich geändert. Starte die Musikshow erneut.");
      goLive(configured);
      return true;
    },undefined,"Starten");
    return true;
  }
  function goLive(configured) {
    stop();
    beforeLive();
    rig=configured;
    live=true;
    setText(problem,"");
    updateStatus();
  }
  function showStage(lights) {
    if (!lights) return;
    const current=calcPreview(lights,live);
    const alive=new Set();
    for (const {index,fixture} of rig?.selected || []) {
      const frame=current?.frames?.[fixture.universe];
      const {color,level,pixels=[]}=readStage(fixture,frame,lights[index]);
      alive.add(fixture.id);
      let node=map.get(fixture.id);
      if (!node) {
        node=attachFixtureIcon(el("span",fixture.shortName || fixture.name),fixture.definition?.type || fixture.profile);
        node.classList.add("music-fixture");
        node.style.left=fixture.x+"%";node.style.top=fixture.y+"%";
        stage.append(node);map.set(fixture.id,node);
      }
      node.style.setProperty("--music-color",color);
      node.style.setProperty("--music-level",level);
      node.title=fixture.name+" · "+Math.round(level*100)+" %";
      if (pixels.length) {
        let strip=node.querySelector(".music-fixture-pixels");
        if (!strip) {strip=el("span");strip.className="music-fixture-pixels";node.append(strip);}
        while (strip.children.length<pixels.length) strip.append(el("small"));
        for (const [index,pixel] of pixels.entries()) {
          const dot=strip.children[index];
          dot.style.backgroundColor=pixel.color;
          dot.title=pixel.name+" · "+Math.round(pixel.level*100)+" %";
        }
      }
    }
    for (const [id,node] of map) if (!alive.has(id)) {node.remove();map.delete(id);}
  }
  function readStage(fixture,frame,light) {
    if (!frame) return {color:light.color,level:0};
    const mode=profileMode(fixture);
    if (!mode) {
      const [dimmer,r,g,b]=fixture.channels;
      const bytes=[r,g,b].map(address=>frame[address-1] || 0);
      return {color:bytes.some(Boolean)?`rgb(${bytes.join(",")})`:light.color,
        level:(dimmer?frame[dimmer-1]:Math.max(...bytes))/255};
    }
    const samples=new Map();
    for (const channel of mode.channels) {
      const key=channel.pixel || "";
      const readings=samples.get(key) || {};
      readings[channel.function]=Math.max(readings[channel.function] ?? 0,frame[fixture.start+channel.number-2] || 0);
      samples.set(key,readings);
    }
    const general=samples.get("") || {};
    function indication(readings,name) {
      const channels=[readings.red || 0,readings.green || 0,readings.blue || 0];
      const power=readings.dimmer ?? general.dimmer ?? 255;
      const white=Math.max(readings.white || 0,readings["warm-white"] || 0,readings["cold-white"] || 0);
      const hasColorRoles=["red","green","blue","white","warm-white","cold-white"].some(role=>role in readings);
      const intensity=hasColorRoles ? Math.max(white,...channels)*power/255 : (readings.dimmer ?? 0);
      return {color:channels.some(Boolean)?`rgb(${channels.map(value=>Math.round(value*(power/255))).join(",")})`:
        intensity>0?light.color:"transparent",level:intensity/255,name};
    }
    const pixels=(fixture.definition.pixels || []).filter(pixel=>samples.has(pixel.id)).slice(0,24)
      .map(pixel=>indication(samples.get(pixel.id),pixel.name));
    const overall=indication(general,fixture.name);
    return {...overall,level:Math.max(overall.level,...pixels.map(pixel=>pixel.level)),pixels};
  }

  const liveStart=button("AutoShow vor Ort starten",event=>event.isTrusted && startLive(),"play");
  const previewStart=button("Virtuelle Vorschau",startPreview,"monitor");
  const stopButton=button("Stoppen · manuell übernehmen",stop,"stop");
  const previousButton=button("Voriger Effekt",()=>{(live?liveEngine:previewEngine).step(-1);},"back");
  const nextButton=button("Nächster Effekt",()=>{(live?liveEngine:previewEngine).step(1);},"effect");
  const pauseButton=button("Pause",()=>{paused=!paused;updateStatus();},"pause");
  const freezeButton=button("Freeze",()=>{frozen=!frozen;updateStatus();},"stop");
  const moveButton=button("Bewegung halten",()=>{movePaused=!movePaused;updateStatus();});
  const fullscreen=button("Vollbild",async()=>document.fullscreenElement?document.exitFullscreen():host.requestFullscreen(),"monitor");
  const blackoutButton=button("Blackout",blackout,"lampOff");
  const incidentButton=button("Notfallmodus",async()=>{
    if (document.fullscreenElement) await document.exitFullscreen();
    emergency();
  },"alert");
  consoleBar.append(liveStart,previewStart,stopButton,button("Tap Tempo",tap),previousButton,nextButton,pauseButton,freezeButton,
    moveButton,blackoutButton,incidentButton,fullscreen);
  host.append(consoleBar,meters,status,problem,stage,sourcePanel,settings,ext,oscPanel,timeline,localLearning);
  setInterval(()=>{
    if (!audioListening && !live && !preview) return;
    const now=performance.now()/1000;
    signal=audioListening?audioInput.sample(now,sourceKind):{audible:false,bpm:null,level:0,energy:0,confidence:0};
    if (live && !canLive()) stop();
    if (preview) output=baseFrame(previewEngine,now);
    if (!visible() && !host.matches(":fullscreen")) return;
    if (!timing.hidden) {
      const receivedRate=config().transport==="mtc" ? mtc.rate(now) : null;
      const mismatch=receivedRate && config().timecodeRate && receivedRate!==config().timecodeRate;
      setText(timecodeDisplay,mismatch?"MIDI-Timecode meldet eine andere Bildrate.":formatTimecode(incomingTimecode(now),receivedRate || config().timecodeRate || "25"));
    }
    meter.value=signal.level;
    const external=activeTempo(now);
    const confirmed=external?.bpm || signal.bpm;
    setText(bpm,confirmed?`${confirmed.toFixed(1)} BPM · ${external?"Tempoquelle":Math.round(signal.confidence*100)+" % Beat-Sicherheit"}`:
      ["bpm","timeline","shuffle"].includes(config().mode)?`${config().bpm} BPM · Vorgabe`:"– BPM");
    setText(beat,output?`Beat ${output.beat%config().meter+1}/${config().meter}`:"Beat –");
    const structure=signal.section || "Kein Audiosignal";
    if (output?.section && !output.fallback) setText(section,`${localize(musicSections[output.section.ref])} · ${localize(output.section.source==="model"?"Modellvorschlag ohne Konfidenzwert":"Manuell markiert")}`);
    else setText(section,structure.endsWith("Kandidat")?`${localize(structure)} · ${Math.round(signal.sectionConfidence*100)} %`:structure);
    if (output && (live || preview)) showStage(output.lights);
    updateStatus();
  },65);
  setInterval(()=>{
    if (!activeInput() || changingDjInput || oscRead || (!visible() && !live && !preview)) return;
    oscRead = true;
    const generation = djGeneration;
    void request("/music/osc").then(value => {
      if (generation !== djGeneration) return;
      osc = value;
      oscAt = performance.now() / 1000;
      showOsc();
    }).catch(() => { if (generation === djGeneration) oscAt = 0; })
      .finally(()=>{oscRead=false;});
  },230);
  return {reload(value){
    stop();
    music=normalizeMusic(value);
    runtimeProfile=selectedMusicProfile(music);
    proposal=null;acceptProposal.hidden=true;
    renderSettings();
  },refresh:renderSettings,liveLights,stop,updateStatus,get running() { return Boolean(live); },
  command(action){
    if (action==="start") {
      try {return canLive()?startLive():startPreview();}
      catch(error) {tell(error);return false;}
    }
    if (action==="stop" || action==="manual") {stop();return true;}
    if (action==="tap") {tap();return true;}
    if (action==="palette") {
      const list=pa().map(([id])=>id);
      setProfile({palette:list[(list.indexOf(config().palette)+1)%list.length]});
      renderSettings();
      return true;
    }
    if (action==="profile") {
      const list=names().map(([id])=>id);
      stop();setMusic({...music,active:list[(list.indexOf(music.active)+1)%list.length]});return true;
    }
    if (action==="groups") {targets.focus();return true;}
    if (!live && !preview) return false;
    if (action==="next" || action==="previous") (live?liveEngine:previewEngine).step(action==="next"?1:-1);
    if (action==="pause") paused=!paused;
    if (action==="freeze") frozen=!frozen;
    if (action==="motion") movePaused=!movePaused;
    if (action==="energy-up" || action==="energy-down") setProfile({energy:config().energy+(action==="energy-up"?10:-10)});
    if (action==="speed-up" || action==="speed-down") setProfile({speed:config().speed+(action==="speed-up"?.1:-.1)});
    renderHot();
    updateStatus();
    return true;
  }};
}
