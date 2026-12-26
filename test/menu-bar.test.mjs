import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {acceleratorOf, pressedCombo, sameCombo, shortcutText} from "../public/menu-keys.mjs";
import {describeMenus} from "../public/menu-bar.mjs";

const {menuTemplate} = createRequire(import.meta.url)("../lib/menu-template.cjs");
const press = (key, held = {}) => ({key, code: "", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...held});

test("shortcuts are read from the keyboard on Windows and Mac", () => {
  assert.equal(pressedCombo(press("d", {ctrlKey: true, shiftKey: true})), "Primary+Shift+D");
  assert.equal(pressedCombo(press("d", {metaKey: true, shiftKey: true}), true), "Primary+Shift+D");
  assert.equal(pressedCombo(press("å", {metaKey: true, altKey: true, code: "KeyA"}), true), "Primary+Alt+A", "⌥ writes other letters on a Mac");
  assert.equal(pressedCombo(press("Shift", {shiftKey: true})), null);
  assert.ok(sameCombo("Primary+Shift+Alt+C", "Primary+Alt+Shift+C"));
  assert.ok(sameCombo("Primary++", "Primary++"));
  assert.ok(!sameCombo("Primary+D", "Primary+Shift+D"));
});
test("shortcuts are written as people know them", () => {
  assert.equal(shortcutText("Primary+Shift+D", true), "⇧⌘D");
  assert.equal(shortcutText("Primary+Shift+D"), "Strg+Umschalt+D");
  assert.equal(shortcutText("Primary++"), "Strg++");
  assert.equal(acceleratorOf("Primary++"), "CmdOrCtrl+Plus");
  assert.equal(acceleratorOf("Primary+Shift+ArrowDown"), "CmdOrCtrl+Shift+Down");
  assert.equal(acceleratorOf("Primary+ä"), null);
});
test("the menus of the window become the menu bar of macOS", () => {
  const menus = [["Ansicht", [["Vorschau zeigen", () => {}, {checked: true, combo: "Primary+Shift+R"}], null, false, ["Seite", null, {sub: () => [["Meine Seite", () => {}, {own: true, disabled: true}]]}]]], ["Bearbeiten", [["Kopieren", () => {}, {role: "copy", disabled: true, combo: "Primary+C"}]]]];
  const sent = [], bar = menuTemplate(JSON.parse(JSON.stringify(describeMenus(menus))), id => sent.push(id));
  assert.deepEqual(bar.map(menu => menu.label), ["Ansicht", "Bearbeiten"]);
  const [preview, line, page] = bar[0].submenu;
  assert.equal(preview.checked, true);
  assert.equal(preview.accelerator, "CmdOrCtrl+Shift+R");
  assert.equal(line.type, "separator");
  assert.equal(page.submenu[0].enabled, false);
  preview.click(); page.submenu[0].click();
  assert.deepEqual(sent.map(id => JSON.parse(id)), [["Ansicht", "Vorschau zeigen"], ["Ansicht", "Seite", "Meine Seite"]]);
  assert.deepEqual(bar[1].submenu[0], {label: "Kopieren", role: "copy"}, "copy also belongs to text fields and is never grey");
});
test("nothing unexpected reaches the menu bar", () => {
  assert.deepEqual(menuTemplate("x", () => {}), []);
  const bar = menuTemplate([{label: "A", items: [{label: "B", id: "quit"}, {label: "C", id: "[1]", role: "quit", accelerator: "Bad+Key"}, {label: 5}, null]}], () => {});
  assert.deepEqual(Object.keys(bar[0].submenu[0]).sort(), ["click", "enabled", "label"]);
  assert.equal(bar[0].submenu.length, 1);
});
