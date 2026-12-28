// Encrypted photo transfer between the phone page and the PGB Light computer. The secret is the
// link token: it stays in the address fragment (never sent to a server). The relay only sees the
// SHA-256 of the token and AES-256-GCM ciphertext. Runs in the browser and in Node.js.
const encoder = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;
export const photoLimit = 6 * 1024 * 1024;
export const photoToken = /^[A-Za-z0-9_-]{43}$/;
export const photoKinds = Object.freeze({
  plan: "Grundriss", profile: "DMX-Tabelle oder Typenschild", assistant: "Bild für den KI-Assistenten", protocol: "Foto für das Protokoll",
  nameplate: "Typenschild", display: "DMX-Anzeige am Gerät", order: "Gottesdienstablauf", logo: "Logo", photo: "Foto", stage: "Foto der Bühne"
});

const toBase64 = bytes => {
  let text = "";
  for (let index = 0; index < bytes.length; index += 0x8000) text += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(text);
};
const fromBase64 = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));

async function keyFrom(token, usage, info = "photo") {
  if (!photoToken.test(token)) throw Error("Der Foto-Link ist ungültig.");
  const material = await subtle().importKey("raw", encoder.encode(token), "HKDF", false, ["deriveKey"]);
  return subtle().deriveKey({name: "HKDF", hash: "SHA-256", salt: encoder.encode("pgb-light-foto-v1"), info: encoder.encode(info)},
    material, {name: "AES-GCM", length: 256}, false, [usage]);
}

export async function sealPhoto(token, bytes) {
  if (!bytes.length || bytes.length > photoLimit) throw Error("Das Foto ist zu groß.");
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = await subtle().encrypt({name: "AES-GCM", iv}, await keyFrom(token, "encrypt"), bytes);
  return JSON.stringify({v: 1, iv: toBase64(iv), data: toBase64(new Uint8Array(data))});
}

/** Encrypted text, used for the stage plan that is edited in the browser and for the sign-in on the web. */
export async function sealText(token, text, use = "plan") {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = await subtle().encrypt({name: "AES-GCM", iv}, await keyFrom(token, "encrypt", use), encoder.encode(text));
  return JSON.stringify({v: 1, iv: toBase64(iv), data: toBase64(new Uint8Array(data))});
}
export async function openText(token, sealed, use = "plan") {
  try {
    const {v, iv, data} = JSON.parse(sealed);
    if (v !== 1 || typeof iv !== "string" || typeof data !== "string" || data.length > 800000) throw Error();
    return new TextDecoder().decode(await subtle().decrypt({name: "AES-GCM", iv: fromBase64(iv)}, await keyFrom(token, "decrypt", use), fromBase64(data)));
  } catch { throw Error("Der Plan konnte nicht entschlüsselt werden. Bitte erneut übertragen."); }
}

/** Decrypts and checks a transferred photo; only JPEG images are accepted. */
export async function openPhoto(token, text) {
  let bytes;
  try {
    const {v, iv, data} = JSON.parse(text);
    if (v !== 1 || typeof iv !== "string" || typeof data !== "string" || data.length > photoLimit * 1.4) throw Error();
    bytes = new Uint8Array(await subtle().decrypt({name: "AES-GCM", iv: fromBase64(iv)}, await keyFrom(token, "decrypt"), fromBase64(data)));
  } catch { throw Error("Das Foto konnte nicht entschlüsselt werden. Bitte erneut aufnehmen."); }
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw Error("Die übertragene Datei ist kein Foto.");
  return bytes;
}
