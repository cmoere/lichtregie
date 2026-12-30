"use strict";
// Built-in AI for PGB Light: llama.cpp (node-llama-cpp, shipped with the app) runs an open
// language model on this computer. The model is downloaded once on request from a pinned,
// checksum-verified source. Free, offline after the download, no separate installation.
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {createHash} = require("node:crypto");

const model = Object.freeze({
  id: "qwen3-4b-instruct-2507-q4km",
  name: "Qwen3 4B Instruct",
  vendor: "Qwen (Alibaba Cloud)",
  license: "Apache-2.0",
  file: "Qwen3-4B-Instruct-2507-Q4_K_M.gguf",
  url: "https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf",
  homepage: "https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507",
  sha256: "3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597",
  size: 2497281120,
  minimumMemory: 6 * 1024 ** 3
});

const GiB = 1024 ** 3;
function qwen(parameters, revision, size, sha256, minimumMemory) {
  const name = "Qwen3-" + parameters + "B";
  const file = name + "-Q4_K_M.gguf";
  return Object.freeze({...model, id: name.toLowerCase() + "-q4km", name: name.replace("-", " "), file,
    url: "https://huggingface.co/unsloth/" + name + "-GGUF/resolve/" + revision + "/" + file,
    homepage: "https://huggingface.co/Qwen/" + name, size, sha256, minimumMemory: minimumMemory * GiB});
}
const tiers = Object.freeze({
  basic: model,
  standard: qwen(8, "a6adef130ffb23ddaf1a62fec9dced968c9bc482", 5027784512,
    "120307ba529eb2439d6c430d94104dabd578497bc7bfe7e322b5d9933b449bd4", 12),
  pro: qwen(14, "a04a82c4739b3ef5fa6da7d10261db2c67dd1985", 9001753984,
    "5eaa0870bd81ed3b58a630a271234cfa604e43ffb3a19cd68e54a80dd9d52a66", 20)
});
function recommendTier(memory, threads, options) {
  // Leave room for PGB Light, the operating system and a working context.
  return [["pro",24,8],["standard",16,6],["basic",6,1]].find(([key,ram,cpu]) =>
    memory >= (ram - 0.5) * GiB && threads >= cpu && options.some(item => item.key === key && item.available))?.[0] ?? null;
}

class BuiltinAiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// node-llama-cpp grammars support a JSON-schema subset: nullable values become oneOf,
// numeric bounds and very large limits are checked after generation instead.
function grammarSchema(schema) {
  if (Array.isArray(schema)) return schema.map(grammarSchema);
  if (!schema || typeof schema !== "object") return schema;
  if (schema.anyOf) return {oneOf: schema.anyOf.map(grammarSchema)};
  if (schema.const !== undefined) return {const: schema.const};
  if (schema.enum) return {enum: schema.enum};
  switch (schema.type) {
    case "object": return {type: "object", properties: Object.fromEntries(Object.entries(schema.properties ?? {})
      .map(([key, value]) => [key, grammarSchema(value)])), required: schema.required ?? Object.keys(schema.properties ?? {}),
    additionalProperties: false};
    case "array": return {type: "array", items: grammarSchema(schema.items), ...(schema.maxItems <= 64 && {maxItems: schema.maxItems})};
    case "string": return {type: "string", ...(schema.maxLength <= 400 && {maxLength: schema.maxLength})};
    default: return {type: schema.type};
  }
}

