import test from "node:test";
import assert from "node:assert/strict";
import {createLtcDecoder,formatTimecode,parseTimecode,timecodeRates} from "../public/timecode.mjs";
import {localize} from "../public/i18n.mjs";
import {deviceSafetyTopicIds,deviceSafetyTopics,findSafetyTopics,safetyGuide} from "../public/safety-guide.mjs";
import {importMusicAnalysis,normalizeMusic} from "../public/music-model.mjs";

function encodedLtc(labels,rate,sampleRate) {
  const pattern=Array.from("0011111111111101",Number);
  const bytes=labels.flatMap(label=>{
    const [hour,minute,second,frame]=label.split(/[:;]/).map(Number);
    const bits=Array(80).fill(0);
    for (const [offset,digit] of [[0,frame%10],[8,Math.floor(frame/10)],[16,second%10],[24,Math.floor(second/10)],
      [32,minute%10],[40,Math.floor(minute/10)],[48,hour%10],[56,Math.floor(hour/10)]]) {
      for (let bit=0;bit<4;bit++) bits[offset+bit]=(digit>>bit)&1;
    }
    bits[10]=rate.endsWith("df")?1:0;
    bits.splice(64,16,...pattern);
    return bits;
  });
  const result=[];
  let voltage=-.29,position=0;
  const half=sampleRate/(timecodeRates[rate].actual*160);
  for (const bit of bytes) {
    voltage*=-1;
    for (let i=0;i<2;i++) {
      if (i===1 && bit) voltage*=-1;
      const end=Math.round((position+1)*half);
      while (result.length<end) result.push(voltage);
      position++;
    }
  }
  return Float32Array.from([...result,-voltage]);
}

test("SMPTE-Bildraten, Drop-frame-Grenzen und Show-Start werden exakt umgerechnet",()=>{
  assert.equal(parseTimecode("01:00:00:00","25"),3600);
  assert.equal(parseTimecode("01:00:00:25","25"),null);
  assert.equal(parseTimecode("00:01:00;00","29.97df"),null);
  assert.equal(parseTimecode("00:01:00:02","29.97df"),null);
  assert.equal(formatTimecode(parseTimecode("00:01:00;02","29.97df"),"29.97df"),"00:01:00;02");
  assert.equal(formatTimecode(parseTimecode("00:10:00;00","29.97df"),"29.97df"),"00:10:00;00");
  assert.equal(formatTimecode(parseTimecode("23:59:59;29","29.97df"),"29.97df"),"23:59:59;29");
  assert.equal(formatTimecode(null,"25"),"–");
});

test("der LTC-Decoder rastet bei fortlaufenden Frames über Audioblockgrenzen ein",()=>{
  for (const [rate,labels] of [
    ["25",["01:00:00:00","01:00:00:01","01:00:00:02","01:00:00:03","01:00:00:04"]],
    ["29.97df",["00:00:59;27","00:00:59;28","00:00:59;29","00:01:00;02","00:01:00;03"]]
  ]) {
    const seen=[];
    const decoder=createLtcDecoder(48000,rate,frame=>seen.push(formatTimecode(frame.seconds,frame.rate)));
    const sample=encodedLtc(labels,rate,48000);
    for (let offset=0;offset<sample.length;offset+=128) decoder.ingest(sample.subarray(offset,offset+128));
    assert.deepEqual(seen,labels.slice(1));
  }
  const rejected=[];
  const wrongRate=createLtcDecoder(48000,"30",frame=>rejected.push(frame));
  wrongRate.ingest(encodedLtc(["01:00:00:00","01:00:00:01","01:00:00:02","01:00:00:03"],"25",48000));
  assert.deepEqual(rejected,[]);
});

test("LTC-Quellformat und Startversatz überstehen die Projektnormalisierung",()=>{
  const project=normalizeMusic({version:1,active:"party",profiles:{party:{transport:"ltc",
    timecodeRate:"29.97df",timecodeOffset:3599.9964,ltcChannel:1}}});
  assert.equal(project.profiles.party.timecodeRate,"29.97df");
  assert.equal(project.profiles.party.ltcChannel,1);
  assert.equal(project.profiles.party.timecodeOffset,3599.9964);
  assert.deepEqual(normalizeMusic(project),project);
});

test("die Sprache lokalisiert bekannte Oberflächenmeldungen, Platzhalter und Sicherheitstexte",()=>{
  assert.equal(localize("Abbrechen","en"),"Cancel");
  assert.equal(localize("Abbrechen","de"),"Abbrechen");
  assert.equal(localize("2 konfiguriert · 1 aktiv","en"),"2 configured · 1 active");
  assert.equal(localize("Gerät „Solist #2“ hat keinen Lichtplan.","en"),"Fixture “Solist #2” has no stage plan.");
  assert.equal(localize("Philippus Gemeinde – eigene Probe #4","en"),"Philippus Gemeinde – eigene Probe #4");
  assert.ok(safetyGuide.every(item=>item.checks.length===item.english.length && item.de && item.en));
  assert.ok(deviceSafetyTopics({definition:{type:"hazer",modes:[]}},"en").includes("Fog, haze, fazers and low-lying effects"));
  assert.ok(deviceSafetyTopics({definition:{type:"moving-head",modes:[]}},"de").includes("Moving Heads, Scanner und mechanische Effekte"));
});

test("lokale Strukturanalysen liefern getrennte Vorschläge und keine Dateipfade",()=>{
  let next=0;
  const {analysis,markers}=importMusicAnalysis({
    path:"private/music/file.wav",bpm:124,beats:[2,1,1,"falsch"],downbeats:[2],
    segments:[{start:0,end:10,label:"intro"},{start:10,end:25,label:"verse"},{start:25,end:42,label:"chorus"},
      {start:42,end:43,label:"end"},{start:42,end:43,label:"unknown"}]
  },()=>String(++next));
  const stored=normalizeMusic({version:1,analysis,markers});
  assert.deepEqual(stored.analysis,{provider:"allin1",bpm:124,beats:[1,2],downbeats:[2]});
  assert.deepEqual(stored.markers.map(marker=>[marker.ref,marker.source]),[["intro","model"],["verse","model"],["chorus","model"]]);
  assert.ok(!JSON.stringify(stored).includes("private/music"));
  assert.throws(()=>importMusicAnalysis({segments:[],beats:[]}),/keine nutzbaren/);
});

test("der Leitfaden deckt alle Kapitel zweisprachig ab und filtert nach Gerät und Stichwort",()=>{
  const ids=safetyGuide.map(item=>item.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(ids.length>=24);
  assert.ok(safetyGuide.reduce((total,item)=>total+item.checks.length,0)>=95);
  assert.ok(safetyGuide.every(item=>item.checks.length===item.english.length));
  const fog=deviceSafetyTopicIds({definition:{type:"hazer",modes:[]}});
  assert.ok(fog.includes("fog-controls") && fog.includes("fire") && !fog.includes("movement"));
  assert.ok(findSafetyTopics("trockeneis").some(item=>item.id==="gas"));
  assert.ok(findSafetyTopics("dry ice",{language:"en",group:"equipment"}).some(item=>item.id==="gas"));
  assert.ok(findSafetyTopics("",{topics:fog}).every(item=>fog.includes(item.id)));
  assert.deepEqual(findSafetyTopics("zzzzzzzzzzzzz"),[]);
});
