"use strict";
// Looks something up on the internet for the AI helper. The window asks the person first, every single time; only the words
// shown there leave this computer, nothing from the project. What comes back is text to read, never a command.
const https = require("node:https");
const dns = require("node:dns");
const net = require("node:net");

const agent = "PGB-Light/1.0 (https://github.com/cmoere/lichtregie)";
const sizeLimit = 6 * 1024 * 1024, textLimit = 300_000;
const fault = (message, status = 502) => Object.assign(Error(message), {status});

// Addresses inside this computer or the local network are never read, whatever a link says.
const inside = new net.BlockList();
for (const [address, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]]) inside.addSubnet(address, bits, "ipv4");
for (const [address, bits] of [["::", 127], ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["100::", 64], ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8]]) inside.addSubnet(address, bits, "ipv6");
/** Whether an IP address belongs to the open internet. */
function isPublic(address) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped) return isPublic(mapped);
  const kind = net.isIP(address);
  return kind === 4 ? !inside.check(address, "ipv4") : kind === 6 ? !/^::ffff:/i.test(address) && !inside.check(address, "ipv6") : false;
}
/** A web address that may be read, always encrypted; throws otherwise. */
function publicUrl(value) {
  let url;
  try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(String(value)) ? String(value) : `https://${value}`); } catch { throw fault("Diese Adresse ist keine Webseite.", 400); }
  if (url.protocol === "http:") url.protocol = "https:";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443" || (net.isIP(host) ? !isPublic(host) : !/\.[a-z][a-z0-9-]*$/i.test(host) || /\.(?:local|localhost|internal|lan|home|intranet|test|invalid)$/i.test(host))) throw fault("Diese Adresse lese ich nicht. Möglich sind öffentliche Webseiten mit https.", 400);
  url.hash = "";
  return url;
}
/** Name resolution that only answers with public addresses; the connection then uses exactly this answer. */
function lookup(host, options, done) {
  dns.lookup(host, {...options, all: true}, (error, list) => {
    if (error) return done(error);
    const good = list.filter(({address}) => isPublic(address));
    if (!good.length || good.length !== list.length) return done(fault("Diese Adresse gehört zu einem privaten Netzwerk und wird nicht gelesen.", 400));
    if (options.all) done(null, good); else done(null, good[0].address, good[0].family);
  });
}
/** One request; follows a few redirects, each checked again. → {status, type, bytes, url} */
function request(address, {signal, body = null, accept = "*/*", hops = 4} = {}) {
  const url = publicUrl(address);
  return new Promise((resolve, reject) => {
    const call = https.request(url, {method: body ? "POST" : "GET", lookup, signal, headers: {"User-Agent": agent, Accept: accept, "Accept-Encoding": "identity", ...(body ? {"Content-Type": "application/json", "Content-Length": Buffer.byteLength(body)} : {})}}, answer => {
      const {statusCode: status, headers} = answer;
      if ([301, 302, 303, 307, 308].includes(status) && headers.location) {
        answer.resume();
        if (!hops || body) return reject(fault("Die Webseite leitet zu oft weiter."));
        try { resolve(request(new URL(headers.location, url).href, {signal, accept, hops: hops - 1})); } catch (error) { reject(error); }
        return;
      }
      const parts = [];
      let size = 0;
      answer.on("data", part => { size += part.length; if (size > sizeLimit) { call.destroy(fault("Diese Seite ist zu groß.", 413)); return; } parts.push(part); });
      answer.on("end", () => resolve({status, type: String(headers["content-type"] ?? ""), bytes: Buffer.concat(parts), url: url.href}));
      answer.on("error", reject);
    });
    call.setTimeout(15_000, () => call.destroy(fault("Die Webseite antwortet nicht.", 504)));
    call.on("error", reject);
    call.end(body ?? undefined);
  });
}

const entities = {amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", ndash: "–", mdash: "—", hellip: "…", deg: "°", euro: "€", bdquo: "„", ldquo: "“", rdquo: "”", times: "×", middot: "·", bull: "•"};
const decode = text => text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (all, number, hex, name) => { if (name) return entities[name] ?? all; const code = number ? Number(number) : parseInt(hex, 16); return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code < 0xe000) ? String.fromCodePoint(code) : ""; });
/** Readable words of a web page: without scripts, menus and forms, one line per paragraph. */
function pageText(html) {
  const title = decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
  let body = html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|template|svg|nav|header|footer|form|aside|iframe|select|button)\b[\s\S]*?<\/\1\s*>/gi, "\n");
  const main = /<(main|article)\b[^>]*>([\s\S]*)<\/\1\s*>/i.exec(body)?.[2];
  if (main && main.replace(/<[^>]*>/g, "").trim().length > 400) body = main;
  const text = decode(body.replace(/<head\b[\s\S]*?<\/head\s*>/i, " ").replace(/<\/(?:td|th)\s*>/gi, "\t").replace(/<li\b[^>]*>/gi, "\n• ").replace(/<(?:br|\/?(?:p|div|section|h[1-6]|ul|ol|tr|table|dd|dt|dl|blockquote|pre))\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, ""));
  return {title, text: text.split("\n").map(line => line.replace(/[^\S\t]+/g, " ").trim()).filter(Boolean).join("\n").slice(0, textLimit)};
}
const cut = (text, limit) => { const clean = String(text ?? "").replace(/\s+/g, " ").trim(); return clean.length <= limit ? clean : `${clean.slice(0, limit).replace(/\s+\S*$/, "")} …`; };

