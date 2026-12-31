const text = (value, limit) => typeof value === "string" ? value.trim().slice(0, limit) : "";
const views = new Set(["patch", "stage", "events", "outputs", "live", "protocols", "inventory", "storage", "order"]);
const fixtureTarget = /^[A-Za-z0-9._:-]{1,100}$/;
function target(value) {
  if (value?.kind === "view" && views.has(value.id)) return {kind: "view", id: value.id};
  if (["fixture", "cue"].includes(value?.kind) && typeof value.id === "string" && fixtureTarget.test(value.id)) return {kind: value.kind, id: value.id};
  return null;
}
function date(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}
function entries(value, limit, normalize) {
  const seen = new Set(), list = [];
  for (const entry of (Array.isArray(value) ? value.slice(0, limit) : [])) {
    if (!entry || typeof entry.id !== "string" || !fixtureTarget.test(entry.id) || seen.has(entry.id)) continue;
    const row = normalize(entry);
    if (!row.title) continue;
    seen.add(row.id);
    list.push(row);
  }
  return list;
}
export function normalizeLumiWork(value) {
  return {
    tasks: entries(value?.tasks, 200, entry => ({
      id: entry.id, key: text(entry.key, 120), title: text(entry.title, 150), detail: text(entry.detail, 1500),
      owner: text(entry.owner, 80), due: date(entry.due), done: entry.done === true,
      source: text(entry.source, 150), target: target(entry.target)
    })),
    notes: entries(value?.notes, 100, entry => ({
      id: entry.id, title: text(entry.title, 150), detail: text(entry.detail, 3000),
      source: text(entry.source, 150), confirmed: date(entry.confirmed), target: target(entry.target)
    }))
  };
}
export function preparation(facts, language = "de", findings = []) {
  const en = language === "en";
  const t = (de, other) => en ? other : de;
  const event = facts.project?.eventLog?.events?.find(row => row.id === facts.project.eventLog.active);
  const title = event?.title || t("Vor dem nächsten Einsatz", "Before the next event");
  const prefix = event?.id ?? "next";
  const rows = [];
  const task = (key, title, detail, source, id) => rows.push({key: prefix + ":" + key, title, detail, source,
    due: event?.day, target: {kind: "view", id}});
  task("order", t("Ablauf prüfen", "Review running order"), t("Lies den Ablauf ein oder öffne die vorhandene Cueliste.", "Import the running order or open the existing cue list."), t("Vorlage für die Vorbereitung", "Preparation checklist template"), "order");
  task("power", t("Strom und Licht vor Ort prüfen", "Check power and lighting on site"),
    t("Prüfe für Ambientelicht beide Seiten und für die Bühne STAGE 1 und STAGE 2 im Technikbereich.", "Check both ambient lighting sides and STAGE 1 and STAGE 2 in the technical area."), t("Checkliste zur Vorbereitung", "Preparation checklist"), "outputs");
  task("handover", t("Übergabe festhalten", "Record handover"), t("Halte offene Punkte und die zuständige Person fest.", "Record open items and who is responsible."), t("Vorlage für die Vorbereitung", "Preparation checklist template"), "events");
  const program = facts.program;
  const stored = (program?.storage ?? []).map(id => program.fixtures?.[id]?.name || id);
  if (stored.length) task("storage", t("Geräte im Lager prüfen", "Review fixtures in storage"), stored.join(", "), t("Projekt · Lager", "Project · storage"), "storage");
  const movers = Object.values(program?.cues ?? {}).filter(cue => Object.keys(cue.darkMove ?? {}).length).map(cue => cue.name);
  if (movers.length) task("move", t("Dunkelfahrt vor Ort prüfen", "Check move in black on site"), movers.join(", "), t("Projekt · konfigurierte Übergänge", "Project · configured transitions"), "live");
  const routed = {patch:"patch",outputs:"outputs",stage:"stage",cues:"live",live:"live",presets:"live"};
  for (const finding of findings.filter(entry=>["error","warning"].includes(entry?.level)).slice(0,5)) {
    const detail = text(finding.text,1500);
    if (!detail) continue;
    // Keep the key stable across calls so completing a check survives regeneration.
    let hash = 0;
    for (const char of detail) hash = (Math.imul(hash,31)+char.codePointAt(0)) >>> 0;
    task("check-"+hash.toString(36), t("Projektprüfung · offenen Punkt klären","Project check · review finding"), detail,
      t("Quelle · automatische Projektprüfung","Source · automatic project check"), routed[finding.action] ?? "patch");
  }
  return {title, rows};
}
export function addPrepared(work, rows, uid = () => crypto.randomUUID()) {
  const next = normalizeLumiWork(work);
  const known = new Set(next.tasks.map(row => row.key).filter(Boolean));
  for (const row of rows) {
    if (row.key && known.has(row.key)) continue;
    if (next.tasks.length >= 200) break;
    next.tasks.push({...row, id: uid()});
    if (row.key) known.add(row.key);
  }
  return normalizeLumiWork(next);
}
export function contextualFixture(context, facts) {
  return context?.kind === "fixture" && facts.fixtures?.find(row => row.id === context.id) || null;
}
export function addressEvidence(facts, id) {
  const fixture = facts.fixtures?.find(row => row.id === id);
  if (!fixture) return null;
  const peers = Number.isFinite(fixture.start) && Number.isFinite(fixture.end) ? facts.fixtures.filter(row =>
    row.id !== id && row.universe === fixture.universe && Number.isFinite(row.start) && Number.isFinite(row.end) &&
    row.start <= fixture.end && fixture.start <= row.end &&
    (!row.addresses || !fixture.addresses || row.addresses.some(address=>fixture.addresses.includes(address)))) : [];
  return {fixture, peers};
}
export function handoverText(work, project, language = "de") {
  const t = (de, en) => language === "en" ? en : de;
  const {tasks, notes} = normalizeLumiWork(work);
  const format = row => [row.title,row.owner,row.due,row.detail].filter(Boolean).join(" · ").replace(/\r?\n/g, " ");
  return [
    "# " + t("Dienstübergabe", "Handover") + " · " + text(project, 150),
    "", "## " + t("Offen", "Open"), ...tasks.filter(row => !row.done).map(row => "- [ ] " + format(row)),
    "", "## " + t("Erledigt", "Done"), ...tasks.filter(row => row.done).map(row => "- [x] " + format(row)),
    "", "## " + t("Teamwissen", "Team knowledge"), ...notes.map(row => "- " + [row.title,row.detail,row.confirmed].filter(Boolean).join(" · ").replace(/\r?\n/g, " "))
  ].join("\n");
}
