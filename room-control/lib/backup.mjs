// Backups: every night one on the server, and one to take away that is encrypted with a password.
import {createCipheriv, createDecipheriv, randomBytes, scryptSync} from "node:crypto";
import {existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {fail} from "./errors.mjs";
import {itemKinds} from "./store.mjs";
import {localTime} from "./schedule.mjs";

const format = "pgb-light-room-control", settingsNames = ["settings", "state", "locks", "frames"], tlsNames = ["ca.crt", "ca.key"];
const derive = (password, salt) => scryptSync(password.normalize("NFKC"), salt, 32, {N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024});

export function createBackup({store, folder, tlsFolder, version, room, restart, now = Date.now}) {
  const content = () => ({format, version: 1, server: version, created: new Date(now()).toISOString(), items: Object.fromEntries(itemKinds.map(kind => [kind, store.list(kind)])), settings: Object.fromEntries(settingsNames.map(name => [name, store.setting(name)])),
    tls: Object.fromEntries(tlsNames.filter(name => tlsFolder && existsSync(join(tlsFolder, name))).map(name => [name, readFileSync(join(tlsFolder, name), "utf8")]))});
  const files = () => existsSync(folder) ? readdirSync(folder).filter(name => /^\d{4}-\d\d-\d\d(?:-[\w-]+)?\.json$/.test(name)).sort().reverse() : [];
  function check(data) {
    if (data?.format !== format || data.version !== 1 || !data.items || !data.settings || !itemKinds.every(kind => !data.items[kind] || (Array.isArray(data.items[kind]) && data.items[kind].every(item => typeof item?.id === "string")))) fail("invalid_request", "Das ist keine Sicherung von Room Control.");
    if (!(data.items.user ?? []).some(user => user.role === "admin" && !user.disabled && user.password)) fail("invalid_request", "In dieser Sicherung fehlt ein Administrator.");
    return data;
  }
  function save(suffix = "") {
    mkdirSync(folder, {recursive: true, mode: 0o700});
    const name = `${localTime(now(), room.settings().time.zone).date}${suffix}.json`, file = join(folder, name);
    writeFileSync(`${file}.new`, JSON.stringify(content()), {mode: 0o600}); renameSync(`${file}.new`, file);
    for (const old of files().slice(room.settings().backup.keep)) rmSync(join(folder, old), {force: true});
    return name;
  }
  function apply(data) {
    store.transaction(() => {
      for (const kind of itemKinds) { store.clear(kind); for (const item of data.items[kind] ?? []) store.add(kind, item); }
      for (const name of settingsNames) store.save(name, data.settings[name] ?? null);
      store.save("lease", null); store.save("setup", null);
    });
    if (tlsFolder && tlsNames.every(name => typeof data.tls?.[name] === "string")) {
      mkdirSync(tlsFolder, {recursive: true, mode: 0o700});
      for (const name of tlsNames) writeFileSync(join(tlsFolder, name), data.tls[name], {mode: 0o600});
      for (const name of ["server.crt", "server.key"]) rmSync(join(tlsFolder, name), {force: true});
    }
  }
  return {
    content, save, check, apply,
    create(password) {
      const salt = randomBytes(16), iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", derive(password, salt), iv), data = Buffer.concat([cipher.update(JSON.stringify(content())), cipher.final()]);
      return {format, encrypted: true, created: new Date(now()).toISOString(), salt: salt.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64")};
    },
    open(backup, password) {
      if (backup?.format !== format) fail("invalid_request", "Das ist keine Sicherung von Room Control.");
      if (!backup.encrypted) return check(backup);
      let text;
      try {
        const decipher = createDecipheriv("aes-256-gcm", derive(String(password ?? ""), Buffer.from(backup.salt, "base64")), Buffer.from(backup.iv, "base64"), {authTagLength: 16});
        decipher.setAuthTag(Buffer.from(backup.tag, "base64"));
        text = Buffer.concat([decipher.update(Buffer.from(backup.data, "base64")), decipher.final()]).toString("utf8");
      } catch { fail("invalid_request", "Das Passwort passt nicht zu dieser Sicherung."); }
      return check(JSON.parse(text));
    },
    list: () => files().map(name => ({file: name, size: statSync(join(folder, name)).size, time: statSync(join(folder, name)).mtimeMs})),
    restore({backup, password, file}, actor) {
      if (!backup === !file) fail("invalid_request", "Wähle eine Sicherung.");
      if (file && !files().includes(file)) fail("not_found");
      const data = file ? check(JSON.parse(readFileSync(join(folder, file), "utf8"))) : this.open(backup, password);
      // The present state is kept first, so that a wrong choice can be undone.
      const kept = save(`-vor-Wiederherstellung-${Math.floor(now() / 1000)}`);
      room.close(); apply(data);
      store.log({level: "warning", area: "security", message: "Sicherung eingespielt, Server startet neu", actor: actor?.name ?? ""});
      restart();
      return {restored: true, previous: kept};
    },
    /** Once a day, shortly after three o'clock at night. */
    tick() {
      if (!room.settings().backup.daily) return;
      const {date, time} = localTime(now(), room.settings().time.zone);
      if (time < "03:10" || store.setting("lastBackup") === date) return;
      store.save("lastBackup", date);
      try { save(); } catch (error) { room.log({level: "error", area: "system", message: `Tägliche Sicherung fehlgeschlagen: ${error.message}`, actor: "System"}); }
    }
  };
}
