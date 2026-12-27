import english from "./locale-en.json" with {type:"json"};

const preference="pgb-light-language";
const attributes=["title","aria-label","placeholder","alt"];
const marker=/\[#(\d+)#\]/g;
const escapePattern=value=>value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const normal=value=>value.replace(/\s+/gu," ").trim();
const byStart=new Map();
const memo=new Map();
const literalKey=Object.hasOwn;

function storedLanguage() {
  try {
    if (globalThis.location?.pathname === "/pruefung") return new URLSearchParams(location.search).get("lang") === "en" ? "en" : "de";
    // Pages opened by QR code in the local network start in the language of the lighting computer.
    if (/^\/(?:foto|planen)\/$/.test(globalThis.location?.pathname ?? "") && new URLSearchParams(location.search).get("lang") === "en" &&
      !globalThis.localStorage?.getItem(preference)) globalThis.localStorage?.setItem(preference,"en");
    return globalThis.localStorage?.getItem(preference)==="en"?"en":"de";
  }
  catch {return "de";}
}
export const uiLanguage=storedLanguage();
export const uiLocale=uiLanguage==="en"?"en-GB":"de-DE";
export function saveLanguage(language) {
  globalThis.localStorage?.setItem(preference,language==="en"?"en":"de");
}

for (const [source,translated] of Object.entries(english)) {
  const tokens=[...source.matchAll(marker)];
  if (!tokens.length) continue;
  let at=0,pattern="";
  for (const token of tokens) {
    pattern+=escapePattern(source.slice(at,token.index))+"(.+?)";
    at=token.index+token[0].length;
  }
  const fixed=source.replace(marker,"").trim();
  if (fixed.length<4) continue;
  const start=source.startsWith("[#")?"":source[0];
  const items=byStart.get(start) || [];
  items.push({pattern:new RegExp("^"+pattern+escapePattern(source.slice(at))+"$"),translated,
    tokens:tokens.map(token=>token[1]),fixed:fixed.length});
  byStart.set(start,items);
}
for (const list of byStart.values()) list.sort((a,b)=>b.fixed-a.fixed);

/** English for exactly this text, without the patterns for texts with changing parts; null if there is none. */
export const exactText=value=>uiLanguage==="en" && literalKey(english,normal(value)) ? english[normal(value)] : null;
export function localize(value,language=uiLanguage) {
  if (language!=="en" || typeof value!=="string" || !value || value.length>1800 || !/[A-Za-zÄÖÜäöüß]/.test(value)) return value;
  const source=normal(value);
  let translated=memo.get(source);
  if (translated===undefined) {
    translated=literalKey(english,source)?english[source]:null;
    if (!translated) {
      for (const items of [byStart.get(source[0]),byStart.get("")]) {
        for (const candidate of items || []) {
          const match=candidate.pattern.exec(source);
          if (!match) continue;
          translated=candidate.translated.replace(marker,(_,key)=>match[candidate.tokens.indexOf(key)+1]);
          break;
        }
        if (translated) break;
      }
    }
    if (memo.size>=4000) memo.clear();
    memo.set(source,translated ?? null);
  }
  if (!translated) return value;
  return (value.match(/^\s*/u)?.[0] || "")+translated+(value.match(/\s*$/u)?.[0] || "");
}

const skip="script,style,pre,code,textarea,[contenteditable=true],[data-localized],.pgb-scene-name,[data-project-title],[data-installation-title]";
const displayed=new WeakMap();
function localizeNode(node) {
  if (node.nodeType===3) {
    const parent=node.parentElement;
    if (!parent || parent.closest(skip) || displayed.get(node)===node.nodeValue) return;
    const value=localize(node.nodeValue);
    if (value===node.nodeValue) return;
    if (parent.tagName==="OPTION" && !parent.hasAttribute("value")) parent.setAttribute("value",parent.value);
    displayed.set(node,value);
    node.nodeValue=value;
    return;
  }
  if (node.nodeType!==1 || node.closest(skip)) return;
  for (const key of attributes) {
    const value=node.getAttribute(key);
    if (value===null) continue;
    const next=localize(value);
    if (value!==next) node.setAttribute(key,next);
  }
}

export function localizeTree(root,subtree=true) {
  if (uiLanguage!=="en" || !root) return;
  localizeNode(root);
  if (!subtree || ![1,9,11].includes(root.nodeType)) return;
  const walker=(root.ownerDocument || root).createTreeWalker(root,5);
  for (let node=walker.nextNode();node;node=walker.nextNode()) localizeNode(node);
}

export function startLocalization(document) {
  document.documentElement.lang=uiLanguage;
  if (uiLanguage!=="en") return;
  localizeTree(document.documentElement);
  const observer=new MutationObserver(records=>{
    for (const record of records) {
      if (record.type==="childList") for (const node of record.addedNodes) localizeTree(node);
      else localizeTree(record.target,false);
    }
  });
  observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
  for (const method of ["alert","confirm","prompt"]) {
    const native=window[method].bind(window);
    window[method]=(message,...rest)=>native(localize(message),...rest);
  }
}
