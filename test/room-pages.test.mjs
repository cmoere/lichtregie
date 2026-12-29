import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtempSync, readFileSync, rmSync} from "node:fs";
import https from "node:https";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {fileURLToPath} from "node:url";
import vm from "node:vm";
import {createApp} from "../room-control/lib/app.mjs";
import {buildPage} from "../scripts/build-room-pages.mjs";

const web = fileURLToPath(new URL("../room-control/web/", import.meta.url)), source = name => readFileSync(new URL(`../room-control/site/${name}`, import.meta.url), "utf8");
const scriptOf = html => /<script>([\s\S]*)<\/script>/.exec(html)[1];

test("Beide Seiten sind eine einzige aktuelle HTML-Datei mit gültigem Skript", () => {
  for (const page of ["licht", "admin-licht"]) {
    const html = readFileSync(join(web, `${page}.html`), "utf8").replace(/\r\n/g, "\n");
    assert.equal(html, buildPage(page), `node scripts/build-room-pages.mjs für ${page} ausführen`);
    assert.equal(html.match(/<script/g).length, 1); assert.doesNotMatch(html, /<script[^>]+src=/);
    assert.doesNotThrow(() => new vm.Script(scriptOf(html)));
    for (const text of ["Material Symbols", "family=Inter", "#6a9d39", "Europe/Berlin"]) assert.ok(html.includes(text), text);
  }
});

