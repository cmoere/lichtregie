import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {browserSearch, maybeRequest, searchWords, webRequest, webWish} from "../public/ai-web.mjs";
import {blocksOf, inlineOf, plainText} from "../public/ai-text.mjs";
const {createWebLookup, isPublic, pageText, publicUrl} = createRequire(import.meta.url)("../lib/web-lookup.cjs");
const {createAiTools} = createRequire(import.meta.url)("../lib/ai-tools.cjs");
const json = value => ({status: 200, type: "application/json", url: "", bytes: Buffer.from(JSON.stringify(value))});
const page = (html, url = "https://www.example.com/a", more = {}) => ({status: 200, type: "text/html; charset=utf-8", url, bytes: Buffer.from(html), ...more});

test("Internet: nur öffentliche https-Adressen, nie der eigene Computer oder das eigene Netz", () => {
  assert.equal(publicUrl("example.com/a#teil").href, "https://example.com/a");
  assert.equal(publicUrl("http://example.com").href, "https://example.com/");
  for (const url of ["http://localhost:4390", "https://127.0.0.1", "https://10.0.0.5", "https://192.168.1.1", "https://[::1]", "https://[::ffff:127.0.0.1]", "https://2130706433", "https://nas.local", "https://drucker", "file:///etc/passwd", "ftp://example.com", "https://a:b@example.com", "https://example.com:8080", "javascript:alert(1)", ""]) assert.throws(() => publicUrl(url), undefined, url);
  assert.equal(isPublic("1.1.1.1"), true);
  assert.equal(isPublic("2606:4700:4700::1111"), true);
  for (const address of ["169.254.169.254", "172.20.0.1", "100.64.0.1", "0.0.0.0", "fe80::1", "fd00::1", "::", "::ffff:10.0.0.1", "kein"]) assert.equal(isPublic(address), false, address);
});

test("Internet: Suche fragt drei Dienste, nur mit dem Suchtext, und lässt Unpassendes weg", async () => {
  const asked = [], web = createWebLookup({reader: {}, get: async (url, options) => {
    asked.push(`${url} ${options.body ?? ""}`);
    if (url.includes("wikipedia")) return json({query: {pages: [{index: 0, title: "ASP.NET", extract: "Eine Art, Webseiten zu bauen.", fullurl: "https://de.wikipedia.org/wiki/ASP.NET"}, {index: 1, title: "Art-Net", extract: "Art-Net überträgt DMX.", fullurl: "https://de.wikipedia.org/wiki/Art-Net"}]}});
    if (url.includes("duckduckgo")) throw Error("offline");
    if (url.endsWith(".json")) return json({name: "ART-NET Node", categories: ["Other"], physical: {weight: 1.5, power: 10, dimensions: [100, 40, 90]}, modes: [{name: "Standard", channels: ["a", "b"]}]});
    return {...json([{key: "stairville/art-net-node", name: "Stairville ART-NET Node", color: "#000"}, {key: "../x", name: "x"}, "alt"]), status: 201};
  }});
  const {sources} = await web.search({query: "  Art-Net  ", language: "de"});
  assert.deepEqual(sources.map(({title, site}) => [title, site]), [["Art-Net", "Wikipedia"], ["Stairville ART-NET Node", "Open Fixture Library"]]);
  assert.equal(sources[1].text, "Art: Other. Gewicht: 1,5 kg. Leistung: 10 W. Maße (B × H × T): 100 × 40 × 90 mm. DMX-Modi: Standard (2 Kanäle).");
  assert.equal(asked.length, 4);
  assert.ok(asked.slice(0, 3).every(line => line.includes("Art-Net")));
  const tried = [], narrow = createWebLookup({reader: {}, get: async url => { if (!url.includes("wikipedia")) return json([]); const words = new URL(url).searchParams.get("gsrsearch"); tried.push(words); return json({query: {pages: words === "Moving Head" ? [{index: 1, title: "Kopfbewegter Scheinwerfer", extract: "Auch Moving Head genannt.", fullurl: "https://de.wikipedia.org/wiki/K"}] : [{index: 1, title: "Dampfmaschine", extract: "Eine Maschine.", fullurl: "https://de.wikipedia.org/wiki/D"}]}}); }});
  assert.deepEqual((await narrow.search({query: "Moving Head Erfinder"})).sources.map(({title}) => title), ["Kopfbewegter Scheinwerfer"]);
  assert.deepEqual(tried, ["Moving Head Erfinder", "Moving Head"]);
  await assert.rejects(web.search({query: " "}), /fehlt/);
  await assert.rejects(web.search({query: "x".repeat(201)}), /zu lang/);
  await assert.rejects(createWebLookup({reader: {}, get: async () => { throw Error("ENOTFOUND"); }}).search({query: "DMX"}), /erreiche das Internet gerade nicht/);
});

