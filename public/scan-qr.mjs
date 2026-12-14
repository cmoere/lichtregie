const el = (tag,text) => Object.assign(document.createElement(tag),{textContent:text ?? ""});

export function mountQrScanner({onCode}) {
  const host = el("div");
  host.className = "pgb-qr-scanner";
  const status = el("p");
  status.setAttribute("role","status");
  const video = Object.assign(el("video"),{playsInline:true,muted:true,hidden:true});
  const camera = el("button","Kamera zum Scannen starten");
  camera.type = "button";
  const load = el("label","QR-Code aus einem Bild lesen");
  const file = Object.assign(el("input"),{type:"file",accept:"image/*"});
  load.append(file);
  const manually = el("label","QR-Code, ID oder Kennung");
  const text = Object.assign(el("input"),{type:"text",maxLength:400,autocomplete:"off"});
  manually.append(text);
  const confirm = el("button","Code öffnen");
  confirm.type = "button";
  host.append(camera,load,manually,confirm,video,status);
  const canvas = el("canvas");
  const context = canvas.getContext("2d",{willReadFrequently:true});
  let stream;
  let timer;
  let generation = 0;
  let handling = false;

  function stop() {
    generation++;
    clearTimeout(timer);
    stream?.getTracks().forEach(track=>track.stop());
    stream = undefined;
    video.srcObject = null;
    video.hidden = true;
    camera.textContent = "Kamera zum Scannen starten";
  }

  function decode(image,width,height) {
    if (!width || !height || !window.jsQR) return "";
    const scale = Math.min(1,1200/Math.max(width,height));
    canvas.width = Math.max(1,Math.round(width*scale));
    canvas.height = Math.max(1,Math.round(height*scale));
    context.drawImage(image,0,0,canvas.width,canvas.height);
    return window.jsQR(context.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)?.data ?? "";
  }

  async function accept(value) {
    if (!value.trim() || handling) return;
    stop();
    text.value = value.trim();
    status.textContent = "";
    handling = true;
    try { await onCode(value.trim()); }
    catch (error) { status.textContent = error.message; }
    finally { handling = false; }
  }

  camera.addEventListener("click",async ()=>{
    if (stream) return stop();
    const current = ++generation;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.jsQR) throw Error();
      const opened = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
      if (current !== generation || !host.isConnected) return opened.getTracks().forEach(track=>track.stop());
      stream = opened;
      video.srcObject = stream;
      video.hidden = false;
      await video.play();
      camera.textContent = "Kamera ausschalten";
      status.textContent = "Halte den QR-Code vor die Kamera.";
      const frame = ()=>{
        if (current !== generation) return;
        const value = decode(video,video.videoWidth,video.videoHeight);
        if (value) void accept(value);
        else timer = setTimeout(frame,180);
      };
      frame();
    } catch {
      if (current === generation) {
        stop();
        status.textContent = "Die Kamera ist nicht verfügbar. Verwende ein QR-Bild oder gib den Code ein.";
      }
    }
  });
  file.addEventListener("change",async ()=>{
    const source = file.files[0];
    file.value = "";
    if (!source) return;
    stop();
    const current = generation;
    const url = URL.createObjectURL(source);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (current !== generation || !host.isConnected) return;
      const value = decode(image,image.naturalWidth,image.naturalHeight);
      if (value) await accept(value);
      else status.textContent = "In diesem Bild wurde kein QR-Code erkannt.";
    } catch {
      if (current === generation) status.textContent = "Das QR-Bild konnte nicht geöffnet werden.";
    } finally { URL.revokeObjectURL(url); }
  });
  confirm.addEventListener("click",()=>accept(text.value));
  text.addEventListener("keydown",event=>{
    if (event.key === "Enter") {event.preventDefault();void accept(text.value);}
  });
  return {host,stop};
}
