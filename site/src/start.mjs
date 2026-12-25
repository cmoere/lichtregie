/* Start page: names the download after the computer the page is opened on. */
import {localize} from "../../public/i18n.mjs";

const agent = navigator.userAgent;
const phone = /Android|iPhone|iPad|Mobile/i.test(agent) || (/Mac/i.test(agent) && navigator.maxTouchPoints > 1);
const link = document.getElementById("home-download"), hint = document.getElementById("home-hint");
if (phone) hint.textContent = localize("Kostenlos und ohne Anmeldung. Die App läuft auf Windows und Mac, öffne die Seite dort zum Herunterladen.");
else if (/Windows/i.test(agent)) link.textContent = localize("Für Windows herunterladen");
else if (/Mac/i.test(agent)) link.textContent = localize("Für Mac herunterladen");
