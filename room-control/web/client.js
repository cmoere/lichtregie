// Shared by the iPad page and the administration: talks to the server only through the documented API.
import {t} from "./text.js";
import {icon} from "./icons.js";

export class RequestError extends Error { constructor(code, message, status, details) { super(message); this.code = code; this.status = status; this.details = details; } }
export function createApi(client) {
  return async function api(method, path, body) {
    let response;
    try {
      response = await fetch(`/api/v1${path}`, {method, cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(path === "/restore" || path.startsWith("/import") ? 60000 : 8000),
        headers: {"X-PGB-Client": client, ...(body === undefined ? {} : {"Content-Type": "application/json"})}, ...(body === undefined ? {} : {body: JSON.stringify(body)})});
    } catch { throw new RequestError("offline", t("Keine Verbindung zum Lichtserver."), 0); }
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new RequestError(data?.error?.code ?? "internal", t(data?.error?.message ?? "Im Server ist ein Fehler aufgetreten."), response.status, data?.error?.details);
    return data;
  };
}
/** Keeps one live connection open and connects again by itself. */
export function createLive(client, {message, status}) {
  let socket = null, timer = null, watch = null, wait = 500, closed = false, last = 0;
  function connect() {
    clearTimeout(timer);
    socket = new WebSocket(`wss://${location.host}/api/v1/events?client=${client}`);
    socket.addEventListener("open", () => { wait = 500; last = Date.now(); status(true); });
    socket.addEventListener("message", event => { last = Date.now(); try { message(JSON.parse(event.data)); } catch (error) { console.error(error); } });
    socket.addEventListener("close", event => { status(false, event.code === 4001); if (!closed && event.code !== 4001) { timer = setTimeout(connect, wait); wait = Math.min(5000, wait * 1.6); } });
  }
  connect();
  // An iPad that slept, or a cable that was pulled: the browser itself notices that only after minutes.
  watch = setInterval(() => { if (socket?.readyState !== 1) return; if (Date.now() - last > 9000) socket.close(); else if (Date.now() - last > 3500) socket.send("{\"type\":\"ping\"}"); }, 2000);
  const wake = () => { if (document.visibilityState === "visible" && !closed && socket?.readyState > 1) { wait = 500; connect(); } };
  document.addEventListener("visibilitychange", wake); addEventListener("online", wake);
  return {close() { closed = true; clearTimeout(timer); clearInterval(watch); socket?.close(); }};
}
/** el("button", {class: "x", onclick}, child, …); text is always set as text, never as HTML. */
export function el(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(options ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (name === "dataset") Object.assign(node.dataset, value);
    else if (name === "style") for (const [key, item] of Object.entries(value)) node.style.setProperty(key, item);
    else if (["value", "checked", "disabled", "hidden", "selected"].includes(name)) node[name] = value;
    else node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
  return node;
}
export const button = (text, {symbol, kind = "", ...options} = {}) => el("button", {type: "button", ...options, class: `button ${kind} ${options.class ?? ""}`.trim()}, symbol ? icon(symbol) : null, text ? el("span", {}, text) : null);
let toastTimer = null;
export function toast(text, level = "info") {
  document.querySelector(".toast")?.remove(); clearTimeout(toastTimer);
  const node = el("div", {class: "toast", role: level === "error" ? "alert" : "status", dataset: {level}}, text);
  ([...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body).append(node);
  toastTimer = setTimeout(() => node.remove(), level === "error" ? 6500 : 3200);
}
/** Question with two answers; resolves with true or false. */
export function ask(title, text, yes, {danger = false, no = t("Abbrechen")} = {}) {
  return new Promise(resolve => {
    const dialog = el("dialog", {class: "ask"}, el("div", {class: "sheet"}, el("h2", {}, title), text ? el("p", {}, text) : null, el("div", {class: "actions"}, button(no, {onclick: () => dialog.close()}), button(yes, {kind: danger ? "danger" : "primary", onclick: () => dialog.close("yes")}))));
    dialog.addEventListener("close", () => { resolve(dialog.returnValue === "yes"); dialog.remove(); });
    dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
    document.body.append(dialog); dialog.showModal();
  });
}
export {icon, t};
