"use strict";
const {execFile} = require("node:child_process");

// Full name of the computer account, for "Dein Name" and the greeting; "" when the system does not tell.
// PowerShell writes in the code page of the console, where umlauts get lost: the name travels as Base64 of its UTF-8 bytes.
const windowsQuery = "$name=([adsi]\"WinNT://$env:USERDOMAIN/$env:USERNAME,user\").FullName;" +
  "[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([string]$name))";

const start = (command, args) => new Promise(resolve => execFile(command, args, {timeout: 5000, windowsHide: true},
  (error, stdout) => resolve(error ? "" : String(stdout).trim())));

async function accountName({platform, login = "", run = start}) {
  let full = "";
  if (platform === "darwin" && login) full = await run("id", ["-F", login]);
  else if (platform === "win32") {
    const answer = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", windowsQuery]);
    full = /^[A-Za-z0-9+/]+=*$/.test(answer) ? Buffer.from(answer, "base64").toString("utf8").trim() : "";
  }
  if (full.includes("\ufffd")) full = "";
  return (full || login).slice(0, 80);
}

module.exports = {accountName};
