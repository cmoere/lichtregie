/* Phone page: takes one photo and hands it to the PGB Light computer that shows the QR code. */
import {localize} from "../../public/i18n.mjs";
import {photoKinds} from "../../public/photo-envelope.mjs";

const longSide = 2400;
const status = document.querySelector("#photo-status");
const form = document.querySelector("#photo-form");
const say = text => { status.textContent = localize(text); };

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

/**
 * transport: load() → kind of the photo; send(blob, {onProgress, onSent}) hands it over. Both throw
 * errors with a message for the person. The page is the same for the internet and the local network.
 */
export async function startPhotoPage({load, send, privacy = null}) {
  let kind;
  try { kind = await load(); } catch (error) { return say(error.message); }
  if (privacy) document.querySelector("#photo-privacy").textContent = localize(privacy);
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
          await send(blob, {onProgress: (index, parts) => { status.textContent = localize(`Wird gesendet … Teil ${index + 1} von ${parts}`); }, onSent: () => say("Gesendet. Warte auf den PC …")});
          URL.revokeObjectURL(image.src);
          form.replaceChildren();
          say("Fertig. Das Foto ist am PC angekommen. Du kannst diese Seite schließen.");
        } catch (error) {
          say(error.message);
          for (const node of form.querySelectorAll("button")) node.disabled = false;
        }
      });
      form.append(image, submit, button("Neu aufnehmen", false, choose));
      say("Ist alles scharf und gut lesbar?");
    } catch (error) { choose(); say(error.message); }
  }
  choose();
}
