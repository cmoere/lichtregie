// Choice between the same network and the internet for QR codes that a phone or tablet opens.
import {localize, uiLanguage} from "./i18n.mjs";

const key = "pgb-light-link-way";
const el = (tag, text = "", className = "") => Object.assign(document.createElement(tag), {textContent: text, ...(className ? {className} : {})});

/**
 * Decides the way: the same network needs neither account nor internet and is the default.
 * Returns {way: {via, address, english}, element, hint(link)}; change() is called after a new choice.
 */
export async function linkWay(request, change) {
  let ways;
  try { ways = await request("ways", {}); } catch { ways = {addresses: [], online: false}; }
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(key)); } catch { /* Default below. */ }
  const way = {via: ways.addresses.length && !(stored?.via === "online" && ways.online) ? "wlan" : "online",
    address: ways.addresses.includes(stored?.address) ? stored.address : ways.addresses[0], english: uiLanguage === "en"};
  const element = el("label", "", "pgb-link-way");
  const select = document.createElement("select");
  const several = ways.addresses.length > 1;
  select.append(...ways.addresses.map(address => new Option(localize("Im selben WLAN") + (several ? ` (${address})` : ""), `wlan ${address}`, false, way.via === "wlan" && address === way.address)),
    new Option(localize(ways.online ? "Über das Internet" : "Über das Internet (Anmeldung nötig)"), "online", false, way.via === "online"));
  select.dataset.localized = "";
  select.addEventListener("change", () => {
    const [via, address] = select.value.split(" ");
    Object.assign(way, {via, ...(address ? {address} : {})});
    try { localStorage.setItem(key, JSON.stringify({via, address: way.address})); } catch { /* Only a convenience. */ }
    change();
  });
  element.append(el("span", "Verbindung"), select);
  function hint(link) {
    if (way.via !== "wlan") return el("p", "Die Daten werden verschlüsselt übertragen und danach online gelöscht.", "lp-caption");
    const box = el("div", "", "pgb-link-hint");
    box.append(el("p", "Beim ersten Mal warnt der Browser, weil die Seite direkt von diesem PC kommt. Auf dem iPhone: „Details anzeigen“, dann „diese Website besuchen“. Auf Android: „Erweitert“, dann „Weiter“."));
    const more = el("details");
    more.append(el("summary", "Die Seite öffnet sich nicht?"), el("p", "Prüfe, ob Handy und PC im selben WLAN sind. Gast-WLANs trennen Geräte oft voneinander. Fragt Windows oder der Mac nach eingehenden Verbindungen für PGB Light, erlaube sie. Sonst wähle „Über das Internet“."));
    const print = el("p", `${localize("Fingerabdruck des Zertifikats")}: ${link.fingerprint}`);
    print.dataset.localized = "";
    more.append(print);
    box.append(more);
    return box;
  }
  return {way, element, hint};
}
