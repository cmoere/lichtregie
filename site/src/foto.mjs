/* Phone page https://cmoere.github.io/lichtregie/foto/ – takes one photo and hands it, encrypted
   with the secret from the QR code, to the PGB Light computer that shows the code. */
import {doc, getDoc, serverTimestamp, setDoc} from "firebase/firestore/lite";
import {localize} from "../../public/i18n.mjs";
import {photoKinds, photoToken, sealPhoto} from "../../public/photo-envelope.mjs";
import {db, sha256} from "./firebase-web.mjs";

const partSize = 900000;
const longSide = 2400;
const token = location.hash.slice(1);
const status = document.querySelector("#photo-status");
const form = document.querySelector("#photo-form");
const say = text => { status.textContent = localize(text); };
const sleep = time => new Promise(resolve => setTimeout(resolve, time));
const attemptId = () => [...crypto.getRandomValues(new Uint8Array(8))].map(byte => "abcdefghijklmnopqrstuvwxyz0123456789"[byte % 36]).join("");
const offline = "Keine Verbindung. Prüfe die Internetverbindung des Handys und versuche es erneut.";
// The secret stays in the address: phones may reload the page after the camera was open.

/** Smaller JPEG without location or camera data; keeps small print readable. */
async function prepare(file) {
  let bitmap;
  try { bitmap = await createImageBitmap(file, {imageOrientation: "from-image"}); }
  catch { throw Error("Das Foto konnte nicht geöffnet werden. Bitte noch einmal aufnehmen."); }
  const scale = Math.min(1, longSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.86, 0.7, 0.5]) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= 5 * 1024 * 1024) return blob;
  }
  throw Error("Das Foto ist zu groß. Bitte noch einmal aufnehmen.");
}

async function send(id, blob, onProgress) {
  const head = doc(db, "pgbLightRelay", id);
  const text = await sealPhoto(token, new Uint8Array(await blob.arrayBuffer()));
  const parts = Math.ceil(text.length / partSize);
  const attempt = attemptId();
  const before = (await getDoc(head)).data()?.error ?? null;
  for (let index = 0; index < parts; index++) {
    onProgress(index, parts);
    await setDoc(doc(db, "pgbLightRelay", id, "parts", `${attempt}-${index}`), {data: text.slice(index * partSize, (index + 1) * partSize)});
  }
  try { await setDoc(doc(db, "pgbLightRelay", id, "submission", "current"), {parts, attempt, sha256: await sha256(text), createdAt: serverTimestamp()}); }
  // Denied: an earlier attempt already arrived and is waiting for the computer.
  catch (error) { if (!/permission-denied/.test(error.code || "")) throw error; }
  say("Gesendet. Warte auf den PC …");
  for (let round = 0; round < 40; round++) {
    await sleep(1500);
    const next = (await getDoc(head)).data();
    if (!next) throw Error("Der PC hat die Aufnahme beendet. Starte dort einen neuen QR-Code.");
    if (next.receipt) return;
    if (next.error && next.error !== before) throw Error(next.error);
  }
  throw Error("Der PC hat das Foto noch nicht abgeholt. Prüfe, ob PGB Light dort noch geöffnet und online ist.");
}

function picker(label, camera, onPick) {
  const wrap = document.createElement("label");
  wrap.className = "photo-pick" + (camera ? " primary" : "");
  const input = Object.assign(document.createElement("input"), {type: "file", accept: "image/*"});
  if (camera) input.setAttribute("capture", "environment");
  input.addEventListener("change", () => { const file = input.files[0]; input.value = ""; if (file) onPick(file); });
  wrap.append(document.createTextNode(localize(label)), input);
  return wrap;
}
const button = (label, primary, run) => {
  const node = Object.assign(document.createElement("button"), {type: "button", textContent: localize(label), className: primary ? "primary" : ""});
  node.addEventListener("click", run);
  return node;
};

async function start() {
  if (!photoToken.test(token)) return say("Dieser Link ist unvollständig. Scanne den QR-Code am PC noch einmal.");
  const id = await sha256(token);
  let data;
  try { data = (await getDoc(doc(db, "pgbLightRelay", id))).data(); }
  catch { return say(offline); }
  if (!data || data.receipt || data.expiresAt?.toMillis() < Date.now()) return say("Der QR-Code ist abgelaufen oder wurde schon verwendet. Erzeuge am PC einen neuen.");
  let kind = "photo";
  try { kind = JSON.parse(data.open).kind; } catch { /* Shown as a general photo. */ }
  document.querySelector("#photo-privacy").hidden = false;

  function choose() {
    say(`Motiv: ${localize(photoKinds[Object.hasOwn(photoKinds, kind) ? kind : "photo"])}`);
    form.replaceChildren(picker("Foto aufnehmen", true, review), picker("Aus der Galerie wählen", false, review));
  }
  async function review(file) {
    say("Foto wird vorbereitet …");
    form.replaceChildren();
    try {
      const blob = await prepare(file);
      const image = Object.assign(new Image(), {src: URL.createObjectURL(blob), alt: localize("Vorschau des Fotos")});
      const submit = button("An den PC senden", true, async () => {
        for (const node of form.querySelectorAll("button")) node.disabled = true;
        try {
          await send(id, blob, (index, parts) => { status.textContent = localize(`Wird gesendet … Teil ${index + 1} von ${parts}`); });
          URL.revokeObjectURL(image.src);
          form.replaceChildren();
          say("Fertig. Das Foto ist am PC angekommen. Du kannst diese Seite schließen.");
        } catch (error) {
          say(error.code ? offline : error.message);
          for (const node of form.querySelectorAll("button")) node.disabled = false;
        }
      });
      form.append(image, submit, button("Neu aufnehmen", false, choose));
      say("Ist alles scharf und gut lesbar?");
    } catch (error) { choose(); say(error.message); }
  }
  choose();
}
void start();