function createWebLookup({get = request, reader = require("./document-reader.cjs")} = {}) {
  async function json(address, options) {
    const answer = await get(address, {...options, accept: "application/json"});
    if (answer.status < 200 || answer.status > 299) throw fault(`HTTP ${answer.status}`);
    return JSON.parse(answer.bytes.toString("utf8"));
  }
  /** Encyclopedia: the first paragraphs of the best pages. */
  async function wikipedia(query, language, signal) {
    const data = await json(`https://${language}.wikipedia.org/w/api.php?${new URLSearchParams({action: "query", format: "json", formatversion: "2", generator: "search", gsrsearch: query, gsrlimit: "3", prop: "extracts|info", exintro: "1", explaintext: "1", exlimit: "3", inprop: "url", redirects: "1"})}`, {signal});
    return (data.query?.pages ?? []).sort((a, b) => a.index - b.index).filter(page => page.extract?.trim() && page.fullurl).map(page => ({title: page.title, url: page.fullurl, text: cut(page.extract, 1500), site: "Wikipedia"}));
  }
  /** Short answers with their source. */
  async function duckduckgo(query, language, signal) {
    const data = await json(`https://api.duckduckgo.com/?${new URLSearchParams({q: query, format: "json", no_html: "1", no_redirect: "1", skip_disambig: "1", kl: language === "de" ? "de-de" : "us-en", t: "pgblight"})}`, {signal}), found = [];
    if (data.AbstractText && data.AbstractURL) found.push({title: data.Heading || query, url: data.AbstractURL, text: cut(data.AbstractText, 1200), site: String(data.AbstractSource || "DuckDuckGo").replace(/ \([A-Z]{2}\)$/, "")});
    for (const item of data.Results ?? []) if (item.FirstURL && item.Text) found.push({title: cut(data.Heading ? `${data.Heading}: ${item.Text}` : item.Text, 80), url: item.FirstURL, text: cut(item.Text, 300), site: "DuckDuckGo"});
    return found;
  }
  /** Lights by name: their data sheet in the Open Fixture Library. */
  async function fixtures(query, tongue, signal) {
    const find = async words => { const list = await json("https://open-fixture-library.org/api/v1/get-search-results", {signal, body: JSON.stringify({searchQuery: words, manufacturersQuery: [], categoriesQuery: []})}); return (Array.isArray(list) ? list : []).filter(item => typeof item?.name === "string" && /^[a-z0-9-]+\/[a-z0-9-]+$/.test(item.key)).slice(0, 2); };
    // The library only finds exact names: "Stairville MH-X25 Preis" → the model with the word before it.
    const model = /(?:[\p{L}-]+ )?[\p{L}\p{N}-]*\p{N}[\p{L}\p{N}-]*/u.exec(query)?.[0];
    let found = await find(query);
    if (!found.length && model && model !== query && /\p{L}/u.test(model)) found = await find(model);
    const de = tongue === "de", say = (german, english) => de ? german : english;
    return Promise.all(found.map(async ({key, name: title}) => {
      const url = `https://open-fixture-library.org/${key}`;
      const data = await json(`${url}.json`, {signal}).catch(() => ({})), {weight, power, dimensions, DMXconnector: plug, bulb, lens} = data.physical ?? {}, angle = lens?.degreesMinMax, number = value => de ? String(value).replace(".", ",") : String(value);
      const facts = [[say("Art", "Kind"), (data.categories ?? []).join(", ")], [say("Gewicht", "Weight"), weight && `${number(weight)} kg`], [say("Leistung", "Power"), power && `${number(power)} W`], [say("Maße (B × H × T)", "Size (W × H × D)"), Array.isArray(dimensions) && `${dimensions.map(number).join(" × ")} mm`],
        [say("Leuchtmittel", "Lamp"), bulb?.type], [say("Abstrahlwinkel", "Beam angle"), Array.isArray(angle) && `${[...new Set(angle)].map(number).join("–")}°`], [say("DMX-Stecker", "DMX connector"), plug], [say("DMX-Modi", "DMX modes"), (data.modes ?? []).slice(0, 8).map(mode => `${mode.name} (${mode.channels?.length ?? "?"} ${say("Kanäle", "channels")})`).join(", ")]];
      const text = facts.filter(([, value]) => value).map(([name, value]) => `${name}: ${value}.`).join(" ");
      return {title: cut(title, 80), url, text: cut(text, 900), site: "Open Fixture Library"};
    }));
  }
  // "Art-Net" stays one word, or every page with "art" or "net" in it would fit.
  const words = text => [...new Set(String(text).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) ?? [])].filter(word => word.length > 2);
  async function search({query, language = "de", signal} = {}) {
    const wanted = typeof query === "string" ? query.replace(/\s+/g, " ").trim() : "";
    if (!wanted) throw fault("Der Suchtext fehlt.", 400);
    if (wanted.length > 200) throw fault("Der Suchtext ist zu lang.", 400);
    const tongue = language === "en" ? "en" : "de", limit = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(20_000)]);
    const answers = await Promise.allSettled([wikipedia(wanted, tongue, limit), duckduckgo(wanted, tongue, limit), fixtures(wanted, tongue, limit)]);
    if (signal?.aborted) throw signal.reason;
    if (answers.every(({status}) => status === "rejected")) throw fault("Ich erreiche das Internet gerade nicht. Prüfe die Verbindung und versuche es noch einmal.");
    const seen = new Set(), asked = words(wanted), least = Math.max(1, Math.ceil(asked.length / (asked.length > 3 ? 3 : 2)));
    // A page that shares hardly a word with the question only confuses; the closest ones come first.
    const hits = text => { const plain = text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""), whole = new Set(words(text)); return asked.filter(word => whole.has(word) || word.length > 3 && plain.includes(word)).length; };
    const fitting = (list, needed) => list.filter(source => {
      try { source.url = publicUrl(source.url).href; } catch { return false; }
      return !seen.has(source.url) && seen.add(source.url);
    }).map(source => ({source, found: hits(`${source.title} ${source.text}`), named: hits(source.title)})).filter(({found}) => found >= needed)
      .sort((a, b) => b.found + 2 * b.named - a.found - 2 * a.named).slice(0, 5).map(({source}) => source);
    let sources = fitting(answers.flatMap(({value}) => value ?? []), least);
    // Many words together often find nothing; the first two usually name the thing itself.
    const start = wanted.split(" ").slice(0, 2).join(" ");
    if (!sources.length && start !== wanted) { seen.clear(); sources = fitting(await wikipedia(start, tongue, limit).catch(() => []), 1); if (signal?.aborted) throw signal.reason; }
    return {sources};
  }
  /** One page or PDF from a link of the person. → {title, url, pages} */
  async function read({url, signal} = {}) {
    const address = publicUrl(typeof url === "string" && url.length <= 2000 ? url : ""), limit = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(30_000)]);
    let answer;
    try { answer = await get(address.href, {signal: limit, accept: "text/html,application/pdf,text/plain;q=0.9,*/*;q=0.1"}); }
    catch (error) { if (signal?.aborted) throw signal.reason; throw error.status ? error : fault("Diese Webseite erreiche ich nicht. Prüfe die Adresse und die Internetverbindung."); }
    if (answer.status !== 200) throw fault(answer.status === 404 ? "Diese Seite gibt es nicht." : [401, 403].includes(answer.status) ? "Diese Seite lässt sich nur im Browser öffnen." : `Die Webseite meldet einen Fehler (${answer.status}).`);
    const host = new URL(answer.url).hostname.replace(/^www\./, ""), pdf = answer.bytes.subarray(0, 1024).includes(Buffer.from("%PDF-"));
    let title = host, pages;
    if (pdf) { pages = await reader.pdfPages(answer.bytes, {signal: limit}); title = decodeURIComponent(new URL(answer.url).pathname.split("/").pop() || host).slice(0, 80); }
    else if (/^text\/(?:html|plain)|xhtml/i.test(answer.type)) {
      const charset = /charset=["']?([\w-]+)/i.exec(answer.type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(answer.bytes.toString("latin1", 0, 2048))?.[1] ?? "utf-8";
      let source;
      try { source = new TextDecoder(charset).decode(answer.bytes); } catch { source = answer.bytes.toString("utf8"); }
      if (/^text\/plain/i.test(answer.type)) pages = [source.slice(0, textLimit)];
      else { const page = pageText(source); title = cut(page.title || host, 80); pages = [page.text]; }
    } else throw fault("Diese Art von Datei kann ich nicht aus dem Internet lesen. Möglich sind Webseiten und PDF.", 415);
    if (pages.join("").trim().length < 40) throw fault("Auf dieser Seite steht kein lesbarer Text. Öffne sie im Browser.", 422);
    return {title, url: answer.url, pages};
  }
  return {search, read};
}

module.exports = {createWebLookup, isPublic, pageText, publicUrl};
