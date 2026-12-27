// Added details for single bodies: cushions, eyes, bands, crockery. Only shapes; every object has one colour.
import {ball, box, limb, plate, ring, tube} from "./solid.mjs";
import {t} from "./desk-model-kit.mjs";

/** The first part once more, smaller and a little in front. */
const inset = (part, scale, [x, y], forward) => ({...part, moves: [...(part.moves ?? []), {shift: [x * (1 - scale), y * (1 - scale), forward], turn: 0, scale}]});
const around = (count, make) => Array.from({length: count}, (_, index) => make(index / count * Math.PI * 2, index)).flat();
const eyes = (x, y, z, r = .012) => [-1, 1].map(side => ball(r, r, r, [x, y, side * z], t, {seg: 8}));
const level = {rot: [90, 0, 0]};

const details = {
  amp: () => [ball(.012, .012, .01, [.27, .5, .155], t, {seg: 8}), box(.12, .03, .012, [-.2, .38, .15], t)],
  trumpet: () => [tube(.02, .011, .04, [0, .1, 0], t, {seg: 10})],
  handbells: () => [box(1.64, .012, .3, [0, .73, .05], t), box(.34, .5, .012, [0, .23, .312], t), box(.1, .3, .014, [0, .33, .316], t)],
  projector: () => [box(.4, .012, .3, [0, .17, 0], t)],
  flightcase: () => [box(.2, .11, .012, [-.22, .5, .3], t), box(.16, .16, .012, [.24, .2, .3], t)],
  riser: () => [-.9, -.3, .3, .9].map(x => box(.02, .36, .012, [x, .01, 1.004], t)),
  ramp: () => [-.6, -.1, .4].map(x => box(.06, .012, 1, [x, (x + 1) * .25, 0], t, {rot: [0, 0, 14]})),
  barrier: () => [box(.62, .22, .012, [0, .52, .02], t), ...[-1, 1].map(side => box(.05, .02, .56, [side * .8, 0, 0], t))],
  trusstower: () => [1.05, 2.1].map(y => ring(.155, .014, [0, y, 0], t, {rot: [90, 45, 0], seg: 4})),
  panel: () => [box(2.02, .16, .05, [0, 0, 0], t), box(2.02, .07, .05, [0, 2.35, 0], t), ...[-.66, 0, .66].map(x => box(.5, 1.5, .024, [x, .5, .024], t))],
  tent: () => [-1, 1].flatMap(side => [box(2.86, .2, .02, [0, 1.98, side * 1.43], t), box(.02, .2, 2.86, [side * 1.43, 1.98, 0], t)]),
  beachflag: () => [plate(t, [[.03, 1.05], [.6, 1.25], [.62, 1.65], [.03, 1.45]], .018, [0, 0, 0])],
  crosslight: () => [box(.17, 2.27, .04, [0, -.035, -.045], t), box(1.47, .17, .04, [0, 1.461, -.045], t)],
  pulpit: () => [box(.34, .52, .014, [0, 1.36, .462], t), box(.36, .025, .02, [0, 1.34, .465], t)],
  candle: () => [tube(.068, .05, .012, [0, 1.15, 0], t, {seg: 16}), ring(.018, .012, [0, .6, 0], t, {...level, seg: 12})],
  dove: () => [...eyes(.265, .595, .045), limb(t, [.32, .55, 0, .006], [.46, .5, .02, .005]), ...[0, 1, 2, 3].map(index => ball(.028, .009, .014, [.36 + index * .035, .55 - index * .015 + (index % 2 ? -.02 : .02), .01], t, {seg: 8}))],
  crownthorns: () => [-1, 1].flatMap(x => [-1, 1].map(z => ball(.02, .02, .02, [x * .25, .02, z * .25], t, {seg: 8}))),
  bell: () => [ring(.335, .012, [0, .19, 0], t, level), ring(.255, .009, [0, .42, 0], t, level)],
  armchair: () => [box(.36, .32, .1, [.04, .5, -.16], t, {rot: [-16, 0, 8]})],
  sofa: () => [box(.36, .34, .1, [.68, .5, -.14], t, {rot: [-14, 0, -10]})],
  roundtable: () => [ring(.812, .012, [0, .24, 0], t, {...level, seg: 32}), ...around(4, way => [tube(.11, .11, .012, [Math.sin(way) * .5, .76, Math.cos(way) * .5], t, {seg: 18}), tube(.075, .075, .016, [Math.sin(way) * .5, .762, Math.cos(way) * .5], t, {seg: 18})])],
  covertable: () => [tube(.175, .175, .07, [0, .53, 0], t, {seg: 20}), ...[-1, 1].map(side => ball(.06, .04, .03, [side * .05, .565, .18], t, {seg: 10}))],
  floorlamp: () => [ring(.2, .008, [0, 1.4, 0], t, level)],
  bush: () => around(16, (way, index) => ball(.03, .03, .03, [Math.sin(way) * .52, .3 + index * 7 % 5 * .06, .3 + Math.cos(index) * .06], t, {seg: 8})),
  moon: () => [[-.42, .52, .035], [-.36, .3, .028], [-.38, .74, .022]].map(([x, y, r]) => ring(r, .008, [x, y, .034], t, {seg: 14})),
  star: parts => [inset(parts[0], .6, [0, 0], .022)], heart: parts => [inset(parts[0], .62, [0, .56], .036)],
  sheep: () => [...eyes(.47, .69, .045), ring(.075, .014, [.33, .6, 0], t, {rot: [0, 90, 20], seg: 16}), ball(.024, .026, .024, [.36, .515, 0], t, {seg: 10})],
  donkey: () => [box(.4, .035, .43, [-.02, 1.005, 0], t), ...[-1, 1].map(side => box(.4, .26, .02, [-.02, .76, side * .205], t)), ...eyes(.66, 1.19, .078, .014)],
  sled: () => [box(.5, .03, .3, [0, .37, 0], t)],
  trunk: () => [[-.3, .06, .3], [.34, .05, .2]].flatMap(([x, y, z]) => [tube(.02, .024, .09, [x, y, z], t, {seg: 8}), ball(.055, .035, .055, [x, y + .09, z], t, {half: true, seg: 12})]),
  tablets: () => [box(1.2, .04, .2, [0, 0, 0], t)],
  king: () => [tube(.2, .205, .045, [0, .98, 0], t, {seg: 18, sz: .72})], angel: () => [limb(t, [-.17, 1, .09, .012], [0, .98, .14, .012], [.17, 1, .09, .012])],
  mountain: () => [-.9, -.5, .55, .95].map(x => ball(.16, .1, .14, [x, .02, .42], t, {seg: 10}))
};
export const dress = (key, parts) => details[key] ? [...parts, ...details[key](parts)] : parts;
