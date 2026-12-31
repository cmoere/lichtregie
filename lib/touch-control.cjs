"use strict";

const https = require("node:https");
const {randomBytes, timingSafeEqual, X509Certificate} = require("node:crypto");
const {networkInterfaces} = require("node:os");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const selfsigned = require("selfsigned");
const QRCode = require("qrcode");

const privateAddress = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/;
const files = {
  "/power-notices.js":["power-notices.js","text/javascript"],
  "/power-notices.css":["power-notices.css","text/css"],
  "/": ["touch-control.html", "text/html"],
  "/touch-control.js": ["touch-control.js", "text/javascript"],
  "/touch-control.css": ["touch-control.css", "text/css"]
};
const lifetime = 2 * 60 * 60 * 1000;
const failure = (message, status = 400) => Object.assign(Error(message), {status});

function choices(items, max) {
  if (!Array.isArray(items) || items.length > max) throw failure("Ungültige iPad-Freigabe.");
  const result = new Map();
  for (const item of items) {
    if (typeof item?.id !== "string" || !item.id || item.id.length > 80 ||
        typeof item.name !== "string" || !item.name.trim() || item.name.length > 80 || result.has(item.id)) {
      throw failure("Ungültige iPad-Freigabe.");
    }
    result.set(item.id, item.name);
  }
  return result;
}

