"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const {SerialPort} = require("serialport");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {homedir} = require("node:os");
const {widgetHandshake, blackPacket, frameFromLevels} = require("./lib/dmx.cjs");
const {isSerialPort, isEuroliteMk2Port, serialSettings} = require("./lib/serial-ports.cjs");
const {createOutputManager} = require("./lib/multi-output.cjs");
const {createProfileAi} = require("./lib/profile-ai.cjs");
const {createInventoryApi} = require("./lib/inventory-api.cjs");

const host = "127.0.0.1";
const portNumber = 4397;
const secret = crypto.randomBytes(24).toString("hex");
const keepaliveMs = 2500;

let output = null;
let changing = false;
let shuttingDown = false;
let openingOutputs = false;
const outputs = createOutputManager();
const profileAi = createProfileAi();
let inventory;
const scripts = ["show-model", "patch-model", "universe-output", "profile-model", "fixture-library", "fixture-catalogue",
  "gdtf-import", "profile-ai", "patch-grid", "profile-controls", "inventory"];
const styles = ["fixture-library", "profile-ai", "patch-grid", "profile-controls", "inventory"];
const publicFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ...scripts.map(name => [`/${name}.mjs`, [`${name}.mjs`, "text/javascript; charset=utf-8"]]),
  ...styles.map(name => [`/${name}.css`, [`${name}.css`, "text/css; charset=utf-8"]]),
  ["/gemeinde.png", ["gemeinde.png", "image/png"]]
].map(([route, [file, type]]) => [
  route, {type, body: type.startsWith("text/")
    ? readFileSync(join(__dirname, "public", file), "utf8").replace("__LOCAL_API_KEY__", secret)
    : readFileSync(join(__dirname, "public", file))}
]));

function portCall(port, method, ...args) {
  return new Promise((resolve, reject) => {
    port[method](...args, error => error ? reject(error) : resolve());
  });
}

async function writeFrame(port, frame) {
  if (!port.isOpen) throw Error("Die DMX-Verbindung ist unterbrochen.");
  await portCall(port, "write", frame);
  if (!port.isOpen) throw Error("Die DMX-Verbindung ist unterbrochen.");
  await portCall(port, "drain");
}

async function clearPort(port) {
  if (!port.isOpen) return;
  for (let count = 0; count < 3; count += 1) {
    await writeFrame(port, blackPacket);
    if (count < 2) await new Promise(resolve => setTimeout(resolve, 45));
  }
}

async function endOutput() {
  const previous = output;
  if (!previous || changing) return;
  changing = true;
  output = null;
  try {
    try {
      await previous.pending?.catch(() => {});
      await clearPort(previous.port);
    }
    finally {
      if (previous.port.isOpen) await portCall(previous.port, "close");
    }
  } finally {
    changing = false;
  }
}

async function connectInterface(path, profile, firstFrame) {
  if (shuttingDown) throw Error("Das Lichtpult wird beendet.");
  if (output || changing || outputs.busy || openingOutputs) throw Error("Es läuft bereits eine DMX-Verbindung.");
  if (!isSerialPort(path)) throw Error("Wähle den USB-Seriell-Port deines Interfaces.");
  changing = true;
  let port;
  try {
    const devices = await SerialPort.list();
    const device = devices.find(entry => entry.path === path);
    if (!device) throw Error("Der gewählte Port wurde nicht gefunden.");
    port = new SerialPort({path, ...serialSettings(device, profile), autoOpen: false, lock: true});
    const disconnected = error => {
      if (output?.port !== port) return;
      if (error) console.error(error.message);
      endOutput().catch(problem => console.error(problem.message));
    };
    port.on("error", disconnected);
    port.on("close", disconnected);
    await portCall(port, "open");
    if (profile === "usb-dmx-pro") await widgetHandshake(port);
    if (shuttingDown) throw Error("Das Lichtpult wird beendet.");
    if (!firstFrame) {
      await portCall(port, "close");
      return null;
    }
    await writeFrame(port, firstFrame);
    if (!port.isOpen) throw Error("Die DMX-Verbindung wurde beim Start unterbrochen.");
    if (shuttingDown) throw Error("Das Lichtpult wird beendet.");
    output = {
      port,
      id: crypto.randomBytes(16).toString("hex"),
      lastFrame: Date.now(),
      pending: null
    };
    return output.id;
  } catch (error) {
    if (port?.isOpen) await portCall(port, "close").catch(() => {});
    throw error;
  } finally {
    changing = false;
  }
}

function checkOutputTimeout() {
  const current = output;
  if (!current) return;
  if (Date.now() - current.lastFrame > keepaliveMs || !current.port.isOpen) {
    endOutput().catch(error => console.error(error.message));
  }
}

async function sendOutputFrame(current, frame) {
  current.pending = writeFrame(current.port, frame);
  try {
    await current.pending;
    if (output !== current || !current.port.isOpen) throw Error("Die DMX-Verbindung ist unterbrochen.");
    current.lastFrame = Date.now();
  } finally {
    current.pending = null;
  }
}

async function requestJson(req, limit = 4096) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Error("Anfrage zu groß.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function response(res, status, data, mime = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": mime,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https: data:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"
  });
  res.end(Buffer.isBuffer(data) || mime.startsWith("text/") ? data : JSON.stringify(data));
}

