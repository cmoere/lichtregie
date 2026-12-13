"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {createProfileAi} = require("../lib/profile-ai.cjs");

const manufacturer = "Lichtwerke";
const model = "Dimmer 101";
const identity = `Hersteller ${manufacturer}, Modell ${model}, Firmware 1.4`;
const modeHeader = "Standard · 1 DMX-Kanal";
const table = "Kanal 1: Dimmer, 0 bis 255; Standardwert 0.";
const input = {mode: "analyze", manufacturer, model, text: [identity, modeHeader, table].join("\n")};
const runtimeModel = {name: "fixture-test:latest", size: 1024, digest: "sha256:test"};
const usage = {prompt_eval_count: 21, eval_count: 42};

function documentedDraft(ref = "local-text", page = "") {
  return {
    schemaVersion: 1, manufacturer, model, type: "", description: "", deviceVersion: "", firmware: "1.4",
    physical: [], pixels: [], identityRefs: ["identity"], warnings: [], imageFindings: [],
    modes: [{name: "Standard", footprint: 1, sourceRefs: ["mode"], channels: [{
      number: 1, name: "Dimmer", function: "dimmer", group: "", min: 0, max: 255, default: 0,
      home: null, blackout: null, fine: null, invert: null, physicalMin: null, physicalMax: null, unit: "", pixel: null,
      sourceRefs: ["row"], ranges: [{min: 0, max: 255, name: "Dimmer", function: "dimmer", description: "", sourceRefs: ["row"]}]
    }]}],
    evidence: [["identity", identity], ["mode", modeHeader], ["row", table]].map(([id, excerpt]) => ({id, sourceRef: ref, page, excerpt}))
  };
}

function loopback({draft = documentedDraft(), capabilities = ["completion"], models = [runtimeModel], inspect = () => {},
  details = {}, onChat} = {}) {
  return async (target, options) => {
    const url = new URL(target);
    assert.equal(url.origin, "http://127.0.0.1:11434");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers?.Authorization, undefined);
    const body = options.body && JSON.parse(options.body);
    inspect(url.pathname, body, options);
    switch (url.pathname) {
      case "/api/tags":
        assert.equal(options.method, "GET");
        return Response.json({models});
      case "/api/show":
        assert.equal(options.method, "POST");
        assert.deepEqual(body, {model: runtimeModel.name});
        return Response.json({capabilities, ...details});
      case "/api/chat":
        assert.equal(options.method, "POST");
        assert.equal(body.model, runtimeModel.name);
        assert.equal(body.stream, false);
        assert.equal(body.keep_alive, 0);
        assert.equal(body.tools, undefined);
        assert.equal(body.format.additionalProperties, false);
        assert.equal(body.format.properties.schemaVersion.const, 1);
        assert.equal(body.messages[0].role, "system");
        assert.equal(body.messages[1].role, "user");
        if (onChat) return onChat(body, options);
        return Response.json({done: true, message: {content: JSON.stringify(draft)}, ...usage});
      default:
        throw Error(`Unexpected loopback path ${url.pathname}`);
    }
  };
}

function upload(name, mime, bytes) {
  return {name, mime, data: Buffer.from(bytes).toString("base64")};
}

test("ohne Ollama sind manuelle Quellverweise und bereits vorhandene Profile weiter verfügbar", async () => {
  let requests = 0;
  const ai = createProfileAi({env: {OPENAI_API_KEY: "ignored", GEMINI_API_KEY: "ignored"}, fetchProvider: async target => {
    assert.equal(target, "http://127.0.0.1:11434/api/tags");
    requests += 1;
    throw Error("Ollama off");
  }});
  const status = await ai.status();
  assert.equal(status.online, false);
  assert.equal(status.preferred, "");
  assert.deepEqual(status.providers.map(entry => [entry.id, entry.configured]), [["ollama", false]]);
  const manual = await ai.run({mode: "analyze", urls: ["https://maker.example.org/manual.pdf"]});
  assert.equal(manual.profile, null);
  assert.equal(manual.sources[0].url, "https://maker.example.org/manual.pdf");
  assert.equal(manual.sources[0].status, "undocumented");
  assert.equal(requests, 1);
  await assert.rejects(ai.run(input), error => error.status === 503);
  for (const provider of ["openai", "gemini"]) await assert.rejects(ai.run({...input, provider}), error => error.status === 400);
  assert.equal(requests, 2);
});

