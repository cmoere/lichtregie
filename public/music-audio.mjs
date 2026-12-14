const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const median=values=>{
  const ordered=[...values].sort((a,b)=>a-b);
  return ordered[Math.floor(ordered.length/2)];
};
export function createBeatDetector() {
  let level=0,slow=0,previous=0,threshold=0,lastBeat=-10,lastSignal=-10,quietSince=null,beatCount=0;
  let section="Wartet auf Musik",sectionSince=0;
  let risingSince=null,lastBuild=-10,lastTempo=0,tempoChangeUntil=0;
  const intervals=[];
  function ingest(now,rms,bass) {
    const signal=clamp(rms,0,1);
    level+=.21*(signal-level);
    slow+=.014*(signal-slow);
    if (signal>=.004) lastSignal=now;
    const onset=Math.max(0, .45*(signal-previous) + .55*bass);
    previous=signal;
    threshold+=.035*(onset-threshold);
    const gap=now-lastBeat;
    if (signal>.007 && onset>Math.max(.006,threshold*2.35) && gap>=.245) {
      if (gap<=1.65) {
        intervals.push(gap);
        if (intervals.length>12) intervals.shift();
      } else intervals.length=0;
      lastBeat=now;
      beatCount++;
    }
    const candidate=intervals.length>=3 ? median(intervals) : 0;
    const stable=candidate ? intervals.filter(duration=>Math.abs(candidate-duration)/candidate<.13).length : 0;
    const confidence=clamp(stable/Math.max(7,intervals.length),0,1);
    const bpm=candidate && gap<Math.max(2,candidate*3) && confidence>=.55?clamp(60/candidate,30,240):null;
    const audible=now-lastSignal<1.6;
    if (!audible) quietSince ??= now;
    else quietSince=null;
    if (audible && level>Math.max(.027,slow*1.22)) risingSince ??= now;
    else risingSince=null;
    const build=risingSince!==null && now-risingSince>1.3;
    if (build) lastBuild=now;
    if (bpm && confidence>.75) {
      if (lastTempo>0 && Math.abs(lastTempo-bpm)/lastTempo>.17) tempoChangeUntil=now+2.5;
      lastTempo=bpm;
    }
    const drop=now-lastBuild<2 && level>Math.max(.06,slow*1.42) && confidence>.55;
    const proposed=!audible?"Musikpause":now<tempoChangeUntil?"Tempowechsel-Kandidat":drop?"Drop-Kandidat":
      build?"Build-up-Kandidat":level<slow*.6?"Dynamikabfall":"Laufende Musik";
    if (proposed!==section && now-sectionSince>(proposed==="Musikpause"?.15:.85)) {
      section=proposed;
      sectionSince=now;
    }
    return {level:clamp(level*3,0,1),energy:clamp(slow*4,0,1),audible,bpm,confidence,beat:lastBeat,beatCount,section,
      sectionConfidence:quietSince===null?Math.min(.8,.22+.58*confidence):clamp((now-quietSince)/2,0,1)};
  }
  return {ingest};
}

export function createMidiClock() {
  const ticks=[];
  let last=null,origin=null,count=0;
  function reset() {ticks.length=0;last=origin=null;count=0;}
  function receive(status,seconds) {
    if (status===0xfa || status===0xfc) {reset();return;}
    if (status!==0xf8) return;
    if (last!==null) {
      const dt=seconds-last;
      if (dt<.003 || dt>.12) reset();
      else {
        ticks.push(dt);
        if (ticks.length>48) ticks.shift();
      }
    }
    last=seconds;
    if (count%24===0) origin=seconds;
    count++;
  }
  function tempo(now) {
    if (last===null || now-last>.33 || ticks.length<12) return null;
    const bpm=60/(24*median(ticks));
    return bpm>=30 && bpm<=240 ? {bpm,origin} : null;
  }
  return {receive,tempo,reset};
}

export function waveform(samples,bins=240) {
  const result=[];
  const step=Math.max(1,Math.floor(samples.length/bins));
  for (let offset=0;offset<samples.length && result.length<bins;offset+=step) {
    let peak=0;
    for (let i=offset;i<Math.min(offset+step,samples.length);i+=Math.max(1,Math.floor(step/700))) {
      peak=Math.max(peak,Math.abs(samples[i]));
    }
    result.push(peak);
  }
  return result;
}