test("Internet: eine Webseite wird zu lesbarem Text ohne Skripte und Menüs", async () => {
  const html = `<html><head><title>MH-X25 &amp; Co</title><style>a{}</style></head><body><nav>Menü</nav><script>alert("x")</script><h1>MH-X25</h1><p>Wiegt 9,6&nbsp;kg &ndash; und braucht 60&#160;W.</p><ul><li>8 Gobos</li></ul><table><tr><td>1</td><td>Pan</td></tr></table></body></html>`;
  const {title, text} = pageText(html);
  assert.equal(title, "MH-X25 & Co");
  assert.match(text, /Wiegt 9,6 kg – und braucht 60 W\.\n• 8 Gobos\n1\tPan/);
  assert.doesNotMatch(text, /alert|Menü/);
  const read = answer => createWebLookup({reader: {pdfPages: async () => ["Seite eins mit genug Text für das Handbuch.", "Seite zwei"]}, get: async () => answer}).read({url: "https://www.example.com/a"});
  assert.equal((await read(page(html))).title, "MH-X25 & Co");
  assert.deepEqual((await read(page("%PDF-1.7", "https://example.com/hand%20buch.pdf", {type: "application/pdf"}))).pages.length, 2);
  await assert.rejects(read(page("", undefined, {status: 404})), /gibt es nicht/);
  await assert.rejects(read(page("", undefined, {status: 403})), /nur im Browser/);
  await assert.rejects(read(page("x", undefined, {type: "application/zip"})), /Art von Datei/);
  await assert.rejects(read(page("<p>kurz</p>")), /kein lesbarer Text/);
});

test("KI-Helfer: erkennt, wann er ins Internet müsste, und verwechselt das nicht mit dem Projekt", () => {
  assert.deepEqual(webWish("Such im Internet nach Art-Net"), {query: "Art-Net"});
  assert.deepEqual(webWish("search the web for DMX termination"), {query: "DMX termination"});
  assert.equal(webWish("Schau online was RDM bedeutet").query, "RDM");
  assert.equal(webWish("Was kostet ein Stairville MH-X25?").query, "Stairville MH-X25 Preis");
  assert.equal(webWish("Wie schwer ist der Stairville MH-X25? Schau im Internet").query, "Stairville MH-X25 Gewicht");
  assert.equal(webWish("How heavy is the Stairville MH-X25? Look on the internet").query, "Stairville MH-X25 weight");
  assert.deepEqual(webWish("Lies https://www.example.com/a.pdf."), {url: "https://www.example.com/a.pdf", question: "Lies ."});
  for (const text of ["Wie öffne ich den Online-Plan?", "Mach die Predigt wärmer", "Öffne manual.pdf", "schreib an max@web.de", "Welche Geräte hängen am Netzteil?", "PAR 1 bis PAR 4 blau", "Suche Spot 3", "Mach das Licht 2.5 Sekunden an"]) assert.equal(webWish(text), null, text);
  assert.equal(webRequest("**INTERNET:** Stairville MH-X25 Preis"), "Stairville MH-X25 Preis");
  assert.equal(webRequest("Im Internet: steht mehr."), null);
  assert.equal(webRequest("Der PAR hat 8 Kanäle."), null);
  assert.equal(maybeRequest("INTER"), true);
  assert.equal(maybeRequest("Der PAR"), false);
  assert.ok(searchWords("wort ".repeat(200)).length <= 120);
  assert.equal(browserSearch("a & b"), "https://duckduckgo.com/?q=a+%26+b");
});

