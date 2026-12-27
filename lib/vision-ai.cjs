"use strict";
// Picture AI: an open model that really looks at photos (devices, stage). It is an extra that is only loaded on
// request, because it is large. The model runs in llama.cpp's own server program on this computer: reachable only
// from here (127.0.0.1), with a random key, started for a question and ended after a few minutes without one.
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const {createHash, randomBytes} = require("node:crypto");
const {execFile, spawn} = require("node:child_process");
const {fitSchema} = require("./builtin-ai.cjs");

const model = Object.freeze({
  id: "qwen3-vl-4b-instruct-q4km", name: "Qwen3-VL 4B Instruct", vendor: "Qwen (Alibaba Cloud)", license: "Apache-2.0",
  homepage: "https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF", minimumMemory: 7.5 * 1024 ** 3
});
const source = "https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/bdc46888d3da9c4578c765ca9eb9f5a385a64e6c/";
const modelFiles = Object.freeze([
  {role: "model", file: "Qwen3VL-4B-Instruct-Q4_K_M.gguf", size: 2497281664, sha256: "66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a", url: source + "Qwen3VL-4B-Instruct-Q4_K_M.gguf"},
  {role: "eyes", file: "mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf", size: 453974304, sha256: "30ba2c7dd3127a4561b6cba9d13d0f711c91bdb38742e2f56d73c8cb596bd06d", url: source + "mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf"}
]);
// Official builds of llama.cpp (MIT). There is none for Macs with an Intel processor any more.
const build = "b13368", builds = `https://github.com/ggml-org/llama.cpp/releases/download/${build}/`;
const programs = Object.freeze({
  "darwin-arm64": {file: `llama-${build}-bin-macos-arm64.tar.gz`, sha256: "615d610946ca893197d29d6fe4fced29db4a65aafc06c6883617902cdf8b066c", about: 16_800_000},
  "win32-x64": {file: `llama-${build}-bin-win-vulkan-x64.zip`, sha256: "77549767d85ad0fa04d8c5823394baad7b24ee032e2f444b065c65d51e125a07", about: 29_300_000},
  "linux-x64": {file: `llama-${build}-bin-ubuntu-x64.tar.gz`, sha256: "20bc773e5520fd593df1cd7f51d9845f4b7e565296fbda940db739727358ba83", about: 24_501_903}
});