function createTouchControl({canControl, readJson, addresses = () => Object.values(networkInterfaces()).flat()
  .filter(entry => !entry.internal && entry.family === "IPv4" && privateAddress.test(entry.address))
  .map(entry => entry.address), now = Date.now} = {}) {
  let panel = null;
  let opening = false;
  const localStatus = () => ({running:Boolean(panel),addresses:[...new Set(addresses())]});
  const isReady = state => canControl() && now()-state.lastPoll < 2200 && now()<state.expires;

  function write(res, status, body, type = "application/json") {
    res.writeHead(status, {"Content-Type":type+"; charset=utf-8", "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff",
      "Referrer-Policy":"no-referrer",
      "Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
    res.end(type === "application/json" ? JSON.stringify(body) : body);
  }

  async function handle(req,res,state) {
    if (panel !== state || req.headers.host !== new URL(state.origin).host ||
        (req.headers.origin && req.headers.origin !== state.origin)) return write(res,403,{error:"Ungültige Verbindung."});
    if (req.method === "GET" && Object.hasOwn(files, req.url)) {
      const [file,type] = files[req.url];
      return write(res,200,readFileSync(join(__dirname,"..","public",file)),type);
    }
    const bearer = Buffer.from(req.headers.authorization ?? "");
    const readOnly = bearer.length === state.viewer.length && timingSafeEqual(bearer,state.viewer);
    if (!readOnly && (bearer.length !== state.authorization.length ||
        !timingSafeEqual(bearer,state.authorization))) return write(res,401,{error:"Scannen Sie den aktuellen QR-Code am Lichtrechner."});
    if (req.method === "GET" && req.url === "/api/state") {
      const ready = isReady(state);
      return write(res,200,{ready,readOnly,notices:state.notices,cues:state.cues,faders:state.faders,active:state.active});
    }
    if (req.method !== "POST" || req.url !== "/api/action" || req.headers.origin !== state.origin ||
        req.headers["content-type"] !== "application/json") return write(res,404,{error:"Unbekannte Aktion."});
    if (readOnly) return write(res,403,{error:"Nur Ansicht."});
    if (!isReady(state)) return write(res,409,{error:"Der Lichtrechner hat die iPad-Steuerung pausiert."});
    const data = await readJson(req,512);
    if (panel !== state || !isReady(state)) return write(res,409,{error:"Die Freigabe ist abgelaufen."});
    const cue = data?.kind === "cue" && state.cues.some(item=>item.id===data.id);
    const fader = data?.kind === "fader" && Number.isInteger(data.value) && data.value>=0 && data.value<=100 &&
      state.faders.some(item=>item.id===data.id);
    if (!cue && !fader) return write(res,400,{error:"Dieses Bedienelement ist gerade nicht freigegeben."});
    if (state.commands.length>=16) return write(res,429,{error:"Bitte warten Sie auf den Lichtrechner."});
    state.commands.push({kind:data.kind,id:data.id,...(fader ? {value:data.value} : {}),at:now()});
    return write(res,202,{queued:true});
  }

  async function stop() {
    const current = panel;
    panel = null;
    if (current) {
      clearTimeout(current.timer);
      await new Promise(resolve=>{current.server.close(resolve); current.server.closeAllConnections();});
    }
    return localStatus();
  }

  return {
    status:localStatus,
    async start({address,cues,faders,notices}) {
      if (panel || opening) throw failure("Die iPad-Freigabe läuft bereits.",409);
      if (!addresses().includes(address) || !canControl()) throw failure("Wählen Sie die lokale Netzwerkadresse bei laufender Showausgabe.");
      const allowedCues = choices(cues,32);
      const allowedFaders = choices(faders,64);
      if (!allowedCues.size && !allowedFaders.size) throw failure("Geben Sie mindestens eine Szene oder einen Fader frei.");
      opening = true;
      try {
        const token = randomBytes(24).toString("base64url");
        const viewerToken = randomBytes(24).toString("base64url");
        const certificate = await selfsigned.generate([{name:"commonName",value:address}],{
          keyType:"ec",curve:"P-256",algorithm:"sha256",notAfterDate:new Date(now()+24*60*60*1000),
          extensions:[{name:"subjectAltName",altNames:[{type:7,ip:address}]},
            {name:"keyUsage",digitalSignature:true},{name:"extKeyUsage",serverAuth:true}]
        });
        if (!canControl()) throw failure("Die lokale Showausgabe wurde beendet.",409);
        const current = {viewer:Buffer.from("Bearer "+viewerToken),authorization:Buffer.from("Bearer "+token),allowedCues,allowedFaders,
          notices:Array.isArray(notices)?notices.slice(0,20):undefined,cues:[],faders:[],active:[],lastPoll:0,commands:[],expires:now()+lifetime};
        const server = https.createServer({key:certificate.private,cert:certificate.cert,headersTimeout:40000,keepAliveTimeout:30000,requestTimeout:45000},(req,res)=>{
          handle(req,res,current).catch(error=>{ if (!res.headersSent) write(res,error.status ?? 400,{error:"Die iPad-Anfrage konnte nicht verarbeitet werden."}); });
        });
        await new Promise((resolve,reject)=>{
          server.once("error",reject);
          server.listen(0,address,()=>{server.off("error",reject);resolve();});
        });
        current.origin = `https://${address}:${server.address().port}`;
        current.server = server;
        panel = current;
        current.timer = setTimeout(()=>void stop(),lifetime).unref();
        const url = current.origin+"/#"+token;
        const viewerUrl = current.origin+"/#"+viewerToken;
        return {...localStatus(),url,qr:await QRCode.toDataURL(url),viewerUrl,viewerQr:await QRCode.toDataURL(viewerUrl),fingerprint:new X509Certificate(certificate.cert).fingerprint256};
      } catch (error) {
        if (panel) await stop();
        throw error;
      } finally { opening = false; }
    },
    poll({ready,cues,faders,active} = {}) {
      if (!panel) return {running:false,commands:[]};
      if (!canControl() || now()>=panel.expires) return {running:false,commands:[]};
      const validCues = Array.isArray(cues) ? cues.slice(0,32).filter(id=>panel.allowedCues.has(id)) : [];
      panel.cues = validCues.map(id=>({id,name:panel.allowedCues.get(id)}));
      panel.active = Array.isArray(active) ? validCues.filter(id=>active.includes(id)) : [];
      panel.faders = Array.isArray(faders) ? faders.slice(0,64).flatMap(({id,value})=>
        panel.allowedFaders.has(id) && Number.isInteger(value) && value>=0 && value<=100 ? [{id,name:panel.allowedFaders.get(id),value}] : []) : [];
      panel.lastPoll = ready === true ? now() : 0;
      const commands = panel.commands.splice(0).filter(command=>isReady(panel) && now()-command.at<1200 &&
        (command.kind==="cue" ? validCues.includes(command.id) : panel.faders.some(item=>item.id===command.id)));
      return {running:true,commands};
    },
    stop
  };
}

module.exports = {createTouchControl};
