import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import test from "node:test";

test("Jede geöffnete Klammer in den Stylesheets wird geschlossen", () => {
  // A missing bracket silently disables every rule after it.
  for (const folder of ["../site/", "../public/"]) for (const name of readdirSync(new URL(folder, import.meta.url)).filter(name => name.endsWith(".css"))) {
    const css = readFileSync(new URL(folder + name, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\/|"[^"]*"|'[^']*'/g, "");
    let depth = 0, lowest = 0;
    for (const sign of css) { if (sign === "{") depth++; else if (sign === "}") lowest = Math.min(lowest, --depth); }
    assert.deepEqual([name, depth, lowest], [name, 0, 0]);
  }
});
