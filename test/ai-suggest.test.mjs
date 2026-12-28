import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {restoreProject} from "../public/show-model.mjs";
import {demoList, demoProjectOf} from "../public/demo-shows.mjs";
import {projectFacts} from "../public/ai-project.mjs";
import {understand} from "../public/ai-understand.mjs";
import {manualHits} from "../public/ai-say.mjs";
import {suggestionPool, suggestions} from "../public/ai-suggest.mjs";
import german from "../public/handbuch/help-content-de.mjs";
import english from "../public/handbuch/help-content-en.mjs";

const {profiles} = JSON.parse(readFileSync(new URL("../public/demo-geraete.json", import.meta.url)));
const facts = id => projectFacts(restoreProject(JSON.parse(JSON.stringify(demoProjectOf(id, profiles)))));
const expected = {question: ["answer"], fault: ["fault"], look: ["look"], group: ["group"], names: ["names", "check"], place: ["place"], stage: ["stage"], effect: ["effect"]};

test("jeder Vorschlag wird verstanden, in allen Demo-Projekten, deutsch und englisch", () => {
  for (const {id} of demoList.filter(({id}) => id !== "template")) {
    const project = facts(id);
    for (const language of ["de", "en"]) for (let round = 0; round < 12; round++) for (const {kind, text} of suggestionPool(project, language)) {
      if (kind === "manual") assert.ok(manualHits(text, language === "de" ? german : english).length && !understand(text, project).intent, text);
      else assert.ok(expected[kind].includes(understand(text, project).intent), `${id}: ${text} → ${understand(text, project).intent}`);
    }
  }
});

test("beim nächsten Mal andere Vorschläge, von verschiedener Art, auch im leeren Projekt", () => {
  const project = facts("gemeinde"), seen = new Set(), first = suggestions(project, {seen}), second = suggestions(project, {seen});
  assert.equal(new Set(first).size, 6);
  assert.equal(second.filter(text => first.includes(text)).length, 0);
  assert.equal(suggestions(projectFacts(restoreProject({version: 2, projectName: "Leer", fixtures: [], lights: [], cues: []}) ?? {fixtures: []}), {}).length, 6);
});
