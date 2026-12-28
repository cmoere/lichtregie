"use strict";

const {createHash, randomBytes, scryptSync, timingSafeEqual} = require("node:crypto");

const roles = Object.freeze(["admin", "editor", "maintenance", "loans", "buyer", "planner", "viewer"]);
const readActions = ["snapshot", "history", "label", "lookup", "protocol-list", "protocol-get"];
const installationActions = ["assign", "connect", "disconnect"];
const stockActions = ["create", "edit", "port", "category"];
const adminActions = ["auth-users", "auth-create", "auth-update", "backup"];
const personalActions = ["auth-password", "auth-logout"];
const safetyAdmin = ["safety-classify", "safety-dependency-save", "safety-dependency-remove", "safety-output-save", "safety-output-remove"];
const safetyDocumentation = ["safety-document-save", "safety-inspection-add"];
const protocolWrites = ["protocol-save","inspection-issue","inspection-revoke"];
const roleActions = {
  admin: [...stockActions, ...installationActions, "plan", "plan-*", "ops-maint*", "ops-loan*", "ops-procure*", "ops-budget-set", ...protocolWrites, ...adminActions],
  editor: [...stockActions, ...installationActions, ...protocolWrites],
  maintenance: ["ops-maint*", ...protocolWrites],
  loans: ["ops-loan*"],
  buyer: ["ops-procure*", "ops-budget-set"],
  planner: ["plan", "plan-*"],
  viewer: []
};
const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const sessionLifetime = 8 * 60 * 60 * 1000;
const rememberedLifetime = 30 * 24 * 60 * 60 * 1000;
const scryptOptions = {N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024};
const dummySalt = randomBytes(16);
const dummyHash = randomBytes(32);

function capabilitiesFor(actor) {
  if (!roles.includes(actor?.role) || actor.enabled === false) return [];
  const personal = actor.id ? personalActions : [];
  const legacy = actor.legacy && actor.role === "editor" ? ["plan", "backup"] : [];
  const safety = actor.id && actor.role === "admin" ? [...safetyAdmin, ...safetyDocumentation] :
    actor.id && actor.role === "maintenance" ? safetyDocumentation : [];
  return [...readActions, ...roleActions[actor.role], ...personal, ...legacy, ...safety];
}

function canPerform(actor, action, body) {
  if (typeof action !== "string" || !roles.includes(actor?.role) || actor.enabled === false) return false;
  if (actor.role === "planner" && action.startsWith("plan-") && (!body?.installation || body.installation === "active")) return false;
  if (installationActions.includes(action) && body?.installation && body.installation !== "active") {
    return actor.role === "admin" || actor.role === "planner" || actor.legacy === true && actor.role === "editor";
  }
  return capabilitiesFor(actor).some(rule => rule.endsWith("*") ? action.startsWith(rule.slice(0, -1)) : action === rule);
}

function usernameKey(value) {
  if (typeof value !== "string" || value.length > 128) return null;
  const key = value.trim().toLowerCase();
  return usernamePattern.test(key) ? key : null;
}

function acceptablePassword(value) {
  return typeof value === "string" && Buffer.byteLength(value) <= 256 && [...value].length >= 12;
}

function passwordHash(password, salt) {
  return scryptSync(password, salt, 32, scryptOptions);
}

function credentialsMatch(account, password) {
  if (!acceptablePassword(password)) return false;
  const derived = passwordHash(password, account?.salt ?? dummySalt);
  return timingSafeEqual(derived, account?.password_hash ?? dummyHash) && Boolean(account?.enabled);
}

function tokenDigest(token) {
  return createHash("sha256").update(token).digest("hex");
}

function publicAccount({id, username, role, enabled}) {
  return {id, username, role, enabled: Boolean(enabled)};
}