// Bring generated JSON into the exact shape of the schema: truncate long text and lists,
// drop numbers outside the allowed range (to null where allowed).
function fitSchema(value, schema) {
  if (schema.enum) return schema.enum.includes(value) ? value : schema.enum.includes("custom") ? "custom" : schema.enum.includes("") ? "" : undefined;
  if (schema.anyOf) {
    if (value === null && schema.anyOf.some(option => option.type === "null")) return null;
    const option = schema.anyOf.find(entry => entry.type !== "null");
    const fitted = fitSchema(value, option);
    return fitted === undefined ? (schema.anyOf.some(entry => entry.type === "null") ? null : undefined) : fitted;
  }
  switch (schema.type) {
    case "object": {
      if (!value || typeof value !== "object" || Array.isArray(value)) value = {};
      const result = {};
      for (const [key, child] of Object.entries(schema.properties)) {
        const fitted = fitSchema(value[key], child);
        // A present but unusable value invalidates the entry (e.g. a DMX range 0–300); missing keys get empty values.
        if (fitted === undefined && value[key] !== undefined && value[key] !== null) return undefined;
        result[key] = fitted === undefined ? emptyFor(child) : fitted;
      }
      return result;
    }
    case "array": return (Array.isArray(value) ? value : []).slice(0, schema.maxItems ?? Infinity)
      .map(item => fitSchema(item, schema.items)).filter(item => item !== undefined);
    case "string": return typeof value === "string" ? value.slice(0, schema.maxLength ?? Infinity) :
      typeof value === "number" ? String(value) : "";
    case "integer": {
      if (schema.const !== undefined) return schema.const;
      const number = typeof value === "string" && /^\s*-?\d+\s*$/.test(value) ? Number(value) : value;
      if (!Number.isSafeInteger(number)) return undefined;
      if ((schema.minimum !== undefined && number < schema.minimum) || (schema.maximum !== undefined && number > schema.maximum)) return undefined;
      return number;
    }
    case "number": return Number.isFinite(value) ? value : undefined;
    case "boolean": return typeof value === "boolean" ? value : undefined;
    case "null": return null;
    default: return undefined;
  }
}

function emptyFor(schema) {
  if (schema.enum) return schema.enum.includes("") ? "" : schema.enum.includes("custom") ? "custom" : schema.enum[0];
  if (schema.anyOf) return schema.anyOf.some(option => option.type === "null") ? null : emptyFor(schema.anyOf[0]);
  if (schema.const !== undefined) return schema.const;
  return {object: () => fitSchema({}, schema), array: () => [], string: () => "", integer: () => 0, number: () => 0, boolean: () => false}[schema.type]?.() ?? null;
}

