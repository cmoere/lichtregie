"use strict";

const {spawn} = require("node:child_process");
const {writeFile} = require("node:fs/promises");
const {dirname, join, posix} = require("node:path");

/* Hands a verified installer to the operating system after PGB Light has quit.
   Windows: the NSIS installer runs silently into the existing installation, like GottesdienstRegie.
   macOS: a small script waits for the app to exit, copies the app from the disk image over the
   installed app and restarts it. If that is not possible, the disk image opens instead. */

function macBundle(executable) {
  // macOS paths are POSIX paths, also when this code is checked on Windows.
  const bundle = posix.resolve(executable, "..", "..", "..");
  return bundle.endsWith(".app") ? bundle : null;
}

const quote = value => "'" + String(value).replaceAll("'", "'\\''") + "'";

function macScript({dmg, bundle, pid, relaunch}) {
  return `#!/bin/sh
set -u
dmg=${quote(dmg)}
target=${quote(bundle)}
while kill -0 ${Number(pid)} 2>/dev/null; do sleep 0.3; done
mount=$(mktemp -d /tmp/lichtregie-update.XXXXXX)
fallback() { hdiutil detach "$mount" -quiet >/dev/null 2>&1; open "$dmg"; exit 0; }
hdiutil attach "$dmg" -nobrowse -readonly -noautoopen -mountpoint "$mount" -quiet || fallback
source=$(find "$mount" -maxdepth 1 -name '*.app' -print -quit)
[ -n "$source" ] || fallback
staging="$target.update"
rm -rf "$staging"
ditto "$source" "$staging" || { rm -rf "$staging"; fallback; }
xattr -dr com.apple.quarantine "$staging" 2>/dev/null
rm -rf "$target.previous"
mv "$target" "$target.previous" && mv "$staging" "$target" || { [ -d "$target" ] || mv "$target.previous" "$target"; rm -rf "$staging"; fallback; }
rm -rf "$target.previous"
hdiutil detach "$mount" -quiet
rmdir "$mount" 2>/dev/null
${relaunch ? 'open "$target"' : ":"}
rm -f "$0"
`;
}

function windowsArguments(relaunch) {
  return ["/S", "--updated", ...(relaunch ? ["--force-run"] : [])];
}

async function launchInstaller(installer, {relaunch, platform = process.platform, executable = process.execPath,
  pid = process.pid, run = spawn, write = writeFile, open}) {
  if (platform === "win32") {
    run(installer, windowsArguments(relaunch), {detached: true, stdio: "ignore", windowsHide: true}).unref();
    return "silent";
  }
  const bundle = platform === "darwin" ? macBundle(executable) : null;
  if (!bundle) {
    const error = await open(installer);
    if (error) throw Error(error);
    return "opened";
  }
  const script = join(dirname(installer), "install-update.sh");
  await write(script, macScript({dmg: installer, bundle, pid, relaunch}), {mode: 0o700});
  run("/bin/sh", [script], {detached: true, stdio: "ignore"}).unref();
  return "replace";
}

module.exports = {launchInstaller, macBundle, macScript, windowsArguments};
