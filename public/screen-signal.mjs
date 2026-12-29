// Picture of the projector or the video wall: a video input of this computer (HDMI adapter, capture card, virtual camera).
// It is only shown here. Nothing is recorded, stored or sent, and it never reaches the light by itself.

/** Where the picture is on a body, in metres: [middle, lower edge, width, height, how far in front, turned (°), part of the picture (from, share)]. */
export const screenFaces = Object.freeze({
  screen: [[0, .745, 2.6, 1.46, .03]],
  screenwide: [[0, .77, 3.86, 1.61, .036]],
  screenroll: [[0, .05, 2.3, 1.62, .05]],
  screentripod: [[0, .78, 1.6, 1.3, .06]],
  ledwall: [[0, .103, 2.484, 1.984, .046]],
  ledwallwide: [[0, .115, 3.96, 1.46, .046]],
  // Two towers show the left and the right edge of one picture.
  ledwalltower: [[-.7, .115, .46, 2.46, .046, 0, 0, .22], [.7, .115, .46, 2.46, .046, 0, .78, .22]],
  tvstand: [[0, 1.075, 1.24, .7, .076]],
  tvtwo: [[-.54, 1.13, .96, .56, .06, 8], [.54, 1.13, .96, .56, .06, -8]],
  tvcart: [[0, .98, 1.24, .7, .044]]
});
export const hasScreen = item => item?.kind === "figure" && Boolean(screenFaces[item.figure]);

/** The part of a picture (source) and the place on a face (target, 0–1) for whole pictures or filled faces. */
export function fitPicture(picture, face, {fill = false, from = 0, share = 1} = {}) {
  const source = {x: picture.width * from, y: 0, w: picture.width * share, h: picture.height}, target = {x: 0, y: 0, w: 1, h: 1};
  if (!(source.w > 0 && source.h > 0 && face.w > 0 && face.h > 0)) return null;
  const wide = source.w / source.h / (face.w / face.h);
  if (fill || share < 1) {
    if (wide > 1) { const w = source.w / wide; source.x += (source.w - w) / 2; source.w = w; } else { const h = source.h * wide; source.y += (source.h - h) / 2; source.h = h; }
  } else if (wide > 1) { target.h = 1 / wide; target.y = (1 - target.h) / 2; } else { target.w = wide; target.x = (1 - target.w) / 2; }
  return {source, target};
}

const adapters = /hdmi|capture|cam ?link|elgato|magewell|blackmagic|decklink|ultrastudio|av\.?io|epiphan|avermedia|usb ?(?:3\.\d ?)?video|usb ?digital|ms2109|macrosilicon|grabber|\bndi\b|obs|virtual|syphon|webcam video|sdi/i;
/** True for what usually brings the picture of another computer, not for the camera above the display. */
export const isAdapter = label => adapters.test(label ?? "") && !/facetime|integrated|built-?in|iphone|ipad/i.test(label ?? "");
/** Inputs in the order in which they are offered: adapters first, then cameras. */
export function sortInputs(devices) {
  return devices.filter(device => device.kind === "videoinput").map((device, index) => ({id: device.deviceId, label: device.label ?? "", adapter: isAdapter(device.label), index}))
    .sort((a, b) => b.adapter - a.adapter || a.index - b.index);
}

/**
 * Brightness (0–1) and up to three colours of a small picture (RGBA). Strong colours count more than grey; a picture
 * without colour gives white.
 */
