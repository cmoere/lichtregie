"use strict";

function systemAudioMode(platform,version="") {
  if (platform==="win32") return "windows";
  if (platform!=="darwin") return null;
  const [major,minor]=version.split(".").map(Number);
  return major>14 || (major===14 && minor>=2) ? "macos" : null;
}

module.exports={systemAudioMode};
