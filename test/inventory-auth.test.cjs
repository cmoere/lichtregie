"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {mkdtemp, rm} = require("node:fs/promises");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {createInventoryApi} = require("../lib/inventory-api.cjs");

async function setup(t, env = {}) {
  const dir = await mkdtemp(join(tmpdir(),"lichtregie-accounts-"));
  const api = createInventoryApi(join(dir,"inventory.sqlite"),env);
  t.after(async () => { await api.close(); await rm(dir,{recursive:true,force:true}); });
  return api.run;
}

test("persönliche Inventarzugänge begrenzen Daten und Aktionen und widerrufen Sitzungen", async t => {
  const run = await setup(t);
  const password = "Ein Testpasswort 12";
  const replacement = "Ein neues Testpasswort 34";
  const credentials = username => ({username,password});
  const status = await run("auth-status");
  assert.equal(status.canBootstrap,true);
  const request = body => ({...body,request:randomUUID()});
  const existing = await run("create",request({kind:"device",code:"MH",name:"Vorhandenes Gerät"}));
  const administrator = await run("auth-bootstrap",credentials("Technik"));
  assert.equal(administrator.role,"admin");
  assert.equal((await run("auth-status")).role,null);
  await assert.rejects(run("snapshot"),{status:403});
  await assert.rejects(run("auth-bootstrap",credentials("fremd")),{status:403});
  const owner = await run("auth-login",credentials("TECHNIK"));
  const read = await run("auth-create",{...credentials("gast"),role:"viewer"},owner.token);
  await run("auth-create",{...credentials("plan"),role:"planner"},owner.token);
  const reader = await run("auth-login",credentials("gast"));
  const planner = await run("auth-login",credentials("plan"));
  const snapshot = await run("snapshot",null,reader.token);
  assert.equal(snapshot.readOnly,true);
  assert.equal(snapshot.assets[0].id,existing[0].id);
  assert.equal(snapshot.operations.loans,undefined);
  assert.equal(snapshot.operations.procurement,undefined);
  assert.ok(snapshot.audit.every(row=>!row.action.startsWith("auth-")));
  await assert.rejects(run("auth-users",null,reader.token),{status:403});
  await assert.rejects(run("edit",{},reader.token),{status:403});
  await assert.rejects(run("ops-budget-set",{},planner.token),{status:403});
  await assert.rejects(run("plan-set-position",{installation:"active"},planner.token),{status:403});
  const plan = await run("plan",request({title:"Entwurf Gemeinde"}),planner.token);
  await run("plan-set-position",request({installation:plan.key,asset:existing[0].id,x:20,y:30}),planner.token);
  const adminSnapshot = await run("snapshot",null,owner.token);
  assert.deepEqual(adminSnapshot.planning.positions.map(({installation,x,y})=>({installation,x,y})),[{installation:plan.key,x:20,y:30}]);
  assert.equal(adminSnapshot.audit.find(row=>row.action==="plan-set-position").actor,"plan");
  assert.ok(!JSON.stringify(adminSnapshot).includes(password));
  assert.ok(!JSON.stringify(adminSnapshot).includes(owner.token));
  await assert.rejects(run("auth-update",{id:administrator.id,enabled:false},owner.token),{status:409});
  await run("auth-update",{id:read.id,role:"editor"},owner.token);
  await assert.rejects(run("snapshot",null,reader.token),{status:403});
  const editor = await run("auth-login",credentials("gast"));
  assert.equal(editor.account.role,"editor");
  await run("auth-password",{currentPassword:password,password:replacement},editor.token);
  await assert.rejects(run("snapshot",null,editor.token),{status:403});
  await assert.rejects(run("auth-login",credentials("gast")),{status:401});
  const newEditor = await run("auth-login",{username:"gast",password:replacement});
  await run("auth-logout",null,newEditor.token);
  await assert.rejects(run("snapshot",null,newEditor.token),{status:403});
});

test("vorhandene Inventarschlüssel bleiben gültig und ein Leseschlüssel richtet keine Administration ein", async t => {
  const run = await setup(t,{LICHTREGIE_INVENTORY_EDITOR_TOKEN:"bearbeiten",LICHTREGIE_INVENTORY_READER_TOKEN:"lesen",
    LICHTREGIE_INVENTORY_ADMIN_TOKEN:"wiederherstellen"});
  assert.equal((await run("auth-status",null,"lesen")).canBootstrap,false);
  await assert.rejects(run("auth-bootstrap",{username:"gast",password:"Ein Testpasswort 12"},"lesen"),{status:403});
  await run("auth-bootstrap",{username:"leitung",password:"Ein Testpasswort 12"},"bearbeiten");
  assert.equal((await run("auth-status",null,"bearbeiten")).role,"editor");
  assert.equal((await run("auth-status",null,"wiederherstellen")).role,"admin");
  await assert.rejects(run("auth-users",null,"bearbeiten"),{status:403});
  assert.equal((await run("auth-users",null,"wiederherstellen"))[0].username,"leitung");
});

test("„Angemeldet bleiben“ im Inventar gilt 30 Tage ab dem letzten Start, sonst acht Stunden", async t => {
  const dir = await mkdtemp(join(tmpdir(),"lichtregie-stay-"));
  const api = createInventoryApi(join(dir,"inventory.sqlite"),{});
  t.after(async () => { await api.close(); await rm(dir,{recursive:true,force:true}); });
  const credentials = {username:"Technik",password:"Ein Testpasswort 12"}, hours = result => (Date.parse(result.expiresAt) - Date.now()) / 3600000;
  await api.run("auth-bootstrap",credentials);
  assert.ok(Math.abs(hours(await api.run("auth-login",credentials)) - 8) < .1);
  const stay = await api.run("auth-login",{...credentials,remember:true});
  assert.ok(Math.abs(hours(stay) - 720) < .1);
  assert.deepEqual(await api.renewSession(stay.token),{renewed:true});
  await api.run("auth-logout",null,stay.token);
  assert.deepEqual(await api.renewSession(stay.token),{renewed:false});
  assert.deepEqual(await api.renewSession("x"),{renewed:false});
});
