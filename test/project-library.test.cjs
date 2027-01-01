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
  const {demoProject} = await import("./demo-project.mjs");
  const {restoreProject} = await import("../public/show-model.mjs");
  const project = restoreProject(demoProject());
  assert.ok(project);
  assert.equal(project.fixtures.length, 8);
  assert.equal(project.cues.length, 9);
  assert.equal(restoreProject({...demoProject(), locked: true}).locked, true);
});

test("Der Projektname bleibt mit 140 Zeichen in Projektliste, Datei und Online-Plan erhalten", async t => {
  const {planCopy, readPlan} = await import("../public/plan-edit.mjs");
  const {cleanProjectName} = await import("../public/project-name.mjs");
  const {restoreProject} = await import("../public/show-model.mjs");
  const library = createProjectLibrary(":memory:");
  t.after(() => library.close());
  const name = "A".repeat(139) + "Z";
  const project = restoreProject({version:2, projectName:name + "!", fixtures:[], cues:[], lights:[], active:-1, master:100, blackout:false});
  const saved = library.run("save", {project});
  assert.equal(library.run("read",{id:saved.id}).project.projectName, name);
  assert.equal(library.run("list")[0].name, name);
  assert.equal(readPlan(planCopy(project)).name,name);
  assert.equal(cleanProjectName(name," – Kopie").length,140);
  assert.ok(cleanProjectName(name," – Kopie").endsWith(" – Kopie"));
});

test("Projekte merken sich Bild und letztes Öffnen, auch schreibgeschützte", async t => {
  const dir = await mkdtemp(join(tmpdir(), "pgb-library-"));
  const library = createProjectLibrary(join(dir, "projects.sqlite"));
  t.after(async () => { library.close(); await rm(dir, {recursive: true, force: true}); });
  const project = {projectName: "A", fixtures: [{}], cues: []}, picture = "data:image/jpeg;base64,/9j/4AAQ";
  const first = library.run("save", {name: "A", project, picture});
  assert.equal(first.picture, picture);
  assert.equal(library.run("save", {id: first.id, name: "A", project}).picture, picture, "ohne neues Bild bleibt das alte");
  assert.equal(library.run("save", {id: first.id, name: "A", project, picture: "data:image/svg+xml;base64,AAAA"}).picture, picture, "nur JPEG");
  const locked = library.run("create", {name: "B", kind: "template", locked: true, project});
  const opened = library.run("touch", {id: locked.id, picture, opened: true});
  assert.equal(opened.picture, picture);
  assert.equal(opened.edited, locked.edited, "Öffnen ändert das Projekt nicht");
  await new Promise(resolve => setTimeout(resolve, 5));
  library.run("touch", {id: first.id, opened: true});
  assert.deepEqual(library.run("list").map(item => item.name), ["A", "B"], "zuletzt geöffnet zuerst");
  assert.throws(() => library.run("touch", {id: "00000000-0000-4000-8000-000000000000", opened: true}), /nicht gefunden/);
});

test("eine Projektliste aus einer älteren Version bleibt vollständig", async t => {
  const dir = await mkdtemp(join(tmpdir(), "pgb-library-")), file = join(dir, "projects.sqlite");
  const {DatabaseSync} = require("node:sqlite"), old = new DatabaseSync(file);
  old.exec(`CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, locked INTEGER NOT NULL,
    payload TEXT NOT NULL, fixtures INTEGER NOT NULL, cues INTEGER NOT NULL, created INTEGER NOT NULL, edited INTEGER NOT NULL) STRICT;`);
  old.prepare("INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?)").run("altes-projekt-1", "Alt", "project", 0, '{"projectName":"Alt","fixtures":[{"id":"x"}]}', 1, 0, 1000, 2000);
  old.close();
  const library = createProjectLibrary(file);
  t.after(async () => { library.close(); await rm(dir, {recursive: true, force: true}); });
  const [entry] = library.run("list");
  assert.deepEqual([entry.name, entry.opened, entry.picture], ["Alt", 2000, ""]);
  assert.deepEqual(library.run("read", {id: entry.id}).project.fixtures, [{id: "x"}]);
});

