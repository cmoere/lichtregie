import {limit,musicPalette} from "./music-model.mjs";
import {occupied,profileMode} from "./patch-model.mjs";
import {profileChannelHazard} from "./profile-controls.mjs";
import {assertSafeProfiles} from "./universe-output.mjs";

const TAU=Math.PI*2;
const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value));
const blend=(a,b,t)=>a+(b-a)*t;
const ease=value=>{const t=clamp(value);return t*t*(3-2*t);};
const frac=value=>value-Math.floor(value);
const rgb=value=>[1,3,5].map(at=>parseInt(value.slice(at,at+2),16)/255);
const hex=values=>"#"+values.map(value=>Math.round(clamp(value)*255).toString(16).padStart(2,"0")).join("");
const effects=["Ruhig","Farbwelle","Gruppenlauf","Kreuzbewegung","Akzentfolge"];
const sensitive=/(?:^|[-_ \s])(?:fog|haze|hazer|fazer|smoke|bubble|snow|laser|hoist|winch|mirror|relay|switch|strobe|emergency|exit|safety|co2|pyro)(?:$|[-_ \s])/i;
const colorRoles=["red","green","blue"];
const basicRoles=new Set(["dimmer",...colorRoles,"white","warm-white","cold-white","cool-white","pan","tilt","zoom"]);

function granted(fixture,targets) {
  return targets.includes("@all") || targets.includes("f:"+fixture.id) || fixture.groups?.some(group=>targets.includes("g:"+group));
}

function controlledChannels(fixture) {
  const mode=profileMode(fixture);
  if (!mode) return [];
  const fineTargets=new Set(mode.channels.map(item=>item.fine).filter(Boolean));
  return mode.channels.flatMap(channel=>{
    if (fineTargets.has(channel.number)) return [];
    const fine=channel.fine && mode.channels.find(item=>item.number===channel.fine);
    if (fine && profileChannelHazard(fine)) return [];
    const multiplier=fine?256:1;
    const min=(channel.min ?? 0)*multiplier;
    const max=(channel.max ?? 255)*multiplier+(fine?255:0);
    if (!channel.ranges.length && basicRoles.has(channel.function) && !profileChannelHazard(channel)) {
      return [{channel,role:channel.function,min,max}];
    }
    const gobos=channel.ranges.filter(range=>range.function==="gobo" && !profileChannelHazard(channel,range))
      .map(range=>Math.round((range.min+range.max)/2)*multiplier);
    return gobos.length?[{channel,role:"gobo",min,max,gobos}]:[];
  });
}

export function prepareMusicRig(state,profile,{virtual=false,approved=()=>true}={}) {
  const skipped=[];
  const selected=[];
  for (const [index,fixture] of state.fixtures.entries()) {
    if (!granted(fixture,profile.targets)) continue;
    const mode=profileMode(fixture);
    const channels=controlledChannels(fixture);
    const reasons=[];
    if (!approved(fixture)) reasons.push("gesperrter Inventarstatus");
    if (fixture.shared || !occupied(fixture).length) reasons.push("gemeinsame oder fehlende DMX-Adresse");
    if ([fixture.definition?.type,fixture.name,fixture.shortName,...(mode?.channels || []).flatMap(item=>[item.function,...item.ranges.map(range=>range.function)])]
      .some(value=>sensitive.test(value || "") && value!=="strobe")) reasons.push("Spezialeffekt oder Sicherheitsgerät");
    if (fixture.definition?.type === "strobe" || /\b(?:nebel(?:maschine)?|stroboskop|rettungszeichen|notlicht|schneemaschine)\b/i.test(fixture.name)) {
      reasons.push("Spezialeffekt oder Sicherheitsgerät");
    }
    try {assertSafeProfiles([fixture]);} catch {reasons.push("Profil ohne geprüfte Standardwerte");}
    if (mode && !channels.some(item=>item.role==="dimmer" || colorRoles.includes(item.role) || item.role.endsWith("white"))) {
      reasons.push("keine dokumentierte Helligkeits- oder Farbfunktion");
    }
    if (!mode && (fixture.profileRef || !fixture.channels.slice(0,4).some(Boolean))) reasons.push("keine eindeutige Lichtfunktion");
    if (reasons.length) {skipped.push({name:fixture.name,reasons});continue;}
    const pixelPositions=fixture.definition?.pixels || [];
    const movement=fixture.movementLimits || (virtual?{pan:[25,75],tilt:[30,70]}:null);
    selected.push({fixture,index,channels,positions:new Map(pixelPositions.map((pixel,order)=>[pixel.id,{...pixel,order}])),
      dimmers:new Set(channels.filter(item=>item.role==="dimmer").map(item=>item.channel.pixel || "")),
      colors:new Set(channels.filter(item=>colorRoles.includes(item.role)).map(item=>item.channel.pixel || "")),
      count:Math.max(1,pixelPositions.length),movement});
  }
  return {selected,skipped,virtual};
}

