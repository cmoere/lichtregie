"use strict";

const {createHash} = require("node:crypto");
const {createWriteStream} = require("node:fs");
const {mkdtemp, rm} = require("node:fs/promises");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {Readable, Transform} = require("node:stream");
const {pipeline} = require("node:stream/promises");

const releasesApi = "https://api.github.com/repos/cmoere/lichtregie/releases?per_page=30";
const releaseDownloads = "https://github.com/cmoere/lichtregie/releases/download/";
const versionPattern = /^(\d{1,5})\.(\d{1,5})\.(\d{1,5})(?:-(alpha|beta|rc)\.(\d{1,4}))?$/;
const channelRank = {alpha: 0, beta: 1, rc: 2};

function parseVersion(version) {
  const match = versionPattern.exec(String(version ?? ""));
  if (!match) return null;
  // A stable version ranks above every pre-release of the same number.
  return [Number(match[1]), Number(match[2]), Number(match[3]),
    match[4] ? channelRank[match[4]] : 9, match[5] ? Number(match[5]) : 0];
}

function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) throw Error("Die Versionsnummer ist ungültig.");
  for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return a[index] - b[index];
  return 0;
}

function newerThan(next, current) {
  return compareVersions(next, current) > 0;
}

function releaseVersion(release) {
  const version = /^v(.+)$/.exec(release?.tag_name ?? "")?.[1];
  return parseVersion(version) ? version : null;
}

function installerSuffix(platform, arch) {
  return platform === "darwin" && ["arm64", "x64"].includes(arch) ? `mac-${arch}.dmg`
    : platform === "win32" && arch === "x64" ? "windows-x64.exe" : null;
}

function selectInstaller(release, installed, platform = process.platform, arch = process.arch, {allowPrerelease = false} = {}) {
  const version = releaseVersion(release);
  if (!version || release.draft || (release.prerelease && !allowPrerelease)) throw Error("GitHub meldet keine freigegebene Version.");
  if (!newerThan(version, installed)) return null;

  const suffix = installerSuffix(platform, arch);
  if (!suffix) throw Error("Für dieses Betriebssystem ist kein Installer verfügbar.");
  const filename = `Lichtregie-${version}-${suffix}`;
  const url = `${releaseDownloads}v${version}/${filename}`;
  const asset = release.assets?.find(file => file.name === filename && file.browser_download_url === url);
  const checksum = /^sha256:([a-f0-9]{64})$/.exec(asset?.digest)?.[1];
  if (!checksum || !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > 600 * 1024 * 1024) {
    throw Error("Der passende Installer mit Prüfsumme ist auf GitHub noch nicht verfügbar.");
  }
  return {version, filename, url, checksum, size: asset.size, prerelease: release.prerelease === true,
    releaseNotes: typeof release.body === "string" ? release.body.slice(0, 20000) : "",
    publishedAt: typeof release.published_at === "string" ? release.published_at : ""};
}

/** Newest published release for the channel: stable only, or stable and beta. */
function newestRelease(releases, {allowPrerelease = false} = {}) {
  return (Array.isArray(releases) ? releases : [])
    .filter(release => !release?.draft && (allowPrerelease || !release.prerelease) && releaseVersion(release))
    .sort((left, right) => compareVersions(releaseVersion(right), releaseVersion(left)))[0] ?? null;
}

async function findUpdate(installed, {allowPrerelease = false, request = fetch, platform = process.platform, arch = process.arch} = {}) {
  const response = await request(releasesApi, {headers: {Accept: "application/vnd.github+json"}, signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw Error("Die veröffentlichten Versionen konnten nicht abgefragt werden.");
  const release = newestRelease(await response.json(), {allowPrerelease});
  if (!release) throw Error("GitHub meldet keine freigegebene Version.");
  return {latest: releaseVersion(release), update: selectInstaller(release, installed, platform, arch, {allowPrerelease})};
}

async function downloadUpdate(installer, onProgress, {signal, request = fetch} = {}) {
  const folder = await mkdtemp(join(tmpdir(), "lichtregie-update-"));
  const path = join(folder, installer.filename);
  try {
    const timeout = AbortSignal.timeout(30 * 60 * 1000);
    const response = await request(installer.url, {signal: signal ? AbortSignal.any([signal, timeout]) : timeout});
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
        onProgress?.(received / installer.size, received);
        done(null, chunk);
      }
    });
    await pipeline(Readable.fromWeb(response.body), verify, createWriteStream(path, {flags: "wx", mode: 0o700}), {signal});
    if (received !== installer.size || hash.digest("hex") !== installer.checksum) {
      throw Error("Die Prüfsumme des Installers stimmt nicht überein.");
    }
    return path;
  } catch (error) {
    await rm(folder, {recursive: true, force: true});
    throw error;
  }
}

module.exports = {compareVersions, newerThan, newestRelease, selectInstaller, findUpdate, downloadUpdate};