export function pictureColors(data) {
  const bins = new Map();
  let light = 0, count = 0, white = 0;
  for (let at = 0; at < data.length; at += 4) {
    const r = data[at] / 255, g = data[at + 1] / 255, b = data[at + 2] / 255, high = Math.max(r, g, b), low = Math.min(r, g, b), span = high - low;
    light += .2126 * r + .7152 * g + .0722 * b; count++;
    if (high < .12) continue;
    if (span / high < .16) { white += high; continue; }
    const turn = high === r ? ((g - b) / span + 6) % 6 : high === g ? (b - r) / span + 2 : (r - g) / span + 4, bin = Math.round(turn * 2) % 12, weight = span * (.4 + high);
    const sum = bins.get(bin) ?? [0, 0, 0, 0];
    for (const [axis, value] of [r, g, b].entries()) sum[axis] += value * weight;
    sum[3] += weight;
    bins.set(bin, sum);
  }
  const total = [...bins.values()].reduce((sum, bin) => sum + bin[3], 0), list = [...bins.entries()].sort((a, b) => b[1][3] - a[1][3]), chosen = [];
  for (const [bin, sum] of list) {
    if (chosen.length === 3 || sum[3] < total * .08 || sum[3] < count * .004) break;
    // Neighbouring tones are one colour.
    if (chosen.some(other => Math.min((bin - other.bin + 12) % 12, (other.bin - bin + 12) % 12) < 2)) continue;
    // As light: the same tone at full strength.
    const mix = sum.slice(0, 3).map(value => value / sum[3]), top = Math.max(...mix);
    chosen.push({bin, color: mix.map(value => Math.round(value / top * 100) / 100)});
  }
  const colors = chosen.map(item => item.color);
  if (!colors.length && white > count * .03) colors.push([1, 1, 1]);
  return {light: count ? light / count : 0, colors};
}

/** Time between two pictures (ms) after the last frames of the desk took `frame` ms each. The desk goes first. */
export const pictureGap = (gap, frame) => Math.min(1500, Math.max(64, frame > 34 ? gap * 1.15 : gap * .985));

const why = error => ({
  NotAllowedError: "Der Zugriff auf Videoeingänge ist nicht erlaubt. Erlaube PGB Light die Kamera in den Systemeinstellungen unter Datenschutz und öffne das Programm neu.",
  NotFoundError: "Es wurde kein Videoeingang gefunden. Stecke den HDMI-Adapter an und suche erneut.",
  OverconstrainedError: "Dieser Videoeingang ist nicht mehr angeschlossen.",
  NotReadableError: "Der Videoeingang wird gerade von einem anderen Programm benutzt. Schließe es und versuche es erneut."
}[error?.name] ?? "Der Videoeingang lässt sich nicht öffnen. Stecke den Adapter neu an und versuche es erneut.");