test("Die iPad-Seite hat keinen Demo-Betrieb, keinen Admin-Link und holt keine Befehle nach", () => {
  const html = readFileSync(join(web, "licht.html"), "utf8"), script = scriptOf(html);
  assert.doesNotMatch(script, /demo/i); assert.doesNotMatch(html, /admin-licht|\/admin\b/);
  assert.ok(script.includes("PGB Light · V43")); assert.ok(script.includes("30*60*1000"));
  // Only the history is stored for later, never a light command.
  assert.deepEqual([...script.matchAll(/keep\.set\((\w+|"[^"]+")/g)].map(match => match[1]).filter(name => !["TOKEN", "CONNECTION", "SCREEN_KEY", "AUDIT_KEY", "DISPLAY_LOCAL", "\"pgb-light-room-appearance\"", "\"pgb-light-room-language\"", "firebaseSessionKey"].includes(name)), []);
});

function calendar(at) {
  const RealDate = Date, now = RealDate.parse(at);
  class FixedDate extends RealDate { constructor(...values) { super(...(values.length ? values : [now])); } static now() { return now; } }
  const box = vm.createContext({Date: FixedDate, Intl, URL, console});
  vm.runInContext(`const view="room",roomLanguage="de",roomText=de=>de,networkOffline=false;let calendarRooms=[],calendarSlots=[],calendarError="",calendarFetched=0;const DISPLAY_PATH="x",CALENDAR_STALE=720000;
${source("common.js")}
globalThis.run=(rooms,events,profile)=>{calendarRooms=formatRoomList(rooms);calendarSlots=normalizeCalendar(events);calendarFetched=Date.now();return {slots:calendarSlots,info:scheduleInfo(normalizedDisplay("a",profile))}}`, box);
  return (...values) => JSON.parse(JSON.stringify(box.run(...values)));
}
const rooms = {saal: {raumname: "Gemeindesaal"}, jugend: {raumname: "Jugendraum"}}, profile = {enabled: true, roomId: "saal", beforeMinutes: 30, afterMinutes: 15}, event = {veranstaltungsort: "raum", raum: "saal", start_datum: "2026-12-29", start_uhrzeit: "18:00", ende_uhrzeit: "20:00"};

test("Kalender: Aufbau, Einlass, Abbau, Absage, Verschiebung und anderer Raum", () => {
  assert.equal(calendar("2026-12-29T16:29:00Z")(rooms, {a: event}, profile).info.state, "idle");
  assert.equal(calendar("2026-12-29T16:31:00Z")(rooms, {a: event}, profile).info.state, "active");
  assert.equal(calendar("2026-12-29T15:01:00Z")(rooms, {a: {...event, aufbauMin: 120}}, profile).info.state, "active");
  assert.equal(calendar("2026-12-29T16:16:00Z")(rooms, {a: {...event, einlassUhrzeit: "17:15"}}, profile).info.state, "active");
  assert.equal(calendar("2026-12-29T19:50:00Z")(rooms, {a: {...event, abbauMin: 60}}, profile).info.state, "active");
  assert.equal(calendar("2026-12-29T19:16:00Z")(rooms, {a: event}, profile).info.state, "idle");
  for (const cancelled of [{cancel: {enabled: true}}, {status: "abgesagt"}, {findetStatt: false}, {trash: true}]) assert.equal(calendar("2026-12-29T17:30:00Z")(rooms, {a: {...event, ...cancelled}}, profile).slots.length, 0);
  assert.equal(calendar("2026-12-29T17:30:00Z")(rooms, {a: {...event, raum: "jugend"}}, profile).info.state, "idle");
  const moved = {a: {...event, delay: {enabled: true, start: {date: "2026-12-30", time: "19:00"}, end: {date: "2026-12-30", time: "21:00"}}}};
  assert.equal(calendar("2026-12-29T17:30:00Z")(rooms, moved, profile).info.state, "idle"); assert.equal(calendar("2026-12-30T18:30:00Z")(rooms, moved, profile).info.state, "active");
  assert.equal(calendar("2026-12-29T17:30:00Z")(rooms, {a: event}, {...profile, enabled: false}).info.state, "disabled");
});

test("Kalender: Sommer- und Winterzeit", () => {
  const summer = calendar("2026-07-01T10:00:00Z")(rooms, {a: {...event, start_datum: "2026-07-01"}}, profile), winter = calendar("2026-12-29T10:00:00Z")(rooms, {a: event}, profile);
  assert.equal(new Date(summer.slots[0].start).toISOString(), "2026-07-01T16:00:00.000Z"); assert.equal(new Date(winter.slots[0].start).toISOString(), "2026-12-29T17:00:00.000Z");
});

test("Server liefert die iPad-Seite, verbindet mit Code und trennt die Rechte", async t => {
  const folder = mkdtempSync(join(tmpdir(), "pgb-pages-")), app = await createApp({dataFolder: folder, webFolder: web, catalogueFolder: join(folder, "none"), version: "0.0.0", httpsPort: 0, httpPort: 0, bind: "127.0.0.1", mdns: false, monitor: {listen: false, check: async () => true}, exit: () => {}});
  const ports = await app.start(), origin = "https://pgbielefeld.neocities.org";
  t.after(async () => { await app.stop(); rmSync(folder, {recursive: true, force: true, maxRetries: 10, retryDelay: 100}); });
  const ask = (method, path, {body, token, from} = {}) => new Promise((resolve, reject) => { const req = https.request({host: "127.0.0.1", port: ports.https, path, method, ca: app.certificates().ca, headers: {...(body ? {"Content-Type": "application/json"} : {}), ...(token ? {Authorization: `Bearer ${token}`} : {}), ...(from ? {Origin: from} : {})}}, res => { let text = ""; res.on("data", part => { text += part; }); res.on("end", () => { let json = null; try { json = JSON.parse(text); } catch { /* a page */ } resolve({status: res.statusCode, headers: res.headers, text, body: json}); }); }); req.on("error", reject); req.end(body && JSON.stringify(body)); });
  const page = await ask("GET", "/licht"), hash = createHash("sha256").update(scriptOf(page.text)).digest("base64");
  assert.equal(page.status, 200); assert.ok(page.headers["content-security-policy"].includes(`script-src 'sha256-${hash}'`)); assert.match(page.text, /<html lang="de" data-server="self"/); assert.match(page.headers["permissions-policy"], /camera=\(self\)/);
  const old = await ask("GET", "/room?panel=1"); assert.equal(old.status, 302); assert.equal(old.headers.location, "/licht?panel=1");
  const code = app.auth.setupCode();
  assert.equal((await ask("POST", "/api/v1/auth/setup", {body: {code, name: "technik", password: "ein-eigenes-Passwort"}})).status, 200);
  const login = await ask("POST", "/api/v1/auth/login", {from: origin, body: {name: "technik", password: "ein-eigenes-Passwort", bearer: true}});
  assert.equal(login.status, 200); assert.equal(login.headers["set-cookie"], undefined); assert.equal(login.headers["access-control-allow-origin"], origin);
  const admin = login.body.token, panel = (await ask("POST", "/api/v1/panels", {token: admin, from: origin, body: {name: "Saal", display: {enabled: true, roomId: "saal", idleSeconds: 60, updatedAt: 5}}})).body;
  const paired = await ask("POST", "/api/v1/pair", {from: origin, body: {code: (await ask("POST", `/api/v1/panels/${panel.id}/pairing`, {token: admin, body: {}})).body.code, bearer: true}});
  const notices=[{match:"stage",icon:"💡",title:"Test",subtitle:"STAGE 1",description:"Bitte einschalten.",descriptionEn:"Please switch on."}];
  const update=body=>ask("PATCH", "/api/v1/panels/"+panel.id, {token:admin,body});
  assert.equal((await update({notices})).status,200);
  assert.equal((await update({notices:[{match:"stage"}]})).status,400);
  assert.equal(paired.headers["set-cookie"], undefined); assert.ok(paired.body.token);
  const status = await ask("GET", "/api/v1/room/status", {token: paired.body.token, from: origin}); assert.deepEqual(status.body.panel.notices,notices); assert.equal(status.body.panel.display.roomId, "saal"); assert.equal(status.body.panel.display.idleSeconds, 60);
  for (const [method, path] of [["GET", "/panels"], ["GET", "/logs"], ["GET", "/users"], ["PATCH", "/settings"]]) assert.equal((await ask(method, `/api/v1${path}`, {token: paired.body.token, ...(method === "PATCH" ? {body: {}} : {})})).status, 403, path);
  assert.equal((await ask("GET", "/api/v1/room/status", {token: paired.body.token, from: "https://boese.example"})).headers["access-control-allow-origin"], undefined);
  assert.equal((await ask("PATCH", `/api/v1/panels/${panel.id}`, {token: admin, body: {display: {idleSeconds: 2}}})).status, 400);
});
