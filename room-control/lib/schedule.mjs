// Time plans in the local time of the building, also across summer and winter time.
export function localTime(at, zone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {timeZone: zone, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).formatToParts(at).map(part => [part.type, part.value]));
  return {date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`, day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday)};
}
export function createSchedule({store, room, now = Date.now}) {
  let last = "";
  const actor = {kind: "system", name: "Zeitplan", scopes: ["read", "control", "config"]};
  function run(item) {
    if (["scene", "off"].includes(item.action) && room.control.state() === "foh") return room.log({level: "warning", area: "operation", message: `Zeitplan „${item.name}“ übersprungen: Das Lichtpult steuert`, actor: "Zeitplan"});
    const options = item.fade === null || item.fade === undefined ? {} : {fade: item.fade};
    try {
      if (item.action === "scene") room.activate(item.scene, options, actor);
      else if (item.action === "off") room.off(options, actor);
      else if (item.action === "lock") room.lock({reason: `Zeitplan „${item.name}“`}, actor);
      else room.unlock(actor);
      room.log({area: "operation", message: `Zeitplan „${item.name}“ ausgeführt`, actor: "Zeitplan"});
    } catch (error) { room.log({level: "error", area: "operation", message: `Zeitplan „${item.name}“: ${error.message}`, actor: "Zeitplan"}); }
  }
  return {
    tick() {
      const {date, time, day} = localTime(now(), room.settings().time.zone), minute = `${date} ${time}`;
      if (minute === last) return;
      const first = !last;
      last = minute;
      // Nothing is caught up after a restart: light that goes on by itself at the wrong time surprises people.
      if (first) return;
      for (const item of store.list("schedule")) if (item.enabled && item.time === time && (item.date ? item.date === date : item.days.includes(day))) run(item);
    }
  };
}
