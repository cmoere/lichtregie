"use strict";
// The menu at the top of every public web page. One place for all links; build-site.cjs and
// site-content.cjs insert it, so a new page only has to be added here.
const links = [
  ["", "Startseite", "Home"],
  ["szenenplan", "Szenenplan", "Scene plan"],
  ["kabelplan", "Bühne und Kabel", "Stage and cables"],
  ["handbuch", "Handbuch", "Handbook"],
  ["anleitungen", "Anleitungen", "Guides"],
  ["download", "Download", "Download"]
];
const small = [["lizenzen", "Lizenzen", "Licences"], ["lizenz", "Lizenzvereinbarung", "Licence agreement"]];

// Both languages are in the page; the style sheet shows the active one, also without lang.js.
const both = (de, en) => de === en ? de : `<span class="only-de" data-localized>${de}</span><span class="only-en" data-localized lang="en">${en}</span>`;

/** path: folder of the page, for example "anleitungen/pgb-light"; "" is the start page. */
function siteMenu(path = "") {
  const up = "../".repeat(path ? path.split("/").length : 0);
  const link = ([folder, de, en]) => {
    const current = folder === path ? " aria-current=\"page\"" : folder && path.startsWith(`${folder}/`) ? " aria-current=\"true\"" : "";
    return `<a href="${up || (folder ? "" : "./")}${folder ? `${folder}/` : ""}"${current}>${both(de, en)}</a>`;
  };
  return {
    head: `<link rel="stylesheet" href="${up}assets/menu.css">\n  <script type="module" src="${up}assets/menu.js"></script>`,
    top: `<nav class="site-menu" id="site-menu" aria-label="PGB Light">
    <a class="site-menu-home" href="${up || "./"}"><img src="${up}assets/gemeinde.png" alt="" width="28" height="28"><b data-localized>PGB Light</b></a>
    <div class="site-menu-links" id="site-menu-links">${links.map(link).join("")}</div>
    <div class="site-menu-tools"><button type="button" class="site-menu-button" aria-expanded="false" aria-controls="site-menu-links"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span>${both("Menü", "Menu")}</span></button></div>
  </nav>`,
    bottom: `<footer class="site-footer">${small.map(link).join("")}</footer>`
  };
}

const site = "https://cmoere.github.io/lichtregie/";
const about = "Lichtpult der Philippus-Gemeinde Bielefeld für Windows und Mac.";
/** Title, text and picture for links shared in messengers. */
function linkPreview(html, path) {
  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "PGB Light";
  const text = /<meta name="description" content="([^"]*)">/.exec(html)?.[1];
  const property = (name, value) => `  <meta property="og:${name}" content="${value}">\n`;
  return (text ? "" : `  <meta name="description" content="${about}">\n`) + property("type", "website") + property("site_name", "PGB Light") + property("title", title) + property("description", text ?? about) +
    property("url", site + (path ? `${path}/` : "")) + property("image", `${site}assets/vorschau.jpg`) + property("image:width", 1200) + property("image:height", 630);
}

/** Puts menu, footer and link preview into a finished page. */
function withMenu(html, path = "") {
  const menu = siteMenu(path);
  return html.replace("</head>", () => `${linkPreview(html, path)}  ${menu.head}\n</head>`).replace(/<body[^>]*>/, tag => `${tag}\n  ${menu.top}`).replace("</body>", () => `  ${menu.bottom}\n</body>`);
}

module.exports = {siteMenu, withMenu, links};
