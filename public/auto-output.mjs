// Which outputs can run right now? Pure decisions for the automatic DMX output, no hardware access.
import {assignedUsbPort} from "./patch-model.mjs";

const patched = fixture => Number.isInteger(fixture.start) || (fixture.channels ?? []).some(Number.isInteger);
export const usedUniverses = project => new Set(project.fixtures.filter(patched).map(fixture => fixture.universe));

/**
 * Outputs of the project: `ready` can start now, `missing` waits for its USB interface.
 * `held` lists USB routes (universe → path) that are open right now and therefore count as connected.
 */
export function outputRoutes(project, ports, held = new Map()) {
  const used = usedUniverses(project), ready = [], missing = [];
  for (const universe of project.universes) {
    if (!used.has(universe.id) || universe.kind === "virtual") continue;
    (universe.kind !== "usb" || held.get(universe.id) === universe.path || assignedUsbPort(universe, ports) ? ready : missing).push(universe);
  }
  return {ready, missing};
}

/** Changes that need the outputs to be opened again: routes and addresses, not names or colours. */
export function outputKey(project, ready) {
  return JSON.stringify([
    ready.map(({id, kind, path, identity, profile, host, address}) => [id, kind, path, identity, profile, host, address]),
    project.fixtures.filter(patched).map(fixture => [fixture.id, fixture.universe, fixture.start, fixture.profileRef, fixture.profile, fixture.channels])
  ]);
}

/**
 * The one case that needs no question: exactly one interface that belongs to no universe yet,
 * and exactly one patched universe without an output. Everything else is left to the user.
 */
export function matchingInterface(project, ports) {
  const used = usedUniverses(project);
  const open = project.universes.filter(universe => used.has(universe.id) && (universe.kind === "virtual" ||
    (universe.kind === "usb" && !assignedUsbPort(universe, ports))));
  const taken = new Set(project.universes.map(universe => assignedUsbPort(universe, ports)).filter(Boolean));
  const free = ports.filter(port => !taken.has(port));
  const serial = free.filter(port => !port.direct && port.mk2Candidate), direct = free.filter(port => port.direct);
  // The same interface can show up twice: as a serial port and as a direct USB device.
  const found = serial.length ? serial : direct;
  return open.length === 1 && found.length === 1 ? {universe: open[0], port: found[0]} : null;
}
