// Shutter values that an imported profile leaves out but a published fixture definition documents.
// Nothing here is guessed: every entry names its source, and the user confirms it before use.
import {profileMode} from "./patch-model.mjs";

export const documentedShutters = Object.freeze({
  "Stairville:LED Bar 240/8 RGB": {open: [0, 2], source: "Open Fixture Library, Stairville LED Bar 240/8", url: "https://open-fixture-library.org/stairville/led-bar-240-8", certain: true},
  // The library itself marks these numbers as not verified.
  "Fun Generation:SePAR Quad LED RGBW": {open: [0, 9], source: "Open Fixture Library, Fun Generation SePar Quad LED RGBW", url: "https://open-fixture-library.org/fun-generation/separ-quad-led-rgbw", certain: false}
});

/** Shutter channel that knows only "strobe from 0 to 255". */
const gap = channel => channel.function === "shutter" && channel.ranges?.length === 1 && channel.ranges[0].function === "strobe" && channel.ranges[0].min === 0 && channel.ranges[0].max === 255;
const known = fixture => documentedShutters[`${fixture.definition?.manufacturer}:${fixture.definition?.model}`];

/** Fixtures that cannot be output only because of this gap: [{fixture, open, source, certain}]. */
export function documentedGaps(fixtures) {
  return fixtures.flatMap(fixture => {
    const entry = known(fixture);
    return entry && profileMode(fixture)?.channels.some(gap) ? [{fixture, ...entry}] : [];
  });
}

/** Writes the documented range into the profile; returns true if something changed. */
export function applyDocumentedShutter(definition, open) {
  let changed = false;
  for (const mode of definition?.modes ?? []) for (const channel of mode.channels) {
    if (!gap(channel)) continue;
    channel.ranges = [{...channel.ranges[0], min: open[0], max: open[1], name: "Offen", function: "shutter-open"}, {...channel.ranges[0], min: open[1] + 1}];
    channel.default = open[0];
    changed = true;
  }
  return changed;
}
