const assert = require("node:assert/strict");
const {test} = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const pub = path.join(__dirname, "..", "public");
const css = fs.readdirSync(pub).filter(name => name.endsWith(".css")).map(name => [name, fs.readFileSync(path.join(pub, name), "utf8")]);

test("ausgeblendete Seiten bleiben ausgeblendet", () => {
  const html = fs.readFileSync(path.join(pub, "index.html"), "utf8");
  const classes = new Set([...html.matchAll(/<section class="pgb-page ([^"]+)"/g)].flatMap(match => match[1].split(/\s+/)));
  assert.ok(css.some(([, text]) => text.includes(".pgb-page[hidden] { display:none !important; }")), "Sicherheitsregel für [hidden] fehlt");
  for (const [name, text] of css) {
    for (const rule of text.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const [selector, body] = [rule[1].trim(), rule[2]];
      if (!/display\s*:\s*(grid|flex|block)/.test(body)) continue;
      for (const className of classes) {
        const plain = new RegExp(`\\.${className}(?![\\w-])(?!:not\\(\\[hidden\\]\\))(?=\\s*(,|$))`);
        assert.ok(!plain.test(selector), `${name}: „${selector}“ überschreibt das Ausblenden der Seite .${className}`);
      }
    }
  }
});

test("jeder Menüpunkt hat ein eigenes Symbol", () => {
  const app = fs.readFileSync(path.join(pub, "app.js"), "utf8");
  const icons = text => [...text.matchAll(/(?:item|mainItem|subItem|modal)\("[^"]+","[^"]+","([^"]+)"/g)].map(match => match[1]);
  const full = icons(app.slice(app.indexOf("const nav = ["), app.indexOf("const usesLightkey")));
  const simple = icons(app.slice(app.indexOf("const simpleNav = ["), app.indexOf("const textEntry")));
  assert.ok(full.length > 30);
  assert.ok(simple.length >= 10 && simple.length <= 16, "Die einfache Ansicht soll übersichtlich bleiben");
  for (const list of [full, simple]) {
    const doubled = list.filter((icon, index) => list.indexOf(icon) !== index);
    assert.deepEqual(doubled, [], "Symbole doppelt vergeben");
  }
});
