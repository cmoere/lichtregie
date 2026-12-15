"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {mkdtemp, rm} = require("node:fs/promises");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {createProjectLibrary} = require("../lib/project-library.cjs");

test("Projektliste: speichern, wechseln, schreibgeschützte Vorlagen bleiben unverändert", async t => {
  const dir = await mkdtemp(join(tmpdir(), "pgb-library-"));
  const library = createProjectLibrary(join(dir, "projects.sqlite"));
  t.after(async () => { library.close(); await rm(dir, {recursive: true, force: true}); });
  const first = library.run("save", {name: "Konzert", project: {projectName: "Konzert", fixtures: [{}, {}], cues: [{}]}});
  assert.equal(first.fixtures, 2);
  assert.equal(first.cues, 1);
  const locked = library.run("create", {name: "Gottesdienst (Lightkey)", kind: "template", locked: true,
    project: {projectName: "Gottesdienst", fixtures: [{}], cues: [], lightkey: {cues: {a: {}, b: {}}}}});
  assert.equal(locked.locked, true);
  assert.equal(locked.cues, 2, "Lightkey-Cues zählen mit");
  library.run("save", {id: locked.id, project: {projectName: "verändert", fixtures: [], cues: []}});
  assert.equal(library.run("read", {id: locked.id}).project.projectName, "Gottesdienst", "Vorlage bleibt unverändert");
  assert.throws(() => library.run("rename", {id: locked.id, name: "x"}), /schreibgeschützt/);
  assert.deepEqual(library.run("list").map(item => item.name).sort(), ["Gottesdienst (Lightkey)", "Konzert"]);
  library.run("remove", {id: first.id});
  assert.equal(library.run("list").length, 1);
});

test("Demo-Projekt ist ein gültiges PGB-Light-Projekt", async () => {
  const {demoProject} = await import("../public/demo-project.mjs");
  const {restoreProject} = await import("../public/show-model.mjs");
  const project = restoreProject(demoProject());
  assert.ok(project);
  assert.equal(project.fixtures.length, 8);
  assert.equal(project.cues.length, 9);
  assert.equal(restoreProject({...demoProject(), locked: true}).locked, true);
});
