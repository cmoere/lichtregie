"use strict";
// Generates the public "Anleitungen" (guides as HTML + PDF) and "Download" pages for _site/.
// Guides come from docs/*.md; downloads from the latest GitHub release of cmoere/lichtregie.
const fs = require("node:fs");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
const {marked} = require("marked");
const {headings: releaseHeadings, releaseBuilds} = require("./release-notes.cjs");

const repo = "cmoere/lichtregie";
const repoUrl = `https://github.com/${repo}`;

const groups = [
  ["Erste Schritte", [
    ["pgb-light", "Bedienung, Szenen, Updates, Prüfprotokolle, Webseiten und Sperre mit Passwort."],
    ["stream-deck", "Elgato Stream Deck per USB verbinden und Tasten belegen."],
    ["v6-tastatur", "Tastaturprofile, Befehlszeile und Live-Tasten."],
    ["v7-remote", "Offline-Projekte, Remote-Programmierung und Synchronisation."]]],
  ["Show und Musik", [
    ["musikshow", "Musikshows programmieren und abspielen."],
    ["timecode-und-dj", "Timecode und DJ-Synchronisation."]]],
  ["Sicherheit", [
    ["sicherheitsleitfaden", "Scheinwerfer, Aufhängung, Elektrik, Nebel, Effekte und Notfälle."],
    ["ausgabeschutz", "Ausgabeschutz, Notfallmodus und Wiederanlauf."],
    ["sicherheitsbeleuchtung", "Sicherheitsbeleuchtung dokumentieren und freigeben."],
    ["safety-guide-en", "Event lighting safety guide (English)."]]],
  ["Inventar und Technik", [
    ["inventar", "Inventar, Infrastruktur, Prüfungen und Wartung."],
    ["v5-inbetriebnahme", "Inbetriebnahme, Prüfstand und bekannte Grenzen."]]]
];

