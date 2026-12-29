// Puts the two web pages of Room Control together: each is one HTML file with its styles and its script inside.
// room-control/site/* → room-control/web/licht.html (also for https://pgbielefeld.neocities.org/licht) and admin-licht.html
import {readFileSync, writeFileSync, existsSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), site = name => readFileSync(join(root, "room-control", "site", name), "utf8").replace(/\r\n/g, "\n"), data = name => `data:image/svg+xml;base64,${Buffer.from(site(name)).toString("base64")}`;
const shared = ext => readFileSync(join(root,"public","power-notices."+ext),"utf8").replace(/\r\n/g,"\n");
export function buildPage(page) {
  // Functions as replacement: "$" in the sources must stay as it is.
  const put = (text, mark, value) => { if (text.split(mark).length !== 2) throw new Error(`${page}: ${mark}`); return text.replace(mark, () => value); };
  const script = put(put(site(`${page}.js`), "/*COMMON*/", shared("js")+site("common.js").trimEnd()), "/*LOGO*/", data("logo.svg")), style = shared("css")+`${site("page.css").trimEnd()}\n${site(`${page}.css`).trim()}`;
  if (/<\/script/i.test(script)) throw new Error("</script> in the source");
  return put(put(put(site(`${page}.html`), "/*ICON*/", data("icon.svg")), "/*CSS*/", style), "/*JS*/", script.trimEnd());
}
export const pages = ["licht", "admin-licht"].filter(page => existsSync(join(root, "room-control", "site", `${page}.js`)));
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const page of pages) { const html = buildPage(page); writeFileSync(join(root, "room-control", "web", `${page}.html`), html); console.log(`${page}.html ${Math.round(html.length / 1024)} KB`); }
