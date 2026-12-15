"use strict";
// Helper process for text recognition (tesseract.js), started by document-reader.cjs.
const {ocrImageInline} = require("./document-reader.cjs");

process.on("message", async ({id, data}) => {
  try {
    const text = await ocrImageInline(Buffer.from(data, "base64"));
    process.send({id, text});
  } catch (error) {
    process.send({id, error: error.message || "Die Texterkennung ist fehlgeschlagen."});
  }
});
process.on("disconnect", () => process.exit(0));