test("extrahiert Schema-Version 1 lokal und prüft Zitate vor dem Zwischenspeichern", async () => {
  let calls = 0;
  const ai = createProfileAi({fetchProvider: loopback({inspect(path, body) {
    if (path !== "/api/chat") return;
    calls += 1;
    const submitted = JSON.parse(body.messages[1].content);
    assert.equal(submitted.documents[0].sourceRef, "local-text");
    assert.equal(submitted.documents[0].text, input.text);
  }})});
  const status = await ai.status();
  assert.equal(status.online, true);
  assert.equal(status.preferred, "ollama");
  assert.deepEqual(status.selected, {...runtimeModel, text: true, vision: false});
  const result = await ai.run(input);
  assert.deepEqual(result.validationIssues, []);
  assert.equal(result.usage.totalTokens, 63);
  assert.equal(result.modelDigest, runtimeModel.digest);
  const row = result.profile.modes[0].channels[0];
  assert.equal(row.default, 0);
  assert.equal(row.home, null);
  assert.deepEqual(row.ranges.map(({min, max, function: key}) => [min, max, key]), [[0, 255, "dimmer"]]);
  const citation = result.profile.sources.find(source => source.id === row.sourceIds[0]);
  assert.equal(citation.documentId, "local-text");
  assert.equal(citation.status, "detected");
  assert.equal(citation.excerpt, table);
  assert.equal(citation.analyzedAt, result.analyzedAt);
  assert.equal((await ai.run(input)).cached, true);
  assert.equal(calls, 1);
  assert.equal((await ai.run({...input, refresh: true})).cached, false);
  assert.equal(calls, 2);
});

test("ein zitierter Abschnitt belegt keine erfundenen DMX-Werte, Kanäle oder Seiten", async () => {
  const draft = documentedDraft();
  const channel = draft.modes[0].channels[0];
  channel.default = 1;
  channel.home = 255;
  channel.ranges.push({min: 5, max: 155, name: "Dimmer", description: "", function: "dimmer", sourceRefs: ["row"]});
  draft.modes[0].channels.push({...channel, number: 2, name: "Reset", function: "reset", sourceRefs: ["other-page"], ranges: []});
  draft.evidence.push({id: "other-page", sourceRef: "local-text", page: "42", excerpt: table});
  const ai = createProfileAi({fetchProvider: loopback({draft})});
  const result = await ai.run(input);
  assert.equal(result.profile.modes[0].channels.length, 1);
  const selected = result.profile.modes[0].channels[0];
  assert.equal(selected.default, null);
  assert.equal(selected.home, null);
  assert.equal(selected.function, "control");
  assert.equal(selected.ranges.length, 1);
  assert.match(result.warnings.join(" "), /passende zitierte Fundstelle/);
  assert.ok(result.profile.sources.every(source => source.page !== "42"));
});

test("ungueltige Schema-Versionen und zusätzliche Felder werden serverseitig abgelehnt", async () => {
  for (const invalid of [{...documentedDraft(), schemaVersion: 2}, {...documentedDraft(), secret: "irrelevant"}]) {
    const ai = createProfileAi({fetchProvider: loopback({draft: invalid})});
    await assert.rejects(ai.run(input), error => error.status === 502 && /Profilschema/.test(error.message));
  }
});

test("Cloudmodelle und Remote-Aliase laufen nicht über Ollama mit Quelldaten an", async () => {
  const models = [{...runtimeModel, name: "fixture-cloud:latest"}, {...runtimeModel, name: "remote", remote_host: "https://example.org"}, runtimeModel];
  const ai = createProfileAi({fetchProvider: loopback({models, details: {modelfile: "FROM https://ollama.com/cloud"}, inspect(path) {
    assert.notEqual(path, "/api/chat");
  }})});
  const status = await ai.status();
  assert.deepEqual(status.models.map(entry => entry.name), [runtimeModel.name]);
  assert.equal(status.selected, null);
  await assert.rejects(ai.run(input), error => error.status === 503);
});

