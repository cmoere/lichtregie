/* Firebase for the public HTTPS pages (GitHub Pages). The configuration is the public web
   configuration of the "pgb-light" project; access is decided by the Firestore rules. */
import {initializeApp} from "firebase/app";
import {getFirestore} from "firebase/firestore/lite";

/* global __FIREBASE_CONFIG__ */
export const firebaseConfig = __FIREBASE_CONFIG__;
export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

export async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function gzipBase64(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

export async function gunzipBase64(value) {
  const bytes = Uint8Array.from(atob(value), char => char.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}