test("KI-Helfer: ohne Erlaubnis geht nichts ins Internet", () => {
  const helper = readFileSync(new URL("../public/ai-helper.mjs", import.meta.url), "utf8");
  // The two requests exist once each, inside lookUp, and only the button "Erlauben" calls it.
  assert.equal(helper.split('"web-search"').length, 2);
  assert.equal(helper.split('"web-read"').length, 2);
  assert.equal(helper.split("lookUp(").length, 2);
  assert.match(helper, /button\("Erlauben", \(\) => \{[\s\S]{0,420}void lookUp\(/);
});

test("KI-Antworten: Listen in Listen, Zitate, Links und Quellen", () => {
  const text = "**Kurz:** ja [1].\n\n1. Eins\n   - innen\n   - noch eins\n2. Zwei\n\n> Achtung\n\nMehr: [Wiki](https://de.wikipedia.org/wiki/DMX_(Lichttechnik)) und https://a.example/b.\n[DMX-Ausgabe](pgb:outputs)";
  const blocks = blocksOf(text);
  assert.deepEqual(blocks.map(({type}) => type), ["p", "ol", "quote", "p"]);
  assert.deepEqual(blocks[1].subs[0].items, ["innen", "noch eins"]);
  assert.deepEqual(blocks[1].items, ["Eins", "Zwei"]);
  assert.deepEqual(inlineOf("**Kurz:** ja [1]."), [{type: "strong", text: "Kurz:"}, {type: "text", text: " ja "}, {type: "mark", text: "1"}, {type: "text", text: "."}]);
  assert.equal(inlineOf(blocks[3].text).find(({type}) => type === "link").url, "https://de.wikipedia.org/wiki/DMX_(Lichttechnik)");
  assert.deepEqual(inlineOf("https://a.example/b."), [{type: "link", text: "https://a.example/b", url: "https://a.example/b", bare: true}, {type: "text", text: "."}]);
  assert.deepEqual(inlineOf("*schräg* und 3 * 4 * 5").map(({type}) => type), ["em", "text"]);
  assert.deepEqual(inlineOf("[x](javascript:alert(1))").map(({type}) => type), ["text"]);
  assert.match(plainText(text), /^Kurz: ja \[1\]\.\n\n1\. Eins\n {3}• innen\n {3}• noch eins\n2\. Zwei\n\nAchtung/);
});

test("KI-Routen: Suche ohne Sprachmodell, Antwort nur aus den Fundstellen", async () => {
  const seen = [], web = {search: async options => { seen.push(options); return {sources: []}; }, read: async options => { seen.push(options); return {title: "x", url: "https://example.com/", pages: ["x"]}; }};
  const without = createAiTools({web, builtinAi: {installed: () => false, generate: () => assert.fail("kein Modell")}});
  await without.run("web-search", {query: "DMX", language: "de", project: {geheim: 1}});
  assert.deepEqual(Object.keys(seen[0]).sort(), ["language", "query", "signal"]);
  await without.run("web-read", {url: "https://example.com"});
  assert.equal(seen[1].url, "https://example.com");
  const calls = [], tools = createAiTools({web, builtinAi: {installed: () => true, generate: async options => { calls.push(options); return {text: "Ja [1]."}; }}});
  assert.equal((await tools.run("web-answer", {question: "Was ist Art-Net?", sources: [{title: "Art-Net", site: "Wikipedia", text: "Art-Net überträgt DMX."}]})).text, "Ja [1].");
  assert.match(calls[0].prompt, /\[1\] Art-Net \(Wikipedia\)\nArt-Net überträgt DMX\.\n\nFrage: Was ist Art-Net\?/);
  await assert.rejects(tools.run("web-answer", {question: "x", sources: []}), /Fundstellen/);
});
