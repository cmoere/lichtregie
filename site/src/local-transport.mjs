/* Direct connection to the PGB Light computer in the same network (lib/local-exchange.cjs).
   The page comes without a certificate, so the browser's own encryption (crypto.subtle) is not
   available. Everything is sealed here with the secret from the QR code instead. */
import {gcm} from "@noble/ciphers/aes";
import {hkdf} from "@noble/hashes/hkdf";
import {sha256} from "@noble/hashes/sha2";
import {bytesToHex, concatBytes, utf8ToBytes} from "@noble/hashes/utils";

const token = location.hash.slice(1);
const lost = "Keine Verbindung zum PC. Handy und PC müssen im selben WLAN sein, und das Fenster am PC muss offen bleiben.";
const valid = /^[A-Za-z0-9_-]{43}$/.test(token);
const key = valid ? hkdf(sha256, utf8ToBytes(token), utf8ToBytes("pgb-light-wlan-v1"), utf8ToBytes("transfer"), 32) : null;
const identity = valid ? bytesToHex(sha256(utf8ToBytes(token))) : "";

function seal(direction, bytes) {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  return concatBytes(nonce, gcm(key, nonce, utf8ToBytes(direction)).encrypt(bytes));
}
const unseal = (direction, bytes) => gcm(key, bytes.subarray(0, 12), utf8ToBytes(direction)).decrypt(bytes.subarray(12));

async function ask(path, options = {}) {
  let response;
  // A phone that just woke up or changed its network needs a second try now and then.
  for (let attempt = 0; ; attempt += 1) {
    try { response = await fetch(path, {...options, headers: {...options.headers, Authorization: `Bearer ${identity}`}, signal: AbortSignal.timeout(120000)}); break; }
    catch { if (attempt >= 2) throw Error(lost); await new Promise(resolve => setTimeout(resolve, 900)); }
  }
  if (!response.ok) throw Error((await response.json().catch(() => ({}))).error || lost);
  return response;
}
export async function openLocal() {
  if (!valid) throw Error("Dieser Link ist unvollständig. Scanne den QR-Code am PC noch einmal.");
  const response = await ask("/api/open");
  try { return JSON.parse(new TextDecoder().decode(unseal("open", new Uint8Array(await response.arrayBuffer())))); }
  catch { throw Error(lost); }
}
/** body: Blob or text */
export async function sendLocal(body) {
  const bytes = typeof body === "string" ? utf8ToBytes(body) : new Uint8Array(await body.arrayBuffer());
  await ask("/api/submit", {method: "POST", headers: {"Content-Type": "application/octet-stream"}, body: seal("submit", bytes)});
}