const stopTracks=stream=>stream?.getTracks().forEach(track=>track.stop());
const activeAudio=stream=>stream?.getAudioTracks().some(track=>track.readyState==="live");

export function requestMusicCapture(kind,device,mediaDevices) {
  if (kind==="system" || kind==="tab") {
    if (!mediaDevices?.getDisplayMedia) throw Error("Dieser Arbeitsplatz kann keine Bildschirm- oder Tab-Audioquelle freigeben.");
    return mediaDevices.getDisplayMedia({video:true,audio:{suppressLocalAudioPlayback:false},
      systemAudio:kind==="system"?"include":"exclude",selfBrowserSurface:"exclude"});
  }
  if (!mediaDevices?.getUserMedia) throw Error("Auf diesem Arbeitsplatz ist kein Audioeingang verfügbar.");
  return mediaDevices.getUserMedia({video:false,audio:{...(device?{deviceId:{exact:device}}:{}),
    autoGainControl:false,noiseSuppression:false,echoCancellation:false}});
}

export function musicAudio(audio,{mediaDevices=globalThis.navigator?.mediaDevices,AudioContextClass=globalThis.AudioContext,
  MediaStreamClass=globalThis.MediaStream,onEnded=()=>{}}={}) {
  let context,analyser,source,elementSource,stream,detector,samples,spectrum,previousBass;
  let last={audible:false,bpm:null,level:0,energy:0,confidence:0,beat:-10,beatCount:0,section:"Kein Audiosignal"};
  let generation=0;
  let ltcNode,ltcSilence,ltcFrame,ltcModule,ltcGeneration=0;
  function stopLtc() {
    ltcGeneration++;
    if (ltcNode) {
      source?.disconnect(ltcNode);
      ltcNode.port.onmessage=null;
      ltcNode.disconnect();
      ltcSilence.disconnect();
    }
    ltcNode=ltcSilence=ltcFrame=null;
  }
  async function listenLtc(rate,channel) {
    if (!source || !stream?.getAudioTracks().some(track=>track.readyState==="live")) {
      throw Error("Verbinde zuerst einen separaten Line-in für das LTC-Signal.");
    }
    if (!context.audioWorklet) throw Error("Dieser Arbeitsplatz unterstützt keine lokale LTC-Decodierung.");
    stopLtc();
    const generation=ltcGeneration;
    const input=source;
    ltcModule ||= context.audioWorklet.addModule("/ltc-worklet.mjs").catch(error=>{ltcModule=null;throw error;});
    await ltcModule;
    if (source!==input || ltcGeneration!==generation) return;
    ltcNode=new AudioWorkletNode(context,"pgb-ltc-input",{processorOptions:{rate,channel},channelCountMode:"max"});
    ltcSilence=context.createGain();
    ltcSilence.gain.value=0;
    ltcNode.port.onmessage=event=>{ltcFrame={...event.data,received:performance.now()/1000};};
    input.connect(ltcNode).connect(ltcSilence).connect(context.destination);
  }
  function ltc(now) {
    const fresh=ltcFrame && now-ltcFrame.received<.35 && stream?.getAudioTracks().some(track=>track.readyState==="live" && !track.muted);
    return fresh ? ltcFrame : null;
  }
  function reset() {
    detector=createBeatDetector();
    previousBass=0;
    last={audible:false,bpm:null,level:0,energy:0,confidence:0,beat:-10,beatCount:0,section:"Wartet auf Signal"};
  }
  async function setup() {
    if (!context) {
      context=new AudioContextClass({latencyHint:"interactive"});
      analyser=context.createAnalyser();
      analyser.fftSize=2048;
      analyser.smoothingTimeConstant=.28;
      samples=new Float32Array(analyser.fftSize);
      spectrum=new Float32Array(analyser.frequencyBinCount);
    }
    await context.resume();
  }
  function stop() {
    generation++;
    stopLtc();
    source?.disconnect();
    source=null;
    const previous=stream;
    stream=null;
    stopTracks(previous);
    if (elementSource) {elementSource.disconnect();elementSource.connect(context.destination);}
    reset();
  }
  async function listen(kind,device) {
    stop();
    const attempt=generation;
    const ready=setup();
    if (kind==="file") {
      await ready;
      if (attempt!==generation) return false;
      elementSource ||= context.createMediaElementSource(audio);
      elementSource.disconnect();
      elementSource.connect(context.destination);
      elementSource.connect(analyser);
      return true;
    }
    let obtained;
    try {
      const capture=Promise.resolve().then(()=>requestMusicCapture(kind,device,mediaDevices)).then(result=>{
        if (attempt!==generation) {stopTracks(result);return null;}
        obtained=result;
        return result;
      });
      await Promise.all([ready,capture]);
      if (attempt!==generation) return false;
      if (!activeAudio(obtained)) throw Error("Die Freigabe liefert keine aktive Audiospur. Prüfe die Audiofreigabe oder wähle einen Loopback-Eingang.");
      // Some picker sessions end when their video track stops. Disable it until
      // disconnect, and only pass the audio track into Web Audio.
      for (const track of obtained.getVideoTracks()) track.enabled=false;
      const audioTrack=obtained.getAudioTracks().find(track=>track.readyState==="live");
      const node=context.createMediaStreamSource(new MediaStreamClass([audioTrack]));
      node.connect(analyser);
      stream=obtained;
      source=node;
      audioTrack.addEventListener("ended",()=>{
        if (stream!==obtained) return;
        stop();
        onEnded();
      },{once:true});
      return true;
    } catch (error) {
      if (attempt!==generation) return false;
      generation++;
      stopTracks(obtained);
      throw error;
    }
  }
  function sample(now,kind) {
    const active=context?.state==="running" && (kind==="file" ? elementSource && !audio.paused && !audio.ended :
      stream?.getAudioTracks().some(track=>track.readyState==="live" && !track.muted));
    if (!active) {
      if (last.audible || last.bpm) reset();
      return last;
    }
    analyser.getFloatTimeDomainData(samples);
    analyser.getFloatFrequencyData(spectrum);
    let sum=0;
    for (const value of samples) sum+=value*value;
    const start=Math.max(1,Math.ceil(43*analyser.fftSize/context.sampleRate));
    const end=Math.max(start+1,Math.floor(160*analyser.fftSize/context.sampleRate));
    let bass=0;
    for (let i=start;i<=end;i++) bass+=10**(Math.max(-120,spectrum[i])/20);
    bass/=end-start+1;
    last=detector.ingest(now,Math.sqrt(sum/samples.length),Math.max(0,bass-previousBass));
    previousBass=bass;
    return last;
  }
  async function measure(file) {
    if (file.size>32*1024*1024 || !Number.isFinite(audio.duration) || audio.duration>3600) return null;
    const decoder=new OfflineAudioContext(1,1,16000);
    const buffer=await decoder.decodeAudioData(await file.arrayBuffer());
    return waveform(buffer.getChannelData(0));
  }
  reset();
  return {listen,sample,stop,reset,measure,listenLtc,stopLtc,ltc};
}

