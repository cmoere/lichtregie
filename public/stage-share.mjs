// Stage plan in a link: the plan is compressed into the address fragment (#…) of the public
// HTTPS page https://cmoere.github.io/lichtregie/buehnenplan/. The fragment never reaches a
// server, so no upload and no account are needed; the QR code on the printed plan opens it.
export const stageShareBase = "https://cmoere.github.io/lichtregie/buehnenplan/";
const round = value => Math.round((Number(value) || 0) * 10) / 10;
const mountCodes = ["floor", "stand", "truss", "ceiling"];
const text = (value, limit) => String(value ?? "").trim().slice(0, limit);

const trimEnd = list => { while (list.length && !list.at(-1)) list.pop(); return list; };

/** Compact plan data (also used by the online page). */
export function stagePlanData({projectName, fixtures = [], overlays = [], targets = [], room = null, stand = Date.now()}) {
  return {
    v: 1, n: text(projectName, 60), s: Math.round(Number(stand) / 60000),
    ...(room ? {r: [room.width, room.depth, room.height].map(value => Math.round(value * 100) / 100)} : {}),
    o: overlays.slice(0, 120).map(item => [item.kind, round(item.x), round(item.y), round(item.width), round(item.height), text(item.name, 30),
      item.z ?? null, item.h ?? null, item.rotation ?? 0, ...(item.text || item.color || item.size ? [text(item.text ?? "", 60), item.color ?? null, item.size ?? null] : [])]),
    ...(targets.length ? {t: targets.map(item => [text(item.name, 24), round(item.x), round(item.y), round(item.z)])} : {}),
    f: fixtures.slice(0, 400).map(item => {
      const short = text(item.number ?? item.shortName, 8);
      const type = item.definition?.type ?? item.type ?? "";
      return [text(item.name, 32), short, round(item.x), round(item.y), Math.round(item.rotation || 0), type,
        Number.isInteger(item.universe) ? item.universe : 0, Number.isInteger(item.start) ? item.start : Number(item.channels?.find(Number.isInteger)) || 0,
        round(item.z ?? 0), Number.isFinite(item.aim) ? item.aim : null,
        // Mounting, bar length, segments and beam angle; pages from before 0.30 ignore them.
        ...trimEnd([mountCodes.indexOf(item.mount?.type) + 1, round(item.length), item.segments || 0, Math.round(item.angle || 0)])];
    })
  };
}

const toBase64Url = bytes => {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromBase64Url = value => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), char => char.charCodeAt(0));

async function transform(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

/** Link for the plan; null if it is too large for a QR code. */
export async function stageShareUrl(plan, {maxBytes = 2300} = {}) {
  let data = stagePlanData(plan);
  for (const trim of [null, 20, 12, 0]) {
    if (trim) data = {...data, f: data.f.map(item => [item[0].slice(0, trim), ...item.slice(1)])};
    // Last resort: drawing details instead of the whole QR code.
    if (trim === 0) data = {...data, t: undefined, f: data.f.map(item => item.slice(0, 10))};
    const packed = await transform(new TextEncoder().encode(JSON.stringify(data)), new CompressionStream("deflate-raw"));
    const url = `${stageShareBase}#p1.${toBase64Url(packed)}`;
    if (url.length <= maxBytes) return url;
  }
  return null;
}

/** Reads the plan from the address fragment. */
export async function readStageShare(hash) {
  const match = /^#?p1\.([A-Za-z0-9_-]+)$/.exec(hash ?? "");
  if (!match) return null;
  const bytes = await transform(fromBase64Url(match[1]), new DecompressionStream("deflate-raw"));
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (data?.v !== 1 || !Array.isArray(data.f)) return null;
  return {
    projectName: data.n, stand: data.s * 60000,
    ...(Array.isArray(data.r) ? {room: {width: data.r[0], depth: data.r[1], height: data.r[2]}} : {}),
    overlays: (data.o ?? []).map(([kind, x, y, width, height, name, z, h, rotation, label, color, size]) => ({kind, x, y, width, height, name,
      ...(z !== null && z !== undefined ? {z} : {}), ...(h !== null && h !== undefined ? {h} : {}), ...(rotation ? {rotation} : {}),
      ...(label ? {text: label} : {}), ...(color ? {color} : {}), ...(size ? {size} : {})})),
    fixtures: data.f.map(([name, short, x, y, rotation, type, universe, start, z, aim, mount, length, segments, angle]) => ({name, short, x, y, rotation, type, universe, start,
      ...(z ? {z} : {}), ...(aim !== null && aim !== undefined ? {aim} : {}),
      ...(mountCodes[mount - 1] ? {mount: {type: mountCodes[mount - 1]}} : {}), ...(length ? {length} : {}), ...(segments ? {segments} : {}), ...(angle ? {angle} : {})})),
    targets: (Array.isArray(data.t) ? data.t : []).map(([name, x, y, z]) => ({name, x, y, z}))
  };
}
