import {ask} from "./ask-dialog.mjs";
import {uiLocale} from "./i18n.mjs";
const key = "pgb-light-brand-assets-v1";
const variants = [["color","Farbversion"],["monochrome","Monochrom"],["light","Für helle Oberfläche"],["dark","Für dunkle Oberfläche"]];
const validUrl = value => /^https?:\/\//i.test(value) && !new URL(value).username && !new URL(value).password;
const pictures = ["image/png","image/webp","image/svg+xml"];

const brandKey = value => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g,"");
const bundled = new Map(["adj","akg","allen_heath","american_dj","behringer","bose","botex","cameo","chauvet_dj","chauvet_professional","dbx","dpa","elation","enttec","etc","eurolite","godox","harley_benton","jbl","korg","ld_systems","martin","ma_lighting","neutrik","pioneer_dj","prolyte","robe","roland","sennheiser","showtec","shure","soundcraft","stairville","varytec","yamaha","zoom"].map(id=>[brandKey(id),id]));
for (const [alias,id] of [["martinprofessional","martin"],["robelighting","robe"],["elationprofessional","elation"],["etcconnect","etc"]]) bundled.set(alias,id);

export function addBrand(node,maker) {
  const logo=brandLogo(maker);
  if (logo) {
    const img=Object.assign(new Image(),{src:logo.url,alt:"",title:maker,loading:"lazy",className:"pgb-brand"});
    img.addEventListener("error",()=>img.remove(),{once:true});
    node.prepend(img);
  }
  return node;
}

let lastData, cached;
function read() {
  try {
    const raw=localStorage.getItem(key);
    if (raw===lastData && cached) return {...cached};
    const data = JSON.parse(raw) || {};
    lastData=raw;
    cached = Object.assign(Object.create(null),Object.fromEntries(Object.entries(data).filter(([,entry])=>entry && typeof entry==="object")));
    return {...cached};
  } catch { return Object.create(null); }
}
function imageData(entry) {
  return typeof entry?.url === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(entry.url) ? entry : null;
}
export function brandLogo(maker, appearance) {
  const entries = read(), name = String(maker ?? "").trim(), id=bundled.get(brandKey(name));
  const versions = entries[name] || entries[Object.keys(entries).find(item=>item.toLowerCase()===name.toLowerCase())];
  const fallback=id ? {url:"/brands/"+id+".gif",source:"https://images.static-thomann.de/pics/herstlogos/"+id+".gif"} : null;
  if (!versions) return fallback;
  const mode = appearance || document.documentElement.dataset.appearance;
  const dark = ["dark","night"].includes(mode) || (mode !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  return imageData(versions[dark?"dark":"light"]) || imageData(versions.color) || imageData(versions.monochrome) || imageData(versions[dark?"light":"dark"]) || fallback;
}
async function rasterize(file) {
  if (!file || !pictures.includes(file.type) || file.size > 2 * 1024 * 1024) throw Error("Wähle ein PNG-, WebP- oder SVG-Logo bis 2 MB.");
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    const scale = Math.min(1,360/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height = Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/png");
  } catch {
    throw Error("Das Logo konnte nicht gelesen werden.");
  } finally { URL.revokeObjectURL(url); }
}

export function editBrandAssets(container,makers,onChange) {
  const dialog = document.createElement("dialog");
  dialog.className = "lp-local-dialog pgb-brand-editor";
  dialog.setAttribute("aria-label","Herstellerlogos verwalten");
  const title = document.createElement("h2");
  title.textContent = "Herstellerlogos verwalten";
  const editor = document.createElement("form");
  const maker = document.createElement("select");
  maker.replaceChildren(...makers.map(name=>new Option(name,name)));
  const variant = document.createElement("select");
  variant.replaceChildren(...variants.map(([id,label])=>new Option(label,id)));
  const url = document.createElement("input");
  url.type = "url";
  url.required = true;
  url.maxLength = 1000;
  const license = document.createElement("input");
  license.required = true;
  license.maxLength = 180;
  const file = document.createElement("input");
  file.type = "file";
  file.accept = pictures.join(",");
  const confirmed = document.createElement("input");
  confirmed.type = "checkbox";
  confirmed.required = true;
  const status = document.createElement("p");
  status.setAttribute("role","status");
  const current = document.createElement("p");
  const actions = document.createElement("div");
  actions.className = "lp-dialog-actions";
  const save = document.createElement("button");
  save.textContent = "Logo speichern";
  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "Variante entfernen";
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Schließen";
  close.addEventListener("click",()=>dialog.close());
  function field(text,control) {
    const label = document.createElement("label");
    label.textContent = text;
    control.setAttribute("aria-label",text);
    label.append(control);
    return label;
  }
  function showState() {
    const entry = imageData(read()[maker.value]?.[variant.value]);
    url.value = entry?.source || "";
    license.value = entry?.license || "";
    file.value = "";
    confirmed.checked = false;
    current.textContent = entry ? "Geändert am "+new Date(entry.updatedAt).toLocaleDateString(uiLocale) : "Für diese Variante ist kein Logo hinterlegt.";
    remove.disabled = !entry;
  }
  maker.addEventListener("change",showState);
  variant.addEventListener("change",showState);
  remove.addEventListener("click",async()=>{
    if (!await ask("Diese Logovariante entfernen?")) return;
    try {
      const brand = read();
      delete brand[maker.value][variant.value];
      localStorage.setItem(key,JSON.stringify(brand));
      showState();
      onChange();
    } catch { status.textContent = "Die Logovariante konnte nicht entfernt werden."; }
  });
  editor.addEventListener("submit",async event=>{
    event.preventDefault();
    const manufacturer = maker.value;
    const style = variant.value;
    const source = url.value.trim();
    const usage = license.value.trim();
    save.disabled = true;
    try {
      if (!validUrl(source) || !usage) throw Error("Gib die Herstellerquelle und eine Nutzungsfreigabe an.");
      const raster = file.files[0] ? await rasterize(file.files[0]) : imageData(read()[manufacturer]?.[style])?.url;
      if (!raster) throw Error("Wähle eine Logodatei.");
      const logos = read();
      logos[manufacturer] = {...logos[manufacturer],[style]:{url:raster,source,license:usage,updatedAt:new Date().toISOString()}};
      localStorage.setItem(key,JSON.stringify(logos));
      showState();
      status.textContent = "Logo lokal gespeichert.";
      onChange();
    } catch (error) {
      status.textContent = error.name==="QuotaExceededError" ? "Der lokale Speicher ist voll." : error.message;
    } finally { save.disabled = false; }
  });
  actions.append(remove,close,save);
  editor.append(title,field("Hersteller für Logo",maker),field("Logovariante",variant),field("Quelle (URL)",url),field("Lizenz oder Freigabe",license),
    field("Logodatei",file),field("Ich habe die Nutzungsberechtigung",confirmed),current,status,actions);
  dialog.append(editor);
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  container.append(dialog);
  showState();
  dialog.showModal();
}
