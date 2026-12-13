import assert from "node:assert/strict";
import {test} from "node:test";
import {restoreProject} from "../public/show-model.mjs";
import {createPrintSources,selectPrintRows} from "../public/print-sources.mjs";

test("Arbeitsprojekte erhalten Szenentasten und drucken Veranstaltungsprotokolle nach Auswahl",()=>{
  const id="c350018c-35e4-4ca7-9e7c-26b26fc55207";
  const ignored="ca25a93c-209d-457c-a5c0-6a4ed1bc12d6";
  const eventLog={active:id,events:[{id,title:"Probe",day:"2026-02-28",responsible:"Technik"}],records:[
    {id:"98d20cdb-8270-452e-809c-42757c128181",event:id,at:"2026-06-07T08:30:25Z",type:"check",outcome:"ok",person:"Technik",description:"Dimmer geprüft"},
    {id:"954461ef-59c5-437d-ac88-ed9b40024aac",event:ignored,at:"2026-06-07T09:30:25Z",type:"fault",outcome:"open",description:"Ungültige Referenz"}
  ]};
  const restored=restoreProject({version:2,projectName:"PGB Probe",master:100,blackout:false,active:-1,fixtures:[],lights:[],
    cues:[{name:"Licht",fade:2,lights:[],tile:{span:2,height:104,color:"#43bad4",order:0}}],eventLog});
  assert.equal(restored.projectName,"PGB Probe");
  assert.equal(restored.cues[0].tile.span,2);
  assert.equal(restored.eventLog.records.length,1);
  const printSources=createPrintSources(restored,null);
  const relevant=selectPrintRows(printSources.get("checklist"),{mode:"context",context:new Set([id])});
  assert.equal(relevant[0].entries[0].values.notes,"Dimmer geprüft");
  assert.match(relevant[0].entries[0].values.date,/10:30:25/);
  assert.deepEqual(printSources.get("incidents").sections[0].entries,[]);
});
