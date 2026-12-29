// The first page for a new iPad. It also works without encryption, because the iPad does not know the certificate yet.
import {language, t} from "./text.js";
const root = document.getElementById("app");
document.documentElement.lang = language;
const el = (tag, options = {}, ...children) => { const node = document.createElement(tag); for (const [name, value] of Object.entries(options)) node.setAttribute(name, value); node.append(...children.filter(Boolean)); return node; };
const step = (title, ...content) => el("li", {}, el("b", {}, title), ...content);
const info = await fetch("/setup.json", {cache: "no-store"}).then(answer => answer.json()).catch(() => null);
if (!info) root.append(el("h1", {}, t("Keine Verbindung zum Lichtserver")));
else {
  document.title = info.name;
  root.append(el("img", {src: "/assets/icon-180.png", width: "84", height: "84", alt: ""}), el("h1", {}, info.name), el("p", {}, t("So richtest du ein iPad einmalig ein. Danach reicht das Symbol auf dem Home-Bildschirm.")),
    el("ol", {}, step(t("Profil laden"), el("p", {}, t("Tippe auf „Zulassen“, wenn das iPad fragt. Öffne diese Seite dafür in Safari.")), el("a", {class: "button primary big", href: "/pgb-light.mobileconfig"}, t("Profil laden"))),
      step(t("Profil installieren"), el("p", {}, t("Einstellungen → „Profil geladen“ → „Installieren“."))),
      step(t("Zertifikat vertrauen"), el("p", {}, t("Einstellungen → Allgemein → Info → Zertifikatsvertrauenseinstellungen → „{0}“ einschalten.", info.certificate))),
      step(t("Licht öffnen"), el("p", {}, t("Öffne das neue Symbol auf dem Home-Bildschirm und gib den Code aus der Verwaltung ein.")), el("a", {class: "button big", href: `${info.origin}/licht`}, t("Licht öffnen")))),
    el("details", {}, el("summary", {}, t("Mac, Windows oder Android")), el("p", {}, t("Lade das Zertifikat und füge es als vertrauenswürdige Stammzertifizierungsstelle hinzu. Es gilt nur für Adressen im eigenen Netzwerk.")), el("p", {}, el("a", {class: "button", href: "/pgb-light.crt"}, t("Zertifikat laden")), " ", el("a", {class: "button", href: `${info.origin}/admin`}, t("Verwaltung öffnen")))),
    el("details", {}, el("summary", {}, t("Der Name wird nicht gefunden?")), el("p", {}, t("Manche WLANs blockieren „.local“-Namen. Dann geht auch die Adresse:")), ...info.addresses.map(address => el("p", {}, el("a", {href: `${address}/licht`}, `${address}/licht`))), el("p", {}, t("Fingerabdruck des Zertifikats:")), el("code", {}, info.fingerprint)));
}
