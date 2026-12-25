/* Hands an encrypted text to the PGB Light computer through the relay and waits for its receipt. */
import {doc, getDoc, serverTimestamp, setDoc} from "firebase/firestore/lite";
import {photoToken} from "../../public/photo-envelope.mjs";
import {db, sha256} from "./firebase-web.mjs";

const partSize = 900000;
const offline = "Keine Verbindung. Prüfe die Internetverbindung des Handys und versuche es erneut.";
const sleep = time => new Promise(resolve => setTimeout(resolve, time));
const attemptId = () => [...crypto.getRandomValues(new Uint8Array(8))].map(byte => "abcdefghijklmnopqrstuvwxyz0123456789"[byte % 36]).join("");

async function sendText(id, text, {onProgress = () => {}, onSent = () => {}} = {}) {
  const head = doc(db, "pgbLightRelay", id);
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
  onSent();
  for (let round = 0; round < 40; round++) {
    await sleep(1500);
    const next = (await getDoc(head)).data();
    if (!next) throw Error("Der PC hat die Aufnahme beendet. Starte dort einen neuen QR-Code.");
    if (next.receipt) return;
    if (next.error && next.error !== before) throw Error(next.error);
  }
  throw Error("Der PC hat die Daten noch nicht abgeholt. Prüfe, ob PGB Light dort noch geöffnet und online ist.");
}

/** Opens the exchange named in the address: {id, token, open, send(text, {onProgress, onSent})}. */
export async function openRelay() {
  const token = location.hash.slice(1);
  if (!photoToken.test(token)) throw Error("Dieser Link ist unvollständig. Scanne den QR-Code am PC noch einmal.");
  const id = await sha256(token);
  let head;
  try { head = (await getDoc(doc(db, "pgbLightRelay", id))).data(); } catch { throw Error(offline); }
  if (!head || head.receipt || head.expiresAt?.toMillis() < Date.now()) throw Error("Der QR-Code ist abgelaufen oder wurde schon verwendet. Erzeuge am PC einen neuen.");
  let open = {};
  try { open = JSON.parse(head.open); } catch { /* Checked by the page. */ }
  return {id, token, open, async send(text, options) {
    // Codes come from the Firebase client; their messages are English and technical.
    try { await sendText(id, text, options); } catch (error) { throw error.code ? Error(offline) : error; }
  }};
}
