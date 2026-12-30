import test from "node:test";
import assert from "node:assert/strict";
import {memories,sources,projectNotes,chatTitle,transcript} from "../public/lumi-store.mjs";
import {inspectViews} from "../public/lumi-photo.mjs";
import {botexPack} from "../public/profile-model.mjs";

test("LUMI findet passende Veranstaltungen und trennt PDF-Quellen von Chats",()=>{
  const items=[
    {kind:"note",title:"Weihnachtsgottesdienst",text:"Goldene Seitenbeleuchtung"},
    {kind:"note",title:"Ostern",text:"Grüne Altarbeleuchtung"},
    {kind:"chat",title:"Weihnachtsgottesdienst",text:"Kein Wissen"},
    {kind:"doc",title:"Technik.pdf",pages:["Inhalt","Die Kontrolllampe leuchtet grün."]}];
  assert.deepEqual(memories("Bereite den Weihnachtsgottesdienst vor",items),[items[0]]);
  assert.deepEqual(memories("Was gibt es heute?",items),[]);
  assert.deepEqual(sources("Welche Kontrolllampe?",items).map(p=>[p.page,p.name]),[[2,"Technik.pdf"]]);
});
test("LUMI unterscheidet in mehreren Fotos Modell, Spannung, Adressen und Modi",()=>{
  const views=[{text:"Botex MPX-405\n230 V 50 Hz"},{text:"DMX A001 4 CH"}];
  const result=inspectViews(views,[botexPack]);
  assert.equal(result.matches[0].profile.id,botexPack.id);
  assert.deepEqual(result.addresses,[1]);
  assert.deepEqual(result.modes,[4]);
  assert.deepEqual(result.ratings,["230 V","50 Hz"]);
  assert.equal(result.different,false);
  assert.equal(inspectViews([...views,{text:"A015 8 CH"}],[botexPack]).different,true);
});
test("LUMI berechnet aktuelle Gerätepositionen und zeigt Stromkreise",()=>{
  const rows=projectNotes({room:{width:10,depth:20,height:4},fixtures:[{name:"PAR",x:30,y:25,z:2}],project:{overlays:[{kind:"powerSocket",name:"Links",circuit:"A1",amps:16}]}});
  assert.match(rows[1][1],/3 \/ 5 \/ 2 m/);
  assert.match(rows[2][1],/Links · A1 · 16 A/);
});
test("Chatüberschrift und Export verwenden Text und keine Anhänge",()=>{
  const messages=[{question:"Test\n  Aufgabe",answer:"Ergebnis",files:["secret.pdf"]}];
  assert.equal(chatTitle(messages),"Test Aufgabe");
  assert.doesNotMatch(transcript(messages),/secret/);
  assert.match(transcript(messages),/Ergebnis/);
});
