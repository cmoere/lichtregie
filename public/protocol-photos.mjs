import {localize} from "./i18n.mjs";
import {planPhotoLimit, planPhotoSize} from "./plan-photos.mjs";

const maxEncoded = Math.floor(390 * 1024 * 4 / 3 + 20);
const el = (tag,text) => Object.assign(document.createElement(tag),{textContent:text ?? ""});

async function preparePhoto(file, maxSize) {
  if (file.size > 24 * 1024 * 1024) throw Error("Ein Foto darf vor der Verarbeitung höchstens 24 MB groß sein.");
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    try { await image.decode(); }
    catch { throw Error("Das Foto konnte nicht geöffnet werden. Wähle eine JPEG-, PNG- oder WebP-Datei."); }
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d",{alpha:false});
    const sizes = maxSize === maxEncoded ? [1500,1100,800,550] : [900,700,550,400,300,200,125];
    for (const limit of sizes) {
      const scale = Math.min(1,limit/Math.max(image.naturalWidth,image.naturalHeight));
      canvas.width = Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height = Math.max(1,Math.round(image.naturalHeight*scale));
      context.fillStyle = "white";
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      const src = canvas.toDataURL("image/jpeg",.79);
      if (src.startsWith("data:image/jpeg;base64,") && src.length <= maxSize) return src;
    }
    throw Error("Das Foto konnte nicht ausreichend komprimiert werden.");
  } finally { URL.revokeObjectURL(url); }
}

export function mountProtocolPhotos({initial=[],editable=true,onChange,onBusy,mobile=false,maxPhotos=3,maxSize=maxEncoded,plan=false}={}) {
  const values = initial.map(photo=>({...photo}));
  const element = el("section");
  element.className = "pgb-protocol-photos";
  const list = el("div");
  list.className = "pgb-protocol-photo-list";
  const status = el("p");
  status.setAttribute("role","status");
  const fileLabel = el("label",localize("Fotodateien hinzufügen"));
  const cameraLabel = el("label",localize("Foto aufnehmen"));
  const files = Object.assign(el("input"),{type:"file",accept:"image/*",multiple:true});
  const camera = Object.assign(el("input"),{type:"file",accept:"image/*"});
  camera.setAttribute("capture","environment");
  cameraLabel.append(camera);
  fileLabel.append(files);
  const controls = el("div");
  controls.className = "pgb-protocol-actions";
  if (editable) controls.append(fileLabel,...(mobile ? [cameraLabel] : []));
  element.append(...(plan ? [] : [el("h4","Fotos")]),list,controls,status);
  let busy = false, messages = [];

  function render() {
    list.replaceChildren(...values.map((photo,index)=>{
      const item = el("figure");
      const image = Object.assign(el("img"),{src:photo.src,alt:photo.caption || "Protokollfoto"});
      item.append(image);
      if (editable) {
        const label = el("label",localize("Bildbeschreibung"));
        const caption = Object.assign(el("input"),{type:"text",value:photo.caption,maxLength:180});
        caption.addEventListener(plan ? "change" : "input",()=>{
          photo.caption = caption.value;
          image.alt = caption.value || "Protokollfoto";
          onChange?.();
        });
        label.append(caption);
        const remove = el("button",localize("Foto entfernen"));
        remove.type = "button";
        remove.addEventListener("click",()=>{
          values.splice(index,1);
          render();
          onChange?.();
        });
        item.append(label,remove);
      } else if (photo.caption) {
        const caption = el("figcaption",photo.caption);
        caption.dataset.localized = "";
        item.append(caption);
      }
      return item;
    }));
    files.disabled = camera.disabled = busy || values.length >= maxPhotos;
    if (!values.length && !busy) list.append(el("p",localize("Keine Fotos hinzugefügt.")));
    if (plan) status.textContent = messages.length ? [...new Set(messages)].map(localize).join(" ")
      : busy ? localize("Fotos werden vorbereitet …") : `${values.length} / ${maxPhotos}`;
  }

  async function add(input) {
    const picked = [...input.files];
    input.value = "";
    if (!picked.length || busy) return;
    busy = true;
    messages = [];
    onBusy?.(true);
    render();
    status.textContent = "Fotos werden vorbereitet …";
    let added = 0;
    try {
      for (const file of picked) {
        if (values.length >= maxPhotos) {
          messages.push(plan ? "Pro Eintrag sind höchstens 15 Fotos möglich." : "Füge höchstens drei Fotos hinzu.");
          break;
        }
        try {
          values.push({src:await preparePhoto(file,maxSize),caption:""});
          added += 1;
        } catch (error) { messages.push(error.message); }
      }
      if (added) onChange?.();
    } finally {
      busy = false;
      status.textContent = [...new Set(messages)].map(localize).join(" ");
      render();
      onBusy?.(false);
    }
  }

  files.addEventListener("change",()=>add(files));
  camera.addEventListener("change",()=>add(camera));
  render();
  return {element,values:()=>values.map(photo=>({...photo}))};
}

export function planPhotoGallery({photos, editable, save, onBusy}) {
  const gallery = el("details");
  gallery.className = "pgb-plan-photos";
  gallery.open = Boolean(photos?.length);
  const summary = el("summary", localize("Fotos zum Eintrag"));
  const editor = mountProtocolPhotos({
    initial: photos,
    editable,
    mobile: matchMedia("(pointer: coarse)").matches,
    maxPhotos: planPhotoLimit,
    maxSize: planPhotoSize,
    plan: true,
    onBusy: busy => { gallery.setAttribute("aria-busy", String(busy)); onBusy?.(busy); },
    onChange: () => { if (gallery.isConnected) save(editor.values()); }
  });
  gallery.append(summary, editor.element);
  return gallery;
}