async function route(req, res) {
  const originHost = host + ":" + server.address().port;
  if (req.headers.host !== originHost || (req.headers.origin && req.headers.origin !== "http://" + originHost)) {
    response(res, 403, {error: "Diese App ist nur lokal aufrufbar."});
    return;
  }
  if (req.method === "GET" && publicFiles.has(req.url)) {
    const {type, body} = publicFiles.get(req.url);
    return response(res, 200, body, type);
  }
  if (req.headers["x-lichtpult-key"] !== secret) {
    response(res, 403, {error: "Lade das lokale Lichtpult erneut."});
    return;
  }
  try {
    if (req.method === "POST" && req.url === "/inventory") {
      try {
        const {action, body, token} = await requestJson(req, 64 * 1024);
        const result = await inventory.run(action, body, token, Boolean(output || changing || openingOutputs || outputs.busy));
        return response(res, 200, result);
      } catch (error) {
        return response(res, error.status || 400, {error: error.message});
      }
    }
    if (profileAi.matches(req)) return await profileAi.handle(req, res, {response});
    if (req.method === "POST" && ["/outputs/start", "/outputs/frame", "/outputs/stop"].includes(req.url)) {
      if (shuttingDown) throw Error("Das Lichtpult wird beendet.");
      const body = await requestJson(req, 512 * 1024);
      if (req.url === "/outputs/start") {
        if (output || changing || openingOutputs || outputs.busy) throw Error("Es läuft bereits eine DMX-Verbindung.");
        openingOutputs = true;
        try {
          return response(res, 200, await outputs.start(body.outputs, body.frames, {safeFrames: body.safeFrames}));
        } finally {
          openingOutputs = false;
        }
      }
      if (typeof body.id !== "string" || !body.id) throw Error("Die DMX-Verbindung ist unterbrochen.");
      if (req.url === "/outputs/stop") {
        await outputs.stop(body.id, body.safeFrames);
        return response(res, 200, {});
      }
      return response(res, 200, await outputs.frame(body.id, body.frames) ?? {});
    }
    if (req.method === "GET" && req.url === "/ports") {
      const devices = await SerialPort.list();
      return response(res, 200, devices.filter(device => isSerialPort(device.path)).map(device => ({
        path: device.path, name: device.manufacturer || "", serialNumber: device.serialNumber || "",
        mk2Candidate: isEuroliteMk2Port(device)
      })));
    }
    if (req.method !== "POST" || !["/probe", "/start", "/frame", "/stop"].includes(req.url)) {
      return response(res, 404, {error: "Unbekannte Aktion."});
    }
    const body = await requestJson(req);
    if (!body || typeof body !== "object") throw Error("Ungültige Anfrage.");
    if (req.url === "/probe") {
      await connectInterface(body.path, body.profile);
      return response(res, 200, {});
    }
    if (req.url === "/start") {
      const firstFrame = frameFromLevels(body.levels);
      return response(res, 200, {id: await connectInterface(body.path, body.profile, firstFrame)});
    }
    const current = output;
    if (!current || body.id !== current.id) {
      return response(res, 409, {error: "Die DMX-Verbindung ist unterbrochen."});
    }
    if (req.url === "/stop") {
      await endOutput();
      return response(res, 200, {});
    }
    if (current.pending) return response(res, 409, {error: "Ein DMX-Frame wird bereits übertragen."});
    const frame = frameFromLevels(body.levels);
    try {
      await sendOutputFrame(current, frame);
    } catch (error) {
      if (output === current) endOutput().catch(problem => console.error(problem.message));
      throw error;
    }
    return response(res, 200, {});
  } catch (error) {
    response(res, 400, {error: error.message});
  }
}

const server = http.createServer((req, res) => {
  route(req, res).catch(error => {
    if (!res.headersSent) response(res, 500, {error: error.message});
    else res.end();
  });
});
let clock;

async function startServer({inventoryPath = process.env.LICHTREGIE_INVENTORY_DB || join(homedir(), ".lichtregie", "inventory.sqlite"),
    inventoryEnvironment = process.env} = {}) {
  inventory = createInventoryApi(inventoryPath, inventoryEnvironment);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(portNumber, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
  clock = setInterval(checkOutputTimeout, 100);
  return `http://${host}:${portNumber}`;
}

async function stopServer() {
  shuttingDown = true;
  clearInterval(clock);
  const closed = new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
    server.closeAllConnections();
  });
  const outputStopped = (async () => {
    const deadline = Date.now() + 1800;
    while (changing && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    await endOutput();
  })();
  await Promise.all([closed, outputStopped, outputs.shutdown(), inventory?.close()]);
}

function startupError(error) {
  return error.code === "EADDRINUSE"
    ? "Port 4397 ist bereits belegt. Schließe eine andere laufende Instanz von Lichtregie."
    : error.message;
}

module.exports = {startServer, stopServer, startupError};

if (require.main === module) {
  startServer().then(url => console.log("Lichtpult öffnen: " + url), error => {
    console.error(startupError(error));
    process.exitCode = 1;
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      const deadline = setTimeout(() => process.exit(1), 2500);
      stopServer().catch(error => {
        console.error(error.message);
        process.exitCode = 1;
      }).finally(() => clearTimeout(deadline));
    });
  }
}
