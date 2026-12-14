"use strict";

const http = require("node:http");
const {networkInterfaces} = require("node:os");

const webPaths = new Set(["/pruefung","/inspection-page.mjs","/inspection.css","/protocol-photos.mjs",
  "/protocol-model.mjs","/i18n.mjs","/locale-en.json","/gemeinde.png"]);

function createInspectionPortal({inventory, files, readJson, respond, publicUrl, port = 4398}) {
  let publicOrigin;
  if (publicUrl) {
    try {
      const url = new URL(publicUrl);
      if (url.protocol === "https:" && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash) {
        publicOrigin = url.origin;
      }
    } catch { /* Invalid addresses are reported when the portal is started. */ }
  }
  let server;
  let starting;

  function origins() {
    const activePort = server?.address()?.port ?? port;
    const local = `http://127.0.0.1:${activePort}`;
    if (publicOrigin) return [publicOrigin,local];
    const addresses = Object.values(networkInterfaces()).flat().filter(item=>item.family==="IPv4" && !item.internal);
    return [...new Set([...addresses.map(item=>`http://${item.address}:${activePort}`),local])];
  }

  function status() {
    return {running:Boolean(server?.listening),urls:server?.listening ? origins().map(origin=>origin+"/pruefung") : []};
  }

  async function handle(req,res) {
    res.setHeader("Referrer-Policy","no-referrer");
    const allowedOrigins = origins().filter(origin=>new URL(origin).host === req.headers.host);
    if (!allowedOrigins.length) return respond(res,403,{error:"Ungültige Adresse des Prüfportals."});
    if (typeof req.url !== "string" || !req.url.startsWith("/") || req.url.startsWith("//")) return respond(res,404,{});
    const {pathname} = new URL(req.url,allowedOrigins[0]);
    if (req.method === "GET" && webPaths.has(pathname)) {
      const file = files.get(pathname);
      if (file) return respond(res,200,file.body,file.type);
    }
    if (req.method !== "POST" || pathname !== "/api/inspection") return respond(res,404,{error:"Diese Seite wurde nicht gefunden."});
    if (!allowedOrigins.includes(req.headers.origin) || !/^application\/json(?:;|$)/i.test(req.headers["content-type"] ?? "")) {
      return respond(res,403,{error:"Die Anfrage gehört nicht zu diesem Prüfportal."});
    }
    const {action,token,form} = await readJson(req,2*1024*1024);
    if (action === "open") return respond(res,200,await inventory.inspectionLink({token}));
    if (action === "submit") return respond(res,200,await inventory.submitInspection({token,form}));
    return respond(res,400,{error:"Unbekannte Aktion."});
  }

  async function start() {
    if (server?.listening) return status();
    if (starting) return starting;
    if (publicUrl && !publicOrigin) throw Error("Die öffentliche Prüf-Adresse muss eine HTTPS-Adresse ohne Pfad sein.");
    const listener = http.createServer({requestTimeout:30000,headersTimeout:10000},(req,res)=>{
      handle(req,res).catch(error=>{
        if (!res.headersSent) respond(res,error.status || 400,{error:error.status ? error.message :
          "Die Anfrage an das Prüfportal konnte nicht verarbeitet werden."});
        else res.end();
      });
    });
    starting = new Promise((resolve,reject)=>{
      const onError = error=>reject(error.code === "EADDRINUSE" ? Error("Port 4398 für das Prüfportal ist bereits belegt.") : error);
      listener.once("error",onError);
      listener.listen(port,publicOrigin ? "127.0.0.1" : "0.0.0.0",()=>{
        listener.off("error",onError);
        server = listener;
        resolve(status());
      });
    }).finally(()=>{starting=undefined;});
    return starting;
  }

  async function stop() {
    if (starting) await starting.catch(()=>{});
    if (!server) return status();
    const listener = server;
    server = undefined;
    await new Promise(resolve=>{
      listener.close(resolve);
      listener.closeAllConnections();
    });
    return status();
  }

  return {status,start,stop};
}

module.exports = {createInspectionPortal};
