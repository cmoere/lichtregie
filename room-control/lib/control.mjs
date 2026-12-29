// Who may drive the light: the room server or one lighting desk (FOH). Exactly one owner at any time, with a lease that must be renewed.
//   room → offered → foh → room         regular handover
//   foh → lost → room (fallback)        the desk crashed or the network is gone
import {randomBytes} from "node:crypto";
import {fail} from "./errors.mjs";

export function createControl({now = Date.now, settings, load = () => null, save = () => {}, onChange = () => {}}) {
  let lease = load(), changes = 0, ended = null;
  // After a restart the desk gets time to answer again before the room server touches anything.
  if (lease) lease = {...lease, beat: now(), restarted: true};
  const state = () => !lease ? "room" : lease.confirmed ? "foh" : "offered";
  const publicState = () => ({owner: state() === "foh" ? "foh" : "room", state: state(), revision: changes, holder: lease ? {name: lease.name, device: lease.device, since: lease.since, manual: Boolean(lease.manual), lastBeat: lease.beat, universes: lease.universes} : null});
  function set(next, reason, extra = {}) {
    const previous = lease;
    if (previous && previous.id !== next?.id) ended = {id: previous.id, reason};
    lease = next; changes += 1; save(lease);
    onChange({state: state(), previous, lease, reason, ...extra});
    return lease;
  }
  const own = id => { if (!lease || lease.id !== id) fail("lease_lost", undefined, {reason: ended?.id === id ? ended.reason : "unknown"}); return lease; };
  return {
    state, publicState,
    get lease() { return lease; },
    /** True if the room server is responsible for this universe. While the desk is only getting ready, the room still sends. */
    sends: universe => !lease?.confirmed || !lease.universes.includes(universe),
    /** First step of the takeover: reserves the control. The room keeps sending until confirm(). */
    offer({device, name, universes, force = false, manual = false}) {
      if (lease && lease.device !== device && (lease.manual || now() - lease.beat < settings().heartbeatTimeout * 1000) && !force) fail("owned_by_other", undefined, {holder: lease.name});
      const again = lease?.device === device && lease.confirmed;
      return set({id: again ? lease.id : randomBytes(18).toString("base64url"), device, name, universes, since: again ? lease.since : now(), beat: now(), confirmed: again, manual}, again ? "returned" : "offered");
    },
    /** Second step: the desk is sending the same picture, the room falls silent. */
    confirm(id) {
      const current = own(id);
      return current.confirmed ? current : set({...current, confirmed: true, beat: now()}, "taken");
    },
    beat(id) { const current = own(id); current.beat = now(); if (current.restarted) delete current.restarted; return current; },
    release(id) { const current = own(id); set(null, "released", {gone: current}); },
    /** A technician takes the control back by hand. */
    revoke(reason = "revoked") { if (lease) { const gone = lease; set(null, reason, {gone}); } },
    /** Called regularly: ends a lease nobody renews any more. */
    watch() {
      if (!lease || lease.manual && lease.confirmed) return false;
      const limit = lease.confirmed ? settings().heartbeatTimeout * (lease.restarted ? 3 : 1) : 5;
      if (now() - lease.beat < limit * 1000) return false;
      const gone = lease;
      set(null, gone.confirmed ? "lost" : "offer-expired", {gone});
      return true;
    }
  };
}