function movementFor(pattern,cycle,index,amount) {
  const phase=cycle*TAU;
  const x=Math.cos(phase),y=Math.sin(phase);
  const sign=index%2===0?1:-1;
  let sample;
  switch (pattern) {
    case "eight": sample=[x,Math.sin(phase*2)];break;
    case "wave": sample=[Math.sin(phase+index*.6),Math.sin(phase+index*.35+.6)];break;
    case "pendulum": sample=[x,0];break;
    case "mirrored": sample=[x*sign,y];break;
    case "symmetric": sample=[x*sign,y*sign];break;
    case "offset": sample=[Math.cos(phase+index*.65),Math.sin(phase+index*.65)];break;
    case "wander": sample=[Math.sin(phase*.79+index)*.6+Math.sin(phase*1.17)*.4,Math.cos(phase*.63-index*.4)];break;
    case "ellipse": sample=[x,y*.45];break;
    case "diagonal": sample=[y,y*.55];break;
    default: sample=[x,y];
  }
  return sample.map(value=>clamp(.5+value*.5*amount));
}

function paletteAt(colors,index) {
  const base=Math.floor(index);
  const first=colors[((base%colors.length)+colors.length)%colors.length];
  const second=colors[((base+1)%colors.length+colors.length)%colors.length];
  return first.map((value,i)=>blend(value,second[i],ease(frac(index))));
}

function lightTraits(layers,profile,clock,energy,index,pixel,colorList,pattern) {
  let color=colorList[0];
  let gain=.72;
  let move=null,zoom=null,gobo=null;
  for (const layer of layers) {
    const strength=layer.amount/100;
    const cycle=clock*profile.speed/Math.max(8,layer.division);
    const slow=clock*profile.speed/Math.max(8,layer.division);
    const sine=Math.sin(cycle*TAU);
    switch (layer.kind) {
      case "ambient": color=paletteAt(colorList,slow/4);gain*=.84;break;
      case "color": color=paletteAt(colorList,cycle*profile.paletteSpeed+(pattern===2?index*.45:0));break;
      case "move": move=movementFor(profile.movementPattern,slow,index,strength*profile.movement/100);break;
      case "beam": zoom=clamp(.5+Math.sin(slow*TAU)*.32*strength);gobo=Math.floor(slow/2);break;
      case "dimmer": gain*=blend(.9,.6+.4*energy,strength);break;
      case "pixel":
        if (pixel!==null) {
          const offset=profile.pixelPattern==="map"?pixel.x*.7+pixel.y*.4:pixel.order/pixel.count;
          color=paletteAt(colorList,cycle+(profile.pixelPattern==="rainbow"?offset*colorList.length:offset*2));
          if (profile.pixelPattern==="chase") gain*=1-.32*strength+.32*strength*(.5+.5*Math.cos((cycle-offset)*TAU));
          if (profile.pixelPattern==="bounce" || profile.pixelPattern==="center") {
            const position=pixel.count>1 ? pixel.order/(pixel.count-1) : .5;
            const point=profile.pixelPattern==="center" ? Math.abs(position*2-1) : position;
            const head=1-Math.abs(frac(cycle)*2-1);
            const wave=1-ease(Math.abs(head-point)*2);
            color=paletteAt(colorList,cycle+2*point);
            gain*=1-.32*strength*(1-wave);
          }
        }
        break;
      case "chase": gain*=1-.3*strength+.3*strength*(.5+.5*Math.cos((cycle-(pixel?.order ?? index)*.24)*TAU));break;
      case "beat": gain*=1-.2*strength+.2*strength*(.5+.5*sine);break;
      case "accent": gain*=1-.17*strength+.17*strength*(.5+.5*Math.cos(clock*TAU/Math.max(4,layer.division)));break;
      case "auto":
        if (pattern===1) color=paletteAt(colorList,slow*profile.paletteSpeed);
        if (pattern===2) gain*=.96+.04*Math.cos((slow-index*.32)*TAU);
        if (pattern===3 && move) move=movementFor("eight",slow,index,strength*profile.movement/100);
        if (pattern===4) gain*=.94+.06*sine;
        break;
    }
  }
  return {color,gain:clamp(gain),move,zoom,gobo};
}

