"use strict";
// The menu at the top of every public web page. One place for all links; build-site.cjs and
// site-content.cjs insert it, so a new page only has to be added here.
const links = [
  ["", "Startseite", "Home"],
  ["szenenplan", "Szenenplan", "Scene plan"],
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

/** Puts menu and footer into a finished page. */
function withMenu(html, path = "") {
  const menu = siteMenu(path);
  return html.replace("</head>", () => `  ${menu.head}\n</head>`).replace(/<body[^>]*>/, tag => `${tag}\n  ${menu.top}`).replace("</body>", () => `  ${menu.bottom}\n</body>`);
}

module.exports = {siteMenu, withMenu, links};
