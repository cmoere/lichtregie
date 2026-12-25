"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync, readdirSync, existsSync} = require("node:fs");
const {join} = require("node:path");
const {siteMenu, withMenu, links} = require("../scripts/site-menu.cjs");

const root = join(__dirname, "..");

test("das Menü verlinkt aus jeder Ebene richtig und markiert die aktuelle Seite", () => {
  const base = "https://example.org/lichtregie/";
  for (const path of ["", "szenenplan", "anleitungen", "anleitungen/pgb-light"]) {
    const {top, bottom, head} = siteMenu(path);
    const here = base + (path ? `${path}/` : "");
    const targets = [...top.matchAll(/site-menu-links">(.*?)<\/div>/gs)][0][1].match(/href="[^"]*"/g).map(item => new URL(item.slice(6, -1), here).href);
    assert.deepEqual(targets, links.map(([folder]) => base + (folder ? `${folder}/` : "")), path);
    assert.equal(new URL(/href="([^"]+menu\.css)"/.exec(head)[1], here).href, `${base}assets/menu.css`);
    assert.match(bottom, /lizenzen\/.*lizenz\//s);
    assert.equal(top.match(/aria-current/g)?.length, 1, `${path || "Startseite"}: genau ein aktueller Eintrag`);
  }
  assert.doesNotMatch(siteMenu("foto").top, /aria-current/);
});

test("jede Webseite bekommt genau ein Menü, die Seiten in der App bleiben ohne", () => {
  const pages = [["", "index.html"], ...readdirSync(join(root, "site")).filter(name => existsSync(join(root, "site", name, "index.html"))).map(name => [name, join(name, "index.html")])];
  assert.ok(pages.length >= 6);
  for (const [path, file] of pages) {
    const html = withMenu(readFileSync(join(root, "site", file), "utf8"), path);
    for (const part of ["class=\"site-menu\"", "class=\"site-footer\"", "assets/menu.js"]) assert.equal(html.split(part).length, 2, `${file}: ${part}`);
  }
  for (const file of ["handbuch/index.html", "handy/foto.html", "handy/planen.html"]) assert.doesNotMatch(readFileSync(join(root, "public", file), "utf8"), /site-menu/);
});
