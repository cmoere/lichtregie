/* https://cmoere.github.io/lichtregie/foto/ – the photo is encrypted with the secret from the QR code
   and travels through the relay. The secret stays in the address: phones may reload the page. */
import {photoKinds, sealPhoto} from "../../public/photo-envelope.mjs";
import {openRelay} from "./relay-send.mjs";
import {startPhotoPage} from "./photo-page.mjs";

let relay;
void startPhotoPage({
  async load() {
    relay = await openRelay();
    return Object.hasOwn(photoKinds, relay.open.kind) ? relay.open.kind : "photo";
  },
  send: async (blob, options) => relay.send(await sealPhoto(relay.token, new Uint8Array(await blob.arrayBuffer())), options)
});