function musicLevels(item,layers,profile,clock,energy,palette,transition,activity,source,kind,base) {
  const {fixture,channels,index,count,positions,movement,dimmers,colors}=item;
  const {first,second,amount}=transition;
  function sample(pixel=null) {
    const a=lightTraits(layers,profile,clock,energy,index,pixel,palette,first);
    if (first===second) return a;
    const b=lightTraits(layers,profile,clock,energy,index,pixel,palette,second);
    return {...b,color:a.color.map((value,i)=>blend(value,b.color[i],amount)),gain:blend(a.gain,b.gain,amount),
      move:a.move && b.move?a.move.map((value,i)=>blend(value,b.move[i],amount)):b.move};
  }
  const main=sample();
  const level=traits=>blend(profile.fallback,profile.brightness*traits.gain,activity)/100;
  const shade=traits=>traits.color.map((value,index)=>blend(palette[0][index],value,activity));
  const allows=role=>!kind || kind==="all" || (kind==="level" && role==="dimmer") ||
    (kind==="color" && (colorRoles.includes(role) || role.endsWith("white"))) || (kind==="position" && ["pan","tilt"].includes(role));
  const safe={...base,level:level(main)*100,color:hex(shade(main)),effect:null,pixelEffect:null,values:{...base.values}};
  if (source && !channels.length) {
    if (allows("dimmer")) safe.level=limit(source.level,0,profile.brightness,0);
    if (source.color && allows("red")) safe.color=source.color;
  }
  for (const [axis,propertyIndex] of [["pan",0],["tilt",1]]) {
    if (movement?.[axis] && (main.move || source?.[axis]!=null && allows(axis))) {
      const [min,max]=movement[axis];
      safe[axis]=source && allows(axis) ? clamp(source[axis],min,max) : blend(min,max,main.move[propertyIndex]*activity+.5*(1-activity));
    }
  }
  if (main.zoom!=null) safe.zoom=blend(.5,main.zoom,activity)*100;
  const byPixel=new Map();
  for (const {channel,role,min,max,gobos} of channels) {
    let traits=main;
    if (channel.pixel) {
      const data=positions.get(channel.pixel);
      if (!byPixel.has(channel.pixel)) byPixel.set(channel.pixel,sample({order:data?.order ?? 0,count,
        x:limit(data?.x,0,100,0)/100,y:limit(data?.y,0,100,0)/100}));
      traits=byPixel.get(channel.pixel);
    }
    let fraction=null;
    const primary=colorRoles.indexOf(role);
    const pixel=channel.pixel || "";
    const hasDimmer=dimmers.has(pixel) || dimmers.has("");
    const colorGain=hasDimmer ? 1 : level(traits);
    if (role==="dimmer") fraction=level(traits);
    if (primary>=0) fraction=shade(traits)[primary]*colorGain;
    if (role.endsWith("white")) {
      fraction=(colors.has(pixel)?0:Math.min(...shade(traits)))*colorGain;
    }
    if (role==="zoom" && main.zoom!=null) fraction=safe.zoom/100;
    if (["pan","tilt"].includes(role) && movement?.[role] && (main.move || source?.values?.[channel.id]!=null)) fraction=safe[role]/100;
    let desired=fraction===null?null:Math.round(blend(min,max,clamp(fraction)));
    if (source?.values && Number.isInteger(source.values[channel.id]) && !gobos && allows(role)) {
      const val=source.values[channel.id];
      if (role==="dimmer" || (!hasDimmer && (primary>=0 || role.endsWith("white")))) {
        desired=Math.round(Math.min(val,blend(min,max,profile.brightness/100)));
      } else if (role==="pan" || role==="tilt") {
        if (movement?.[role]) {
          const [low,high]=movement[role];
          desired=Math.round(clamp(val,blend(min,max,low/100),blend(min,max,high/100)));
        }
      } else desired=val;
    }
    if (gobos && main.gobo!=null && activity>.9) desired=gobos[main.gobo%gobos.length];
    if (desired!==null && profileChannelHazard(channel,desired)===null) safe.values[channel.id]=desired;
  }
  if (!channels.length && !profileMode(fixture)) {
    if (!movement?.pan) safe.pan=base.pan;
    if (!movement?.tilt) safe.tilt=base.tilt;
  }
  return safe;
}

