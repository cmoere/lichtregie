// Source for public/qr-code.mjs (bundled with esbuild from the "qrcode" package, MIT licence):
// npx esbuild scripts/qr-entry.mjs --bundle --format=esm --minify --platform=browser --outfile=public/qr-code.mjs
import QR from "qrcode/lib/core/qrcode.js";

/** Returns {size, modules: boolean[]} for the text. */
export function qrMatrix(text, level = "M") {
  const {modules} = QR.create(text, {errorCorrectionLevel: level});
  return {size: modules.size, modules: Array.from(modules.data, value => Boolean(value))};
}