function createInventoryAuth({db, reserveId, fault}) {
  function migrate() {
    db.exec(`
      CREATE TABLE IF NOT EXISTS inventory_accounts (
        id TEXT PRIMARY KEY NOT NULL REFERENCES ids,
        username TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL CHECK(role IN ('admin','editor','maintenance','loans','buyer','planner','viewer')),
        enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
        salt BLOB NOT NULL CHECK(length(salt)=16),
        password_hash BLOB NOT NULL CHECK(length(password_hash)=32)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS inventory_sessions (
        digest TEXT PRIMARY KEY NOT NULL,
        account TEXT NOT NULL REFERENCES inventory_accounts,
        expires INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS inventory_sessions_account ON inventory_sessions(account);
      CREATE INDEX IF NOT EXISTS inventory_sessions_expires ON inventory_sessions(expires);
    `);
  }

  function hasAccounts() {
    return Boolean(db.prepare("SELECT 1 FROM inventory_accounts LIMIT 1").get());
  }

  function status(actor) {
    return {hasAccounts: hasAccounts(), account: actor?.id ? publicAccount(actor) : null,
      role: actor?.role ?? null, capabilities: capabilitiesFor(actor)};
  }

  function authenticate(token) {
    if (typeof token !== "string" || !tokenPattern.test(token)) return null;
    const account = db.prepare(`SELECT a.id, a.username, a.role, a.enabled FROM inventory_sessions s
      JOIN inventory_accounts a ON a.id=s.account WHERE s.digest=? AND s.expires>? AND a.enabled=1`)
      .get(tokenDigest(token), Date.now());
    return account ? publicAccount(account) : null;
  }

  function login(body) {
    const username = usernameKey(body?.username);
    const account = username && db.prepare("SELECT * FROM inventory_accounts WHERE username=?").get(username);
    if (!credentialsMatch(account, body?.password)) throw fault("Benutzername oder Passwort ist ungültig.", 401);
    const token = randomBytes(32).toString("base64url");
    const now = Date.now();
    const expires = now + (body.remember === true ? rememberedLifetime : sessionLifetime);
    db.prepare("DELETE FROM inventory_sessions WHERE expires<=?").run(now);
    db.prepare(`INSERT INTO inventory_sessions (digest,account,expires)
      SELECT ?,id,? FROM inventory_accounts WHERE id=? AND enabled=1 AND password_hash=?`)
      .run(tokenDigest(token), expires, account.id, account.password_hash);
    const current = authenticate(token);
    if (!current) throw fault("Benutzername oder Passwort ist ungültig.", 401);
    return {token, expiresAt: new Date(expires).toISOString(), account: current};
  }

  /** "Angemeldet bleiben": counts from the last start again. */
  function renew(token) {
    const account = authenticate(token);
    if (account) db.prepare("UPDATE inventory_sessions SET expires=? WHERE digest=?").run(Date.now() + rememberedLifetime, tokenDigest(token));
    return {renewed: Boolean(account)};
  }

  function logout(token) {
    if (typeof token === "string" && tokenPattern.test(token)) {
      db.prepare("DELETE FROM inventory_sessions WHERE digest=?").run(tokenDigest(token));
    }
    return {loggedOut: true};
  }

  function listUsers() {
    return db.prepare("SELECT id,username,role,enabled FROM inventory_accounts ORDER BY username").all().map(publicAccount);
  }

  function requirePermission(actor, action) {
    if (!canPerform(actor, action)) throw fault("Für diesen Inventarvorgang fehlt die Berechtigung.", 403);
  }

  function newPassword(value) {
    if (!acceptablePassword(value)) throw fault("Das Passwort benötigt mindestens 12 Zeichen und höchstens 256 Bytes.");
    const salt = randomBytes(16);
    return {salt, hash: passwordHash(value, salt)};
  }

  function requireRole(role) {
    if (!roles.includes(role)) throw fault("Wähle eine gültige Inventarrolle.");
    return role;
  }

  function addUser(body, role) {
    const username = usernameKey(body?.username);
    if (!username) throw fault("Der Benutzername muss 3 bis 64 Buchstaben (A–Z), Ziffern, Punkte, Unter- oder Bindestriche enthalten und mit einem Buchstaben oder einer Ziffer beginnen.");
    if (db.prepare("SELECT 1 FROM inventory_accounts WHERE username=?").get(username)) {
      throw fault("Dieser Benutzername ist bereits vergeben.", 409);
    }
    const {salt, hash} = newPassword(body?.password);
    const id = reserveId();
    db.prepare("INSERT INTO inventory_accounts (id,username,role,enabled,salt,password_hash) VALUES (?,?,?,1,?,?)").run(id, username, role, salt, hash);
    return publicAccount({id, username, role, enabled: true});
  }

  function revokeSessions(id) {
    db.prepare("DELETE FROM inventory_sessions WHERE account=?").run(id);
  }

  const managementActions = Object.freeze({
    "auth-bootstrap"(body) {
      if (hasAccounts()) throw fault("Die persönliche Inventaranmeldung wurde bereits eingerichtet.", 409);
      return addUser(body, "admin");
    },
    "auth-create"(body, actor) {
      requirePermission(actor, "auth-create");
      return addUser(body, requireRole(body?.role));
    },
    "auth-update"(body, actor) {
      requirePermission(actor, "auth-update");
      const current = typeof body?.id === "string" && db.prepare("SELECT * FROM inventory_accounts WHERE id=?").get(body.id);
      if (!current) throw fault("Das Inventarkonto wurde nicht gefunden.", 404);
      const role = Object.hasOwn(body, "role") ? requireRole(body.role) : current.role;
      if (Object.hasOwn(body, "enabled") && typeof body.enabled !== "boolean") {
        throw fault("Der Kontostatus ist ungültig.");
      }
      const enabled = body.enabled ?? Boolean(current.enabled);
      if (current.role === "admin" && current.enabled && (role !== "admin" || !enabled) &&
          !db.prepare("SELECT 1 FROM inventory_accounts WHERE id<>? AND role='admin' AND enabled=1 LIMIT 1").get(current.id)) {
        throw fault("Mindestens ein aktives Administrationskonto muss erhalten bleiben.", 409);
      }
      const reset = Object.hasOwn(body, "password") ? newPassword(body.password) : null;
      db.prepare("UPDATE inventory_accounts SET role=?, enabled=?, salt=?, password_hash=? WHERE id=?")
        .run(role, Number(enabled), reset?.salt ?? current.salt, reset?.hash ?? current.password_hash, current.id);
      if (reset || role !== current.role || enabled !== Boolean(current.enabled)) revokeSessions(current.id);
      return publicAccount({...current, role, enabled});
    },
    "auth-password"(body, actor) {
      requirePermission(actor, "auth-password");
      const current = db.prepare("SELECT * FROM inventory_accounts WHERE id=?").get(actor.id);
      if (!credentialsMatch(current, body?.currentPassword)) throw fault("Das aktuelle Passwort ist ungültig.", 401);
      const {salt, hash} = newPassword(body?.password);
      db.prepare("UPDATE inventory_accounts SET salt=?, password_hash=? WHERE id=?").run(salt, hash, current.id);
      revokeSessions(current.id);
      return publicAccount(current);
    }
  });

  return {migrate, hasAccounts, status, authenticate, login, renew, logout, listUsers, managementActions};
}

module.exports = {createInventoryAuth, canPerform, roles};
