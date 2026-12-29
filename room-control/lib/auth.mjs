// People, devices and keys. Nothing is preset: the first administrator is created with a one-time setup code.
import {createHash, randomBytes, randomInt, scryptSync, timingSafeEqual} from "node:crypto";
import {fail} from "./errors.mjs";

export const scopes = Object.freeze({read: "Zustand und Szenen lesen", control: "Licht schalten", config: "Szenen, Räume, Geräte und Einstellungen ändern", foh: "Steuerung für das Lichtpult übernehmen", admin: "Benutzer, iPads, Schlüssel und Sicherungen verwalten"});
export const roles = Object.freeze({admin: ["read", "control", "config", "foh", "admin"], technician: ["read", "control", "config", "foh"], operator: ["read", "control"], viewer: ["read"]});
const cost = {N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024};
export const hashToken = token => createHash("sha256").update(token).digest("base64url");
export function hashPassword(password, salt = randomBytes(16)) { return `scrypt$${cost.N}$${salt.toString("base64url")}$${scryptSync(password.normalize("NFKC"), salt, 32, cost).toString("base64url")}`; }
export function checkPassword(password, stored) {
  const [, n, salt, hash] = String(stored).split("$");
  if (!hash) return false;
  const expected = Buffer.from(hash, "base64url");
  return timingSafeEqual(expected, scryptSync(password.normalize("NFKC"), Buffer.from(salt, "base64url"), expected.length, {...cost, N: Number(n)}));
}
const digits = count => Array.from({length: count}, () => randomInt(10)).join("");
const decoy = hashPassword(randomBytes(12).toString("hex"));

/** Token bucket per caller; `burst` requests at once, then `perSecond`. */
export function createLimiter({burst, perSecond, now = Date.now}) {
  const buckets = new Map();
  return key => {
    const at = now(), item = buckets.get(key) ?? {level: burst, at};
    item.level = Math.min(burst, item.level + (at - item.at) / 1000 * perSecond); item.at = at;
    if (buckets.size > 5000) for (const [id, other] of buckets) if (at - other.at > 600000) buckets.delete(id);
    buckets.set(key, item);
    if (item.level < 1) return Math.ceil((1 - item.level) / perSecond);
    item.level -= 1;
    return 0;
  };
}