function constrainMotion(item,light,base,previous,seconds,virtual) {
  if (virtual || !item.movement) return;
  for (const axis of ["pan","tilt"]) {
    const bounds=item.movement[axis];
    if (!bounds) continue;
    const [low,high]=bounds;
    if (!item.fixture.profileRef) {
      const start=previous?.[axis] ?? base[axis];
      light[axis]=start>=low && start<=high
        ? clamp(light[axis],Math.max(low,start-12*seconds),Math.min(high,start+12*seconds)) : start;
    }
    for (const {channel,role,min,max} of item.channels) {
      if (role!==axis || !Number.isInteger(light.values[channel.id])) continue;
      const initial=base.values?.[channel.id];
      const stored=channel.default ?? channel.home;
      const start=previous?.values?.[channel.id] ?? initial ?? (stored==null?null:stored*(channel.fine?256:1));
      const floor=blend(min,max,low/100),ceiling=blend(min,max,high/100);
      if (start===null || start<Math.floor(floor) || start>Math.ceil(ceiling)) {
        if (Number.isInteger(initial)) light.values[channel.id]=initial;
        else delete light.values[channel.id];
        continue;
      }
      const delta=(max-min)*.12*seconds;
      const bounded=Math.round(clamp(light.values[channel.id],Math.max(floor,start-delta),Math.min(ceiling,start+delta)));
      if (profileChannelHazard(channel,bounded)===null) light.values[channel.id]=bounded;
      else if (Number.isInteger(initial)) light.values[channel.id]=initial;
      else delete light.values[channel.id];
    }
  }
}

export function timelineLook(state,music,position) {
  let marker=null,lastPalette=null,effect=null,section=null;
  for (const item of music.markers) {
    if (item.at>position) break;
    if (item.kind==="palette") lastPalette=item;
    else if (item.kind==="generator") effect=item.ref;
    else if (item.kind==="section") section=item;
    else marker=item;
  }
  if (!marker) return {palette:lastPalette?.ref,marker:null,lights:null,effect,section};
  const all=[...state.cues,...(state.cueLists || []).flatMap(list=>list.cues)];
  let lights=null,elapsed=position-marker.at,kind="all",target=marker.id,fade=marker.fade;
  if (marker.kind==="cue") lights=all.find(cue=>cue.id===marker.ref)?.lights;
  if (marker.kind==="preset") {
    const preset=state.presets.find(item=>item.id===marker.ref);
    if (preset) {
      lights=state.fixtures.map(fixture=>preset.lights[fixture.id] || null);
      kind=preset.kind;
    }
  }
  if (marker.kind==="list") {
    const items=state.cueListId===marker.ref ? state.cues : state.cueLists?.find(item=>item.id===marker.ref)?.cues;
    for (const cue of items || []) {
      lights=cue.lights;
      target=`${marker.id}:${cue.id}`;
      fade=cue.fade;
      if (elapsed<cue.fade+2) break;
      elapsed-=cue.fade+2;
    }
  }
  return {palette:lastPalette?.ref,marker,lights,kind,target,elapsed,fade,effect,section};
}

