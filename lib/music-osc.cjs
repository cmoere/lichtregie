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

// OS2L is a TCP stream of JSON objects. Bound incomplete frames and
// ignore buttons, commands and transport changes on this tempo-only input.
function os2lStream(onBeat) {
  let frame="",depth=0,quoted=false,escaped=false;
  return chunk=>{
    for (const c of chunk) {
      if (!depth && /\s/.test(c)) continue;
      if (!depth && c!=="{" || frame.length>=8192) return false;
      frame+=c;
      if (escaped) escaped=false;
      else if (quoted && c==="\\") escaped=true;
      else if (c==='"') quoted=!quoted;
      else if (!quoted && c==="{") depth++;
      else if (!quoted && c==="}" && --depth===0) {
        let msg;
        try {msg=JSON.parse(frame);} catch {return false;}
        frame="";
        if (msg.evt==="beat" && Number.isFinite(msg.bpm) && msg.bpm>=30 && msg.bpm<=240 && Number.isSafeInteger(msg.pos) && msg.pos>=0) onBeat(msg);
      }
    }
    return true;
  };
}

function createMusicOsc({now=Date.now}={}) {
  let socket=null,client=null,port=null,tempo=null,beat=null,timeline=null;
  let tempoSource=null,timelineSource=null;
  async function stop() {
    const previous=socket;
    socket=null;port=null;tempo=beat=timeline=null;
    tempoSource=timelineSource=null;
    client?.destroy();client=null;
    if (previous) await new Promise(resolve=>previous.close(resolve));
  }
  async function start(candidate,protocol="osc") {
    if (!["osc","os2l"].includes(protocol)) throw Error("Unbekanntes Musikprotokoll.");
    if (!Number.isInteger(candidate) || candidate<1024 || candidate>65535) throw Error("Gib einen lokalen Port zwischen 1024 und 65535 ein.");
    if (socket) throw Error("Der OSC-Eingang läuft bereits.");
    if (protocol==="os2l") {
      const server=require("node:net").createServer(peer=>{
        if (socket!==server || client) return peer.destroy();
        client=peer;
        const read=os2lStream(msg=>{
          if (client!==peer) return;
          beat=now();
          tempo={value:msg.bpm,at:beat,pos:msg.pos};
        });
        peer.setEncoding("utf8");
        peer.on("data",chunk=>{if (!read(chunk)) peer.destroy();});
        peer.on("error",()=>peer.destroy());
        peer.on("close",()=>{if (client===peer) client=tempo=beat=null;});
      });
      socket=server;
      try {
        await new Promise((resolve,reject)=>{
          server.once("error",reject);
          server.listen(candidate,"127.0.0.1",()=>{server.off("error",reject);resolve();});
        });
        if (socket===server) port=candidate;
        server.on("error",()=>{if (socket===server) void stop().catch(()=>{});});
      } catch {
        if (socket===server) socket=null;
        throw Error("Der lokale TCP-Port für OS2L konnte nicht geöffnet werden.");
      }
      return;
    }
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
    return {port,bpm,...(socket?.listen ? {protocol:"os2l",connected:Boolean(client),pos:bpm ? tempo.pos : null} : {}),beatAge:beat===null?null:at-beat,position:timeline && at-timeline.at<1200?timeline.value:null};
  }
  return {start,stop,status};
}

module.exports={oscMessage,createMusicOsc,os2lStream};
