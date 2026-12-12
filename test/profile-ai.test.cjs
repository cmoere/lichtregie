"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {createProfileAi} = require("../lib/profile-ai.cjs");

const table = "Kanal 1: Dimmer, 0 bis 255; Standardwert 0.";
const input = {mode: "analyze", manufacturer: "", model: "Tabellenprüfung", text: table};

function documentedDraft() {
  return {
    manufacturer: "", model: "Tabellenprüfung", type: "dimmer",
    modes: [{name: "Standard", footprint: 1, channels: [{
      number: 1, name: "Dimmer", function: "dimmer", default: 0,
      sourceRefs: ["local-text"], ranges: [{min: 0, max: 255, name: "Dimmer", function: "dimmer", sourceRefs: ["local-text"]}]
    }]}],
    evidence: [{sourceRef: "local-text", page: "", excerpt: table}]
  };
}

test("der optionale KI-Dienst meldet fehlende Anbieterzugänge ohne Netzverkehr", async () => {
  const ai = createProfileAi({env: {}, fetchProvider: () => { throw Error("Unerwartete Netzverbindung"); }});
  assert.equal(ai.status().preferred, "");
  assert.deepEqual(ai.status().providers.map(entry => [entry.id, entry.configured]), [["openai", false], ["gemini", false]]);
  await assert.rejects(ai.run(input), error => error.status === 503);
});

test("OpenAI nutzt den Responses-Endpunkt, verlangt das Profilschema und speichert übertragene Dateien nicht als Responses", async () => {
  let requests = 0;
  const ai = createProfileAi({
    env: {OPENAI_API_KEY: "unit-test-key"},
    fetchProvider: async (target, options) => {
      requests += 1;
      const body = JSON.parse(options.body);
      assert.equal(target, "https://api.openai.com/v1/responses");
      assert.equal(options.headers.Authorization, "Bearer unit-test-key");
      assert.equal(body.store, false);
      assert.equal(body.text.format.strict, true);
      assert.equal(body.text.format.schema.additionalProperties, false);
      const data = body.input.flatMap(message => message.content).map(item => item.text ?? "").join("");
      assert.match(data, /local-text/);
      return Response.json({status: "completed", output: [{type: "message", content: [{
        type: "output_text", text: JSON.stringify(documentedDraft())
      }]}], usage: {input_tokens: 120, output_tokens: 90, total_tokens: 210}});
    }
  });
  const result = await ai.run(input);
  assert.deepEqual(result.validationIssues, []);
  assert.equal(result.usage.totalTokens, 210);
  assert.equal(result.profile.sources[0].status, "detected");
  assert.equal(result.profile.sources[0].excerpt, table);
  const cached = await ai.run(input);
  assert.equal(cached.cached, true);
  assert.equal(requests, 1);
});

test("Gemini sendet strukturierte Eingaben und verwirft unbelegte Kanäle im Entwurf", async () => {
  const ai = createProfileAi({
    env: {GEMINI_API_KEY: "unit-test-key", LICHTREGIE_GEMINI_MODEL: "allowed-model"},
    fetchProvider: async (target, options) => {
      assert.equal(target, "https://generativelanguage.googleapis.com/v1beta/models/allowed-model:generateContent");
      assert.equal(options.headers["x-goog-api-key"], "unit-test-key");
      const body = JSON.parse(options.body);
      assert.equal(body.generationConfig.responseMimeType, "application/json");
      assert.equal(body.generationConfig.responseJsonSchema.type, "object");
      const extracted = documentedDraft();
      extracted.modes[0].footprint = 2;
      extracted.modes[0].channels.push({number: 2, name: "Kein Beleg", function: "reset", sourceRefs: ["unbekannt"]});
      return Response.json({candidates: [{finishReason: "STOP", content: {parts: [{text: JSON.stringify(extracted)}]}}],
        usageMetadata: {promptTokenCount: 110, candidatesTokenCount: 94, totalTokenCount: 204}});
    }
  });
  const result = await ai.run({...input, provider: "gemini"});
  assert.equal(result.profile.modes[0].channels.length, 1);
  assert.match(result.validationIssues.join(" "), /Kanal 2 fehlt/);
  assert.match(result.warnings.join(" "), /ohne zugeordnete Quellen/);
  assert.equal(result.usage.totalTokens, 204);
});

test("Dokumentlinks dürfen weder auf interne IP-Adressen noch auf eingebettete Zugangsdaten verweisen", async () => {
  const ai = createProfileAi({env: {OPENAI_API_KEY: "unit-test-key"}, fetchProvider: () => { throw Error("Unerwartete Netzverbindung"); }});
  for (const url of ["https://127.0.0.1/manual.pdf", "https://lichtregie.local/manual.pdf", "https://name:pass@example.org/manual.pdf"]) {
    await assert.rejects(ai.run({...input, urls: [url]}), error => error.status === 400);
  }
});
