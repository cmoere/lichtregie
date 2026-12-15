// Stage plan in a link: the plan is compressed into the address fragment (#…) of the public
// HTTPS page https://cmoere.github.io/lichtregie/buehnenplan/. The fragment never reaches a
// server, so no upload and no account are needed; the QR code on the printed plan opens it.
export const stageShareBase = "https://cmoere.github.io/lichtregie/buehnenplan/";
const round = value => Math.round((Number(value) || 0) * 10) / 10;
const text = (value, limit) => String(value ?? "").trim().slice(0, limit);

/** Compact plan data (also used by the online page). */
export function stagePlanData({projectName, fixtures = [], overlays = [], stand = Date.now()}) {
  return {
    v: 1, n: text(projectName, 60), s: Math.round(Number(stand) / 60000),
    o: overlays.slice(0, 24).map(item => [item.kind, round(item.x), round(item.y), round(item.width), round(item.height), text(item.name, 30)]),
    f: fixtures.slice(0, 400).map(item => {
      const short = text(item.number ?? item.shortName, 8);
      const type = item.definition?.type ?? item.type ?? "";
      return [text(item.name, 32), short, round(item.x), round(item.y), Math.round(item.rotation || 0), type,
        Number.isInteger(item.universe) ? item.universe : 0, Number.isInteger(item.start) ? item.start : Number(item.channels?.find(Number.isInteger)) || 0,
        round(item.z ?? item.height ?? 0)];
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
  for (const trim of [null, 20, 12]) {
    if (trim) data = {...data, f: data.f.map(item => [item[0].slice(0, trim), ...item.slice(1)])};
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
    overlays: (data.o ?? []).map(([kind, x, y, width, height, name]) => ({kind, x, y, width, height, name})),
    fixtures: data.f.map(([name, short, x, y, rotation, type, universe, start, z]) => ({name, short, x, y, rotation, type, universe, start, z}))
  };
}