const storeKey = "pgb-light-signal-v1";
/** One picture for the whole program. state: "off", "opening", "on", "lost" (unplugged, comes back by itself) or "error". */
export function createSignal({media = globalThis.navigator?.mediaDevices, storage = globalThis.localStorage, makeVideo = () => document.createElement("video"), sheet = () => document.createElement("canvas")} = {}) {
  let choice = {id: "", label: "", on: false, fill: false};
  try { const stored = JSON.parse(storage?.getItem(storeKey) ?? "null"); for (const key of ["id", "label"]) if (typeof stored?.[key] === "string") choice[key] = stored[key].slice(0, 300); for (const key of ["on", "fill"]) if (typeof stored?.[key] === "boolean") choice[key] = stored[key]; } catch { /* Starts with nothing chosen. */ }
  const save = () => { try { storage?.setItem(storeKey, JSON.stringify(choice)); } catch { /* Without storage it only counts until the program is closed. */ } };
  const listeners = new Set(), tell = () => { for (const run of [...listeners]) run(); };
  let state = "off", message = "", stream = null, video = null, attempt = 0, seen = {light: 1, colors: []}, darkSince = 0, small = null, looked = 0, drawn = -1, drawnAt = 0, calledAt = 0, slow = 16, pause = 64;
  const close = () => { attempt++; for (const track of stream?.getTracks() ?? []) { track.onended = null; track.stop(); } stream = null; if (video) { video.srcObject = null; } seen = {light: 1, colors: []}; darkSince = 0; drawn = -1; };
  const inputs = async () => media?.enumerateDevices ? sortInputs(await media.enumerateDevices()) : [];
  async function open(id) {
    close();
    const mine = attempt;
    state = "opening"; message = ""; tell();
    try {
      if (!media?.getUserMedia) throw Object.assign(Error(), {name: "NotFoundError"});
      const opened = await media.getUserMedia({audio: false, video: {...(id ? {deviceId: {exact: id}} : {}), width: {ideal: 1280}, height: {ideal: 720}, frameRate: {ideal: 25}}});
      if (mine !== attempt) { for (const track of opened.getTracks()) track.stop(); return false; }
      stream = opened;
      const [track] = stream.getVideoTracks();
      video ??= Object.assign(makeVideo(), {muted: true, playsInline: true, autoplay: true});
      video.srcObject = stream;
      track.onended = () => { if (mine !== attempt) return; close(); state = "lost"; message = "Der Videoeingang wurde getrennt. Sobald er wieder da ist, geht es von selbst weiter."; tell(); };
      Object.assign(choice, {id: track.getSettings?.().deviceId ?? id ?? "", label: track.label ?? "", on: true});
      save();
      state = "on"; tell();
      await video.play?.()?.catch?.(() => {});
      return true;
    } catch (error) {
      if (mine !== attempt) return false;
      close();
      state = "error"; message = why(error); tell();
      return false;
    }
  }
  function stop() { close(); state = "off"; message = ""; choice.on = false; save(); tell(); }
  /** The input used last, also if the system gave it a new number. */
  const known = list => list.find(item => item.id && item.id === choice.id) ?? list.find(item => item.label && item.label === choice.label) ?? null;
  media?.addEventListener?.("devicechange", async () => { if (state === "lost") { const back = known(await inputs()); if (back && state === "lost") await open(back.id); } tell(); });
  /** Looks at the picture twice a second: its colours, and whether it stays black. */
  function look(now) {
    if (now - looked < 500) return;
    looked = now;
    small ??= Object.assign(sheet(), {width: 48, height: 27});
    const paint = small.getContext("2d", {willReadFrequently: true});
    try { paint.drawImage(video, 0, 0, 48, 27); seen = pictureColors(paint.getImageData(0, 0, 48, 27).data); } catch { return; }
    const before = Boolean(darkSince && now - darkSince > 4000);
    darkSince = seen.light < .012 ? darkSince || now : 0;
    if (before !== Boolean(darkSince && now - darkSince > 4000)) tell();
  }
  return {
    get state() { return state; }, get message() { return message; }, get choice() { return {...choice}; }, get stream() { return stream; }, get colors() { return seen.colors; },
    /** The picture has been black for some seconds: protected film, standby or no cable. */
    get dark() { return state === "on" && Boolean(darkSince) && looked - darkSince > 4000; },
    get video() { return state === "on" && video?.videoWidth > 0 ? video : null; },
    get size() { return video?.videoWidth ? {width: video.videoWidth, height: video.videoHeight} : null; },
    inputs, open, stop,
    setFill(on) { choice.fill = Boolean(on); save(); tell(); },
    /** After the start of the program: goes on where it was, but only with the same input and without a question. */
    async resume() {
      if (!choice.on || state !== "off") return;
      try { const allowed = await navigator.permissions?.query?.({name: "camera"}); if (allowed && allowed.state !== "granted") return; } catch { /* Not every browser can say so. */ }
      const same = known(await inputs().catch(() => []));
      if (same) await open(same.id); else if (choice.label) { state = "lost"; message = "Der zuletzt benutzte Videoeingang ist nicht angeschlossen. Sobald er da ist, geht es von selbst weiter."; tell(); }
    },
    /** True if there is a new picture to draw: at most 15 a second, and fewer on a computer that gets slow with it. */
    fresh(now) {
      if (state !== "on" || !(video?.videoWidth > 0)) return false;
      look(now);
      const step = Math.min(500, now - calledAt);
      calledAt = now;
      pause = pictureGap(pause, slow = slow * .85 + step * .15);
      if (now - drawnAt < pause || video.currentTime === drawn) return false;
      drawnAt = now; drawn = video.currentTime;
      return true;
    },
    onChange(run) { listeners.add(run); return () => listeners.delete(run); }
  };
}
let shared = null;
export const screenSignal = () => shared ??= createSignal();
