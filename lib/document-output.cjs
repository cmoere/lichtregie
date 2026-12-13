"use strict";

const {writeFile} = require("node:fs/promises");
const {BrowserWindow,dialog} = require("electron");
const berlinDate = new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"});

function validateDocument(payload) {
  const {html,title,width,height,pageCount} = payload ?? {};
  if (typeof html !== "string" || Buffer.byteLength(html) > 24 * 1024 * 1024 ||
      !Number.isInteger(pageCount) || pageCount < 1 || pageCount > 3000 ||
      !Number.isFinite(width) || !Number.isFinite(height) || width < 5 || height < 5 || width > 1800 || height > 1800) {
    throw Error("Das Druckdokument hat ein ungültiges Format.");
  }
  const name = (typeof title === "string" ? title.trim() : "").replace(/[<>:"/\\|?*\p{Cc}]/gu,"-").slice(0,120) || "PGB-Light";
  return {html,name,width,height};
}

async function documentOutput(owner, origin, payload, mode) {
  const {html,name,width,height} = validateDocument(payload);
  let file;
  if (mode === "pdf") {
    const result = await dialog.showSaveDialog(owner,{
      title:"Druckdokument als PDF speichern",defaultPath:`PGB-Light_${name.replace(/\.pdf$/i,"")}_${berlinDate.format(new Date())}.pdf`,
      filters:[{name:"PDF",extensions:["pdf"]}]
    });
    if (result.canceled || !result.filePath) return {ok:false,canceled:true};
    file = result.filePath;
  }

  const printWindow = new BrowserWindow({show:false,webPreferences:{
    sandbox:true,contextIsolation:true,nodeIntegration:false,javascript:false,backgroundThrottling:false
  }});
  printWindow.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  printWindow.webContents.on("will-navigate",event=>event.preventDefault());
  const csp = `default-src 'none'; script-src 'none'; object-src 'none'; style-src 'unsafe-inline'; img-src data: ${origin}; base-uri 'none'; form-action 'none'`;
  const markup = /^\s*<!doctype html>/i.test(html) ? html.replace(/^\s*<!doctype html>/i,"<!doctype html>") : "<!doctype html>"+html;
  const meta = `<meta http-equiv="Content-Security-Policy" content="${csp}">`;
  const document = markup.replace("<!doctype html>","<!doctype html>"+meta);
  const target = "data:text/html;base64,"+Buffer.from(document).toString("base64");
  try {
    await printWindow.loadURL(target);
    if (mode === "pdf") {
      const pdf = await printWindow.webContents.printToPDF({printBackground:true,preferCSSPageSize:true});
      await writeFile(file,pdf);
      return {ok:true,path:file};
    }
    const pageSize = {width:Math.round(width*1000),height:Math.round(height*1000)};
    return await new Promise((resolve,reject)=>printWindow.webContents.print({pageSize,printBackground:true},(success,reason)=>{
      if (success) resolve({ok:true});
      else if (/cancel/i.test(reason)) resolve({ok:false,canceled:true});
      else reject(Error(reason || "Der Druckauftrag konnte nicht gestartet werden."));
    }));
  } finally {
    printWindow.destroy();
  }
}

module.exports = {documentOutput};