export function createMusicEngine({random=Math.random}={}) {
  let lastTime=null,changed=0,changedBeat=0,current=0,previous=0,beat=0,history=[0];
  let smoothed=1,last=null,requested=0,tempoOrigin=null;
  let timeline=null,priorTimeline=null,timelineStarted=0;
  function reset() {
    lastTime=null;changed=0;changedBeat=0;current=0;previous=0;beat=0;history=[0];
    smoothed=1;last=null;requested=0;tempoOrigin=null;timeline=null;priorTimeline=null;timelineStarted=0;
  }
  function advance(profile,now,requestedStep) {
    const hold=Math.min(profile.repeat,effects.length-1);
    let pool=effects.map((_,i)=>i).filter(index=>!history.slice(-Math.max(1,hold)).includes(index) && profile.weights[index]>0);
    if (!pool.length) pool=effects.map((_,i)=>i).filter(index=>index!==current && profile.weights[index]>0);
    let next;
    if (requestedStep<0 && history.length>1) {
      history.pop();
      next=history.at(-1);
    } else if (pool.length) {
      let pick=random()*pool.reduce((sum,id)=>sum+profile.weights[id],0);
      next=pool.find(id=>{pick-=profile.weights[id];return pick<0;}) ?? pool.at(-1);
    }
    if (next===undefined) return;
    previous=current;
    current=next;
    changed=now;
    changedBeat=beat;
    if (requestedStep>=0) history.push(next);
    if (history.length>16) history.shift();
  }
  function tick({now,state,music,profile,rig,analysis,tempo,position=0,sequencePlaying=true,pause=false,freeze=false,pauseMove=false}) {
    const firstTick=lastTime===null;
    const dt=firstTick?0:clamp(now-lastTime,0,.25);
    lastTime=now;
    if (firstTick) changed=now;
    const listens=["auto","assisted","sound","beat"].includes(profile.mode);
    const validAudio=profile.mode==="beat" ? Boolean(analysis?.bpm) : Boolean(analysis?.audible);
    const unavailable=(listens && !validAudio) || (["tap","midi","osc"].includes(profile.mode) && !tempo) ||
      (profile.mode==="timeline" && !sequencePlaying);
    const target=unavailable?0:1;
    if (firstTick && unavailable) smoothed=0;
    smoothed=blend(smoothed,target,Math.min(1,dt/(target?1.2:1.75)));
    if (last && !unavailable && (pause || freeze)) return {...last,fallback:false};
    const bpm=tempo?.bpm || (listens&&analysis?.bpm) || profile.bpm;
    if (!pause) beat+=dt*bpm/60;
    const reference=tempo?.origin ?? (listens&&analysis?.bpm?analysis.beat:null);
    if (Number.isFinite(reference) && tempoOrigin!==reference) {
      const phase=frac((now-reference)*bpm/60);
      if (firstTick) beat=phase;
      else beat+=Math.min(.09,Math.max(-.09,((phase-frac(beat)+1.5)%1)-.5));
      tempoOrigin=reference;
    }
    const minReached=now-changed>=profile.minimum;
    const beatLength=profile.bars?profile.bars*profile.meter:profile.beats;
    const automatic=["auto","shuffle","sound","beat"].includes(profile.mode);
    const timed=automatic && (now-changed>=profile.maximum || (beat-changedBeat>=beatLength && random()<profile.chance/100));
    if (requested || (!unavailable && minReached && timed)) {
      advance(profile,now,requested);
      requested=0;
      changedBeat=beat;
    } else if (automatic && beat-changedBeat>=beatLength && minReached) changedBeat=beat;
    const cue=profile.mode==="timeline" ? timelineLook(state,music,position) : {};
    if (cue.target!==timeline && cue.marker) {
      priorTimeline=last?.lights;
      timeline=cue.target;
      timelineStarted=now-Math.max(0,cue.elapsed);
    }
    const selectedPalette=musicPalette(music,cue.palette || profile.palette).colors.map(rgb);
    const transition={first:previous,second:current,amount:ease((now-changed)/profile.fade)};
    const energy=profile.energy/100*(listens ? .35+.4*(analysis?.energy ?? 0)+.25*(analysis?.level ?? 0) : .95);
    const lights=[...state.lights];
    for (const item of rig.selected) {
      const selected=profile.layers.filter(layer=>(layer.enabled || layer.id===cue.effect) &&
          (!layer.targets.length || granted(item.fixture,layer.targets)))
        .sort((a,b)=>a.priority-b.priority || a.id.localeCompare(b.id));
      const source=!unavailable && cue.lights?.[item.index];
      const light=musicLevels(item,selected,profile,beat,energy,selectedPalette,transition,smoothed,source,cue.kind,state.lights[item.index]);
      if ((pauseMove || unavailable) && last) {
        const older=last.lights[item.index];
        light.pan=older.pan;
        light.tilt=older.tilt;
        for (const {channel,role} of item.channels) {
          if (["pan","tilt","gobo","zoom"].includes(role) && Number.isInteger(older.values?.[channel.id])) light.values[channel.id]=older.values[channel.id];
        }
      }
      const older=priorTimeline?.[item.index];
      const fade=cue.marker && cue.fade>0 ? ease((now-timelineStarted)/cue.fade) : 1;
      if (source && older && fade<1) {
        light.level=blend(older.level,light.level,fade);
        light.color=hex(rgb(older.color).map((value,index)=>blend(value,rgb(light.color)[index],fade)));
        for (const {channel,role} of item.channels) {
          if (role!=="gobo" && Number.isInteger(older.values?.[channel.id]) && Number.isInteger(light.values[channel.id])) {
            light.values[channel.id]=Math.round(blend(older.values[channel.id],light.values[channel.id],fade));
          }
        }
      }
      constrainMotion(item,light,state.lights[item.index],last?.lights[item.index],dt,rig.virtual);
      lights[item.index]=light;
    }
    last={lights,bpm,fallback:unavailable,beat:Math.floor(beat),effect:effects[current],active:rig.selected.length,section:cue.section};
    return last;
  }
  return {tick,reset,step:direction=>{requested=direction<0?-1:1;}};
}