function createBuiltinAi({directory, fetchImpl = globalThis.fetch, loadRuntime = () => import("node-llama-cpp"),
  totalMemory = os.totalmem, idleMs = 5 * 60 * 1000, modelInfo = model, catalogue = modelInfo === model ? tiers : {basic:modelInfo},
  parallelism = os.availableParallelism?.() ?? os.cpus().length, isLive = () => false} = {}) {
  if (!directory) throw new Error("Für die eingebaute KI fehlt der Speicherort.");
  let file, partial;
  let download = null;
  let lastError = "";
  let runtime = null;
  let loading = null;
  let idleTimer = null;
  let queue = Promise.resolve();
  let busy = false;

  const installed = () => {
    try { return fs.statSync(file).size === modelInfo.size; }
    catch { return false; }
  };

  let changing = false;
  let managing = false;
  async function manage(action) {
    if (changing || managing) throw conflict();
    managing = true;
    try { await action(); } finally { managing = false; }
    return status();
  }
  function hardware() {
    let free = null;
    try {
      const stats = fs.statfsSync(fs.existsSync(directory) ? directory : path.dirname(directory));
      free = Number(stats.bavail) * Number(stats.bsize);
    } catch { /* Recheck the target volume before download. */ }
    const memory = totalMemory();
    const options = Object.entries(catalogue).map(([key, info]) => {
      const target = path.join(directory, info.file);
      const sizeOf = name => { try { return fs.statSync(name).size; } catch { return 0; } };
      const present = sizeOf(target) === info.size;
      const part = sizeOf(target + ".part");
      const needed = present ? 0 : info.size - (part <= info.size ? part : 0) + GiB;
      return {key, name:info.name, size:info.size, installed:present, minimumMemory:info.minimumMemory,
        available:memory >= info.minimumMemory && (free === null || free >= needed)};
    });
    return {memory, threads:parallelism, arch:process.arch, free, options, recommended:recommendTier(memory,parallelism,options)};
  }
  function status() {
    return {
      tier, hardware:hardware(), changing, live:isLive(), provider: "builtin", name: `Eingebaute KI · ${modelInfo.name}`, model: {...modelInfo},
      installed: installed(), loaded: Boolean(runtime), busy,
      download: download ? {received: download.received, total: modelInfo.size, stage: download.stage, automatic: download.automatic} : null,
      auto: settings.auto !== false, asked: settings.asked === true, notice: autoEnabled && !settings.asked,
      error: lastError, memory: totalMemory(), memoryWarning: totalMemory() < modelInfo.minimumMemory ?
        "Dieser Computer hat wenig Arbeitsspeicher. Die eingebaute KI kann langsam sein." : ""
    };
  }

  async function hashFile(target, signal) {
    const hash = createHash("sha256");
    for await (const chunk of fs.createReadStream(target, {highWaterMark: 4 * 1024 * 1024})) {
      signal?.throwIfAborted();
      hash.update(chunk);
    }
    return hash.digest("hex");
  }

  async function runDownload(controller) {
    await fsp.mkdir(directory, {recursive: true});
    let offset = 0;
    try { offset = (await fsp.stat(partial)).size; } catch {}
    if (offset > modelInfo.size) { await fsp.rm(partial, {force: true}); offset = 0; }
    const hash = createHash("sha256");
    if (offset) {
      download.stage = "check";
      for await (const chunk of fs.createReadStream(partial, {end: offset - 1, highWaterMark: 4 * 1024 * 1024})) {
        controller.signal.throwIfAborted();
        hash.update(chunk);
      }
    }
    download.received = offset;
    download.stage = "download";
    if (offset < modelInfo.size) {
      const response = await fetchImpl(modelInfo.url, {signal: controller.signal, redirect: "follow",
        headers: offset ? {Range: `bytes=${offset}-`} : {}});
      if (offset && response.status === 200) {
        // Server ignored the range request: start over.
        await fsp.rm(partial, {force: true});
        await response.body?.cancel();
        download.received = 0;
        return runDownload(controller);
      }
      if (!(response.status === 200 || response.status === 206) || !response.body) {
        await response.body?.cancel().catch(() => {});
        throw new BuiltinAiError(502, `Der Download ist fehlgeschlagen (HTTP ${response.status}). Prüfe die Internetverbindung und versuche es erneut.`);
      }
      const out = fs.createWriteStream(partial, {flags: offset ? "a" : "w"});
      // If no data arrives for 60 s the connection is stuck: stop and resume.
      const stall = new AbortController();
      let watchdog = setTimeout(() => stall.abort(), 60_000);
      const reader = response.body;
      try {
        for await (const chunk of reader) {
          clearTimeout(watchdog);
          watchdog = setTimeout(() => { stall.abort(); reader.cancel?.().catch(() => {}); }, 60_000);
          controller.signal.throwIfAborted();
          if (stall.signal.aborted) throw new BuiltinAiError(504, "Die Verbindung ist hängen geblieben.");
          hash.update(chunk);
          download.received += chunk.length;
          if (download.received > modelInfo.size) throw new BuiltinAiError(502, "Die heruntergeladene Datei ist größer als erwartet.");
          if (!out.write(chunk)) await new Promise(resolve => out.once("drain", resolve));
        }
      } finally {
        clearTimeout(watchdog);
        await new Promise(resolve => out.end(resolve));
      }
    }
    download.stage = "verify";
    if (download.received !== modelInfo.size) throw new BuiltinAiError(502, "Der Download wurde unterbrochen. Starte ihn erneut – er wird fortgesetzt.");
    if (hash.digest("hex") !== modelInfo.sha256) {
      await fsp.rm(partial, {force: true});
      throw new BuiltinAiError(502, "Die Prüfsumme des KI-Modells stimmt nicht. Die Datei wurde verworfen. Starte den Download erneut.");
    }
    await fsp.rename(partial, file);
  }

  // Automatic download: starts by itself once the person has answered the notice about the AI ("asked").
  // Cancelling or removing the model switches it off; it can be switched on again in the settings.
  const settingsFile = path.join(directory, "einstellungen.json");
  function readSettings() {
    try { return {auto: true, ...JSON.parse(fs.readFileSync(settingsFile, "utf8"))}; } catch { return {auto: true}; }
  }
  let settings = readSettings();
  let tier = Object.hasOwn(catalogue,settings.tier) ? settings.tier : "basic";
  function activate(key) {
    tier = key;
    modelInfo = catalogue[key];
    file = path.join(directory, modelInfo.file);
    partial = file + ".part";
  }
  activate(tier);
  const conflict = () => new BuiltinAiError(409, "Während eines Downloads, einer KI-Anfrage oder der Lichtausgabe ist kein Modellwechsel möglich.");
  async function selectTier(key) {
    if (!Object.hasOwn(catalogue,key)) throw new BuiltinAiError(400,"Unbekannte LUMI-Stufe.");
    if (busy || loading || managing || changing || download || isLive()) throw conflict();
    if (key === tier) return status();
    if (!hardware().options.find(item => item.key === key).available) {
      throw new BuiltinAiError(409,"Für diese Stufe reicht der RAM oder der freie Speicherplatz nicht aus.");
    }
    changing = true;
    clearTimeout(autoTimer);
    try {
      await unload();
      const next = {...settings, tier:key, auto:false, asked:true};
      await fsp.mkdir(directory,{recursive:true});
      await fsp.writeFile(settingsFile + ".tmp",JSON.stringify(next));
      await fsp.rename(settingsFile + ".tmp",settingsFile);
      settings = next;
      activate(key);
      lastError = "";
    } finally { changing = false; scheduleAuto(autoRetryMs); }
    return status();
  }
  let autoTimer = null;
  let autoEnabled = false;
  let autoRetryMs = 10 * 60_000;
  async function writeSettings(next) {
    settings = {...settings, ...next};
    await fsp.mkdir(directory, {recursive: true});
    await fsp.writeFile(settingsFile, JSON.stringify(settings));
  }
  async function freeSpace() {
    try {
      await fsp.mkdir(directory, {recursive: true});
      const stats = await fsp.statfs(directory);
      return Number(stats.bavail) * Number(stats.bsize);
    } catch { return Infinity; }
  }
  function scheduleAuto(delay) {
    clearTimeout(autoTimer);
    if (!autoEnabled || !settings.asked || !settings.auto || installed()) return;
    autoTimer = setTimeout(runAuto, delay);
    autoTimer.unref?.();
  }
  async function runAuto() {
    if (changing || !autoEnabled || !settings.asked || !settings.auto || installed() || download) return;
    if (totalMemory() < modelInfo.minimumMemory) return;
    const selected = modelInfo;
    let have = 0;
    try { have = (await fsp.stat(partial)).size; } catch {}
    const free = await freeSpace();
    if (changing || selected !== modelInfo || !settings.auto || download) return;
    if (free < modelInfo.size - have + GiB) {
      lastError = "Für die eingebaute KI fehlt Speicherplatz. Der Download startet, sobald genug Platz frei ist.";
      return scheduleAuto(autoRetryMs);
    }
    startDownload({automatic: true});
    download?.promise.then(() => { if (!installed()) scheduleAuto(autoRetryMs); });
  }
  /** Starts the automatic download after a short delay (desktop app only). */
  function autoStart({delayMs = 20_000, retryMs = autoRetryMs} = {}) {
    autoEnabled = true;
    autoRetryMs = retryMs;
    scheduleAuto(delayMs);
    return status();
  }
  const setAuto = on => manage(() => configureAuto(on));
  async function configureAuto(on) {
    if (changing) throw conflict();
    if (on && !installed() && !hardware().options.find(item=>item.key===tier).available)
      throw new BuiltinAiError(409,"Für diese Stufe reicht der RAM oder der freie Speicherplatz nicht aus.");
    await writeSettings({auto: Boolean(on), asked: true});
    if (on) { autoEnabled = true; if (!installed() && !download) startDownload({automatic: true}); }
    else clearTimeout(autoTimer);
    return status();
  }

  function startDownload({automatic = false} = {}) {
    if (changing) throw conflict();
    if (installed()) return status();
    if (download) return status();
    const controller = new AbortController();
    lastError = "";
    download = {received: 0, stage: "start", controller, automatic};
    // A few automatic retries (the download resumes where it stopped) for flaky connections.
    const attempt = async (left) => {
      try { await runDownload(controller); }
      catch (error) {
        if (controller.signal.aborted || left <= 0 || /Prüfsumme|größer als erwartet/.test(error.message)) throw error;
        download.stage = "retry";
        await new Promise(resolve => setTimeout(resolve, 5000));
        controller.signal.throwIfAborted();
        return attempt(left - 1);
      }
    };
    download.promise = attempt(4).catch(error => {
      if (!controller.signal.aborted) lastError = error instanceof BuiltinAiError ? error.message :
        "Der Download ist fehlgeschlagen. Prüfe die Internetverbindung und versuche es erneut.";
    }).finally(() => { download = null; });
    return status();
  }

  const cancelDownload = () => manage(stopDownload);
  async function stopDownload() {
    download?.controller.abort();
    clearTimeout(autoTimer);
    await writeSettings({auto: false}).catch(() => {});
    return status();
  }

  async function unload() {
    clearTimeout(idleTimer);
    const current = runtime;
    runtime = null;
    if (current) {
      await current.context?.dispose().catch(() => {});
      await current.model?.dispose().catch(() => {});
    }
  }

  const remove = () => manage(removeSelected);
  async function removeSelected() {
    if (busy) throw new BuiltinAiError(409, "Die KI arbeitet gerade. Warte, bis die Anfrage fertig ist.");
    clearTimeout(autoTimer);
    await writeSettings({auto: false}).catch(() => {});
    download?.controller.abort();
    await download?.promise;
    await unload();
    await fsp.rm(file, {force: true});
    await fsp.rm(partial, {force: true});
    return status();
  }

  async function ensureRuntime() {
    if (runtime) return runtime;
    if (!installed()) throw new BuiltinAiError(409, "Das KI-Modell ist noch nicht geladen. Lade es einmalig unter Einstellungen → KI herunter.");
    loading ??= (async () => {
      const llamaCpp = await loadRuntime();
      const logLevel = llamaCpp.LlamaLogLevel?.error ?? "error";
      const threads = Math.max(2, Math.min(12, (os.availableParallelism?.() ?? os.cpus().length) - 1));
      // Graphics card first; if that fails (driver, too little video memory) the processor alone.
      const attempts = process.platform === "darwin" && process.arch === "arm64" ? ["auto"] : ["auto", false];
      let failure;
      for (const gpu of attempts) {
        let llama;
        let loaded;
        try {
          llama = await llamaCpp.getLlama({gpu, build: "never", progressLogs: false, logLevel});
          loaded = await llama.loadModel({modelPath: file, ...(gpu === false ? {gpuLayers: 0} : {})});
          let context;
          for (const contextSize of [{min: 4096, max: 12_288}, {min: 2048, max: 4096}]) {
            try { context = await loaded.createContext({contextSize, threads}); break; }
            catch (error) { failure = error; }
          }
          if (!context) throw failure;
          runtime = {llamaCpp, llama, model: loaded, context, gpu};
          return runtime;
        } catch (error) {
          failure = error;
          await loaded?.dispose().catch(() => {});
        }
      }
      throw failure;
    })().catch(error => {
      lastError = "Die eingebaute KI konnte nicht gestartet werden. Schließe andere Programme und versuche es erneut.";
      throw new BuiltinAiError(500, `${lastError} (${error.message})`);
    }).finally(() => { loading = null; });
    return loading;
  }

  function scheduleUnload() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!busy) unload(); }, idleMs);
    idleTimer.unref?.();
  }

  // One request at a time; the context is reused across requests.
  function generate({system, history = [], prompt, schema, maxTokens: requested = 2048, temperature = 0.2, signal, onText}) {
    let maxTokens = requested;
    const task = queue.then(async () => {
      signal?.throwIfAborted();
      if (changing || managing) throw conflict();
      busy = true;
      try {
        const {llamaCpp, llama, context, model: loaded} = await ensureRuntime();
        // Keep everything inside the context window: shorten the answer budget, drop old chat turns,
        // and shorten an overlong request instead of failing.
        const size = Number(context.contextSize) || 8192;
        const count = text => { try { return loaded.tokenize(String(text ?? "")).length; } catch { return Math.ceil(String(text ?? "").length / 3); } };
        maxTokens = Math.max(256, Math.min(maxTokens, Math.floor(size / 3)));
        let room = size - maxTokens - count(system) - 200;
        let promptText = String(prompt ?? "");
        let promptTokens = count(promptText);
        if (promptTokens > room) {
          promptText = promptText.slice(0, Math.max(500, Math.floor(promptText.length * room / promptTokens * 0.95))) +
            "\n\n[Gekürzt: Der Text war für die eingebaute KI zu lang.]";
          promptTokens = count(promptText);
        }
        room -= promptTokens;
        const kept = [];
        for (const entry of [...history].reverse()) {
          const tokens = count(entry.content);
          if (tokens > room) break;
          room -= tokens;
          kept.unshift(entry);
        }
        if (kept.length % 2 && kept[0]?.role !== "user") kept.shift();
        const sequence = context.getSequence();
        try {
          const session = new llamaCpp.LlamaChatSession({contextSequence: sequence, systemPrompt: system,
            autoDisposeSequence: false});
          if (kept.length) session.setChatHistory([{type: "system", text: system}, ...kept.map(entry =>
            entry.role === "user" ? {type: "user", text: entry.content} : {type: "model", response: [entry.content]})]);
          const grammar = schema ? await llama.createGrammarForJsonSchema(grammarSchema(schema)) : undefined;
          if (tier !== "basic") promptText += "\n/no_think";
          const answer = await session.promptWithMeta(promptText, {grammar, maxTokens, temperature, signal, ...(onText ? {onTextChunk: onText} : {}),
            budgets: {thoughtTokens: 0}, trimWhitespaceSuffix: true});
          session.dispose({disposeSequence: false});
          const incomplete = answer.stopReason === "maxTokens";
          let value;
          if (schema) {
            try { value = fitSchema(JSON.parse(answer.responseText), schema) ?? emptyFor(schema); }
            catch { throw new BuiltinAiError(502, incomplete ? "Die Antwort der KI war zu lang und ist unvollständig. Teile das Material in kleinere Abschnitte." :
              "Die KI hat keine lesbare Antwort geliefert. Bitte erneut versuchen."); }
          } else value = answer.responseText.trim();
          return {text: schema ? JSON.stringify(value) : value, value, incomplete, model: `${modelInfo.name} (${modelInfo.id})`};
        } finally {
          sequence.dispose();
        }
      } catch (error) {
        // After an internal error start fresh next time (a broken context must not block later requests).
        if (!signal?.aborted && !(error instanceof BuiltinAiError && error.status < 500)) await unload().catch(() => {});
        throw error;
      } finally {
        busy = false;
        scheduleUnload();
      }
    });
    queue = task.catch(() => {});
    return task;
  }

  async function selfTest() {
    const llamaCpp = await loadRuntime();
    // Apple-silicon Macs only ship the Metal build of llama.cpp, so the check must use the GPU there.
    const gpu = process.platform === "darwin" && process.arch === "arm64" ? "metal" : false;
    const llama = await llamaCpp.getLlama({gpu, build: "never", progressLogs: false,
      logLevel: llamaCpp.LlamaLogLevel?.error ?? "error"});
    await llama.createGrammarForJsonSchema({type: "object", properties: {ok: {type: "boolean"}}, required: ["ok"]});
    return true;
  }

  const routes = new Map([["status", "GET"], ["download", "POST"], ["cancel", "POST"], ["remove", "POST"], ["auto-on", "POST"], ["auto-off", "POST"]]);
  for (const key of Object.keys(catalogue)) routes.set("tier-" + key, "POST");
  function action(req) {
    const route = req.url?.split("?")[0];
    if (!route?.startsWith("/ai/builtin/")) return null;
    const name = route.slice("/ai/builtin/".length);
    return routes.get(name) === req.method || (name === "status" && req.method === "POST") ? name : null;
  }

  async function handle(req, res, {response}) {
    try {
      const name = action(req);
      if (name?.startsWith("tier-")) return response(res, 200, await selectTier(name.slice(5)));
      switch (name) {
        case "status": return response(res, 200, status());
        case "download": return response(res, 200, await setAuto(true));
        case "cancel": return response(res, 200, await cancelDownload());
        case "auto-on": return response(res, 200, await setAuto(true));
        case "auto-off": return response(res, 200, await setAuto(false));
        case "remove": return response(res, 200, await remove());
        default: return response(res, 404, {error: "Unbekannte Aktion."});
      }
    } catch (error) {
      return response(res, error.status || 500, {error: error.message});
    }
  }

  return {status, startDownload, cancelDownload, remove, autoStart, setAuto, generate, unload, selfTest, installed,
    matches: req => Boolean(action(req)), handle, selectTier, get model() { return modelInfo; }};
}

module.exports = {createBuiltinAi, grammarSchema, fitSchema, BuiltinAiError, model, tiers, recommendTier};
