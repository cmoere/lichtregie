import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import {photoKinds} from "../public/photo-envelope.mjs";

test("„Mit Handy aufnehmen“ kennt jede Bildart, die im Programm vorkommt", () => {
  const folder = new URL("../public/", import.meta.url), used = new Map();
  for (const file of readdirSync(folder).filter(name => /\.(?:mjs|js)$/.test(name) && !/vendor|bundle/.test(name))) {
    const source = readFileSync(new URL(file, folder), "utf8");
    for (const [, kinds] of source.matchAll(/(?:imagePicker|takePhonePhoto)\(((?:[^,()]|\([^()]*\))+)[,)]/g)) for (const [, kind] of kinds.matchAll(/(?<!=== )"([a-z]+)"/g)) used.set(kind, file);
    for (const [, kind] of source.matchAll(/attachPhonePhoto\([^{}]*\{kind: "([a-z]+)"/g)) used.set(kind, file);
  }
  assert.ok(used.size >= 8, [...used.keys()].join());
  for (const [kind, file] of used) assert.ok(Object.hasOwn(photoKinds, kind), `${kind} aus ${file}`);
});
