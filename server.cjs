"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const {SerialPort} = require("serialport");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {widgetHandshake, blackPacket, frameFromLevels} = require("./lib/dmx.cjs");
const {isSerialPort} = require("./lib/serial-ports.cjs");

const host = "127.0.0.1";
const portNumber = 4397;
const secret = crypto.randomBytes(24).toString("hex");
const keepaliveMs = 2500;

let output = null;
let changing = false;
let shuttingDown = false;
const publicFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/show-model.mjs", ["show-model.mjs", "text/javascript; charset=utf-8"]],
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

async function clearPort(port) {
  if (!port.isOpen) return;
  for (let count = 0; count < 3; count += 1) {
    await portCall(port, "write", blackPacket);
    await portCall(port, "drain");
    if (count < 2) await new Promise(resolve => setTimeout(resolve, 45));
  }
}

async function endOutput() {
  const previous = output;
  if (!previous || changing) return;
  changing = true;
  output = null;
  try {
    try { await clearPort(previous.port); }
    finally {
      if (previous.port.isOpen) await portCall(previous.port, "close");
    }
  } finally {
    changing = false;
  }
}

function serialFailure(error) {
  console.error(error.message);
  endOutput().catch(problem => console.error(problem.message));
}

async function connectInterface(path, enableOutput) {
  if (shuttingDown) throw Error("Das Lichtpult wird beendet.");
  if (output || changing) throw Error("Es läuft bereits eine DMX-Verbindung.");
  if (!isSerialPort(path)) throw Error("Wähle den USB-Seriell-Port deines Interfaces.");
  changing = true;
  let port;
  try {
    const devices = await SerialPort.list();
    if (!devices.some(entry => entry.path === path)) throw Error("Der gewählte Port wurde nicht gefunden.");
    port = new SerialPort({path, baudRate: 57600, autoOpen: false, lock: true});
    port.on("error", serialFailure);
    await portCall(port, "open");
    await widgetHandshake(port);
    if (shuttingDown) throw Error("Das Lichtpult wird beendet.");
    if (!enableOutput) {
      await portCall(port, "close");
      return null;
    }
    output = {
      port,
      id: crypto.randomBytes(16).toString("hex"),
      lastFrame: Date.now(),
      frame: blackPacket,
      writing: false
    };
    return output.id;
  } catch (error) {
    if (port?.isOpen) await portCall(port, "close").catch(() => {});
    throw error;
  } finally {
    changing = false;
  }
}

function sendLatestFrame() {
  const current = output;
  if (!current) return;
  if (Date.now() - current.lastFrame > keepaliveMs || !current.port.isOpen) {
    endOutput().catch(error => console.error(error.message));
    return;
  }
  if (current.writing) return;
  current.writing = true;
  current.port.write(current.frame, error => {
    current.writing = false;
    if (error && output === current) serialFailure(error);
  });
}

async function requestJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) throw Error("Anfrage zu groß.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function response(res, status, data, mime = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": mime,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"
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
    if (req.method === "GET" && req.url === "/ports") {
      const devices = await SerialPort.list();
      return response(res, 200, devices.filter(device => isSerialPort(device.path)).map(device => ({
        path: device.path, name: device.manufacturer || ""
      })));
    }
    if (req.method !== "POST" || !["/probe", "/start", "/frame", "/stop"].includes(req.url)) {
      return response(res, 404, {error: "Unbekannte Aktion."});
    }
    const body = await requestJson(req);
    if (!body || typeof body !== "object") throw Error("Ungültige Anfrage.");
    if (req.url === "/probe") {
      await connectInterface(body.path, false);
      return response(res, 200, {});
    }
    if (req.url === "/start") return response(res, 200, {id: await connectInterface(body.path, true)});
    if (!output || body.id !== output.id) {
      return response(res, 409, {error: "Die DMX-Verbindung ist unterbrochen."});
    }
    if (req.url === "/stop") {
      await endOutput();
      return response(res, 200, {});
    }
    const frame = frameFromLevels(body.levels);
    output.frame = frame;
    output.lastFrame = Date.now();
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

async function startServer() {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(portNumber, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
  clock = setInterval(sendLatestFrame, 40);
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
  await Promise.all([closed, outputStopped]);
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
