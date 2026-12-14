export const timecodeRates=Object.freeze({
  "23.976":{nominal:24,actual:24000/1001,drop:false},
  "24":{nominal:24,actual:24,drop:false},
  "25":{nominal:25,actual:25,drop:false},
  "29.97":{nominal:30,actual:30000/1001,drop:false},
  "29.97df":{nominal:30,actual:30000/1001,drop:true},
  "30":{nominal:30,actual:30,drop:false}
});

export function timecodeSeconds({hours,minutes,seconds,frames},rate) {
  const format=timecodeRates[rate];
  if (!format || ![hours,minutes,seconds,frames].every(Number.isInteger) ||
      hours<0 || hours>23 || minutes<0 || minutes>59 || seconds<0 || seconds>59 || frames<0 || frames>=format.nominal) return null;
  if (format.drop && minutes%10 && seconds===0 && frames<2) return null;
  const totalMinutes=hours*60+minutes;
  const dropped=format.drop ? 2*(totalMinutes-Math.floor(totalMinutes/10)) : 0;
  return ((totalMinutes*60+seconds)*format.nominal+frames-dropped)/format.actual;
}

export function parseTimecode(text,rate) {
  const found=/^(\d\d):(\d\d):(\d\d)([:;])(\d\d)$/.exec(text);
  if (!found || (found[4]===";")!==Boolean(timecodeRates[rate]?.drop)) return null;
  return timecodeSeconds({hours:Number(found[1]),minutes:Number(found[2]),seconds:Number(found[3]),frames:Number(found[5])},rate);
}

export function formatTimecode(value,rate) {
  const format=timecodeRates[rate];
  if (!format || !Number.isFinite(value) || value<0) return "–";
  let frame=Math.floor(value*format.actual+1e-7);
  if (format.drop) {
    const tens=Math.floor(frame/17982);
    const rest=frame%17982;
    frame+=18*tens+(rest>=2?2*Math.floor((rest-2)/1798):0);
  }
  const whole=Math.floor(frame/format.nominal);
  const fields=[Math.floor(whole/3600)%24,Math.floor(whole/60)%60,whole%60,frame%format.nominal].map(n=>String(n).padStart(2,"0"));
  return fields.slice(0,3).join(":")+(format.drop?";":":")+fields[3];
}

const sync=[0,0,1,1,1,1,1,1,1,1,1,1,1,1,0,1];

export function createLtcDecoder(sampleRate,rate,onFrame) {
  const format=timecodeRates[rate];
  if (!format || !Number.isFinite(sampleRate) || sampleRate<16000) throw Error("Invalid LTC sample rate or frame rate.");
  let half=sampleRate/(format.actual*160);
  const expected=half;
  const bits=[];
  let position=0,lastEdge=null,high=null,short=false,level=.02,previous=null,previousSync=null,consistent=0;
  function value(start,size) {
    let result=0;
    for (let bit=0;bit<size;bit++) result|=bits[start+bit]<<bit;
    return result;
  }
  function push(bit) {
    bits.push(bit);
    if (bits.length>80) bits.shift();
    if (bits.length<80 || !sync.every((item,i)=>bits[64+i]===item)) return;
    if (Boolean(bits[10])!==format.drop) {consistent=0;previous=null;return;}
    const digits=[value(0,4),value(16,4),value(32,4),value(48,4)];
    if (digits.some(digit=>digit>9)) {consistent=0;previous=null;return;}
    const seconds=timecodeSeconds({frames:digits[0]+10*value(8,2),seconds:digits[1]+10*value(24,3),
      minutes:digits[2]+10*value(40,3),hours:digits[3]+10*value(56,2)},rate);
    if (seconds===null) {consistent=0;previous=null;return;}
    const framesIntoDay=Math.round(seconds*format.actual);
    const receivedRate=previousSync===null?0:sampleRate/(position-previousSync);
    if (previous!==null && framesIntoDay===previous+1 && Math.abs(receivedRate-format.actual)<format.actual*.04) consistent++;
    else consistent=0;
    previous=framesIntoDay;
    previousSync=position;
    if (consistent>=1) onFrame({seconds,rate,frame:framesIntoDay});
  }
  function edge() {
    const distance=lastEdge===null?0:position-lastEdge;
    lastEdge=position;
    const ratio=distance/half;
    if (ratio<.58 || ratio>2.65) {bits.length=0;short=false;previous=null;consistent=0;return;}
    const isShort=ratio<1.46;
    const observed=distance/(isShort?1:2);
    half=Math.min(expected*1.12,Math.max(expected*.88,half*.92+observed*.08));
    if (isShort) {
      if (short) {push(1);short=false;}
      else short=true;
    } else {
      if (short) {short=false;bits.length=0;previous=null;consistent=0;}
      push(0);
    }
  }
  function ingest(samples) {
    for (const sample of samples) {
      position++;
      level=Math.max(Math.abs(sample),level*.994);
      const threshold=Math.max(.005,level*.17);
      if (sample>=threshold && high!==true) {high=true;edge();}
      else if (sample<=-threshold && high!==false) {high=false;edge();}
    }
  }
  return {ingest};
}
