const maxPhotos = 3;
const maxEncoded = 390 * 1024 * 4 / 3 + 22;
const el = (tag,text) => Object.assign(document.createElement(tag),{textContent:text ?? ""});

async function preparePhoto(file) {
  if (file.size > 24 * 1024 * 1024) throw Error("Ein Foto darf vor der Verarbeitung höchstens 24 MB groß sein.");
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    try { await image.decode(); }
    catch { throw Error("Das Foto konnte nicht geöffnet werden. Wähle eine JPEG-, PNG- oder WebP-Datei."); }
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d",{alpha:false});
    for (const limit of [1500,1100,800,550]) {
      const scale = Math.min(1,limit/Math.max(image.naturalWidth,image.naturalHeight));
      canvas.width = Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height = Math.max(1,Math.round(image.naturalHeight*scale));
      context.fillStyle = "white";
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      const src = canvas.toDataURL("image/jpeg",.79);
      if (src.startsWith("data:image/jpeg;base64,") && src.length <= Math.floor(maxEncoded)-2) return src;
    }
    throw Error("Das Foto konnte nicht ausreichend komprimiert werden.");
  } finally { URL.revokeObjectURL(url); }
}

export function mountProtocolPhotos({initial=[],editable=true,onChange,onBusy,mobile=false}={}) {
  const values = initial.map(photo=>({...photo}));
  const element = el("section");
  element.className = "pgb-protocol-photos";
  const list = el("div");
  list.className = "pgb-protocol-photo-list";
  const status = el("p");
  status.setAttribute("role","status");
  const fileLabel = el("label","Fotodateien hinzufügen");
  const cameraLabel = el("label","Foto aufnehmen");
  const files = Object.assign(el("input"),{type:"file",accept:"image/*",multiple:true});
  const camera = Object.assign(el("input"),{type:"file",accept:"image/*"});
  camera.setAttribute("capture","environment");
  cameraLabel.append(camera);
  fileLabel.append(files);
  const controls = el("div");
  controls.className = "pgb-protocol-actions";
  if (editable) controls.append(fileLabel,...(mobile ? [cameraLabel] : []));
  element.append(el("h4","Fotos"),list,controls,status);
  let busy = false;

  function render() {
    list.replaceChildren(...values.map((photo,index)=>{
      const item = el("figure");
      const image = Object.assign(el("img"),{src:photo.src,alt:photo.caption || "Protokollfoto"});
      item.append(image);
      if (editable) {
        const label = el("label","Bildbeschreibung");
        const caption = Object.assign(el("input"),{type:"text",value:photo.caption,maxLength:180});
        caption.addEventListener("input",()=>{
          photo.caption = caption.value;
          image.alt = caption.value || "Protokollfoto";
          onChange?.();
        });
        label.append(caption);
        const remove = el("button","Foto entfernen");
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
    if (!values.length && !busy) list.append(el("p","Keine Fotos hinzugefügt."));
  }

  async function add(input) {
    const picked = [...input.files];
    input.value = "";
    if (!picked.length || busy) return;
    busy = true;
    onBusy?.(true);
    render();
    status.textContent = "Fotos werden vorbereitet …";
    const errors = [];
    let added = 0;
    try {
      for (const file of picked) {
        if (values.length >= maxPhotos) {
          errors.push("Füge höchstens drei Fotos hinzu.");
          break;
        }
        try {
          values.push({src:await preparePhoto(file),caption:""});
          added += 1;
        } catch (error) { errors.push(error.message); }
      }
      if (added) onChange?.();
    } finally {
      busy = false;
      status.textContent = [...new Set(errors)].join(" ");
      render();
      onBusy?.(false);
    }
  }

  files.addEventListener("change",()=>add(files));
  camera.addEventListener("change",()=>add(camera));
  render();
  return {element,values:()=>values.map(photo=>({...photo}))};
}
