// Converts the bundled Open Fixture Library catalogue (MIT License) into PGB Light profiles
// in the background, so the device library stays responsive while ~650 devices load.
import {importProfiles} from "./profile-model.mjs";

self.addEventListener("message", async ({data}) => {
  try {
    const response = await fetch(data.url);
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    const catalogue = await response.json();
    const profiles = [];
    for (const fixture of catalogue.fixtures) {
      try {
        const [profile] = importProfiles([fixture]);
        profile.websiteUrl ||= catalogue.websites?.[fixture.manufacturerKey] ?? "";
        profiles.push(profile);
      } catch { /* A single unreadable definition does not block the catalogue. */ }
    }
    self.postMessage({profiles, info: {source: catalogue.source, license: catalogue.license, url: catalogue.url,
      date: catalogue.date, commit: catalogue.commit, manufacturers: catalogue.manufacturers}});
  } catch (error) {
    self.postMessage({error: error.message});
  }
});
