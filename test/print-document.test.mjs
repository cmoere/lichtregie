import { strict as assert } from "node:assert";
import { test } from "node:test";
import { formatPrintDate, normalizePrintOptions, paperSizes, parsePageRange } from "../public/print-document.mjs";

const size = (paper, orientation) => {
  const options = normalizePrintOptions({paper, orientation});
  return [options.width, options.height];
};

test("druckt auf DIN A0–A6, US Letter und im Querformat", () => {
  assert.deepEqual(Object.keys(paperSizes), ["A0", "A1", "A2", "A3", "A4", "A5", "A6", "Letter"]);
  assert.deepEqual(size("A0"), [841, 1189]);
  assert.deepEqual(size("a6", "landscape"), [148, 105]);
  assert.deepEqual(size("letter"), [215.9, 279.4]);
});

test("behält beim direkten Etikettendruck die physischen Maße und ermöglicht randlose Ausgabe", () => {
  const options = normalizePrintOptions({paper: "custom", width: "62", height: "29", pageNumbers: false, date: false});
  assert.deepEqual([options.width, options.height, options.orientation], [62, 29, "landscape"]);
  assert.deepEqual(options.margins, {top: 0, right: 0, bottom: 0, left: 0});
  assert.equal(options.pageNumbers, false);
  assert.equal(options.date, false);
  assert.deepEqual(size("unknown"), [210, 297]);
});

test("begrenzt Seitenränder und Skalierung, damit ein Druckbereich übrig bleibt", () => {
  const options = normalizePrintOptions({paper: "A6", margins: {left: 100, right: 100, bottom: 0, top: -1},
    scale: 999, color: "grayscale", repeatHeader: false});
  assert.deepEqual(options.margins, {left: 42.5, right: 42.5, top: 0, bottom: 0});
  assert.equal(options.scale, 250);
  assert.equal(options.color, "grayscale");
  assert.equal(options.repeatHeader, false);
});

test("liest Seitenbereiche in Dokumentreihenfolge und lehnt ungültige Auswahlen ab", () => {
  assert.deepEqual(parsePageRange("4; 2–3, 2, 6-7", 8), [2, 3, 4, 6, 7]);
  assert.deepEqual(parsePageRange("", 3), [1, 2, 3]);
  for (const range of ["0", "7", "4-2", "2.5", "2,", "1,,3"]) {
    assert.throws(() => parsePageRange(range, 5), /ungültig/);
  }
  assert.throws(() => parsePageRange("", 0), /keine Druckseiten/);
});

test("setzt das Druckdatum nach Berliner Ortszeit", () => {
  assert.equal(formatPrintDate("2026-03-29T22:30:00Z"), "30.03.2026");
  assert.equal(formatPrintDate("2026-12-11T22:30:00Z"), "11.12.2026");
  assert.equal(formatPrintDate(false), "");
});
