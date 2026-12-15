// Download page: recommends the right installer for this computer and points out a newer
// release if one was published after the page was built.
const main = document.querySelector("main.download");
const buttons = [...document.querySelectorAll(".dl-button")];
const recommend = document.getElementById("dl-recommend");

async function detect() {
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return "windows";
  if (!/Mac/i.test(ua)) return null;
  try {
    const data = await navigator.userAgentData?.getHighEntropyValues?.(["architecture"]);
    if (data?.architecture === "arm") return "mac-arm64";
    if (data?.architecture === "x86") return "mac-x64";
  } catch {}
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    const info = gl && gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "";
    if (/Apple M\d|Apple GPU/i.test(renderer)) return "mac-arm64";
    if (/Intel|AMD|Radeon/i.test(renderer)) return "mac-x64";
  } catch {}
  return "mac";
}

detect().then(platform => {
  if (!platform) { recommend.textContent = "PGB Light gibt es für Windows und macOS."; return; }
  const matches = buttons.filter(b => b.dataset.platform === platform || (platform === "mac" && b.dataset.platform.startsWith("mac")));
  for (const button of matches) button.classList.add("recommended");
  if (matches.length === 1) {
    buttons.forEach(b => b.parentElement.append(b));
    matches[0].parentElement.prepend(matches[0]);
    recommend.textContent = "Für diesen Computer empfohlen: " + matches[0].querySelector("b").textContent + ".";
  } else if (platform === "mac") recommend.textContent = "Mac erkannt – wähle Apple-Chip oder Intel (steht im Apple-Menü unter „Über diesen Mac“).";
});

fetch("https://api.github.com/repos/cmoere/lichtregie/releases/latest", {headers: {accept: "application/vnd.github+json"}})
  .then(response => response.ok ? response.json() : null)
  .then(release => {
    if (!release || !main) return;
    const version = release.tag_name.replace(/^v/, "");
    if (!main.dataset.version || version === main.dataset.version) return;
    const platformOf = name => /windows.*\.exe$/i.test(name) ? "windows" : /mac-arm64\.dmg$/i.test(name) ? "mac-arm64" : /mac-x64\.dmg$/i.test(name) ? "mac-x64" : null;
    let updated = 0;
    for (const asset of release.assets) {
      const button = buttons.find(b => b.dataset.platform === platformOf(asset.name));
      if (!button) continue;
      button.href = asset.browser_download_url;
      const meta = button.querySelector(".meta");
      if (meta) meta.textContent = `${asset.name} · ${Math.round(asset.size / 1048576)} MB`;
      updated++;
    }
    if (!updated) return;
    for (const node of document.querySelectorAll(".dl-version")) node.textContent = version;
    const notice = document.getElementById("dl-newer");
    notice.textContent = `Gerade erschienen: Version ${version}. Die Knöpfe laden bereits die neue Version.`;
    notice.hidden = false;
    document.querySelector(".sums")?.remove();
  }).catch(() => {});
