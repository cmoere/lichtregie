import assert from "node:assert/strict";
import {test} from "node:test";
import {dailyTestDuration,dailyTestFrames,dailyTestPhase,dailyTestPlan,localTestDay} from "../public/daily-light-test.mjs";
import {bindDefinition} from "../public/patch-model.mjs";
import {normalizeProfile} from "../public/profile-model.mjs";

function head(extra = {}) {
  const functions = ["red","green","blue","white","dimmer","pan","tilt","strobe","reset"];
  const profile = normalizeProfile({id:"test-head",model:"Test Head",type:"moving-head",
    modes:[{id:"fixture",name:"Fixture",footprint:9,channels:functions.map((role,slot)=>({
      id:role,name:role,number:slot+1,function:role
    }))}]});
  return bindDefinition({id:"head",universe:1,start:1,channels:[],profileRef:{id:profile.id,revision:1,modeId:"fixture"},...extra},profile);
}

test("Tageslichttest spielt RGBW in 60 Sekunden und lässt Effektkanäle unverändert",()=>{
  const plan=dailyTestPlan([head()],{physical:true});
  assert.equal(plan[0].axes.length,0);
  const baseline={1:Array(512).fill(0)};
  baseline[1].splice(5,4,128,128,7,9);
  for (const [phase,elapsed] of [6000,18000,30000,42000].entries()) {
    assert.equal(dailyTestPhase(elapsed).phase,phase);
    const frame=dailyTestFrames(baseline,plan,elapsed,100)[1];
    assert.equal(frame[phase],51);
    assert.equal(frame[4],51);
    assert.deepEqual(frame.slice(5,9),[128,128,7,9]);
  }
  assert.equal(dailyTestFrames(baseline,plan,6000,0)[1][0],0);
  assert.deepEqual(dailyTestFrames(baseline,plan,dailyTestDuration,100),baseline);
  assert.equal(baseline[1][0],0);
});

test("Anlagentest bewegt nur innerhalb bestätigter Grenzen und überspringt geteilte Adressen",()=>{
  const fixture = head({movementLimits:{pan:[45,55],tilt:[45,55]}});
  const baseline={1:Array(512).fill(0)};
  baseline[1].splice(5,2,128,128);
  const plan=dailyTestPlan([fixture],{physical:true});
  for(let elapsed=48000;elapsed<60000;elapsed+=125) {
    const frame=dailyTestFrames(baseline,plan,elapsed,100)[1];
    assert.ok(frame[5]>=Math.round(255*.45) && frame[5]<=Math.round(255*.55));
    assert.ok(frame[6]>=Math.round(255*.45) && frame[6]<=Math.round(255*.55));
  }
  assert.notDeepEqual(dailyTestFrames(baseline,plan,51000,100)[1].slice(5,7),[128,128]);
  assert.deepEqual(dailyTestPlan([fixture,head({id:"other",start:3})],{physical:true}),[]);
  assert.deepEqual(dailyTestPlan([fixture],{physical:true,allowed:()=>false}),[]);
  assert.equal(localTestDay(new Date(2027,0,9,23,59)),"2027-1-9");
});
