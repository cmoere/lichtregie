"use strict";

const {createHash} = require("node:crypto");
const {createWriteStream} = require("node:fs");
const {mkdtemp, rm} = require("node:fs/promises");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {Readable, Transform} = require("node:stream");
const {pipeline} = require("node:stream/promises");

const releaseApi = "https://api.github.com/repos/cmoere/lichtregie/releases/latest";
const releaseDownloads = "https://github.com/cmoere/lichtregie/releases/download/";

function parseVersion(version) {
  return /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version) ? version.split(".").map(Number) : null;
}

function newerThan(next, current) {
  const left = parseVersion(next);
  const right = parseVersion(current);
  if (!left || !right) throw Error("Die Versionsnummer ist ungültig.");
  const firstDifference = left.findIndex((number, index) => number !== right[index]);
  return firstDifference !== -1 && left[firstDifference] > right[firstDifference];
}

function selectInstaller(release, installed, platform = process.platform, arch = process.arch) {
  const version = /^v(\d{1,5}\.\d{1,5}\.\d{1,5})$/.exec(release?.tag_name)?.[1];
  if (!version || release.draft || release.prerelease) throw Error("GitHub meldet keine freigegebene Version.");
  if (!newerThan(version, installed)) return null;

  const suffix = platform === "darwin" && ["arm64", "x64"].includes(arch) ? `mac-${arch}.dmg`
    : platform === "win32" && arch === "x64" ? "windows-x64.exe" : null;
  if (!suffix) throw Error("Für dieses Betriebssystem ist kein Installer verfügbar.");
  const filename = `Lichtregie-${version}-${suffix}`;
  const url = `${releaseDownloads}v${version}/${filename}`;
  const asset = release.assets?.find(file => file.name === filename && file.browser_download_url === url);
  const checksum = /^sha256:([a-f0-9]{64})$/.exec(asset?.digest)?.[1];
  if (!checksum || !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > 600 * 1024 * 1024) {
    throw Error("Der passende Installer mit Prüfsumme ist auf GitHub noch nicht verfügbar.");
  }
  return {version, filename, url, checksum, size: asset.size};
}

async function findUpdate(installed) {
  const response = await fetch(releaseApi, {headers: {Accept: "application/vnd.github+json"}, signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw Error("Die veröffentlichten Versionen konnten nicht abgefragt werden.");
  return selectInstaller(await response.json(), installed);
}

async function downloadUpdate(installer, onProgress) {
  const folder = await mkdtemp(join(tmpdir(), "lichtregie-update-"));
  const path = join(folder, installer.filename);
  try {
    const response = await fetch(installer.url, {signal: AbortSignal.timeout(10 * 60 * 1000)});
    if (!response.ok || !response.body) throw Error("Der Installer konnte nicht geladen werden.");
    const destination = new URL(response.url);
    if (destination.protocol !== "https:" || !["github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"].includes(destination.hostname)) {
      throw Error("GitHub hat auf eine unerwartete Download-Adresse verwiesen.");
    }
    let received = 0;
    const hash = createHash("sha256");
    const verify = new Transform({
      transform(chunk, encoding, done) {
        received += chunk.length;
        if (received > installer.size) return done(Error("Der Installer ist größer als angegeben."));
        hash.update(chunk);
        onProgress(received / installer.size);
        done(null, chunk);
      }
    });
    await pipeline(Readable.fromWeb(response.body), verify, createWriteStream(path, {flags: "wx", mode: 0o700}));
    if (received !== installer.size || hash.digest("hex") !== installer.checksum) {
      throw Error("Die Prüfsumme des Installers stimmt nicht überein.");
    }
    return path;
  } catch (error) {
    await rm(folder, {recursive: true, force: true});
    throw error;
  }
}

module.exports = {selectInstaller, findUpdate, downloadUpdate};
