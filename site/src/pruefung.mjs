/* Phone inspection page on https://cmoere.github.io/lichtregie/pruefung/ – the protocol is
   relayed through Firebase to the PGB Light computer that issued the link. */
import {doc, getDoc, serverTimestamp, setDoc} from "firebase/firestore/lite";
import {runInspection} from "../../public/inspection-page.mjs";
import {localize} from "../../public/i18n.mjs";
import {db, sha256} from "./firebase-web.mjs";

const partSize = 900000;
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const attemptId = () => [...crypto.getRandomValues(new Uint8Array(6))].map(byte => "abcdefghijklmnopqrstuvwxyz0123456789"[byte % 36]).join("").padEnd(8, "x").slice(0, 8);

async function relay(token, action, form) {
  const id = await sha256(token);
  const head = doc(db, "pgbLightRelay", id);
  let snapshot;
  try { snapshot = await getDoc(head); }
  catch { throw Error(localize("Keine Verbindung. Prüfe die Internetverbindung des Handys und lade die Seite neu.")); }
  if (!snapshot.exists()) throw Error(localize("Der Prüf-Link ist ungültig, abgelaufen oder wurde widerrufen. Lass dir einen neuen Link geben."));
  const data = snapshot.data();
  if (action === "open") {
    if (data.receipt) return {receipt: JSON.parse(data.receipt)};
    if (data.expiresAt?.toMillis() < Date.now()) throw Error(localize("Der Prüf-Link ist abgelaufen. Lass dir einen neuen Link geben."));
    return JSON.parse(data.open);
  }
  const text = JSON.stringify(form);
  const parts = Math.ceil(text.length / partSize);
  if (parts > 10) throw Error(localize("Das Protokoll ist zu groß. Bitte weniger Fotos anhängen."));
  const attempt = attemptId();
  for (let index = 0; index < parts; index++) {
    await setDoc(doc(db, "pgbLightRelay", id, "parts", `${attempt}-${index}`), {data: text.slice(index * partSize, (index + 1) * partSize)});
  }
  await setDoc(doc(db, "pgbLightRelay", id, "submission", "current"), {parts, attempt, sha256: await sha256(text), createdAt: serverTimestamp()});
  const started = Date.now();
  while (Date.now() - started < 90000) {
    await sleep(2500);
    const next = (await getDoc(head)).data();
    if (!next) break;
    if (next.receipt) return JSON.parse(next.receipt);
    if (next.error && next.error !== data.error) throw Error(next.error);
  }
  return {id: localize("übermittelt – PGB Light übernimmt es, sobald der Lichtregie-Rechner online ist")};
}

runInspection({send: (action, token, form) => relay(token, action, form)});

// Leaving by the menu asks first when something was entered and not sent yet.
let entered = false;
document.querySelector("#inspection-form").addEventListener("input", () => { entered = true; });
addEventListener("beforeunload", event => { if (entered && !document.querySelector(".inspection-receipt")) event.preventDefault(); });