export function createMidiTimecode() {
  const values=Array(8).fill(0);
  let next=0,position=null,received=null,format=null;
  function reset() {next=0;position=received=format=null;}
  function receive(status,data,now) {
    if (status!==0xf1 || !Number.isInteger(data)) return;
    const type=data>>4,nibble=data&15;
    if (type!==next) next=0;
    if (type!==next) return;
    values[next++]=nibble;
    if (next!==8) return;
    next=0;
    const hours=values[6]+16*(values[7]&1),minutes=values[4]+16*values[5];
    const seconds=values[2]+16*values[3],frame=values[0]+16*values[1];
    const code=(values[7]>>1)&3;
    const nominal=[24,25,30,30][code];
    if (hours>=24 || minutes>=60 || seconds>=60 || frame>=nominal ||
      (code===2 && minutes%10!==0 && seconds===0 && frame<2)) return;
    const elapsed=hours*3600+minutes*60+seconds;
    const minuteIndex=hours*60+minutes;
    const totalFrames=elapsed*nominal+frame+2-(code===2?(minuteIndex-Math.floor(minuteIndex/10))*2:0);
    position=totalFrames/(code===2?30000/1001:nominal);
    format=["24","25","29.97df","30"][code];
    received=now;
  }
  function time(now) {return received!==null && now-received<.45 ? position+Math.max(0,now-received) : null;}
  function rate(now) {return time(now)!==null?format:null;}
  return {receive,time,rate,reset};
}
