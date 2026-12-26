import test from "node:test";
import assert from "node:assert/strict";
import {changeGroup, clipLines, copyLines, groupLines, insertCues, isListPage, linesOf, moveLines, pasteLines, removeLines, renumber, stripNumbers, treeOf, ungroupLines} from "../public/cue-list.mjs";

const list = (...cues) => ({kind: "cuelist", id: "L", cues});
const show = item => treeOf(item).map(node => node.group ? `${node.group.name}(${node.cues.join("")})` : node.cue).join(" ");
const programOf = (...names) => ({cues: Object.fromEntries(names.map(name => [name, {name, items: [], shortcut: "1"}]))});

test("a page is a list when a cuelist is all there is, unless it was made for buttons", () => {
  assert.equal(isListPage({items: [list()]}), true);
  assert.equal(isListPage({kind: "list", items: [list()]}), true);
  assert.equal(isListPage({kind: "buttons", items: [list()]}), false);
  assert.equal(isListPage({items: [list(), {kind: "button"}]}), false);
  assert.equal(isListPage({items: []}), false);
  assert.equal(isListPage(undefined), false);
});
test("groups divide the order without changing it", () => {
  const item = list("a", "b", "c", "d", "e"), id = groupLines(item, "G", ["b", "c"]);
  assert.equal(show(item), "a G(bc) d e");
  assert.deepEqual(item.cues, ["a", "b", "c", "d", "e"]);
  changeGroup(item, id, {closed: true, name: "H"});
  assert.deepEqual(linesOf(item).map(line => line.id), ["a", id, "d", "e"]);
  assert.deepEqual(linesOf(item, name => name, "c").map(line => line.id), [id, "c"], "a search opens closed groups");
  assert.equal(linesOf(item).at(-1).index, 4, "the number of a cue counts hidden ones too");
  ungroupLines(item, [id]);
  assert.equal(show(item), "a b c d e");
  assert.equal(item.groups, undefined);
});
test("cues that do not stand together come together in a new group", () => {
  const item = list("a", "b", "c", "d");
  groupLines(item, "G", ["b", "d"]);
  assert.equal(show(item), "a G(bd) c");
  const half = list("a", "b", "c", "d");
  groupLines(half, "G", ["a", "b", "c"]);
  groupLines(half, "N", ["c", "d"]);
  assert.equal(show(half), "G(ab) N(cd)");
});
test("lines move between, into and out of groups", () => {
  const item = list("a", "b", "c", "d", "e"), id = groupLines(item, "G", ["b", "c"]);
  moveLines(item, ["e"], {near: "b", side: "after"}); assert.equal(show(item), "a G(bec) d");
  moveLines(item, ["b"], {near: "a", side: "before"}); assert.equal(show(item), "b a G(ec) d");
  moveLines(item, ["a"], {near: id, side: "inside"}); assert.equal(show(item), "b G(aec) d");
  moveLines(item, [id], {near: "b", side: "before"}); assert.equal(show(item), "G(aec) b d");
  assert.equal(moveLines(item, [id], {near: id, side: "after"}), false);
  assert.deepEqual(item.cues, ["a", "e", "c", "b", "d"]);
});
test("an empty group keeps its place", () => {
  const item = list("a", "b");
  groupLines(item, "G", [], {near: "a", side: "after"});
  assert.equal(show(JSON.parse(JSON.stringify(item))), "a G() b");
  insertCues(item, ["x"], {near: item.groups[0].id, side: "inside"});
  assert.equal(show(item), "a G(x) b");
});
test("a list that was changed elsewhere stays complete", () => {
  const item = list("a", "b", "c", "d");
  groupLines(item, "G", ["b", "c"]);
  item.cues = ["b", "a", "c", "x"];
  assert.deepEqual(treeOf(item).flatMap(node => node.group ? node.cues : [node.cue]), item.cues);
});
test("copies have cues of their own, keys stay with the original", () => {
  const program = programOf("a", "b", "c"), item = list("a", "b", "c"), id = groupLines(item, "G", ["b", "c"]);
  const [added] = copyLines(program, item, [id]);
  assert.equal(item.cues.length, 5);
  assert.notEqual(added, id);
  assert.equal(program.cues[item.cues[3]].name, "b");
  assert.equal(program.cues[item.cues[3]].shortcut, undefined);
  const other = list();
  pasteLines(program, other, clipLines(program, item, ["a"]), {});
  assert.equal(other.cues.length, 1);
  assert.notEqual(other.cues[0], "a");
  assert.deepEqual(removeLines(item, [id]), ["b", "c"]);
});
test("numbers count up and can be taken away", () => {
  const program = programOf("a", "b", "c"), item = list("a", "b", "c");
  program.cues.a.name = "010 Einlass"; program.cues.b.name = "Lied"; program.cues.c.name = "3. Segen";
  renumber(program, item, ["a", "b", "c"]);
  assert.deepEqual(item.cues.map(id => program.cues[id].name), ["010 Einlass", "011 Lied", "012 Segen"]);
  const [copy] = copyLines(program, item, ["c"]);
  assert.equal(program.cues[copy].name, "013 Segen");
  stripNumbers(program, item, item.cues);
  assert.deepEqual(item.cues.map(id => program.cues[id].name), ["Einlass", "Lied", "Segen", "Segen"]);
});
