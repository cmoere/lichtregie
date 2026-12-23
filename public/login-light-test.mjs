import {assignedUsbPort} from "./patch-model.mjs";

export const loginDelay = 65_000;

export function readyForLoginTest({elapsed, unlocked, appUnlocked, routes, ports}) {
  return elapsed >= loginDelay && unlocked === true && appUnlocked === true &&
    routes.some(route => route.kind === "usb" && Boolean(assignedUsbPort(route,ports)));
}

// A login request belongs to one project and is consumed before opening USB.
export function scheduleLoginTest({now, valid, scan, unlocked, routes, start, display, later=setTimeout}) {
  const since=now();
  let cancelled=false;
  const active=()=>!cancelled && valid();
  function cancel(){cancelled=true;display(null);}
  async function check(){
    if(!active()) return cancel();
    const remaining=loginDelay-(now()-since);
    display(Math.max(0, Math.ceil(remaining/1000)));
    if(remaining<=0){
      const ports=await scan().catch(()=>[]);
      const open=await unlocked().catch(()=>false);
      if(!active()) return cancel();
      if(readyForLoginTest({elapsed:now()-since, unlocked:open, ...routes(), ports})){
        cancel();
        return start();
      }
    }
    later(check,remaining>0?Math.min(remaining,1000):3000);
  }
  void check();
  return cancel;
}
