/* Online scene plan on https://cmoere.github.io/lichtregie/szenenplan/ – same Firebase accounts
   as the PGB Light sync centre. Plan: pgbLightV7/{org}/scenePlan/current (gzip + base64). */
import {getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut} from "firebase/auth";
import {doc, getDoc, serverTimestamp, setDoc} from "firebase/firestore/lite";
import {app, db, gunzipBase64, gzipBase64} from "./firebase-web.mjs";

const auth = getAuth(app);
const main = document.querySelector("#plan");
const orgKey = "pgb-plan-org";
let organization = new URLSearchParams(location.hash.slice(1)).get("org") || localStorage.getItem(orgKey) || "";
let role = null;
let plan = null;
let revision = 0;
let selected = 0;
let dirty = false;

const el = (tag, text = "", className = "") => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const button = (text, action, className = "") => {
  const node = el("button", text, className);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
};
const field = (label, control) => { const wrap = el("label", "", "field"); wrap.append(el("span", label), control); return wrap; };
const message = (text, error = false) => {
  const node = document.querySelector("#message");
  node.textContent = text;
  node.dataset.error = String(error);
};
const editable = () => role === "admin" || role === "editor";

function loginForm(error = "", address = "") {
  const form = el("form", "", "card login");
  const email = Object.assign(document.createElement("input"), {type: "email", required: true, autocomplete: "username", value: address});
  const password = Object.assign(document.createElement("input"), {type: "password", required: true, autocomplete: "current-password"});
  const org = Object.assign(document.createElement("input"), {type: "text", required: true, value: organization, pattern: "[A-Za-z0-9_-]{1,80}"});
  const submit = el("button", "Anmelden", "primary");
  submit.type = "submit";
  form.append(el("h2", "Anmelden"), el("p", "Mit demselben Konto wie im Synchronisationszentrum von PGB Light.", "hint"),
    field("E-Mail", email), field("Passwort", password), field("Organisations-ID", org), submit);
  if (error) form.append(el("p", error, "error"));
  form.addEventListener("submit", async event => {
    event.preventDefault();
    submit.disabled = true;
    organization = org.value.trim();
    localStorage.setItem(orgKey, organization);
    try { await signInWithEmailAndPassword(auth, email.value, password.value); }
    catch { loginForm("Anmeldung fehlgeschlagen. Prüfe E-Mail und Passwort.", email.value); }
  });
  main.replaceChildren(form);
}

async function load() {
  main.replaceChildren(el("p", "Szenenplan wird geladen …", "hint"));
  try {
    role = (await getDoc(doc(db, "pgbLightV7", organization, "members", auth.currentUser.uid))).data()?.role ?? null;
    if (!role) throw Error("Dein Konto ist für diese Organisation nicht freigeschaltet. Beantrage den Zugang in PGB Light.");
    const snapshot = await getDoc(doc(db, "pgbLightV7", organization, "scenePlan", "current"));
    if (snapshot.exists()) {
      const value = snapshot.data();
      revision = value.revision;
      const parsed = JSON.parse(await gunzipBase64(value.payload));
      plan = {fixtures: parsed.fixtures ?? [], scenes: parsed.scenes ?? []};
    } else { revision = 0; plan = {fixtures: [], scenes: []}; }
    selected = 0;
    dirty = false;
    render();
  } catch (error) {
    main.replaceChildren(el("p", error.message || "Der Szenenplan konnte nicht geladen werden.", "error"), button("Abmelden", () => signOut(auth)));
  }
}

async function save() {
  if (!editable()) return;
  message("Wird gespeichert …");
  try {
    const current = await getDoc(doc(db, "pgbLightV7", organization, "scenePlan", "current"));
    if ((current.data()?.revision ?? 0) !== revision) throw Error("Der Plan wurde inzwischen geändert (z. B. in PGB Light). Lade ihn neu, bevor du speicherst.");
    const payload = await gzipBase64(JSON.stringify(plan));
    if (payload.length > 921600) throw Error("Der Plan ist zu groß.");
    await setDoc(doc(db, "pgbLightV7", organization, "scenePlan", "current"),
      {revision: revision + 1, payload, encoding: "gzip-base64", updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp()});
    revision += 1;
    dirty = false;
    message("Gespeichert. In PGB Light mit „Online-Plan übernehmen“ abrufen.");
    render();
  } catch (error) { message(error.message || "Speichern nicht möglich.", true); }
}

function newLight() { return {level: 0, color: "#ffffff"}; }