test("PDF-Seiten werden lokal mit Layout und exakter Seitenbindung verarbeitet", async () => {
  const file = upload("Bedienungsanleitung.pdf", "application/pdf", "%PDF-1.6");
  const documentTool = async (program, args, data) => {
    assert.equal(program, "pdftotext");
    assert.deepEqual(args, ["-layout", "-enc", "UTF-8", "-", "-"]);
    assert.equal(data.toString(), "%PDF-1.6");
    return Buffer.from(`Einleitung\f${input.text}\f`);
  };
  const fetchProvider = loopback({draft: documentedDraft("local-1-p2", "2"), inspect(path, body) {
    if (path !== "/api/chat") return;
    const {documents} = JSON.parse(body.messages[1].content);
    assert.deepEqual(documents.map(({sourceRef, page}) => [sourceRef, page]), [["local-1-p1", "1"], ["local-1-p2", "2"]]);
    assert.doesNotMatch(body.messages[1].content, /%PDF/);
  }});
  const progress = [];
  const result = await createProfileAi({documentTool, fetchProvider}).run({mode: "analyze", files: [file]}, {progress: stage => progress.push(stage)});
  assert.deepEqual(progress, ["model", "prepare", "pdf", "extract", "check"]);
  assert.deepEqual(result.validationIssues, []);
  assert.ok(result.profile.sources.every(source => source.page === "2" && source.documentId === "local-1"));
});

test("Bild-OCR bleibt als unsicher erkennbar und Bildbytes gehen nur an ein lokales Vision-Modell", async () => {
  const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const file = upload("DMX.png", "image/png", bytes);
  const documentTool = async (program, args) => {
    assert.equal(program, "tesseract");
    assert.deepEqual(args, ["stdin", "stdout", "--psm", "6"]);
    return Buffer.from(input.text);
  };
  for (const vision of [true, false]) {
    const capabilities = vision ? ["completion", "vision"] : ["completion"];
    const fetchProvider = loopback({capabilities, draft: documentedDraft("local-1"), inspect(path, body) {
      if (path !== "/api/chat") return;
      assert.deepEqual(body.messages[1].images, vision ? [bytes.toString("base64")] : undefined);
    }});
    const result = await createProfileAi({documentTool, fetchProvider}).run({mode: "analyze", files: [file]});
    assert.ok(result.profile.sources.every(source => source.status === "uncertain"));
    assert.match(result.warnings.join(" "), /OCR/);
  }
});

test("Bildablesungen ohne OCR-Zitat bleiben visuelle Hinweise außerhalb der Profilwerte", async () => {
  const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const draft = documentedDraft("local-1");
  draft.imageFindings = ["Kanal 1 könnte ein Dimmer sein."];
  const documentTool = async () => { throw Error("OCR ist nicht installiert."); };
  const result = await createProfileAi({documentTool, fetchProvider: loopback({capabilities: ["completion", "vision"], draft})})
    .run({mode: "analyze", files: [upload("DMX.png", "image/png", bytes)]});
  assert.equal(result.profile, null);
  assert.deepEqual(result.imageFindings, draft.imageFindings);
  assert.match(result.warnings.join(" "), /Kein zitierfähiger OCR-Text/);
});

test("Dokumentlinks bleiben lokale Listenwerte und interne Adressen oder Zugangsdaten werden abgewiesen", async () => {
  const ai = createProfileAi({fetchProvider: loopback({inspect(path, body) {
    if (path === "/api/chat") assert.doesNotMatch(body.messages[1].content, /example\.org/);
  }})});
  for (const url of ["https://127.0.0.1/manual.pdf", "https://lichtregie.local/manual.pdf", "https://name:pass@example.org/manual.pdf"]) {
    await assert.rejects(ai.run({...input, urls: [url]}), error => error.status === 400);
  }
  const result = await ai.run({...input, urls: ["https://maker.example.org/manual.pdf"]});
  assert.ok(result.profile.sources.some(source => source.url === "https://maker.example.org/manual.pdf"));
});

test("Analyse belegt nur einen Platz und Abbruch gibt ihn frei", async () => {
  let entered;
  const ready = new Promise(resolve => { entered = resolve; });
  const ai = createProfileAi({fetchProvider: loopback({onChat(body, {signal}) {
    entered();
    return new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), {once: true}));
  }})});
  const abort = new AbortController();
  const operation = ai.run(input, {signal: abort.signal});
  await ready;
  await assert.rejects(ai.run(input), error => error.status === 429);
  abort.abort();
  await assert.rejects(operation, {name: "AbortError"});
  assert.equal((await ai.status()).activeTasks, 0);
  const live = createProfileAi({isLive: () => true, fetchProvider: () => { throw Error("Unerwartete Netzverbindung"); }});
  await assert.rejects(live.run(input), error => error.status === 423);
});
