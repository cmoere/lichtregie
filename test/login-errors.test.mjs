import test from "node:test";
import assert from "node:assert/strict";
import {loginError} from "../public/login-errors.mjs";
test("sign-in errors distinguish explicit causes and preserve ambiguous credentials",()=>{
  assert.equal(loginError({code:"auth/wrong-password"}),"Das Passwort ist falsch.");
  assert.match(loginError({code:"auth/unknown-login-name"}),/Benutzername.*nicht gefunden/);
  assert.match(loginError({code:"auth/user-not-found"}),/E-Mail-Adresse.*nicht gefunden/);
  assert.match(loginError({code:"auth/invalid-email"}),/ungültig/);
  assert.match(loginError({code:"auth/invalid-credential"},{byName:true}),/Benutzernamen und das Passwort/);
  assert.match(loginError({code:"auth/invalid-credential"}),/E-Mail-Adresse und das Passwort/);
  assert.match(loginError({code:"auth/network-request-failed"}),/nicht erreichbar/);
});