class VisionError extends Error { constructor(status, message) { super(message); this.status = status; } }
const run = (file, args, options) => new Promise((resolve, reject) => execFile(file, args, options, (error, stdout) => error ? reject(error) : resolve(stdout)));
const freePort = () => new Promise((resolve, reject) => { const server = net.createServer(); server.once("error", reject); server.listen(0, "127.0.0.1", () => { const {port} = server.address(); server.close(() => resolve(port)); }); });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function createVisionAi({directory, fetchImpl = globalThis.fetch, platform = `${process.platform}-${process.arch}`, files = modelFiles, program = programs[platform], modelInfo = model, idleMs = 4 * 60_000, totalMemory = os.totalmem, beforeStart = async () => {}, isLive = () => false, startMs = 240_000} = {}) {
  if (!directory) throw new Error("Für die Bild-KI fehlt der Speicherort.");
  const folder = path.join(directory, "bild-ki"), unpacked = path.join(folder, `llama-${build}`), ready = path.join(unpacked, ".bereit");
  const all = program ? [...files, {role: "program", url: builds + program.file, ...program}] : [];
  const at = item => path.join(folder, item.file);
  let download = null, lastError = "", server = null, starting = null, idleTimer = null, queue = Promise.resolve(), busy = false;

  const has = item => { if (item.role === "program") return fs.existsSync(ready); try { return fs.statSync(at(item)).size === item.size; } catch { return false; } };
  const installed = () => all.length > 0 && all.every(has);
  const total = () => all.reduce((sum, item) => sum + (item.size ?? item.about), 0);
  function status() {
    return {supported: all.length > 0, installed: installed(), running: Boolean(server), busy, error: lastError, model: {...modelInfo, size: total()}, memory: totalMemory(),
      memoryWarning: totalMemory() < modelInfo.minimumMemory ? "Dieser Computer hat weniger als 8 GB Arbeitsspeicher. Die Bild-KI kann sehr langsam sein oder nicht starten." : "",
      download: download ? {received: download.done + download.received, total: total(), stage: download.stage} : null};
  }

  async function hashOf(file, signal) {
    const hash = createHash("sha256");
    for await (const chunk of fs.createReadStream(file, {highWaterMark: 4 * 1024 * 1024})) { signal?.throwIfAborted(); hash.update(chunk); }
    return hash.digest("hex");
  }
  async function fetchFile(item, signal) {
    const partial = `${at(item)}.part`;
    let offset = 0;
    try { offset = (await fsp.stat(partial)).size; } catch { /* Starts from the beginning. */ }
    if (item.size && offset > item.size) { await fsp.rm(partial, {force: true}); offset = 0; }
    download.received = offset;
    download.stage = "download";
    if (!item.size || offset < item.size) {
      const response = await fetchImpl(item.url, {signal, redirect: "follow", headers: offset ? {Range: `bytes=${offset}-`} : {}});
      if (offset && response.status === 416) { await response.body?.cancel(); }
      else {
        if (offset && response.status === 200) { offset = 0; download.received = 0; }
        if (![200, 206].includes(response.status) || !response.body) { await response.body?.cancel().catch(() => {}); throw new VisionError(502, `Der Download ist fehlgeschlagen (HTTP ${response.status}). Prüfe die Internetverbindung und versuche es erneut.`); }
        const out = fs.createWriteStream(partial, {flags: offset ? "a" : "w"}), failed = new Promise((_, reject) => out.once("error", reject));
        failed.catch(() => {});
        let timer = null;
        const late = () => { clearTimeout(timer); timer = setTimeout(() => response.body.cancel?.().catch(() => {}), 60_000); };
        try {
          late();
          for await (const chunk of response.body) {
            late();
            signal.throwIfAborted();
            download.received += chunk.length;
            if (item.size && download.received > item.size) throw new VisionError(502, "Die heruntergeladene Datei ist größer als erwartet.");
            if (!out.write(chunk)) await Promise.race([new Promise(resolve => out.once("drain", resolve)), failed]);
          }
        } finally { clearTimeout(timer); await new Promise(resolve => out.end(resolve)); }
      }
    }
    if (item.size && download.received !== item.size) throw new VisionError(502, "Der Download wurde unterbrochen. Starte ihn erneut, er wird fortgesetzt.");
    download.stage = "verify";
    if (await hashOf(partial, signal) !== item.sha256) { await fsp.rm(partial, {force: true}); throw new VisionError(502, "Die Prüfsumme der Bild-KI stimmt nicht. Die Datei wurde verworfen. Starte den Download erneut."); }
    await fsp.rename(partial, at(item));
  }
  /** Windows 10 and later, macOS and Linux all bring "tar"; on Windows it also reads zip files. */
  async function unpack(item) {
    await fsp.rm(unpacked, {recursive: true, force: true});
    await fsp.mkdir(unpacked, {recursive: true});
    const tar = process.platform === "win32" ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "tar";
    try { await run(tar, ["-xf", at(item), "-C", unpacked], {windowsHide: true, timeout: 180_000}); }
    catch { throw new VisionError(500, "Das Programm der Bild-KI konnte nicht entpackt werden. Prüfe den freien Speicherplatz."); }
    await fsp.writeFile(ready, build);
    await fsp.rm(at(item), {force: true});
  }
  async function findProgram(folderName = unpacked, depth = 0) {
    const name = process.platform === "win32" ? "llama-server.exe" : "llama-server", list = await fsp.readdir(folderName, {withFileTypes: true});
    if (list.some(entry => entry.isFile() && entry.name === name)) return path.join(folderName, name);
    if (depth < 3) for (const entry of list) if (entry.isDirectory()) { const found = await findProgram(path.join(folderName, entry.name), depth + 1); if (found) return found; }
    return null;
  }

  function startDownload() {
    if (!all.length || installed() || download) return status();
    const controller = new AbortController();
    lastError = "";
    download = {done: 0, received: 0, stage: "start", controller};
    download.promise = (async () => {
      await fsp.mkdir(folder, {recursive: true});
      try { const space = await fsp.statfs(folder), free = Number(space.bavail) * Number(space.bsize); if (free < total() + 1024 ** 3) throw new VisionError(507, "Für die Bild-KI fehlt Speicherplatz. Es müssen etwa 4 GB frei sein."); } catch (error) { if (error instanceof VisionError) throw error; }
      for (const item of all) {
        if (!has(item)) {
          for (let left = 4; ; left--) {
            try { await fetchFile(item, controller.signal); break; }
            catch (error) { if (controller.signal.aborted || left <= 0 || /Prüfsumme|größer als/.test(error.message)) throw error; download.stage = "retry"; await wait(4000); controller.signal.throwIfAborted(); }
          }
          if (item.role === "program") { download.stage = "verify"; await unpack(item); }
        }
        download.done += item.size ?? item.about;
        download.received = 0;
      }
    })().catch(error => { if (!controller.signal.aborted) lastError = error instanceof VisionError ? error.message : "Der Download ist fehlgeschlagen. Prüfe die Internetverbindung und versuche es erneut."; }).finally(() => { download = null; });
    return status();
  }
  async function cancelDownload() { download?.controller.abort(); await download?.promise; return status(); }

  function stop() {
    clearTimeout(idleTimer);
    const current = server;
    server = null;
    if (current && current.child.exitCode === null) current.child.kill(process.platform === "win32" ? undefined : "SIGTERM");
  }
  async function remove() {
    if (busy) throw new VisionError(409, "Die Bild-KI arbeitet gerade. Warte, bis sie fertig ist.");
    await cancelDownload();
    stop();
    await wait(process.platform === "win32" ? 800 : 0);
    await fsp.rm(folder, {recursive: true, force: true});
    return status();
  }

  async function launch(extra, signal) {
    const file = await findProgram();
    if (!file) throw new VisionError(500, "Das Programm der Bild-KI fehlt. Entferne die Bild-KI und lade sie neu.");
    if (process.platform !== "win32") await fsp.chmod(file, 0o755).catch(() => {});
    const port = await freePort(), key = randomBytes(24).toString("hex"), pick = role => at(all.find(item => item.role === role));
    const child = spawn(file, ["-m", pick("model"), "--mmproj", pick("eyes"), "--host", "127.0.0.1", "--port", String(port), "-c", "8192", "--parallel", "1", "--no-ui", "--offline", "--image-max-tokens", "1600", ...extra],
      {cwd: path.dirname(file), env: {...process.env, LLAMA_API_KEY: key}, stdio: "ignore", windowsHide: true});
    const current = {child, port, key};
    let ended = false;
    child.once("error", () => { ended = true; });
    child.once("exit", () => { ended = true; if (server === current) server = null; });
    const until = Date.now() + startMs;
    while (!ended && Date.now() < until) {
      if (signal?.aborted) { child.kill(); signal.throwIfAborted(); }
      const answer = await fetch(`http://127.0.0.1:${port}/health`, {signal: AbortSignal.timeout(2000)}).catch(() => null);
      if (answer?.ok) return current;
      await wait(250);
    }
    child.kill();
    return null;
  }
  async function ensure(signal) {
    if (server) return server;
    starting ??= (async () => {
      await beforeStart();
      // Graphics card first, then the processor alone.
      server = await launch([], signal) ?? await launch(["--device", "none", "--no-mmproj-offload"], signal);
      if (!server) throw new VisionError(500, "Die Bild-KI konnte nicht gestartet werden. Schließe andere Programme und versuche es erneut.");
      return server;
    })().finally(() => { starting = null; });
    return starting;
  }

  /** image: {data (base64), mime}; schema: the shape of the answer. One question at a time. */
  function look({image, prompt, schema, maxTokens = 1200, signal}) {
    const task = queue.then(async () => {
      signal?.throwIfAborted();
      if (!installed()) throw Object.assign(new VisionError(409, "Die Bild-KI ist noch nicht geladen."), {missingVision: true});
      if (isLive()) throw new VisionError(409, "Während der DMX-Ausgabe werden keine Bilder ausgewertet.");
      busy = true;
      clearTimeout(idleTimer);
      // The light comes first: as soon as the DMX output starts, the program ends.
      const light = new AbortController(), watch = setInterval(() => { if (isLive()) { light.abort(); stop(); } }, 300);
      try {
        const current = await ensure(signal);
        const answer = await fetch(`http://127.0.0.1:${current.port}/v1/chat/completions`, {method: "POST", headers: {"Content-Type": "application/json", Authorization: `Bearer ${current.key}`},
          signal: AbortSignal.any([...(signal ? [signal] : []), light.signal, AbortSignal.timeout(600_000)]),
          body: JSON.stringify({messages: [{role: "user", content: [{type: "image_url", image_url: {url: `data:${image.mime};base64,${image.data}`}}, {type: "text", text: prompt}]}], max_tokens: maxTokens, temperature: .1, ...(schema ? {response_format: {type: "json_schema", json_schema: {name: "antwort", schema}}} : {})})});
        const body = await answer.json().catch(() => null), text = body?.choices?.[0]?.message?.content;
        if (!answer.ok || typeof text !== "string") throw new VisionError(502, "Die Bild-KI konnte dieses Bild nicht auswerten.");
        if (!schema) return {text: text.trim()};
        // A long list may be cut off at the end: what is complete still counts.
        const parsed = [text, `${text.slice(0, text.lastIndexOf("}") + 1)}]}`].map(part => { try { return JSON.parse(part); } catch { return null; } }).find(Boolean);
        if (parsed) return {value: fitSchema(parsed, schema)};
        throw new VisionError(502, "Die Bild-KI hat keine lesbare Antwort geliefert. Versuche es mit einem anderen Foto.");
      } catch (error) {
        if (light.signal.aborted) throw new VisionError(409, "Die Bild-KI wurde beendet, weil die DMX-Ausgabe gestartet ist.");
        if (!(error instanceof VisionError) && !signal?.aborted) { stop(); throw new VisionError(500, "Die Bild-KI hat nicht geantwortet. Versuche es noch einmal."); }
        throw error;
      } finally {
        clearInterval(watch);
        busy = false;
        idleTimer = setTimeout(stop, idleMs);
        idleTimer.unref?.();
      }
    });
    queue = task.catch(() => {});
    return task;
  }

  const actions = {status: async () => status(), download: async () => startDownload(), cancel: cancelDownload, remove};
  const action = req => { const name = req.url?.split("?")[0]; return req.method === "POST" && name?.startsWith("/ai/vision/") && Object.hasOwn(actions, name.slice(11)) ? name.slice(11) : null; };
  async function handle(req, res, {response}) {
    try { return response(res, 200, await actions[action(req)]()); }
    catch (error) { return response(res, error.status || 500, {error: error.message}); }
  }
  return {status, installed, startDownload, cancelDownload, remove, look, stop, matches: req => Boolean(action(req)), handle, model: modelInfo, whenIdle: () => download?.promise ?? Promise.resolve()};
}

module.exports = {createVisionAi, VisionError, programs, modelFiles};
