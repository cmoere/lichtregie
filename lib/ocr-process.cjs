"use strict";
// Helper process for text recognition (tesseract.js), started by document-reader.cjs.
const {ocrImageInline} = require("./document-reader.cjs");

// Electron utilityProcess uses process.parentPort, a plain Node child uses process.send.
const port = process.parentPort;
const reply = message => port ? port.postMessage(message) : process.send(message);
const receive = handler => port ? port.on("message", event => handler(event.data)) : process.on("message", handler);

receive(async ({id, data, words}) => {
  try {
    const text = await ocrImageInline(Buffer.from(data, "base64"), {words});
    reply({id, text});
  } catch (error) {
    reply({id, error: error.message || "Die Texterkennung ist fehlgeschlagen."});
  }
});
process.on("disconnect", () => process.exit(0));
