// Converts the bundled device catalogues into PGB Light profiles in the background, so the
// device library stays responsive while the devices load:
//  - Open Fixture Library (MIT License), public/fixture-catalogue-data.json
//  - QLC+ fixture definitions (Apache License 2.0), public/fixture-catalogue-qlc.json.gz (compact form)
import {importProfiles} from "./profile-model.mjs";

async function load(url, gzip) {
  const response = await fetch(url);
  if (!response.ok) throw Error(`HTTP ${response.status}`);
  if (!gzip) return response.json();
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(stream).text());
}

function qlcProfile(item) {
  const {file, ...compact} = item;
  const url = `https://github.com/mcallegari/qlcplus/blob/master/${file}`;
  return {...compact, revision: compact.revision ?? 1,
    sources: [{id: "qlc", title: "QLC+ Gerätebibliothek (Apache-2.0)", url, status: "imported"}],
    modes: compact.modes.map(mode => ({...mode, channels: mode.channels.map((channel, index) => ({
      id: `channel-${index + 1}`, number: index + 1, min: 0, max: 255, ...channel, sourceIds: ["qlc"],
      ranges: (channel.ranges ?? []).map(range => ({min: 0, ...range, sourceIds: ["qlc"]}))}))}))};
}

// Devices typed in from manufacturer manuals (Ape Labs, Botex …); each one names its manual as source.
function extraProfile(item) {
  const ids = item.sources.map(source => source.id);
  return {...item, modes: item.modes.map(mode => ({...mode, channels: mode.channels.map((channel, index) => ({
    id: `channel-${index + 1}`, number: index + 1, min: 0, max: 255, ...channel, sourceIds: ids,
    ranges: (channel.ranges ?? []).map(range=>({...range,sourceIds:ids}))
  }))}))};
}

const deviceKey = profile => `${profile.manufacturer} ${profile.model}`.toLowerCase().replace(/[^a-z\d]+/g, "");

self.addEventListener("message", async ({data}) => {
  try {
    const catalogue = await load(data.url);
    const profiles = [];
    for (const fixture of catalogue.fixtures) {
      try {
        const [profile] = importProfiles([fixture]);
        profile.websiteUrl ||= catalogue.websites?.[fixture.manufacturerKey] ?? "";
        profiles.push(profile);
      } catch { /* A single unreadable definition does not block the catalogue. */ }
    }
    const sources = [{source: catalogue.source, license: catalogue.license, url: catalogue.url, date: catalogue.date, count: profiles.length}];
    if (data.qlcUrl) {
      try {
        const qlc = await load(data.qlcUrl, true);
        let count = 0;
        for (const item of qlc.profiles) {
          try { profiles.push(importProfiles([qlcProfile(item)])[0]); count++; } catch { /* skip */ }
        }
        sources.push({source: qlc.source, license: qlc.license, url: qlc.url, date: qlc.date, count});
      } catch { /* The QLC+ part is optional. */ }
    }
    if (data.extraUrl) {
      try {
        const extra = await load(data.extraUrl);
        let count = 0;
        for (const item of extra.fixtures) {
          try {
            const profile = importProfiles([extraProfile(item)])[0];
            // The same device from an open catalogue would only appear twice; the manufacturer's manual wins.
            const same = profiles.findIndex(other => deviceKey(other) === deviceKey(profile));
            if (same >= 0) profiles.splice(same, 1);
            profiles.push(profile); count++;
          } catch { /* skip */ }
        }
        sources.push({source: extra.source, license: extra.license, url: extra.url, date: extra.date, count});
      } catch { /* optional */ }
    }
    self.postMessage({profiles, info: {source: catalogue.source, license: catalogue.license, url: catalogue.url,
      date: catalogue.date, commit: catalogue.commit, manufacturers: new Set(profiles.map(profile => profile.manufacturer)).size,
      count: profiles.length, sources}});
  } catch (error) {
    self.postMessage({error: error.message});
  }
});