test("Vorlagen: schreibgeschützt, eine je Art; eine früher veränderte Demo bleibt als eigenes Projekt", async t => {
  const dir = await mkdtemp(join(tmpdir(), "pgb-library-")), file = join(dir, "projects.sqlite");
  let library = createProjectLibrary(file);
  t.after(async () => { library.close(); await rm(dir, {recursive: true, force: true}); });
  const project = name => ({projectName: name, fixtures: [{}], cues: []});
  // As 0.41 stored them: one demo project was changed, one never touched.
  const mine = library.run("save", {name: "Gottesdienst", kind: "demo-gottesdienst", project: project("alt")});
  const untouched = library.run("save", {name: "Theater", kind: "demo-theater", project: project("alt")});
  await new Promise(resolve => setTimeout(resolve, 5));
  library.run("save", {id: mine.id, project: project("von mir verändert")});
  library.close();
  library = createProjectLibrary(file);
  assert.equal(library.run("list").find(item => item.id === mine.id).kind, "project");
  assert.equal(library.run("read", {id: mine.id}).project.projectName, "von mir verändert");
  const made = library.run("template", {kind: "demo-gottesdienst", name: "Gottesdienst", project: project("Vorlage")});
  assert.equal(made.locked, true);
  assert.notEqual(made.id, mine.id);
  const again = library.run("template", {kind: "demo-gottesdienst", name: "Gottesdienst", project: project("Vorlage 2")});
  assert.equal(again.id, made.id, "nur eine Vorlage je Art");
  assert.equal(library.run("read", {id: made.id}).project.projectName, "Vorlage 2", "die neue Version ersetzt die Vorlage");
  assert.equal(library.run("template", {kind: "demo-theater", name: "Theater", project: project("Vorlage")}).id, untouched.id);
  library.run("save", {id: made.id, project: project("verändert")});
  assert.equal(library.run("read", {id: made.id}).project.projectName, "Vorlage 2", "Speichern ändert sie nicht");
  assert.throws(() => library.run("template", {kind: "project", name: "x", project: project("x")}), /Projektart/);
  assert.equal(library.run("list").length, 3);
});

test("Ersteller: steht in der Liste, bleibt beim Speichern und lässt sich bei älteren Projekten nachtragen", async t => {
  const dir = await mkdtemp(join(tmpdir(), "pgb-library-")), file = join(dir, "projects.sqlite");
  const {DatabaseSync} = require("node:sqlite"), old = new DatabaseSync(file);
  old.exec(`CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, locked INTEGER NOT NULL, payload TEXT NOT NULL, fixtures INTEGER NOT NULL, cues INTEGER NOT NULL,
    created INTEGER NOT NULL, edited INTEGER NOT NULL, opened INTEGER NOT NULL DEFAULT 0, picture TEXT NOT NULL DEFAULT '') STRICT`);
  old.prepare("INSERT INTO projects (id,name,kind,locked,payload,fixtures,cues,created,edited) VALUES (?,?,?,?,?,?,?,?,?)").run("alt-projekt", "Alt", "project", 0, JSON.stringify({projectName: "Alt", fixtures: [{}], cues: []}), 1, 0, 5, 6);
  old.close();
  const library = createProjectLibrary(file);
  t.after(async () => { library.close(); await rm(dir, {recursive: true, force: true}); });
  assert.equal(library.run("list")[0].author, "", "ältere Projekte: nicht bekannt");
  library.run("author", {id: "alt-projekt", name: "  Corbin   Mörchen "});
  const read = library.run("read", {id: "alt-projekt"});
  assert.equal(read.author, "Corbin Mörchen");
  assert.equal(read.project.createdBy, "Corbin Mörchen", "steht auch im Projekt selbst");
  assert.equal(read.edited, 6, "gilt nicht als Änderung am Projekt");
  const {restoreProject} = await import("../public/show-model.mjs"), {demoProject} = await import("./demo-project.mjs");
  assert.equal(restoreProject({...demoProject(), createdBy: " Anna  B "}).createdBy, "Anna B");
  assert.equal("createdBy" in restoreProject(demoProject()), false);
  const saved = library.run("save", {name: "Neu", project: {projectName: "Neu", createdBy: "Anna", fixtures: [], cues: []}});
  assert.equal(library.run("save", {id: saved.id, project: {projectName: "Neu", createdBy: "Anna", fixtures: [{}], cues: []}}).author, "Anna");
  const template = library.run("template", {kind: "demo", name: "Demo", project: {fixtures: [{}]}});
  assert.throws(() => library.run("author", {id: template.id, name: "x"}), /schreibgeschützt/);
});
