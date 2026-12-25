import {openLocal, sendLocal} from "./local-transport.mjs";
import {startPhotoPage} from "./photo-page.mjs";

void startPhotoPage({load: async () => (await openLocal()).kind, send: blob => sendLocal(blob, "image/jpeg"),
  privacy: "Das Foto wird auf diesem Handy verkleinert, und Standortdaten werden entfernt. Es geht über euer WLAN direkt an den PC und nicht ins Internet."});
