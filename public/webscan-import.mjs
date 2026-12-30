import {scanDimensions} from "./webscan.mjs";

function invalid(){throw Error("Scan unvollständig oder Format nicht unterstützt.");}
function roomPlan(json) {
  const rooms=json?.rooms ?? [json];
  if(!Array.isArray(rooms)||!rooms.length||rooms.length>100) invalid();
  const segments=[];
  for(const room of rooms) for(const [key,kind] of [["walls","wall"],["doors","door"],["windows","window"]]){
    const entries=room?.[key]??[];
    if(!Array.isArray(entries)||entries.length>300) invalid();
    for(const entry of entries){
      const t=entry?.transform?.flat?.(),dims=entry?.dimensions;
      if(t?.length!==16 || !t.every(Number.isFinite) || !Array.isArray(dims) || !dims.every(Number.isFinite) ||
        !(dims[0]>0 && dims[1]>0) || Math.abs(Math.hypot(t[0],t[2])-1)>.05 || segments.length>=300) invalid();
      segments.push({kind,x:t[12],y:t[14],base:t[13]-dims[1]/2,w:dims[0],h:dims[1],angle:Math.atan2(t[2],t[0])});
    }
  }
  const walls=segments.filter(s=>s.kind==="wall");
  if(walls.length<3) invalid();
  const angle=walls.reduce((a,b)=>a.w>b.w?a:b).angle;
  const floor=Math.min(...walls.map(s=>s.base));
  const coords=segments.map(s=>{
    const cx=s.x*Math.cos(angle)+s.y*Math.sin(angle),cy=s.y*Math.cos(angle)-s.x*Math.sin(angle);
    const rotation=s.angle-angle,dx=Math.abs(Math.cos(rotation)*s.w/2),dy=Math.abs(Math.sin(rotation)*s.w/2);
    return {kind:s.kind,cx,cy,dx,dy,w:s.w,h:s.h,z:Math.max(0,s.base-floor),rotation:rotation*180/Math.PI};
  });
  const minX=Math.min(...coords.map(s=>s.cx-s.dx)),minY=Math.min(...coords.map(s=>s.cy-s.dy));
  const width=Math.max(...coords.map(s=>s.cx+s.dx))-minX,depth=Math.max(...coords.map(s=>s.cy+s.dy))-minY;
  const room=scanDimensions({width,depth,height:Math.max(...walls.map(s=>s.base+s.h-floor))});
  const objects=coords.map(({dx,dy,cx,cy,rotation,w,...s})=>{
    if(Math.abs(Math.cos(rotation*Math.PI/180))<.001) return {...s,cx:cx-minX,cy:cy-minY,w:.12,d:w,rotation:0};
    return {...s,cx:cx-minX,cy:cy-minY,w,d:.12,rotation};
  });
  return {room,objects};
}

function ply(buffer,point){
  const prefix=new TextDecoder().decode(buffer.slice(0,65536));
  const end=/^end_header\r?\n/m.exec(prefix);
  if(!end||!prefix.startsWith("ply")) invalid();
  const header=prefix.slice(0,end.index),start=end.index+end[0].length;
  const vertex=/^element vertex (\d+)\s*$/m.exec(header),format=/^format (\S+)/m.exec(header)?.[1];
  if(!vertex||header.indexOf("element ")!==vertex.index||Number(vertex[1])>4000000) invalid();
  const props=header.slice(vertex.index).split(/^element /m)[1].split(/\r?\n/).filter(s=>s.startsWith("property ")).map(s=>s.trim().split(/\s+/));
  const indices=["x","y","z"].map(k=>props.findIndex(p=>p[2]===k));
  if(indices.includes(-1)) invalid();
  if(format==="ascii"){
    const rows=new TextDecoder().decode(buffer.slice(start)).matchAll(/[^\r\n]+/g);
    for(let i=0;i<Number(vertex[1]);i++){
      const values=rows.next().value?.[0].trim().split(/\s+/);
      if(!values) invalid();
      point(...indices.map(k=>Number(values[k])));
    }
    return;
  }
  if(format!=="binary_little_endian" && format!=="binary_big_endian") invalid();
  const view=new DataView(buffer),little=format==="binary_little_endian";
  const types={float:"Float32",float32:"Float32",double:"Float64",float64:"Float64",int:"Int32",uint:"Uint32",short:"Int16",ushort:"Uint16",char:"Int8",uchar:"Uint8",uint8:"Uint8"};
  let stride=0;
  const fields=props.map(([,type])=>{
    const read=types[type],offset=stride;
    if(typeof read!=="string") invalid();
    stride+=Number(read.match(/\d+/)[0])/8;
    return base=>view["get"+read](base+offset,little);
  });
  if(start+stride*Number(vertex[1])>buffer.byteLength) invalid();
  for(let i=0;i<Number(vertex[1]);i++) point(...indices.map(k=>fields[k](start+i*stride)));
}

export function importScan(buffer,name,{up="y",scale=1,angle=0}={}){
  if(buffer.byteLength>64000000 || ![1,.01,.001].includes(scale) || !Number.isFinite(angle)) invalid();
  if(/\.json$/i.test(name)){
    if(buffer.byteLength>8000000) invalid();
    return roomPlan(JSON.parse(new TextDecoder().decode(buffer)));
  }
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity,n=0;
  let seed=1;
  const cos=Math.cos(angle*Math.PI/180),sin=Math.sin(angle*Math.PI/180),points=[];
  function point(a,b,c){
    if(![a,b,c].every(Number.isFinite)||++n>4000000) invalid();
    const z=up==="z"?c:b,d=up==="z"?b:c,x=a*cos-d*sin,y=a*sin+d*cos;
    x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);z0=Math.min(z,z0);z1=Math.max(z,z1);
    if(points.length<5000) points.push([x,y]);
    else {seed=(seed*16807)%2147483647;const k=Math.floor(seed*n/2147483647);if(k<5000) points[k]=[x,y];}
  }
  if(/\.ply$/i.test(name)) ply(buffer,point);
  else if(/\.obj$/i.test(name)){
    for(const m of new TextDecoder().decode(buffer).matchAll(/^[ \t]*v[ \t]+([^\r\n]+)/gm)){
      const [x,y,z]=m[1].trim().split(/\s+/,3);point(Number(x),Number(y),Number(z));
    }
  } else invalid();
  if(n<4) invalid();
  return {room:scanDimensions({width:(x1-x0)*scale,depth:(y1-y0)*scale,height:(z1-z0)*scale}),points:points.map(([x,y])=>[(x-x0)/(x1-x0),(y-y0)/(y1-y0)]),count:n};
}

if(typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope){
  self.onmessage=async({data:{file,options}})=>{
    try {self.postMessage(importScan(await file.arrayBuffer(),file.name,options));}
    catch {self.postMessage({error:true});}
  };
}