// Rich sentences (with bold words or dates) are written in both languages; CSS shows the active one.
const both = (de, en, tag = "span") => `<${tag} class="only-de" data-localized>${de}</${tag}><${tag} class="only-en" data-localized lang="en">${en}</${tag}>`;
const dateEn = iso => new Date(iso).toLocaleDateString("en-GB", {day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin"});
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[c]);
const slugOf = name => name.replace(/\.md$/, "").replace(/\./g, "-");
const fileTitle = title => title.replace(/[^\p{L}\p{N} _.-]+/gu, " ").replace(/\s+/g, " ").trim().replace(/ /g, "-");

function page({title, depth, body, scripts = "", bodyClass = ""}) {
  const up = "../".repeat(depth);
  return `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>${escapeHtml(title)}</title>
  <link rel="icon" href="${up}assets/gemeinde.png">
  <link rel="stylesheet" href="${up}assets/site.css">
  <script type="module" src="${up}assets/lang.js"></script>${scripts}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
  <nav class="topnav">
    <a class="home-link" href="${up}"><img src="${up}assets/gemeinde.png" alt="" width="28" height="28"><b>PGB Light</b></a>
    <a href="${up}download/">Download</a><a href="${up}anleitungen/">Anleitungen</a><a href="${up}szenenplan/">Szenenplan</a><a href="${up}lizenzen/">Lizenzen</a><a href="${up}lizenz/">Lizenzvereinbarung</a>
  </nav>
${body}
</body>
</html>
`;
}

function renderGuide(markdown, known) {
  const renderer = new marked.Renderer();
  renderer.link = function ({href, title, tokens}) {
    const text = this.parser.parseInline(tokens);
    let target = href;
    const local = /^([\w.-]+)\.md(#.*)?$/.exec(href || "");
    if (local && known.has(slugOf(local[1]))) target = `../${slugOf(local[1])}/${local[2] || ""}`;
    else if (href && !/^(https?:|mailto:|#)/.test(href)) target = `${repoUrl}/blob/main/docs/${href}`;
    const external = /^https?:/.test(target);
    return `<a href="${escapeHtml(target)}"${title ? ` title="${escapeHtml(title)}"` : ""}${external ? " rel=\"noopener\"" : ""}>${text}</a>`;
  };
  renderer.heading = function ({tokens, depth, text}) {
    const id = text.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    return `<h${depth} id="${escapeHtml(id)}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
  };
  return marked.parse(markdown, {renderer, gfm: true});
}

function findChrome() {
  for (const candidate of [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"])
    if (candidate && fs.existsSync(candidate)) return candidate;
  return null;
}

function printPdf(chrome, htmlFile, pdfFile) {
  execFileSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--no-pdf-header-footer", "--allow-file-access-from-files",
    `--print-to-pdf=${pdfFile}`, `file://${htmlFile}`], {stdio: "ignore", timeout: 120000});
  if (!fs.existsSync(pdfFile) || fs.statSync(pdfFile).size < 1000) throw new Error(`PDF fehlt: ${pdfFile}`);
}

function printDocument(title, html, root, stand) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="file://${path.join(root, "site", "print.css")}"></head><body><p class="stand">${escapeHtml(stand)}</p>${html}</body></html>`;
}

// "Stand: TT.MM.JJJJ HH:MM" – last change of the guide (git), otherwise the build time.
function standOf(file, root) {
  let date = new Date();
  try {
    const iso = execFileSync("git", ["log", "-1", "--format=%cI", "--", file], {cwd: root, encoding: "utf8"}).trim();
    if (iso) date = new Date(iso);
  } catch {}
  const parts = Object.fromEntries(new Intl.DateTimeFormat("de-DE", {timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).formatToParts(date).map(part => [part.type, part.value]));
  return `Stand: ${parts.day}.${parts.month}.${parts.year} ${parts.hour}:${parts.minute}`;
}

function buildGuides({root, out}) {
  const docs = path.join(root, "docs");
  const known = new Set(fs.readdirSync(docs).filter(f => f.endsWith(".md")).map(slugOf));
  const listed = new Set(groups.flatMap(([, items]) => items.map(([slug]) => slug)));
  const extra = [...known].filter(slug => !listed.has(slug)).sort().map(slug => [slug, ""]);
  const allGroups = extra.length ? [...groups, ["Weitere", extra]] : groups;
  const chrome = findChrome();
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "pgb-guides-"));
  const guides = [];
  for (const [group, items] of allGroups) for (const [slug, summary] of items) {
    const source = path.join(docs, `${slug.replace(/-en$/, ".en")}.md`);
    if (!fs.existsSync(source)) continue;
    const markdown = fs.readFileSync(source, "utf8");
    const title = (/^#\s+(.+)$/m.exec(markdown) || [, slug])[1].trim();
    const html = renderGuide(markdown, known);
    const stand = standOf(source, root);
    const short = fileTitle(title.replace(/^PGB[ -]Light\s*(V\d+\s*)?[·–-]?\s*/i, "")) || "Handbuch";
    const pdfName = `PGB-Light-${short}.pdf`;
    const mdName = `${path.basename(source)}`;
    const dir = path.join(out, "anleitungen", slug);
    fs.mkdirSync(dir, {recursive: true});
    fs.copyFileSync(source, path.join(dir, mdName));
    let pdf = false;
    if (chrome) {
      const htmlFile = path.join(tmp, `${slug}.html`);
      fs.writeFileSync(htmlFile, printDocument(title, html, root, stand));
      printPdf(chrome, htmlFile, path.join(dir, pdfName));
      pdf = true;
    }
    const lang = slug.endsWith("-en") ? "en" : "de";
    fs.writeFileSync(path.join(dir, "index.html"), page({
      title: `${title} · PGB Light`, depth: 2, bodyClass: "guide-page",
      body: `  <main class="guide">
    <p class="crumbs"><a href="../">Anleitungen</a> · ${escapeHtml(group)}</p>
    <div class="guide-actions">
      ${pdf ? `<a class="button primary" href="${encodeURI(pdfName)}" download>${icon("download")}PDF herunterladen</a>` : ""}
      <a class="button" href="${encodeURI(mdName)}" download>${icon("file")}Text (Markdown)</a>
      <button type="button" onclick="print()">${icon("print")}Drucken</button>
    </div>
    ${lang === "de" ? `<p class="notice only-en" data-localized>This guide is currently available in German only. Your browser can translate the page if needed.</p>` : ""}
    <p class="guide-stand hint" data-localized>${escapeHtml(stand)}</p>
    <article class="prose" lang="${lang}" data-localized>
${html}
    </article>
  </main>`
    }));
    guides.push({slug, title, summary, group, pdf: pdf ? `${slug}/${pdfName}` : null, html});
  }

  let allPdf = null;
  if (chrome && guides.length) {
    const combined = guides.map(g => `<section class="chapter">${g.html}</section>`).join("\n");
    const htmlFile = path.join(tmp, "alle.html");
    fs.writeFileSync(htmlFile, printDocument("PGB Light – Alle Anleitungen", `<h1 class="cover">PGB Light<br><small>Alle Anleitungen</small></h1>${combined}`, root));
    printPdf(chrome, htmlFile, path.join(out, "anleitungen", "PGB-Light-Alle-Anleitungen.pdf"));
    allPdf = "PGB-Light-Alle-Anleitungen.pdf";
  } else if (!chrome) console.warn("Kein Chrome gefunden – PDFs werden übersprungen.");
  fs.rmSync(tmp, {recursive: true, force: true});

  const sections = allGroups.map(([group]) => {
    const items = guides.filter(g => g.group === group);
    if (!items.length) return "";
    return `    <section>
      <h2>${escapeHtml(group)}</h2>
      <div class="guide-list">
${items.map(g => `        <div class="guide-card">
          <a class="guide-open" href="${g.slug}/"><b>${escapeHtml(g.title)}</b>${g.summary ? `<span>${escapeHtml(g.summary)}</span>` : ""}</a>
          ${g.pdf ? `<a class="guide-pdf" href="${encodeURI(g.pdf)}" download title="PDF herunterladen">${icon("download")}PDF</a>` : ""}
        </div>`).join("\n")}
      </div>
    </section>`;
  }).join("\n");
  fs.writeFileSync(path.join(out, "anleitungen", "index.html"), page({
    title: "Anleitungen · PGB Light", depth: 1,
    body: `  <main>
    <h1>Anleitungen</h1>
    <p class="lead">Alle Anleitungen zum Lesen im Browser und als PDF zum Herunterladen oder Ausdrucken.</p>
    <p><a class="button" href="../handbuch/">Bebildertes Handbuch durchsuchen</a></p>
    ${allPdf ? `<p><a class="button primary" href="${allPdf}" download>${icon("download")}Alle Anleitungen als ein PDF</a></p>` : ""}
${sections}
  </main>`
  }));
  return guides.length;
}

function icon(name) {
  const paths = {
    download: "M12 3v12m0 0-5-5m5 5 5-5M5 21h14",
    file: "M14 3H6v18h12V7zM14 3v4h4",
    print: "M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z",
    windows: "M3 5.5 10.5 4.5V11.5H3zM12 4.3 21 3v8.5H12zM3 12.5h7.5v7L3 18.5zM12 12.5h9V21l-9-1.3z",
    apple: "M16.5 3c.1 1.4-.4 2.6-1.3 3.5-.9.9-2 1.4-3.1 1.3-.1-1.3.5-2.6 1.3-3.4.9-.9 2.1-1.4 3.1-1.4zM19.8 17c-.6 1.3-.9 1.9-1.6 3-1 1.5-2.5 3.3-4.3 3.3-1.6 0-2-1-4.2-1-2.2 0-2.6 1-4.2 1-1.8 0-3.2-1.6-4.2-3.1C-.2 16.3-.5 11.3 1.6 8.6 3 6.7 5.2 5.6 7.2 5.6c2 0 3.3 1.1 5 1.1 1.6 0 2.6-1.1 4.9-1.1 1.8 0 3.6.9 4.9 2.5-4.3 2.4-3.6 8.5-.2 8.9z"
  };
  const filled = name === "windows" || name === "apple";
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"${filled ? " fill=\"currentColor\"" : " fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\""}><path d="${paths[name]}"/></svg>`;
}

async function fetchJson(url) {
  const headers = {"accept": "application/vnd.github+json", "user-agent": "pgb-light-site"};
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await fetch(url, {headers});
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

async function fetchText(url) {
  const response = await fetch(url, {headers: {"user-agent": "pgb-light-site"}, redirect: "follow"});
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

const platformOf = name => /windows.*\.exe$/i.test(name) ? "windows" : /mac-arm64\.dmg$/i.test(name) ? "mac-arm64" : /mac-x64\.dmg$/i.test(name) ? "mac-x64" : null;
const platformLabel = {windows: ["Windows", "Windows 10 und 11 (64 Bit)", "windows"], "mac-arm64": ["macOS · Apple-Chip", "Mac mit M1, M2, M3, M4 …", "apple"], "mac-x64": ["macOS · Intel", "Ältere Mac mit Intel-Prozessor", "apple"]};
const megabytes = bytes => `${Math.round(bytes / 1048576)} MB`;
const dateDe = iso => new Date(iso).toLocaleDateString("de-DE", {day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin"});

function releaseBuildHtml(build, language) {
  const sections = Object.entries(build.sections).filter(([, entries]) => entries.length)
    .map(([key, entries]) => `<h4>${escapeHtml(releaseHeadings[key][language])}</h4>
      <ul>${entries.map(entry => `<li><strong>${escapeHtml(entry.label[language])}</strong>. ${escapeHtml(entry.text[language])}</li>`).join("")}</ul>`);
  return `<h3>${escapeHtml(build.overview.label[language])}</h3>
    <p>${escapeHtml(build.overview.text[language])}</p>${sections.join("\n")}`;
}

async function buildDownload({root, out}) {
  const dir = path.join(out, "download");
  fs.mkdirSync(dir, {recursive: true});
  let releases = [];
  try { releases = (await fetchJson(`https://api.github.com/repos/${repo}/releases?per_page=12`)).filter(r => !r.draft && !r.prerelease); }
  catch (error) { console.warn(`Releases konnten nicht geladen werden: ${error.message}`); }
  const latest = releases[0];
  let sums = {};
  const sumsAsset = latest?.assets.find(a => a.name === "SHA256SUMS.txt");
  if (sumsAsset) {
    try {
      for (const line of (await fetchText(sumsAsset.browser_download_url)).split(/\r?\n/)) {
        const match = /^([0-9a-f]{64})\s+\*?(.+)$/i.exec(line.trim());
        if (match) sums[match[2].trim()] = match[1].toLowerCase();
      }
    } catch (error) { console.warn(`Prüfsummen: ${error.message}`); }
  }
  const assets = (latest?.assets || []).map(a => ({...a, platform: platformOf(a.name)})).filter(a => a.platform)
    .sort((a, b) => Object.keys(platformLabel).indexOf(a.platform) - Object.keys(platformLabel).indexOf(b.platform));
  const version = latest ? latest.tag_name.replace(/^v/, "") : null;
  const builds = releaseBuilds(root);
  const latestBuild = builds.find(build => build.version === version);
  const notesFile = version && path.join(root, "docs", "releases", `${version}.md`);
  const notesMd = notesFile && fs.existsSync(notesFile) ? fs.readFileSync(notesFile, "utf8") : latest?.body || "";
  // Public notes: features only – drop the admin checklist, checksum remark and repo link.
  const publicNotes = notesMd.replace(/^##\s+PGB Light[^\n]*\n/, "")
    .replace(/\*\*Wichtig[\s\S]*?(?=\n\n(?!\d+\.|\s))/, "")
    .split("\n").filter(line => !/^Die Prüfsummen|^\[Anleitung\]/.test(line.trim())).join("\n");
  const notes = latestBuild ? both(releaseBuildHtml(latestBuild, "de"), releaseBuildHtml(latestBuild, "en"), "div") :
    (publicNotes ? `<div data-localized>${marked.parse(publicNotes, {gfm: true})}</div>` : "");

  const buttons = assets.length ? assets.map(a => {
    const [label, hint, logo] = platformLabel[a.platform];
    return `        <a class="dl-button" data-platform="${a.platform}" href="${escapeHtml(a.browser_download_url)}">
          ${icon(logo)}<span><b>${label}</b><small>${hint}</small><small class="meta" data-localized>${escapeHtml(a.name)} · ${megabytes(a.size)}</small></span>${icon("download")}
        </a>`;
  }).join("\n") : `        <p>Die Downloads konnten gerade nicht geladen werden. <a href="${repoUrl}/releases/latest">Zur Download-Seite auf GitHub</a></p>`;

  const sumRows = assets.filter(a => sums[a.name]).map(a => `<tr><td>${escapeHtml(a.name)}</td><td><code>${sums[a.name]}</code></td></tr>`).join("");
  const firstPublished = builds.findIndex(build => build === latestBuild);
  const older = firstPublished === -1 ? "" : builds.slice(firstPublished + 1).map(build => `<details class="pgb-release-archive">
    <summary>PGB Light ${escapeHtml(build.version)} · ${both(dateDe(build.releaseDate), dateEn(build.releaseDate))}</summary>
    ${both(releaseBuildHtml(build, "de"), releaseBuildHtml(build, "en"), "div")}</details>`).join("\n");

  fs.writeFileSync(path.join(dir, "index.html"), page({
    title: "PGB Light herunterladen", depth: 1, scripts: `\n  <script type="module" src="../assets/download.js"></script>`,
    body: `  <main class="download" data-version="${escapeHtml(version || "")}">
    <h1>PGB Light herunterladen</h1>
    ${latest ? `<p class="lead" data-localized>${both(`Aktuelle Version <b class="dl-version">${escapeHtml(version)}</b> vom ${dateDe(latest.published_at)}. Kostenlos, ohne Anmeldung.`,
      `Current version <b class="dl-version">${escapeHtml(version)}</b> from ${dateEn(latest.published_at)}. Free of charge, no sign-up.`)}</p>` : ""}
    <p id="dl-newer" class="notice" hidden></p>
    <div class="dl-buttons">
${buttons}
    </div>
    <p class="hint" id="dl-recommend"></p>

    <section class="card install">
      <h2>So installierst du PGB Light</h2>
      <h3>${icon("windows")} Windows</h3>
      ${both(`<ol>
        <li>Lade die <b>.exe</b>-Datei herunter und öffne sie mit Doppelklick.</li>
        <li>Zeigt Windows „Der Computer wurde durch Windows geschützt“, klicke auf <b>Weitere Informationen</b> und dann auf <b>Trotzdem ausführen</b>.</li>
        <li>Folge dem Installationsassistenten. PGB Light liegt danach im Startmenü.</li>
      </ol>`, `<ol>
        <li>Download the <b>.exe</b> file and open it with a double-click.</li>
        <li>If Windows shows “Windows protected your PC”, click <b>More info</b> and then <b>Run anyway</b>.</li>
        <li>Follow the setup wizard. PGB Light is then in the Start menu.</li>
      </ol>`, "div")}
      <h3>${icon("apple")} macOS</h3>
      ${both(`<ol>
        <li>Wähle die passende Datei: <b>Apple-Chip</b> für Mac mit M1 bis M4, <b>Intel</b> für ältere Mac. Du findest das im Apple-Menü unter <b>Über diesen Mac</b> bei „Chip“ bzw. „Prozessor“.</li>
        <li>Öffne die <b>.dmg</b>-Datei und ziehe PGB Light in den Ordner <b>Programme</b>.</li>
        <li>Beim ersten Start meldet macOS eventuell, dass die App nicht geprüft werden kann. Öffne dann <b>Systemeinstellungen → Datenschutz &amp; Sicherheit</b>, scrolle nach unten und klicke bei PGB Light auf <b>Dennoch öffnen</b>.</li>
      </ol>`, `<ol>
        <li>Choose the right file: <b>Apple chip</b> for Macs with M1 to M4, <b>Intel</b> for older Macs. You can find this in the Apple menu under <b>About This Mac</b> next to “Chip” or “Processor”.</li>
        <li>Open the <b>.dmg</b> file and drag PGB Light into the <b>Applications</b> folder.</li>
        <li>On first launch macOS may say the app cannot be verified. Then open <b>System Settings → Privacy &amp; Security</b>, scroll down and click <b>Open Anyway</b> next to PGB Light.</li>
      </ol>`, "div")}
      <p class="hint">Updates musst du danach nicht mehr hier holen: PGB Light sucht selbst nach neuen Versionen und lädt sie herunter (Einstellungen → Updates).</p>
    </section>

    ${notes ? `<section class="card prose" id="versionshinweise"><h2>${both(`Versionshinweise zu ${escapeHtml(version)}`, `Release notes for ${escapeHtml(version)}`)}</h2>${notes}</section>` : ""}
    ${sumRows ? `<details class="card sums"><summary>Prüfsummen (SHA-256)</summary><p class="hint">Damit lässt sich prüfen, ob eine heruntergeladene Datei unverändert ist.</p><table>${sumRows}</table></details>` : ""}
    ${older ? `<section class="card prose" id="versionsverlauf"><h2>${both("Frühere Versionen", "Earlier releases")}</h2>${older}<p><a href="${repoUrl}/releases">${both("Alle Installer auf GitHub", "All installers on GitHub")}</a></p></section>` : ""}
  </main>`
  }));
  return {version, assets: assets.length};
}

// Licences: what PGB Light contains from other projects (data, libraries) with the licence texts.
function buildLicenses({root, out}) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const dir = path.join(out, "lizenzen");
  fs.mkdirSync(dir, {recursive: true});
  const bundled = [
    ["Open Fixture Library", "Gerätekatalog (Geräteprofile)", "MIT", "https://github.com/OpenLightingProject/open-fixture-library"],
    ["QLC+ Gerätebibliothek", "Gerätekatalog: Gerätedefinitionen aus resources/fixtures, in ein kompaktes Format umgewandelt (© Massimo Callegari und Mitwirkende)", "Apache-2.0", "https://github.com/mcallegari/qlcplus"],
    ["three.js", "3D-Ansicht der Bühne", "MIT", "https://threejs.org"],
    ["node-qrcode", "QR-Codes", "MIT", "https://github.com/soldair/node-qrcode"],
    ["Qwen3-4B-Instruct-2507", "Eingebautes KI-Modell (wird bei Bedarf heruntergeladen)", "Apache-2.0", "https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507"],
    ["Electron", "Desktop-Anwendung", "MIT", "https://www.electronjs.org"],
    ["Lucide", "Symbole der Oberfläche", "ISC", "https://lucide.dev"]
  ];
  const packages = Object.keys(pkg.dependencies ?? {}).sort().map(name => {
    let info = {};
    try { info = JSON.parse(fs.readFileSync(path.join(root, "node_modules", name, "package.json"), "utf8")); } catch {}
    const repo = typeof info.repository === "string" ? info.repository : info.repository?.url ?? "";
    const url = info.homepage || repo.replace(/^git\+/, "").replace(/\.git$/, "").replace(/^git:\/\//, "https://") || `https://www.npmjs.com/package/${name}`;
    return [name, info.description || "", typeof info.license === "string" ? info.license : "", url];
  });
  const texts = [["Apache-2.0", path.join(root, "licenses", "QLCplus-Apache-2.0.txt"), "apache-2.0.txt"]];
  for (const [, source, target] of texts) if (fs.existsSync(source)) fs.copyFileSync(source, path.join(dir, target));
  const licenseLink = license => license === "Apache-2.0" ? `<a href="apache-2.0.txt">Apache-2.0</a>` :
    license === "MIT" ? `<a href="https://opensource.org/license/mit">MIT</a>` : escapeHtml(license || "siehe Projekt");
  const rows = list => list.map(([name, what, license, url]) => `<tr><td><a href="${escapeHtml(url)}">${escapeHtml(name)}</a></td><td>${escapeHtml(what)}</td><td>${licenseLink(license)}</td></tr>`).join("\n");
  fs.writeFileSync(path.join(dir, "index.html"), page({title: "Lizenzen · PGB Light", depth: 1, body: `  <main class="guide">
    <h1>Lizenzen</h1>
    <p class="lead">PGB Light enthält Daten und Programmteile anderer freier Projekte. Hier steht, was woher kommt und unter welcher Lizenz es steht. Die Bedingungen für PGB Light selbst stehen in der <a href="../lizenz/">Lizenzvereinbarung</a>.</p>
    <section class="card"><h2>Gerätedaten, 3D, QR-Codes und KI</h2>
      <table class="stage-table"><thead><tr><th>Projekt</th><th>Verwendet für</th><th>Lizenz</th></tr></thead><tbody>
${rows(bundled)}
      </tbody></table>
      <p class="hint">Gerätewerte aus den Katalogen vor dem Einsatz mit dem Handbuch des Herstellers prüfen.</p>
    </section>
    <section class="card"><h2>Programmbibliotheken der Desktop-App</h2>
      <table class="stage-table"><thead><tr><th>Paket</th><th>Beschreibung</th><th>Lizenz</th></tr></thead><tbody>
${rows(packages)}
      </tbody></table>
    </section>
    <section class="card"><h2>Lizenztexte</h2>
      <p><a class="button" href="apache-2.0.txt">${icon("file")}Apache License 2.0 (Volltext)</a> <a class="button" href="https://opensource.org/license/mit">${icon("file")}MIT-Lizenz</a></p>
    </section>
  </main>`}));
  buildEula({root, out});
  return bundled.length + packages.length;
}

// The licence agreement that is accepted during installation, also readable online (German and English).
function buildEula({root, out}) {
  const dir = path.join(out, "lizenz");
  fs.mkdirSync(dir, {recursive: true});
  const render = text => {
    const [title, ...rest] = text.trim().split("\n");
    const blocks = rest.join("\n").split(/\n\s*\n/).map(block => block.trim()).filter(Boolean);
    return {title, html: blocks.map(block => /^\d+\. /.test(block) && !block.includes("\n") ?
      `<h3>${escapeHtml(block)}</h3>` : /^\d+\. [^\n]+\n/.test(block) ?
      `<h3>${escapeHtml(block.split("\n")[0])}</h3>` + block.split("\n").slice(1).map(line => `<p>${escapeHtml(line)}</p>`).join("") :
      block.split("\n").map(line => `<p>${escapeHtml(line)}</p>`).join("")).join("\n")};
  };
  const de = render(fs.readFileSync(path.join(root, "licenses", "EULA-de.txt"), "utf8"));
  const en = render(fs.readFileSync(path.join(root, "licenses", "EULA-en.txt"), "utf8"));
  for (const language of ["de", "en"]) fs.copyFileSync(path.join(root, "licenses", `EULA-${language}.txt`), path.join(dir, `lizenzvereinbarung-${language}.txt`));
  fs.writeFileSync(path.join(dir, "index.html"), page({title: "Lizenzvereinbarung · PGB Light", depth: 1, body: `  <main class="guide">
    <h1>Lizenzvereinbarung</h1>
    <p class="lead">Dieser Vereinbarung stimmst du bei der Installation von PGB Light zu. <span lang="en">You accept this agreement when installing PGB Light.</span></p>
    <p><a class="button" href="lizenzvereinbarung-de.txt">${icon("file")}Deutsch (Text)</a> <a class="button" href="lizenzvereinbarung-en.txt">${icon("file")}English (text)</a> <a class="button" href="#en">English version ↓</a></p>
    <section class="card" lang="de"><h2>${escapeHtml(de.title)}</h2>
${de.html}
    </section>
    <section class="card" id="en" lang="en"><h2>${escapeHtml(en.title)}</h2>
${en.html}
    </section>
    <p class="hint">Lizenzen der enthaltenen Fremdkomponenten: <a href="../lizenzen/">Lizenzen</a></p>
  </main>`}));
}

module.exports = {buildGuides, buildDownload, buildLicenses, page, icon};