export function createAuth({store, now = Date.now, sessionHours = 12}) {
  const sessions = new Map(), codes = new Map();
  const users = () => store.list("user");
  const publicUser = ({password, ...user}) => user;
  const cleanName = name => name.trim().toLowerCase();
  function checkNewPassword(password) {
    if (typeof password !== "string" || password.length < 10 || password.length > 200) fail("invalid_request", "Das Passwort braucht mindestens 10 Zeichen.");
    if (new Set(password).size < 5) fail("invalid_request", "Das Passwort ist zu einfach.");
  }
  function startSession(user) {
    const token = randomBytes(32).toString("base64url");
    sessions.set(hashToken(token), {user: user.id, expires: now() + sessionHours * 3600000});
    return token;
  }
  const lastAdmin = id => users().filter(user => user.role === "admin" && !user.disabled && user.id !== id).length === 0;
  const auth = {
    needsSetup: () => !users().some(user => user.role === "admin"),
    /** Creates (or reads) the setup code; only its hash is in the database. */
    setupCode() { const code = `${digits(4)}-${digits(4)}`; store.save("setup", {hash: hashToken(code.replace("-", ""))}); return code; },
    setup({code, name, password}) {
      if (!auth.needsSetup()) fail("already_set_up");
      const saved = store.setting("setup"), given = Buffer.from(hashToken(String(code).replace(/\D/g, "")));
      if (!saved?.hash || !timingSafeEqual(given, Buffer.from(saved.hash))) fail("wrong_code");
      const user = auth.addUser({name, password, role: "admin"});
      store.save("setup", null);
      return {user, token: startSession(store.get("user", user.id))};
    },
    login({name, password}) {
      const user = users().find(item => cleanName(item.name) === cleanName(name));
      const right = checkPassword(password, user?.password ?? decoy);
      if (!user || !right || user.disabled) fail("wrong_login");
      store.put("user", {...user, lastLogin: now()});
      return {user: publicUser(user), token: startSession(user)};
    },
    logout(token) { sessions.delete(hashToken(token)); },
    users: () => users().map(publicUser),
    addUser({name, password, role}) {
      checkNewPassword(password);
      if (users().some(user => cleanName(user.name) === cleanName(name))) fail("conflict", "Diesen Benutzernamen gibt es schon.");
      return publicUser(store.add("user", {name: name.trim(), role, password: hashPassword(password), disabled: false, lastLogin: null}));
    },
    changeUser(id, {name, password, role, disabled}) {
      const user = store.get("user", id);
      if (!user) fail("not_found");
      if (((role && role !== "admin") || disabled) && user.role === "admin" && lastAdmin(id)) fail("conflict", "Es muss mindestens einen Administrator geben.");
      if (name !== undefined && users().some(other => other.id !== id && cleanName(other.name) === cleanName(name))) fail("conflict", "Diesen Benutzernamen gibt es schon.");
      if (password !== undefined) checkNewPassword(password);
      const next = {...user, ...(name === undefined ? {} : {name: name.trim()}), ...(role === undefined ? {} : {role}), ...(disabled === undefined ? {} : {disabled}), ...(password === undefined ? {} : {password: hashPassword(password)})};
      store.put("user", next);
      if (password !== undefined || role !== undefined || disabled) for (const [key, session] of sessions) if (session.user === id) sessions.delete(key);
      return publicUser(next);
    },
    removeUser(id) {
      const user = store.get("user", id);
      if (!user) fail("not_found");
      if (user.role === "admin" && lastAdmin(id)) fail("conflict", "Der letzte Administrator kann nicht gelöscht werden.");
      store.remove("user", id);
      for (const [key, session] of sessions) if (session.user === id) sessions.delete(key);
    },
    /** One-time code for a new iPad or lighting desk; valid for ten minutes, only in memory. */
    pairingCode(target) {
      for (const [code, item] of codes) if (item.expires < now() || JSON.stringify(item.target) === JSON.stringify(target)) codes.delete(code);
      let code; do code = digits(8); while (codes.has(code));
      const expires = now() + 10 * 60000;
      codes.set(code, {target, expires});
      return {code, expires};
    },
    redeem(code) {
      const clean = String(code).replace(/\D/g, ""), item = codes.get(clean);
      if (!item || item.expires < now()) fail("wrong_code");
      codes.delete(clean);
      const token = `${item.target.kind === "panel" ? "pgbp" : "pgbd"}_${randomBytes(32).toString("base64url")}`;
      return {target: item.target, token, hash: hashToken(token)};
    },
    apiKey() { const token = `pgbk_${randomBytes(32).toString("base64url")}`; return {token, hash: hashToken(token), hint: token.slice(-4)}; },
    /** Who is this? → {kind: user|panel|desk|key, id, name, scopes} or null. */
    identify(token) {
      if (typeof token !== "string" || token.length < 20 || token.length > 200) return null;
      const hash = hashToken(token), session = sessions.get(hash);
      if (session) {
        if (session.expires < now()) { sessions.delete(hash); return null; }
        const user = store.get("user", session.user);
        return user && !user.disabled ? {kind: "user", id: user.id, name: user.name, role: user.role, scopes: roles[user.role]} : null;
      }
      if (token.startsWith("pgbp_")) { const panel = store.list("panel").find(item => item.kind !== "desk" && item.token === hash); return panel ? {kind: "panel", id: panel.id, name: panel.name, scopes: ["read", "control"]} : null; }
      if (token.startsWith("pgbd_")) { const desk = store.list("panel").find(item => item.kind === "desk" && item.token === hash); return desk ? {kind: "desk", id: desk.id, name: desk.name, scopes: ["read", "control", "config", "foh"]} : null; }
      if (token.startsWith("pgbk_")) { const key = store.list("key").find(item => item.token === hash && !(item.expires && item.expires < now())); return key ? {kind: "key", id: key.id, name: key.name, scopes: key.scopes} : null; }
      return null;
    }
  };
  return auth;
}
