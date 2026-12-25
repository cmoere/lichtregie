/* Online scene plan on https://cmoere.github.io/lichtregie/szenenplan/ – same Firebase accounts
   as the PGB Light sync centre. Plan: pgbLightV7/{org}/scenePlan/current (gzip + base64). */
import {getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut} from "firebase/auth";
import {doc, getDoc, serverTimestamp, setDoc} from "firebase/firestore/lite";
import {app, db, gunzipBase64, gzipBase64} from "./firebase-web.mjs";
import {openScenePlan} from "./scene-plan-page.mjs";
import {button, el} from "./plan-tools.mjs";

const auth = getAuth(app);
const main = document.querySelector("#plan");
const orgKey = "pgb-plan-org";
let organization = new URLSearchParams(location.hash.slice(1)).get("org") || localStorage.getItem(orgKey) || "";
let opened = null;

const field = (label, control) => { const wrap = el("label", "", "field"); wrap.append(el("span", label), control); return wrap; };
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

async function read() {
  const snapshot = await getDoc(doc(db, "pgbLightV7", organization, "scenePlan", "current"));
  if (!snapshot.exists()) return {revision: 0, plan: {fixtures: [], scenes: []}};
  const value = snapshot.data();
  const parsed = JSON.parse(await gunzipBase64(value.payload));
  return {revision: value.revision, plan: {...parsed, fixtures: parsed.fixtures ?? [], scenes: parsed.scenes ?? []}};
}

async function save(plan, revision) {
  const reference = doc(db, "pgbLightV7", organization, "scenePlan", "current");
  const current = async () => (await getDoc(reference)).data()?.revision ?? 0;
  const conflict = () => Object.assign(Error("Der Plan wurde inzwischen geändert."), {conflict: true});
  if (await current() !== revision) throw conflict();
  const payload = await gzipBase64(JSON.stringify(plan));
  if (payload.length > 921600) throw Error("Der Plan ist zu groß.");
  try {
    await setDoc(reference, {revision: revision + 1, payload, encoding: "gzip-base64", updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp()});
  } catch (error) {
    // Someone else saved in the same moment: the rules only accept the next revision.
    if (await current().catch(() => revision) !== revision) throw conflict();
    throw Error("Speichern nicht möglich. Prüfe die Internetverbindung und deine Berechtigung.", {cause: error});
  }
  return {revision: revision + 1};
}

async function load() {
  opened?.destroy();
  opened = null;
  main.replaceChildren(el("p", "Szenenplan wird geladen …", "hint"));
  try {
    const role = (await getDoc(doc(db, "pgbLightV7", organization, "members", auth.currentUser.uid))).data()?.role ?? null;
    if (!role) throw Error("Dein Konto ist für diese Organisation nicht freigeschaltet. Beantrage den Zugang in PGB Light.");
    opened = openScenePlan(main, document.querySelector("#message"), {...await read(), read, save, editable: role === "admin" || role === "editor",
      label: `${organization} · ${auth.currentUser.email}`, signOut: () => signOut(auth)});
  } catch (error) {
    main.replaceChildren(el("p", error.message || "Der Szenenplan konnte nicht geladen werden.", "error"), button("Abmelden", () => signOut(auth)));
  }
}

onAuthStateChanged(auth, user => {
  if (user && organization) return void load();
  opened?.destroy();
  opened = null;
  document.querySelector("#message").textContent = "";
  loginForm();
});
