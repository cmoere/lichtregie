// The stage of the preview as a room: the drawing is seen from the front, this adds the depth. Pure functions in metres:
// x to the right, y up, z towards the audience. Everything only for the picture, nothing here reaches the light.
import {rangeTile,channelTopic} from "./desk-tiles.mjs";
import {figures} from "./desk-figures.mjs";
import {models} from "./desk-models.mjs";
import {arcPoints} from "./desk-objects.mjs";

/** Places of the camera, also the entries of its menu. */
export const cameraViews = Object.freeze({front: "Von vorn", left: "Schräg von links", right: "Schräg von rechts", audience: "Aus dem Publikum", rowFront:"Erste Reihe", rowBack:"Letzte Reihe", rowLeft:"Sitzplatz links", rowRight:"Sitzplatz rechts", top: "Von oben", back: "Von der Bühne in den Raum"});

/** Units of the drawing for one metre: a person is about 34 units tall. */
export const unitsPerMetre = 19;
const degree = Math.PI / 180, clamp = (value, low, high) => Math.min(high, Math.max(low, value));
/** What hangs keeps its height; everything else stands on the floor. */
const floating = {has: key => models[key]?.hang === true};

/** Where the floor is, the middle and the size of the stage. */
export function stageSpace(items, drawings) {
  const floor = drawings.find(item => item.floor);
  const standing = drawings.filter(item => item.kind === "figure" && !floating.has(item.figure)).map(item => item.y + item.height / 2);
  const towers = drawings.filter(item => item.kind === "truss" && item.height > item.width).map(item => item.y + item.height / 2);
  const all = [...items, ...drawings.filter(item => item.kind !== "text")];
  const ground = floor ? floor.y - floor.height / 2 : standing.length ? Math.max(...standing) : towers.length ? Math.max(...towers) : all.length ? Math.max(...all.map(item => item.y + (item.height ?? 0) / 2)) + 8 : 60;
  // What hangs far beside the stage does not move its middle.
  const xs = all.map(item => item.x).sort((a, b) => a - b), cut = xs.length > 20 ? Math.floor(xs.length * .06) : 0;
  const left = xs[cut] ?? -60, right = xs[xs.length - 1 - cut] ?? 60, top = Math.min(ground - 60, ...all.map(item => item.y - (item.height ?? 0) / 2));
  return {ground, middle: (left + right) / 2, width: Math.max(6, (right - left) / unitsPerMetre), height: Math.max(3, (ground - top) / unitsPerMetre)};
}
// Relative seat presets in the illustrative stage. Coordinates are in metres.
export function seatPose(name){
  if (!["rowFront","rowBack","rowLeft","rowRight"].includes(name)) return null;
  return {eye:1.2,distance:name==="rowFront"?6:name==="rowBack"?16:10,offset:name==="rowLeft"?-.38:name==="rowRight" ? .38 : 0};
}
const toX = (space, x) => (x - space.middle) / unitsPerMetre;

/** Place of a fixture. depth: metres in front of the back truss, chosen by hand; otherwise lights on the floor stand in front. */
export function fixturePlace(item, space, depth) {
  const below = item.y - space.ground;
  return {x: toX(space, item.x), y: Math.max(.14, -below / unitsPerMetre), z: Number.isFinite(depth) ? depth : below > 0 ? .8 + below / unitsPerMetre * 1.4 : 0};
}
/** Place, size and depth of a drawing; people and instruments always stand on the floor. */
export function objectPlace(item, space) {
  const width = item.width / unitsPerMetre, height = item.height / unitsPerMetre, stands = item.kind === "figure" && !floating.has(item.figure);
  const lifted = (space.ground - (item.y + item.height / 2)) / unitsPerMetre;
  const depth = Number.isFinite(item.depth) ? item.depth : stands ? clamp(1.8 - Math.max(0, lifted) * .5, .5, 3) : item.floor ? 1.6 : ["area", "image"].includes(item.kind) ? -.35 : item.kind === "figure" ? -.2 : 0;
  return {x: toX(space, item.x), y: stands ? height / 2 + clamp(item.lift ?? 0, 0, 8) : (space.ground - item.y) / unitsPerMetre, z: depth, width, height, people: figures[item.figure]?.group === "people"};
}
/** Points of a truss or line in the room. */
export function linePoints(item, space) {
  const turned = (item.rotation ?? 0) * degree, points = item.arc ? arcPoints(item).map(([x, y]) => [item.x + x * Math.cos(turned) - y * Math.sin(turned), item.y + x * Math.sin(turned) + y * Math.cos(turned)]) : item.points ?? [];
  const z = Number.isFinite(item.depth) ? item.depth : 0;
  return points.map(([x, y]) => [toX(space, x), Math.max(0, (space.ground - y) / unitsPerMetre), z]);
}

