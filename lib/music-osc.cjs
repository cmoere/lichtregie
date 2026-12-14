"use strict";

const dgram=require("node:dgram");

function oscMessage(packet) {
  if (packet.length<8 || packet.length>96 || packet.length%4) return null;
  let offset=0;
  function string() {
    const end=packet.indexOf(0,offset);
    if (end===-1) return null;
    const padded=(end+4)&~3;
    if (padded>packet.length || packet.subarray(end,padded).some(value=>value!==0)) return null;
    const result=packet.toString("ascii",offset,end);
    offset=padded;
    return result;
  }
  const address=string(),type=string();
  if (address==="/pgblight/beat" && type==="," && offset===packet.length) return {kind:"beat"};
  if (!["/pgblight/tempo","/pgblight/time"].includes(address) || ![",i",",f"].includes(type) || offset+4!==packet.length) return null;
  const value=type===",i"?packet.readInt32BE(offset):packet.readFloatBE(offset);
  if (!Number.isFinite(value)) return null;
  if (address==="/pgblight/tempo" && value>=30 && value<=240) return {kind:"tempo",value};
  if (address==="/pgblight/time" && value>=0 && value<=21600) return {kind:"time",value};
  return null;
}

function createMusicOsc({now=Date.now}={}) {
  let socket=null,port=null,tempo=null,beat=null,timeline=null;
  let tempoSource=null,timelineSource=null;
  async function stop() {
    const previous=socket;
    socket=null;port=null;tempo=beat=timeline=null;
    tempoSource=timelineSource=null;
    if (previous) await new Promise(resolve=>previous.close(resolve));
  }
  async function start(candidate) {
    if (!Number.isInteger(candidate) || candidate<1024 || candidate>65535) throw Error("Gib einen lokalen UDP-Port zwischen 1024 und 65535 ein.");
    if (socket) throw Error("Der OSC-Eingang läuft bereits.");
    const listener=dgram.createSocket("udp4");
    socket=listener;
    listener.on("message",(packet,from)=>{
      if (socket!==listener) return;
      const event=oscMessage(packet);
      if (!event) return;
      const at=now();
      const source=`${from.address}:${from.port}`;
      if (event.kind==="tempo" && (source===tempoSource || !tempo || at-tempo.at>=2300)) {
        if (source!==tempoSource) beat=null;
        tempoSource=source;
        tempo={value:event.value,at};
      }
      if (event.kind==="beat" && source===tempoSource && at-tempo.at<2300) beat=at;
      if (event.kind==="time" && (source===timelineSource || !timeline || at-timeline.at>=1200)) {
        timelineSource=source;
        timeline={value:event.value,at};
      }
    });
    try {
      await new Promise((resolve,reject)=>{
        listener.once("error",reject);
        listener.bind(candidate,"127.0.0.1",()=>{listener.off("error",reject);resolve();});
      });
      if (socket===listener) port=candidate;
      listener.on("error",()=>{if (socket===listener) void stop().catch(()=>{});});
    } catch (error) {
      if (socket===listener) {socket=null;port=null;}
      try {listener.close();} catch {}
      throw Error(error.code==="EADDRINUSE"?"Der OSC-Port ist auf diesem Computer bereits belegt.":"Der lokale OSC-Eingang konnte nicht geöffnet werden.");
    }
  }
  function status() {
    const at=now();
    const bpm=tempo && at-tempo.at<2300?tempo.value:null;
    return {port,bpm,beatAge:beat===null?null:at-beat,position:timeline && at-timeline.at<1200?timeline.value:null};
  }
  return {start,stop,status};
}

module.exports={oscMessage,createMusicOsc};
