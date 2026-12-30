"use strict";

const {isIPv4}=require("node:net");

function wledState({on,brightness,color,segment}) {
  if (typeof on!=="boolean" || !Number.isInteger(brightness) || brightness<1 || brightness>255 ||
      !Number.isInteger(segment) || segment<0 || segment>31 ||
      typeof color!=="string" || !/^#[0-9a-f]{6}$/i.test(color)) throw Error("Prüfe Segment, Farbe und Helligkeit.");
  const rgb=color.slice(1).match(/../g).map(pair=>parseInt(pair,16));
  return on ? {on,bri:brightness,seg:[{id:segment,on:true,fx:0,col:[rgb]}]} : {on:false};
}

async function sendWled(config,send=fetch) {
  const {host}=config;
  if (typeof host!=="string" || !isIPv4(host) || !/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host) ||
      /\.(0|255)$/.test(host)) throw Error("Gib die private IPv4-Adresse eines einzelnen WLED-Geräts ein.");
  const body=JSON.stringify(wledState(config));
  const result=await send("http://"+host+"/json/state",{method:"POST",body,redirect:"error",signal:AbortSignal.timeout(3000),
    headers:{"Content-Type":"application/json"}}).catch(()=>null);
  if (!result?.ok || !result.body) throw Error("WLED antwortet nicht. Prüfe IP-Adresse und Netzwerk.");
  const reader=result.body.getReader();
  let raw="";
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      if (value.length+raw.length>2048) break;
      raw+=Buffer.from(value).toString();
    }
    if (JSON.parse(raw).success===true) return {ok:true};
  } catch {} finally {await reader.cancel().catch(()=>{});}
  throw Error("Der Empfänger hat die Änderung nicht bestätigt.");
}
module.exports={sendWled,wledState};
