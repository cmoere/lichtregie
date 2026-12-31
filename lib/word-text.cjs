"use strict";
// Read only Word's main document part. No extraction to disk or external relationships.
const {Open}=require("unzipper");
const sax=require("sax");
const limit=8*1024*1024;
const wordNamespaces=new Set(["http://schemas.openxmlformats.org/wordprocessingml/2006/main","http://purl.oclc.org/ooxml/wordprocessingml/main"]);

async function wordText(bytes,signal) {
  try {
    signal?.throwIfAborted();
    if (bytes.readUInt32LE(0)!==0x04034b50) throw Error();
    const zip=await Open.buffer(bytes);
    const entries=zip.files.filter(file=>file.path==="word/document.xml");
    if (entries.length!==1 || entries[0].uncompressedSize>limit || (entries[0].flags&1)) throw Error();
    const parts=[];
    let size=0;
    for await (const chunk of entries[0].stream()) {
      signal?.throwIfAborted();
      size+=chunk.length;
      if (size>limit) throw Error();
      parts.push(chunk);
    }
    const xml=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(parts));
    if (/<!DOCTYPE/i.test(xml)) throw Error();
    const parser=sax.parser(true,{xmlns:true,strictEntities:true});
    const lines=[], tags=[];
    let body=false, deleted=0, table=0;
    parser.onopentag=node=>{
      const tag=wordNamespaces.has(node.uri) ? node.local : "";
      if ((!tags.length && tag!=="document") || tags.length>128) throw Error();
      tags.push(tag);
      if (tag==="body") body=true;
      if (tag==="del") deleted++;
      if (tag==="tc") table++;
      if (body && !deleted && (tag==="tab" || tag==="br")) lines.push(tag==="tab"?"\t":"\n");
    };
    parser.ontext=text=>{if(body && !deleted && tags.at(-1)==="t") lines.push(text);};
    parser.onclosetag=()=>{
      const tag=tags.pop();
      if(tag==="body")body=false;
      if(tag==="tc")table--;
      if(tag==="del")deleted--;
      if(!body || deleted)return;
      if(tag==="p")lines.push(table?" ":"\n");
      if(tag==="tc")lines.push("\t");
      if(tag==="tr")lines.push("\n");
    };
    parser.write(xml).close();
    const text=lines.join("").trim();
    if (!text) throw Error();
    return text;
  } catch (error) {
    if (signal?.aborted) throw error;
    throw Object.assign(Error("Das Word-Dokument enthält keinen lesbaren Haupttext oder ist zu groß."),{status:422});
  }
}
module.exports={wordText};
