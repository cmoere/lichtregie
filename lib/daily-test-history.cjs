"use strict";

const {DatabaseSync} = require("node:sqlite");

const retention = 60 * 24 * 60 * 60 * 1000;
const functions = new Set(["red","green","blue","white","pan","tilt"]);
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function validate(report, now) {
  const invalid = () => { throw Object.assign(Error("Der Lichttest-Bericht enthält ungültige Daten."), {status:400}); };
  const integer = (value,min,max) => Number.isInteger(value) && value >= min && value <= max;
  const string = (value,max) => typeof value === "string" && value.length <= max;
  if (!report || !idPattern.test(report.id) || typeof report.physical !== "boolean" ||
      typeof report.automatic !== "boolean" || typeof report.baseline !== "boolean" ||
      !["complete","cancelled","interrupted","error"].includes(report.outcome) ||
      !integer(report.endedAt,now-retention+1,now+60000) || !integer(report.startedAt,0,report.endedAt) ||
      !integer(report.duration,0,2**53-1) || !integer(report.acknowledged,0,2**31-1) ||
      (!report.physical && (report.baseline || report.acknowledged)) ||
      (report.physical && report.outcome === "complete" && !report.baseline) ||
      !string(report.project,160) || !string(report.installation,160) || !string(report.reason,2000) ||
      !Array.isArray(report.phases) || report.phases.length > 5 || !report.phases.every(phase=>integer(phase,0,4)) ||
      !Array.isArray(report.devices) || report.devices.length < 1 || report.devices.length > 256) invalid();
  const {id,physical,automatic,baseline,outcome,endedAt,startedAt,duration,acknowledged,project,installation,reason,phases} = report;
  const validRoles = list => Array.isArray(list) && list.length <= 6 && list.every(role=>functions.has(role));
  const devices = report.devices.map(device=>{
    if (!device || !string(device.id,128) || !string(device.name,160) || !string(device.model,240) ||
        !integer(device.universe,1,64) || !integer(device.start,1,512) ||
        !validRoles(device.planned) || !validRoles(device.observed) ||
        !device.observed.every(role=>device.planned.includes(role))) invalid();
    const {id,name,model,universe,start,planned,observed} = device;
    return {id,name,model,universe,start,planned,observed};
  });
  return {id,physical,automatic,baseline,outcome,endedAt,startedAt,duration,acknowledged,project,installation,reason,phases,devices};
}

function createDailyTestHistory(path, {clock = Date.now} = {}) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY, ended_at INTEGER NOT NULL, payload TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS recent_reports ON reports (ended_at DESC);`);
  const removeExpired = db.prepare("DELETE FROM reports WHERE ended_at<=?");
  const purge = () => removeExpired.run(clock()-retention);
  purge();
  const timer = setInterval(purge,60*60*1000);
  timer.unref();
  const read = db.prepare("SELECT payload FROM reports WHERE id=?");
  const list = db.prepare(`SELECT id, ended_at AS endedAt,
    json_extract(payload,'$.project') AS project, json_extract(payload,'$.outcome') AS outcome,
    json_extract(payload,'$.physical') AS physical FROM reports ORDER BY ended_at DESC, rowid DESC`);
  const insert = db.prepare("INSERT INTO reports VALUES (?,?,?) ON CONFLICT(id) DO NOTHING");
  return {
    run(action, body) {
      purge();
      if (action === "list") return list.all().map(row=>({...row,physical:Boolean(row.physical)}));
      if (action === "save") {
        const report = validate(body,clock());
        insert.run(report.id,report.endedAt,JSON.stringify(report));
        return JSON.parse(read.get(report.id).payload);
      }
      if (action === "read" && typeof body === "string" && idPattern.test(body)) {
        const row = read.get(body);
        if (row) return JSON.parse(row.payload);
        throw Object.assign(Error("Der Lichttest-Bericht ist nicht mehr in der Historie."),{status:404});
      }
      throw Object.assign(Error("Unbekannte Aktion der Lichttest-Historie."),{status:400});
    },
    close() { clearInterval(timer); db.close(); }
  };
}

module.exports = {createDailyTestHistory,retention};
