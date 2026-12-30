// "Mit Handy aufnehmen": shows a QR code next to an image field and puts the photo from the phone
// into that field, exactly as if the file had been chosen on this computer.
import {localize} from "./i18n.mjs";
import {linkWay} from "./link-way.mjs";

let settings = {request: null, openCloud: null};
/** request(action, body) talks to /phone-photo; openCloud() opens the sign-in page. */
export function configurePhonePhoto(options) { settings = {...settings, ...options}; }

const el = (tag, text = "", className = "") => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const button = (label, run, className = "") => {
  const node = el("button", label, className);
  node.type = "button";
  node.addEventListener("click", run);
  return node;
};

/** Opens the QR code dialog. Resolves with a File, or null when it was closed. */
export function takePhonePhoto(kind = "photo") { return phoneTransfer(kind,false); }
/** The WebScan page only returns validated dimensions, never a photo. */
export function takeWebScan() { return phoneTransfer("webscan",true); }
function phoneTransfer(kind,scan) {
  const dialog = el("dialog", "", "pgb-phone-dialog");
  const status = el("p");
  status.setAttribute("role", "status");
  const code = el("div", "", "pgb-phone-code");
  const actions = el("div", "", "lp-dialog-actions");
  const title = el("h2", scan?"LUMI WebScan":"Mit Handy aufnehmen");
  title.id = "pgb-phone-title";
  dialog.setAttribute("aria-labelledby", title.id);
  const connection = el("div");
  dialog.append(title, connection, status, code, actions);
  (document.querySelector("#lps") ?? document.body).append(dialog);
  return new Promise(resolve => {
    let current = null;
    let timer = 0;
    let closed = false;
    const finish = file => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      if (current && !file) void settings.request("cancel", {id: current.id}).catch(() => {});
      dialog.close();
      dialog.remove();
      resolve(file);
    };
    const close = () => button("Abbrechen", () => finish(null));
    let choice = null;
    let round = 0;
    async function begin() {
      clearTimeout(timer);
      const mine = ++round;
      if (current) { void settings.request("cancel", {id: current.id}).catch(() => {}); current = null; }
      code.replaceChildren();
      actions.replaceChildren(close());
      status.textContent = "QR-Code wird erstellt …";
      try {
        if (!choice) {
          choice = await linkWay(settings.request, begin, scan);
          connection.replaceChildren(choice.element);
        }
        if (closed || mine !== round) return;
        const link = await settings.request("start", {kind, ...choice.way});
        if (closed || mine !== round) { void settings.request("cancel", {id: link.id}).catch(() => {}); return; }
        current = link;
        const image = Object.assign(new Image(320, 320), {src: link.image, alt: localize("QR-Code für das Handy")});
        code.append(image, choice.hint(link));
        status.textContent = scan ? localize("Scanne den QR-Code im selben WLAN. Der Link gilt einmalig für 30 Minuten. Nur Maße werden übertragen.") : "Scanne den Code mit der Handy-Kamera und nimm das Foto auf. Es erscheint danach hier am PC. Der Code gilt zehn Minuten und nur einmal.";
        poll();
      } catch (error) {
        if (closed || mine !== round) return;
        status.textContent = error.message;
        // Leaving is only offered when no other window with entries (for example a protocol) is open.
        const busy = [...document.querySelectorAll("dialog[open]")].some(other => other !== dialog && !other.classList.contains("pgb-ai-dialog"));
        actions.replaceChildren(close(), error.signIn && busy ? "" : error.signIn && settings.openCloud ? button("Anmelden", () => { finish(null); settings.openCloud(); }) : button("Erneut versuchen", begin));
      }
    }
    function poll() {
      timer = setTimeout(async () => {
        const asked = current;
        if (closed || !asked) return;
        try {
          const answer = await settings.request("status", {id: asked.id});
          if (closed || current !== asked) return;
          if (answer.state === "done") {
            if(scan) return finish(answer.room);
            const bytes = Uint8Array.from(atob(answer.data), char => char.charCodeAt(0));
            return finish(new File([bytes], `Handyfoto-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.jpg`, {type: "image/jpeg"}));
          }
          if (answer.opened && status.dataset.opened !== asked.id) {
            status.dataset.opened = asked.id;
            status.textContent = scan ? localize("Verbunden. Folge der Messanleitung auf dem Mobilgerät.") : "Das Handy ist verbunden. Nimm jetzt dort das Foto auf und tippe auf „An den PC senden“.";
          }
          if (answer.state !== "waiting") {
            current = null;
            code.replaceChildren();
            status.textContent = "Der QR-Code ist abgelaufen.";
            actions.replaceChildren(close(), button("Neuer QR-Code", begin));
            return;
          }
        } catch { /* A short interruption: keep waiting until the code expires. */ }
        poll();
      }, 1800);
    }
    dialog.addEventListener("cancel", event => { event.preventDefault(); finish(null); });
    dialog.showModal();
    void begin();
  });
}

/** Adds the button to a file input. The photo arrives through the input's normal change event. */
export function attachPhonePhoto(input, {kind = "photo", after = input.closest("label") ?? input} = {}) {
  const control = button("Mit Handy aufnehmen", async () => {
    if (input.disabled) return;
    control.disabled = true;
    try {
      const file = await takePhonePhoto(kind);
      if (!file) return;
      const transfer = new DataTransfer();
      if (input.multiple) for (const existing of input.files ?? []) transfer.items.add(existing);
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", {bubbles: true}));
    } finally { control.disabled = false; }
  }, "pgb-phone-button");
  after.after(control);
  return control;
}
