"use strict";

const fs=require("node:fs");
const {join,dirname}=require("node:path");
const loginFlag="--lichtregie-login-test";
const label="io.github.cmoere.lichtregie.login-test";

// Separate registration: ordinary desktop autostart never opts into physical output.
function loginRegistration({app,platform,executable,home}) {
  const file=join(home,"Library","LaunchAgents",label+".plist");
  const path=dirname(dirname(dirname(executable))).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const plist=`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${label}</string>
  <key>LimitLoadToSessionType</key><string>Aqua</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/open</string>
    <string>-n</string>
    <string>${path}</string>
    <string>--args</string>
    <string>${loginFlag}</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><false/>
</dict>
</plist>
`;
  const options={path:executable,args:[loginFlag]};
  function enabled(){
    if(!app.isPackaged) return false;
    if(platform==="win32") return app.getLoginItemSettings(options).launchItems?.some(item=>
      item.name===label && item.scope==="user" && item.enabled && item.path.toLowerCase()===executable.toLowerCase() &&
      item.args.length===1 && item.args[0]===loginFlag)===true;
    return platform==="darwin" && fs.existsSync(file) && fs.readFileSync(file,"utf8")===plist;
  }
  function set(value){
    if(!app.isPackaged || typeof value!=="boolean") throw Error("Invalid login setting");
    if(platform==="win32") app.setLoginItemSettings({...options,name:label,enabled:value,openAtLogin:value});
    else if(platform==="darwin"){
      // The file name is ours: an entry left by the app's previous location is replaced or removed too.
      if(!value || !enabled()) fs.rmSync(file,{force:true});
      if(value && !enabled()){
        fs.mkdirSync(dirname(file),{recursive:true});
        fs.writeFileSync(file,plist,{flag:"wx",mode:0o644});
      }
    }
    if(enabled()!==value) throw Error("Login setting unavailable");
  }
  return {enabled,set};
}
module.exports={loginFlag,loginRegistration};
