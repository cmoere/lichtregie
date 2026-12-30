import test from "node:test";
import assert from "node:assert/strict";
import {measure,findMarker,markerPDF,scanDimensions} from "../public/webscan.mjs";
import {importScan} from "../public/webscan-import.mjs";
const bytes=text=>new TextEncoder().encode(text).buffer;

test("WebScan: Perspektive, unbrauchbare Rahmen und Messbereiche",()=>{
  const proj=([x,y])=>({x:(400+170*x+12*y)/(1+.024*x+.05*y),y:(300+11*x+150*y)/(1+.024*x+.05*y)});
  const corners=[[0,0],[1,0],[1,1],[0,1]];
  assert.equal(measure([...corners,[-1,0],[2,4]].map(proj)).meters,.9);
  assert.equal(measure([...corners,[0,0],[20,0]].map(proj)).caution,true);
  assert.equal(measure(Array(6).fill({x:4,y:4})),null);
  assert.throws(()=>scanDimensions({width:20,depth:20,height:61}));
  assert.throws(()=>scanDimensions({width:"2",depth:20,height:3}));
  assert.match(markerPDF(),/180 180 re/);
});
test("WebScan: Rahmen mit Innenmarkierung",()=>{
  const data=new Uint8ClampedArray(200*200*4).fill(255);
  const frame={data,width:200,height:200};
  assert.equal(findMarker(frame),null);
  for(let y=10;y<=190;y++) for(let x=10;x<=190;x++){
    const d=Math.max(Math.abs(x-100),Math.abs(y-100));
    if(d>=70||d<=15)data.fill(0,(200*y+x)*4,(200*y+x)*4+3);
  }
  assert.deepEqual(findMarker(frame),[{x:10,y:10},{x:190,y:10},{x:190,y:190},{x:10,y:190}]);
});
test("WebScan: RoomPlan-Wände, Fenster und Türen in Metern",()=>{
  const surface=(x,z,w,c,s)=>({transform:[c,0,s,0,0,1,0,0,-s,0,c,0,x,2,z,1],dimensions:[w,4,0]});
  const room={walls:[surface(0,-3,10,1,0),surface(0,3,10,1,0),surface(5,0,6,0,1),surface(-5,0,6,0,1)],
    windows:[surface(2,3,1,1,0)],doors:[surface(5,1,1,0,1)]};
  const scan=importScan(bytes(JSON.stringify({rooms:[room]})),"scan.json");
  assert.deepEqual(scan.room,{width:10,depth:6,height:4});
  assert.equal(scan.objects.length,6);
  assert.equal(scan.objects.at(-1).kind,"window");
  assert.throws(()=>importScan(bytes("{}"),"bad.json"));
});
test("WebScan: OBJ in cm, PLY ASCII und Binärdaten",()=>{
  const expected={width:10,depth:6,height:4};
  assert.deepEqual(importScan(bytes("v 0 0 0\nv 1000 0 0\nv 0 600 0\nv 0 0 400"),"a.obj",{up:"z",scale:.01}).room,expected);
  const header="ply\nformat ascii 1.0\nelement vertex 4\nproperty float x\nproperty float y\nproperty float z\nend_header\n";
  assert.deepEqual(importScan(bytes(header+"0 0 0\n10 0 0\n0 0 6\n0 4 0"),"a.ply").room,expected);
  const binary=Buffer.concat([Buffer.from(header.replace("ascii","binary_little_endian")),Buffer.from(new Float32Array([0,0,0,10,0,0,0,0,6,0,4,0]).buffer)]);
  assert.deepEqual(importScan(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.length),"a.ply").room,expected);
  assert.throws(()=>importScan(bytes("v NaN 0 0"),"bad.obj"));
});