/** Heads hang when they were set to it or when they are higher than a person can reach. */
export const isHanging = (place, tiltZero) => tiltZero < 0 || place.y > 1.7;

/**
 * Direction of the light. A head turns around the vertical: the position circle is seen from above, its lower edge
 * is the audience. Other lights keep the direction of the drawing; from the front they shine back onto the stage.
 */
export function lightDirection(item, value, place, hanging) {
  const unit = ([x, y, z]) => { const long = Math.hypot(x, y, z) || 1; return [x / long, y / long, z / long]; };
  if (item.moving) {
    const pan = value?.pan ?? 0, tilt = value?.tilt ?? 0, way = item.home + (item.flip ? pan : -pan), reach = Math.sin(tilt);
    return unit([Math.cos(way) * reach, (hanging ? -1 : 1) * Math.cos(tilt), Math.sin(way) * reach]);
  }
  if (item.away || item.kind === "blinder") return unit([Math.cos(item.home) * .25, -.3, 1]);
  const x = Math.cos(item.home), y = -Math.sin(item.home);
  if (item.kind === "lamp") return y <= 0 ? [0, -1, 0] : [0, 1, 0];
  if (place.z > 2.5) return unit([x * 2, 1.1 - place.y, 1 - place.z]);
  return unit([x, y, y < -.3 ? .3 : -.12]);
}

/** Where a beam ends: on the floor, on the back wall or in the air after `most` metres. */
export function beamEnd(place, [x, y, z], {wall = -1.2, most = 14} = {}) {
  let far = most, on = "air";
  if (y < -.02) { const reach = -place.y / y; if (reach < far) { far = reach; on = "floor"; } }
  if (z < -.02) { const reach = (wall - place.z) / z; if (reach > 0 && reach < far) { far = reach; on = "wall"; } }
  return {far: Math.max(.2, far), on, point: [place.x + x * far, place.y + y * far, place.z + z * far]};
}

/** Distance of the camera from `middle` at which the points are in the picture (wide: half height at 1 m). */
export function cameraDistance(points, {yaw, pitch, middle, wide, aspect}) {
  const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], side = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = [back[1] * side[2] - back[2] * side[1], back[2] * side[0] - back[0] * side[2], back[0] * side[1] - back[1] * side[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const needs = points.map(point => { const from = point.map((value, axis) => value - middle[axis]); return dot(from, back) + Math.max(Math.abs(dot(from, up)) / wide, Math.abs(dot(from, side)) / wide / aspect); }).sort((a, b) => a - b);
  return Math.max(5, needs[needs.length - 1 - (needs.length > 20 ? Math.floor(needs.length * .08) : 0)] ?? 12);
}

/** Light in the haze: bright in the middle, soft at the edge, fading with the distance. */
export const beamShader = {
  vertexShader: `varying float along; varying vec3 side; varying vec3 look;
    void main() { along = uv.y; vec4 at = modelViewMatrix * vec4(position, 1.0); side = normalize(normalMatrix * normal); look = normalize(-at.xyz); gl_Position = projectionMatrix * at; }`,
  // Bright in the middle, soft at the edge, fading with the distance.
  fragmentShader: `uniform vec3 color; uniform float level; uniform float fade; varying float along; varying vec3 side; varying vec3 look;
    void main() { float core = pow(abs(dot(normalize(side), normalize(look))), 1.7); float far = 1.0 - along; float light = core * level * mix(1.0 / (1.0 + far * 5.0), 0.0, smoothstep(1.0 - fade, 1.0, far)); gl_FragColor = vec4(color * light, light); }`
};

// Illustrative projection, based only on the active profile's named optical ranges.
export function previewOptics(map,mode,custom) {
  const result={shape:null,frost:0,iris:0,focus:null};
  for (const [key,value] of Object.entries(custom ?? {})) {
    const target=map?.custom?.[key], setting=target?.settings?.[value?.[0]];
    const channel=mode?.channels?.find(c=>c.id===target?.channel);
    if (!setting || !channel || !Number.isFinite(value[1])) continue;
    const range=channel.ranges?.find(r=>r.min===setting[0]);
    const feature=channel.function === "focus" ? "focus" : range?.function || channel.function;
    if (channelTopic(channel)==="gobo") {
      const tile=rangeTile("gobo",range?.name,value[0],range?.description);
      result.shape=tile.shape ?? null;
    } else if (["iris","focus","frost"].includes(feature)) {
      result[feature]=Math.max(0,Math.min(1,value[1]));
    }
  }
  return result;
}
