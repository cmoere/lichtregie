/* Sign-in for the pages with an account: "Mit PGB Light Software anmelden" hands over the sign-in of
   the app on this computer, e-mail and password work everywhere. */
import {deleteApp, initializeApp} from "firebase/app";
import {browserLocalPersistence, browserSessionPersistence, getAuth, initializeAuth, onAuthStateChanged, setPersistence, signInWithEmailAndPassword, signOut, updateCurrentUser} from "firebase/auth";
import {deleteDoc, doc, getDoc} from "firebase/firestore/lite";
import {localize} from "../../public/i18n.mjs";
import {openText, photoToken} from "../../public/photo-envelope.mjs";
import {cleanLoginName, isEmail, nameEntry} from "../../public/login-name.mjs";
import {loginError} from "../../public/login-errors.mjs";
import {app, db, firebaseConfig, sha256} from "./firebase-web.mjs";
import {button, el} from "./plan-tools.mjs";

export const auth = getAuth(app);
const orgKey = "pgb-plan-org";
const stored = () => { try { return localStorage.getItem(orgKey) || ""; } catch { return ""; } };
const store = value => { try { localStorage.setItem(orgKey, value); } catch { /* Only for this visit. */ } };
const rememberKey = "pgb-plan-stay-signed-in";
const remember = () => { try { return localStorage.getItem(rememberKey) !== "no"; } catch { return true; } };
async function applyPersistence(stay) {
  await setPersistence(auth, stay ? browserLocalPersistence : browserSessionPersistence);
  try { localStorage.setItem(rememberKey, stay ? "yes" : "no"); } catch { /* Persistence is already set. */ }
}
const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (/Mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const expired = "Diese Anmeldung ist abgelaufen oder wurde schon benutzt. Drücke noch einmal auf „Mit PGB Light Software anmelden“.";

/** The address behind a user name; the directory entry is found through organisation and name. */
async function mailOf(value, organization) {
  const text = value.trim(), name = cleanLoginName(text);
  if (text.includes("@")) return text;
  const entry = name && (await getDoc(doc(db, "pgbLightRelay", await sha256(nameEntry(organization, name))))).data();
  const {email = ""} = entry ? JSON.parse(entry.open) : {};
  if (!isEmail(email)) throw Object.assign(Error("Unbekannter Benutzername"), {code: "auth/unknown-login-name"});
  return email;
}

/** Reads the hand-over named in the address, signs in with it and deletes it. */
async function takeHandover(token) {
  const reference = doc(db, "pgbLightRelay", await sha256(token));
  let head;
  try { head = (await getDoc(reference)).data(); } catch { throw Error("Keine Verbindung. Prüfe die Internetverbindung und versuche es erneut."); }
  if (!head || head.expiresAt?.toMillis() < Date.now()) throw Error(expired);
  let user, organization;
  try { ({user, organization} = JSON.parse(await openText(token, JSON.parse(head.open).account, "account"))); } catch { throw Error(expired); }
  await auth.authStateReady();
  if (auth.currentUser && auth.currentUser.uid !== user.uid && !confirm(localize(`Hier ist ${auth.currentUser.email} angemeldet. Zu ${user.email} wechseln?`))) return;
  // A second Firebase app reads the account like a stored sign-in; the page's own one then takes the user over.
  const second = initializeApp(firebaseConfig, `handover-${Date.now()}`);
  try {
    class Handover {
      static type = "NONE";
      type = "NONE";
      async _isAvailable() { return true; }
      async _set() {}
      async _get(key) { return /:authUser:/.test(key) ? user : null; }
      async _remove() {}
      _addListener() {}
      _removeListener() {}
    }
    const other = initializeAuth(second, {persistence: Handover});
    await other.authStateReady();
    if (!other.currentUser) throw Error(expired);
    await applyPersistence(remember());
    store(organization);
    await updateCurrentUser(auth, other.currentUser);
  } finally { await deleteApp(second).catch(() => {}); }
  await deleteDoc(reference).catch(() => {});
}

/** The community these pages belong to. */
const homeOrganization = "philippus";
/**
 * host: element for the sign-in form. open({organization, role, editable, email, signOut}) fills the page and may
 * throw; close() empties it again.
 */
export function startAccount({host, page, say, open, close}) {
  const address = new URLSearchParams(location.hash.slice(1));
  const token = address.get("pgb") ?? "";
  let organization = address.get("org") || stored() || homeOrganization, taking = photoToken.test(token), problem = "", turn = 0;
  // The secret does not stay in the address or in the history.
  if (address.has("pgb")) history.replaceState(null, "", location.pathname + location.search);

  const field = (label, control) => { const wrap = el("label", "", "field"); wrap.append(el("span", label), control); return wrap; };
  function form(error = "") {
    const card = el("section", "", "card login");
    const program = el("div", "", "app-login"), hint = el("p", "", "hint");
    hint.setAttribute("role", "status");
    program.append(button("Mit PGB Light Software anmelden", () => {
      hint.replaceChildren(el("span", "PGB Light fragt jetzt nach. Bestätige dort, dann öffnet sich diese Seite angemeldet. Passiert nichts, fehlt PGB Light auf diesem Computer oder ist zu alt:"), " ", Object.assign(el("a", "aktuelle Version laden"), {href: "../download/"}));
      location.href = `pgb-light://anmelden/${page}`;
    }, "primary"), hint);
    hint.textContent = "Du brauchst kein Passwort. PGB Light muss auf diesem Computer installiert und angemeldet sein.";
    // The program does not run on phones; there its QR code does the same.
    if (phone) { program.firstChild.remove(); hint.textContent = "Ohne Passwort: Öffne am Computer in PGB Light „Bühne und Kabel“, dann „Online-Plan …“ und „Auf dem Handy öffnen“, und scanne den Code."; }
    const login = el("form");
    const email = Object.assign(document.createElement("input"), {id: "login-username", name: "username", type: "text", required: true, maxLength: 254, autocomplete: "username", autocapitalize: "none", spellcheck: false});
    const password = Object.assign(document.createElement("input"), {id: "login-password", name: "password", type: "password", required: true, autocomplete: "current-password"});
    const stay = Object.assign(document.createElement("input"), {type: "checkbox", checked: remember()});
    const choice = el("label", "", "login-choice");
    choice.append(stay, el("span", "Angemeldet bleiben"));
    const feedback = el("p", "", "error");
    feedback.setAttribute("role", "alert");
    feedback.hidden = true;
    const org = Object.assign(document.createElement("input"), {type: "text", required: true, value: organization, pattern: "[A-Za-z0-9_\\-]{1,80}"});
    // Filled in by itself; only somebody from another organisation has to open it.
    const place = document.createElement("details");
    place.append(el("summary", "Organisation ändern"), el("p", "Sie ist schon ausgefüllt. Ändere sie nur, wenn du zu einer anderen Organisation gehörst.", "hint"), field("Organisations-ID", org));
    const submit = el("button", "Anmelden");
    submit.type = "submit";
    login.append(el("p", "Mit demselben Konto wie im Synchronisationszentrum von PGB Light.", "hint"), field("Benutzername oder E-Mail", email), field("Passwort", password), choice, feedback, submit, place);
    org.addEventListener("invalid", () => { place.open = true; });
    login.addEventListener("submit", async event => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      feedback.hidden = true;
      problem = "";
      const loginName = email.value.trim(), secret = password.value, staySignedIn = stay.checked;
      const requestedOrg = org.value.trim();
      try {
        const address = await mailOf(loginName, requestedOrg);
        await applyPersistence(staySignedIn);
        organization = requestedOrg;
        await signInWithEmailAndPassword(auth, address, secret);
        store(requestedOrg);
      } catch (failure) {
        if (!login.isConnected) return;
        feedback.textContent = localize(loginError(failure, {byName: !loginName.includes("@")}));
        feedback.hidden = false;
        if (failure?.code === "auth/wrong-password") { password.focus(); password.select(); }
        if (["auth/unknown-login-name", "auth/invalid-email", "auth/user-not-found"].includes(failure?.code)) email.focus();
        submit.disabled = false;
      }
    });
    const other = document.createElement("details");
    other.open = phone;
    other.append(el("summary", "Mit Benutzername oder E-Mail und Passwort anmelden"), login);
    card.append(el("h2", "Anmelden"), ...(error ? [Object.assign(el("p", error, "error"), {role: "alert"})] : []), program, other);
    host.replaceChildren(card);
  }

  async function show(user) {
    const mine = ++turn;
    close();
    host.replaceChildren();
    if (taking) return say("Anmeldung wird übernommen …");
    organization = organization || stored() || homeOrganization;
    if (!user || !organization) { say(""); form(problem); return; }
    say("Wird geladen …");
    const leave = () => signOut(auth);
    try {
      const role = (await getDoc(doc(db, "pgbLightV7", organization, "members", user.uid))).data()?.role ?? null;
      if (!role) throw Error("Dein Konto ist für diese Organisation nicht freigeschaltet. Beantrage den Zugang in PGB Light.");
      if (mine === turn) await open({organization, role, editable: role === "admin" || role === "editor", email: user.email, uid: user.uid, current:()=>mine===turn && auth.currentUser?.uid===user.uid, signOut: leave});
      if (problem && mine === turn) say(problem);
      problem = "";
    } catch (error) {
      if (mine !== turn) return;
      say("");
      host.replaceChildren(Object.assign(el("p", error.code ? "Keine Verbindung oder keine Berechtigung. Prüfe die Internetverbindung und versuche es erneut." : error.message, "error"), {role: "alert"}), button("Erneut versuchen", () => void show(auth.currentUser)), button("Abmelden", leave));
    }
  }
  let started = "";
  onAuthStateChanged(auth, user => {
    // Signed in from another tab: the organisation comes along.
    if (user && !organization) organization = stored();
    started = user?.uid ?? "";
    void show(user);
  });
  if (taking) void takeHandover(token).catch(error => { problem = error.message; }).finally(() => {
    taking = false;
    organization = stored() || organization || homeOrganization;
    if (started === (auth.currentUser?.uid ?? "")) void show(auth.currentUser);
  });
}
