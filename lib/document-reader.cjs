"use strict";
// Reads PDF text (pdf.js) and image text (tesseract.js, German + English) in pure JavaScript,
// so PGB Light needs no extra programs such as poppler or Tesseract on the computer.
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const unpacked = file => file.replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`);
const packageDir = name => unpacked(path.dirname(require.resolve(`${name}/package.json`)));

let pdfjsPromise = null;
function pdfjs() {
  pdfjsPromise ??= import("pdfjs-dist/legacy/build/pdf.mjs");
  return pdfjsPromise;
}

// Rebuild reading order like `pdftotext -layout`: one line per text row, columns separated by
// two or more spaces so DMX tables stay recognisable (channel · function · value range).
function layoutText(items) {
  const rows = [];
  for (const item of items) {
    if (typeof item.str !== "string" || !item.str.trim()) continue;
    const [, , , , x, y] = item.transform;
    const height = Math.abs(item.transform[3]) || item.height || 10;
    let row = rows.find(entry => Math.abs(entry.y - y) <= Math.max(2, Math.min(entry.height, height) * 0.45));
    if (!row) rows.push(row = {y, height, items: []});
    row.items.push({x, width: item.width || item.str.length * height * 0.5, text: item.str, height});
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map(row => {
    row.items.sort((a, b) => a.x - b.x);
    let line = "";
    let end = null;
    for (const item of row.items) {
      if (end !== null) {
        const gap = item.x - end;
        const space = Math.max(1, item.height * 0.28);
        line += gap > space * 3 ? "   " : gap > space * 0.6 || /\S$/.test(line) && /^\S/.test(item.text) && gap > 0.5 ? " " : "";
      }
      line += item.text;
      end = item.x + item.width;
    }
    return line.replace(/[ \t]+$/g, "");
  }).join("\n");
}

async function pdfPages(bytes, {signal, maxPages = 256} = {}) {
  const {getDocument} = await pdfjs();
  // pdf.js expects forward slashes and a trailing slash, also on Windows.
  const dir = packageDir("pdfjs-dist").split(path.sep).join("/");
  const task = getDocument({data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: false, disableFontFace: true,
    cMapUrl: `${dir}/cmaps/`, cMapPacked: true, standardFontDataUrl: `${dir}/standard_fonts/`, verbosity: 0});
  const abort = () => task.destroy();
  signal?.addEventListener("abort", abort, {once: true});
  try {
    const document = await task.promise;
    if (document.numPages > maxPages) throw Object.assign(new Error("Das PDF enthält zu viele Seiten. Teile es in kleinere Abschnitte."), {status: 413});
    const pages = [];
    for (let number = 1; number <= document.numPages; number++) {
      signal?.throwIfAborted();
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      pages.push(layoutText(content.items));
      page.cleanup();
    }
    await task.destroy();
    return pages;
  } catch (error) {
    signal?.throwIfAborted();
    if (error.status) throw error;
    if (process.env.PGB_DEBUG_PDF) console.error(error);
    if (error?.name === "PasswordException") throw Object.assign(new Error("Das PDF ist mit einem Passwort geschützt."), {status: 422});
    throw Object.assign(new Error("Das PDF konnte nicht gelesen werden. Prüfe, ob es beschädigt ist."), {status: 422});
  } finally {
    signal?.removeEventListener("abort", abort);
  }
}

let ocrData = null;
async function ocrLanguageDir() {
  if (ocrData) return ocrData;
  const target = path.join(os.tmpdir(), "pgb-light-ocr-4.0.0_best_int");
  await fsp.mkdir(target, {recursive: true});
  for (const language of ["deu", "eng"]) {
    const source = path.join(packageDir(`@tesseract.js-data/${language}`), "4.0.0_best_int", `${language}.traineddata.gz`);
    const file = path.join(target, `${language}.traineddata.gz`);
    const size = fs.statSync(source).size;
    if (!fs.existsSync(file) || fs.statSync(file).size !== size) await fsp.copyFile(source, file);
  }
  ocrData = target;
  return target;
}

let ocrWorker = null;
let ocrIdle = null;
// Runs tesseract.js in this process. ocrImage() below calls it in a separate helper process,
// so a slow or stuck recognition can never block PGB Light (or the DMX output).
async function ocrImageInline(bytes, {signal, words = false} = {}) {
  signal?.throwIfAborted();
  clearTimeout(ocrIdle);
  if (!ocrWorker) {
    const {createWorker} = require("tesseract.js");
    const langPath = await ocrLanguageDir();
    ocrWorker = createWorker(["deu", "eng"], 1, {langPath, gzip: true, cachePath: path.join(os.tmpdir(), "pgb-light-ocr-cache"),
      corePath: packageDir("tesseract.js-core"), workerPath: unpacked(require.resolve("tesseract.js/src/worker-script/node/index.js")),
      logger: () => {}, errorHandler: () => {}});
  }
  const worker = await ocrWorker;
  try {
    // Plans, name plates and displays have scattered words ("11"), documents are read as a column ("4").
    await worker.setParameters({tessedit_pageseg_mode: words ? "11" : "4", preserve_interword_spaces: "1"});
    const result = await worker.recognize(Buffer.from(bytes), {}, words ? {text: true, blocks: true} : {text: true});
    signal?.throwIfAborted();
    if (words) {
      const found = (result.data.blocks ?? []).flatMap(block => block.paragraphs).flatMap(paragraph => paragraph.lines).flatMap(line => line.words)
        .filter(word => word.confidence >= 40 && /[\p{L}\p{N}]/u.test(word.text)).slice(0, 400)
        .map(({text, confidence, bbox}) => ({text, confidence: Math.round(confidence), ...bbox}));
      return {text: (result.data.text || "").replace(/\n{2,}/g, "\n").trim(), words: found};
    }
    return (result.data.text || "").replace(/ {3,}/g, "   ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  } finally {
    ocrIdle = setTimeout(async () => {
      const current = ocrWorker;
      ocrWorker = null;
      if (current) (await current).terminate().catch(() => {});
    }, 60_000);
    ocrIdle.unref?.();
  }
}

let helper = null;
let helperIdle = null;
let helperLog = "";
let requestId = 0;
const pending = new Map();
function ocrHelper() {
  if (helper) return helper;
  const script = path.join(__dirname, "ocr-process.cjs");
  // In the desktop app use Electron's utilityProcess (works even when "run as node" is switched off).
  const electronMain = process.type === "browser";
  if (electronMain) {
    const {utilityProcess} = require("electron");
    const child = utilityProcess.fork(script, [], {serviceName: "PGB Light Texterkennung", stdio: "pipe"});
    child.stderr?.on("data", chunk => { helperLog = (helperLog + chunk).slice(-2000); });
    child.stdout?.on("data", chunk => { helperLog = (helperLog + chunk).slice(-2000); });
    helper = {
      send: message => child.postMessage(message),
      kill: () => child.kill(),
      on: (event, listener) => child.on(event, listener),
    };
  } else {
    const {fork} = require("node:child_process");
    helper = fork(script, [], {stdio: ["ignore", "pipe", "pipe", "ipc"], windowsHide: true});
    helper.stderr.on("data", chunk => { helperLog = (helperLog + chunk).slice(-2000); });
    helper.stdout.on("data", chunk => { helperLog = (helperLog + chunk).slice(-2000); });
  }
  helper.on("message", ({id, text, error}) => {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    clearTimeout(entry.timer);
    if (error) entry.reject(Object.assign(new Error(error), {status: 422}));
    else entry.resolve(text);
  });
  const fail = code => {
    helper = null;
    if (code && helperLog.trim()) console.error(`Texterkennung (Hilfsprozess, Code ${code}): ${helperLog.trim()}`);
    for (const [id, entry] of pending) {
      clearTimeout(entry.timer);
      entry.reject(Object.assign(new Error("Die Texterkennung wurde unerwartet beendet."), {status: 422}));
      pending.delete(id);
    }
  };
  helper.on("exit", fail);
  helper.on("error", fail);
  return helper;
}

async function ocrImage(bytes, {signal, timeout = 120_000, words = false} = {}) {
  if (process.env.PGB_OCR_INLINE === "1") return ocrImageInline(bytes, {signal, words});
  signal?.throwIfAborted();
  clearTimeout(helperIdle);
  const child = ocrHelper();
  const id = ++requestId;
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        child.kill();
        reject(Object.assign(new Error("Die Texterkennung hat zu lange gedauert. Versuche ein kleineres Bild."), {status: 422}));
      }, timeout);
      pending.set(id, {resolve, reject, timer});
      signal?.addEventListener("abort", () => { pending.delete(id); clearTimeout(timer); reject(signal.reason); }, {once: true});
      child.send({id, words, data: Buffer.from(bytes).toString("base64")});
    });
  } finally {
    helperIdle = setTimeout(() => { if (!pending.size) { helper?.kill(); helper = null; } }, 60_000);
    helperIdle.unref?.();
  }
}

async function selfTest() {
  // Minimal one-page PDF with the text "PGB" to prove the PDF reader works in the packaged app.
  const objects = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R>>",
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  const stream = "BT /F1 24 Tf 20 40 Td (PGB) Tj ET";
  objects.push(`<</Length ${stream.length}>>stream\n${stream}\nendstream`);
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => { const offset = body.length; body += `${index + 1} 0 obj${object}endobj\n`; return offset; });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  body += `trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  const pdf = Buffer.from(body, "latin1");
  const pages = await pdfPages(pdf);
  if (!pages[0]?.includes("PGB")) throw new Error("PDF-Leser liefert keinen Text.");
  await ocrLanguageDir();
  require.resolve("tesseract.js");
  return true;
}

module.exports = {pdfPages, ocrImage, ocrImageInline, layoutText, selfTest};
