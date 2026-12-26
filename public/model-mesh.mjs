// The solid models as meshes for the 3D views, with a material that takes the light of the fixtures that meet it.
import {glowing, solid, tintTone, tones} from "./desk-models.mjs";

const parse = hex => [1, 3, 5].map(at => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2);
const kept = new Map();
/** One mesh shape per model and colour; real size, standing on 0. */
export function modelGeometry(THREE, key, color = null) {
  const id = `${key}|${color ?? ""}`;
  if (kept.has(id)) return kept.get(id);
  const {parts} = solid(key), tint = color ? tintTone(key) : null, position = [], normal = [], shade = [], glow = [];
  for (const {tone, cells} of parts) {
    const rgb = parse(tone === tint ? color : tones[tone] ?? "#888888"), shines = glowing.has(tone) ? 1 : 0;
    for (const {points, normals, faces} of cells) for (const face of faces) for (const index of face) { position.push(...points[index]); normal.push(...normals[index]); shade.push(...rgb); glow.push(shines); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(shade, 3));
  geometry.setAttribute("glow", new THREE.Float32BufferAttribute(glow, 1));
  geometry.userData.kept = true;
  if (kept.size > 120) { const [old, first] = kept.entries().next().value; kept.delete(old); first.dispose(); }
  kept.set(id, geometry);
  return geometry;
}

export const lampsPerModel = 8;
/** Light of the room plus up to eight beams, calculated for every point: a beam that only touches an arm lights the arm. */
export function litMaterial(THREE) {
  const list = make => Array.from({length: lampsPerModel}, make);
  return new THREE.ShaderMaterial({
    uniforms: {house: {value: .5}, lampAt: {value: list(() => new THREE.Vector3())}, lampWay: {value: list(() => new THREE.Vector3(0, -1, 0))}, lampColor: {value: list(() => new THREE.Vector3())}, lampEdge: {value: list(() => .9)}},
    side: THREE.DoubleSide,
    vertexShader: `attribute vec3 color; attribute float glow; varying vec3 tone; varying float shine; varying vec3 at; varying vec3 side; varying vec3 look;
      void main() { tone = color; shine = glow; vec4 world = modelMatrix * vec4(position, 1.0); at = world.xyz; side = normalize(mat3(modelMatrix) * normal); look = normalize(cameraPosition - at); gl_Position = projectionMatrix * viewMatrix * world; }`,
    fragmentShader: `uniform float house; uniform vec3 lampAt[${lampsPerModel}]; uniform vec3 lampWay[${lampsPerModel}]; uniform vec3 lampColor[${lampsPerModel}]; uniform float lampEdge[${lampsPerModel}];
      varying vec3 tone; varying float shine; varying vec3 at; varying vec3 side; varying vec3 look;
      void main() {
        vec3 n = normalize(side); if (dot(n, look) < 0.0) n = -n;
        vec3 light = vec3(0.09 + house * 0.3) * (0.75 + 0.25 * n.y) + vec3(house * 0.85) * max(0.0, dot(n, normalize(vec3(-0.35, 0.65, 0.75))));
        for (int i = 0; i < ${lampsPerModel}; i++) {
          vec3 way = at - lampAt[i]; float far = length(way); way /= max(far, 0.001);
          float cone = smoothstep(lampEdge[i] - 0.05, lampEdge[i] + 0.02, dot(way, lampWay[i]));
          float facing = max(0.0, dot(n, -way)), rim = pow(1.0 - abs(dot(n, look)), 3.0) * 0.35;
          light += lampColor[i] * cone * (facing + rim + 0.06) * 2.1 / (1.0 + far * 0.09);
        }
        vec3 color = tone * light + (light - min(light, 1.0)) * 0.05;
        color = mix(1.0 - exp(-color * 1.25), tone * (0.75 + house * 0.4), shine);
        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }`
  });
}
/** lamps: [{at, way, color, edge (cosine of half the opening)}]; the rest stays dark. */
export function lightModel(material, lamps, house) {
  const {lampAt, lampWay, lampColor, lampEdge} = material.uniforms;
  material.uniforms.house.value = house;
  for (let index = 0; index < lampsPerModel; index++) {
    const lamp = lamps[index];
    if (!lamp) { lampColor.value[index].set(0, 0, 0); continue; }
    lampAt.value[index].set(...lamp.at); lampWay.value[index].set(...lamp.way); lampColor.value[index].set(...lamp.color); lampEdge.value[index] = lamp.edge;
  }
}