function render() {
  const scenes = plan.scenes;
  if (selected >= scenes.length) selected = Math.max(0, scenes.length - 1);
  const head = el("header", "", "bar");
  head.append(el("strong", `${organization} · ${auth.currentUser.email}`), el("span", editable() ? "Bearbeiten" : "Nur lesen", "badge"),
    el("span", "", "spacer"), button("Neu laden", () => { if (!dirty || confirm("Ungespeicherte Änderungen verwerfen?")) load(); }),
    ...(editable() ? [button(dirty ? "Speichern *" : "Speichern", save, "primary")] : []), button("Abmelden", () => signOut(auth)));
  const layout = el("div", "", "layout");
  const list = el("nav", "", "card scenes");
  list.append(el("h2", `Szenen (${scenes.length})`));
  scenes.forEach((scene, index) => {
    const item = button(`${index + 1}. ${scene.name}`, () => { selected = index; render(); });
    item.setAttribute("aria-current", String(index === selected));
    list.append(item);
  });
  if (editable()) list.append(button("Szene hinzufügen", () => {
    scenes.push({name: `Szene ${scenes.length + 1}`, fade: 2, lights: plan.fixtures.map(newLight)});
    selected = scenes.length - 1; dirty = true; render();
  }, "add"));
  if (!plan.fixtures.length) list.append(el("p", "Noch keine Geräte. Speichere die Szenen einmal aus PGB Light („Lokale Szenen online speichern“), dann erscheinen hier die Geräte.", "hint"));
  layout.append(list);
  const scene = scenes[selected];
  if (scene) {
    const editor = el("section", "", "card editor");
    const name = Object.assign(document.createElement("input"), {value: scene.name, maxLength: 32, disabled: !editable()});
    name.addEventListener("input", () => { scene.name = name.value.slice(0, 32) || scene.name; dirty = true; });
    name.addEventListener("change", render);
    const fade = Object.assign(document.createElement("input"), {type: "number", min: 0, max: 30, step: .1, value: scene.fade, disabled: !editable()});
    fade.addEventListener("change", () => { scene.fade = Math.min(30, Math.max(0, fade.valueAsNumber || 0)); dirty = true; });
    editor.append(el("h2", "Szene"), field("Name", name), field("Überblendzeit (s)", fade));
    const table = el("div", "", "fixtures");
    plan.fixtures.forEach((fixture, index) => {
      const light = scene.lights[index] ??= newLight();
      const row = el("div", "", "fixture");
      const level = Object.assign(document.createElement("input"), {type: "range", min: 0, max: 100, value: light.level, disabled: !editable()});
      const value = el("output", `${Math.round(light.level)} %`);
      level.addEventListener("input", () => { light.level = level.valueAsNumber; value.textContent = `${light.level} %`; dirty = true; });
      row.append(el("span", fixture.name || fixture.id, "name"), level, value);
      if ((fixture.capabilities ?? ["color"]).includes("color")) {
        const color = Object.assign(document.createElement("input"), {type: "color", value: light.color ?? "#ffffff", disabled: !editable()});
        color.addEventListener("input", () => { light.color = color.value; dirty = true; });
        row.append(color);
      }
      table.append(row);
    });
    editor.append(el("h3", "Geräte"), table);
    if (editable()) {
      const actions = el("div", "", "actions");
      const move = direction => { const next = selected + direction; if (next < 0 || next >= scenes.length) return; [scenes[selected], scenes[next]] = [scenes[next], scenes[selected]]; selected = next; dirty = true; render(); };
      actions.append(button("Nach oben", () => move(-1)), button("Nach unten", () => move(1)),
        button("Duplizieren", () => { const copy = structuredClone(scene); delete copy.id; delete copy.revision; copy.name = `${scene.name} Kopie`.slice(0, 32); scenes.splice(selected + 1, 0, copy); selected += 1; dirty = true; render(); }),
        button("Löschen", () => { if (!confirm(`„${scene.name}“ löschen?`)) return; scenes.splice(selected, 1); dirty = true; render(); }, "danger"));
      editor.append(actions);
    }
    editor.append(el("p", "Weitere Werte (Pan/Tilt, Effekte, Gobos) bleiben erhalten und werden in PGB Light bearbeitet.", "hint"));
    layout.append(editor);
  }
  main.replaceChildren(head, layout);
}

addEventListener("beforeunload", event => { if (dirty) event.preventDefault(); });
onAuthStateChanged(auth, user => { if (user && organization) load(); else loginForm(); });
