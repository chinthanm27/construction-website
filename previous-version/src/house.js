// The Maril Anugraha house, modelled in metres and assembled piece by piece.
// Everything is a pure function of `p` (0 = empty plot, 1 = handed over), so the
// build can be scrubbed in either direction by scroll.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSite } from './site.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (p, a, b) => clamp((p - a) / (b - a));
const outCubic = t => 1 - (1 - t) ** 3;
const outBack = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

// Small seeded random so the garden is identical on every visit
let seed = 7;
const rnd = (a = 0, b = 1) => {
  seed = (seed * 16807) % 2147483647;
  return a + (seed / 2147483647) * (b - a);
};

export const STAGES = [
  { at: 0.0, name: 'Site survey & planning', text: 'The plot is measured, the building is set out, and every wall exists on paper before it exists on the ground.' },
  { at: 0.1, name: 'Foundation & structural works', text: 'Footings and plinth go in first. Everything above depends on them.' },
  { at: 0.24, name: 'RCC framed construction', text: 'Reinforced concrete columns and slabs rise floor by floor to carry the load.' },
  { at: 0.42, name: 'Brickwork & masonry', text: 'Walls are laid course by course, leaving openings for each door and window.' },
  { at: 0.58, name: 'Roofing, electrical & plumbing', text: 'The roof closes. Conduits, water lines and the overhead tank are fitted before any plaster.' },
  { at: 0.7, name: 'Painting & finishing', text: 'Plaster, siding, timber, glass and paint turn a structure into a house.' },
  { at: 0.87, name: 'Final handover', text: 'Paving, planting and lights. The keys are yours.' },
];

export function createHouse(tex, small) {
  const root = new THREE.Group();
  const pieces = [];
  const linePos = [];
  const uP = { value: 0 };
  const uLift = { value: 0 };
  const uT = { value: 0 };

  const M = (color, roughness = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  // Scanned surface: `size` is how many metres one tile covers
  const T = (color, name, size, roughness, bump = 0, extra = {}) => {
    const m = M(color, roughness, { map: tex(name, size, true), ...extra });
    if (bump) { m.normalMap = tex(name + '_n', size, false); m.normalScale.setScalar(bump); }
    return m;
  };
  const mat = {
    concrete: T(0xb4b0a8, 'concrete', 2.4, 0.95, 0.9),
    slab: T(0xb4b0a8, 'concrete', 3.4, 0.9, 0.6),
    white: T(0xffffff, 'plaster', 3.2, 0.82, 0.55),
    siding: M(0x5d5a5c, 0.6, { normalMap: tex('concrete_n', 1.6, false) }),
    timber: T(0xd08a52, 'teak', 1.7, 0.55),
    door: T(0x9a4526, 'sapele', 1.1, 0.42),
    louvre: T(0x9a3a22, 'sapele', 0.8, 0.5),
    granite: T(0x4a4644, 'granite', 1.9, 0.32, 0.5),
    glass: M(0x0c1114, 0.05, { metalness: 0.2, envMapIntensity: 1.7, transparent: true, opacity: 0.72, emissive: 0xffb866, emissiveIntensity: 0 }),
    lamp: M(0xfff1d8, 0.6, { emissive: 0xffc98a, emissiveIntensity: 0.4 }),
    floor: T(0xe8c39a, 'teak', 2.6, 0.32),
    dark: M(0x2b2827, 0.5),
    linen: T(0xf4efe6, 'plaster', 0.7, 1, 1.4),
    rug: T(0x8f3320, 'concrete', 0.6, 1, 2),
    steel: M(0x8f8c88, 0.42, { metalness: 0.75 }),
    crane: M(0xefa51a, 0.45, { metalness: 0.1 }),
    water: M(0x2a8fc4, 0.35),
    wire: M(0xf2a51f, 0.45),
    car: M(0x8f2413, 0.22, { metalness: 0.35 }),
    leaf: M(0xffffff, 0.72, { side: THREE.DoubleSide }),
    palm: M(0x5d8a35, 0.55, { side: THREE.DoubleSide }),
    palmFar: M(0x5b7f3a, 0.8, { side: THREE.DoubleSide }),
    trunk: M(0xb5a792, 0.95, { map: tex('bark', 1, true, 1, 3), normalMap: tex('bark_n', 1, false, 1, 3) }),
    earth: M(0xffffff, 1),
    compound: T(0xd9cdbf, 'plaster', 3, 0.95, 0.9),
    paver: T(0xcfc6bb, 'concrete', 1, 0.9, 0.8),
    brick: T(0xffffff, 'concrete', 1, 0.95, 1.2),
    brickPlain: T(0xb5573a, 'concrete', 1, 0.95, 1),
    soilPlain: T(0xffffff, 'soil', 1, 1),
  };

  /* ---------- building blocks ---------- */

  // kind: grow (up from base), growx, growz, pop, drop, slide (from the front)
  function piece(obj, t0, t1, kind = 'grow', lvl = 0, t2 = null, t3 = null) {
    obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    root.add(obj);
    pieces.push({ obj, t0, t1, kind, lvl, t2, t3, x: obj.position.x, y: obj.position.y, z: obj.position.z });
    return obj;
  }

  // Lay textures in metres so a plank or a slab is always at true scale
  function metreUV(g, ox = 0, oy = 0) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i));
      U.setXY(i, (ax > 0.5 ? z : x) + ox, (ay > 0.5 ? z : y) + oy);
    }
    return g;
  }

  // Box given by its min and max corners
  function box(m, x0, x1, y0, y1, z0, z1, t0, t1, kind = 'grow', lvl = 0, lines = false) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const g = new THREE.BoxGeometry(w, h, d);
    metreUV(g, rnd(0, 5), rnd(0, 5));
    let px = (x0 + x1) / 2, pz = (z0 + z1) / 2;
    if (kind === 'growx') { g.translate(w / 2, h / 2, 0); px = x0; }
    else if (kind === 'growz') { g.translate(0, h / 2, d / 2); pz = z0; }
    else g.translate(0, h / 2, 0);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(px, y0, pz);
    if (lines) {
      const e = new THREE.EdgesGeometry(g).attributes.position;
      for (let i = 0; i < e.count; i++) linePos.push(e.getX(i) + px, e.getY(i) + y0, e.getZ(i) + pz);
    }
    return piece(mesh, t0, t1, kind, lvl);
  }

  // Straight bar between two points, used for the crane, scaffold and trunks
  const up = new THREE.Vector3(0, 1, 0);
  function bar(a, b, r, r2 = r, sides = 5) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(r2, r, d.length(), sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
    g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    return g;
  }

  /* ---------- walls: bricks first, then plaster over them ---------- */

  const bricks = [];
  const BL = 0.5, BH = 0.2, BT = 0.2;
  // Wall from a to b (axis aligned). Holes are [start, end, bottom, top] along the wall.
  function wall(ax, az, bx, bz, y, h, holes, lvl, t, tp) {
    const len = Math.hypot(bx - ax, bz - az), alongX = Math.abs(bx - ax) > 0.01;
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    const rows = Math.round(h / BH), rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const cy = r * rh + rh / 2;
      for (let s = r % 2 ? -BL / 2 : 0; s < len; s += BL) {
        let segs = [[Math.max(0, s), Math.min(len, s + BL)]];
        for (const [h0, h1, y0, y1] of holes) {
          if (cy < y0 || cy > y1) continue;
          segs = segs.flatMap(([a, b]) => b <= h0 || a >= h1 ? [[a, b]] : [[a, h0], [h1, b]].filter(q => q[1] - q[0] > 0.02));
        }
        for (const [a, b] of segs) {
          const c = (a + b) / 2;
          bricks.push({ x: ax + ux * c, y: y + r * rh, z: az + uz * c, w: b - a - 0.02, rot: alongX ? 0 : Math.PI / 2, t: t + (r / rows) * 0.1 + (c / len) * 0.018, lvl });
        }
      }
    }
    // Plaster panels, split around the openings
    const cuts = [...new Set([0, len, ...holes.flatMap(q => [q[0], q[1]])])].sort((a, b) => a - b);
    const T = 0.15;
    const panel = (a, b, y0, y1) => {
      if (b - a < 0.01 || y1 - y0 < 0.01) return;
      const p0 = [ax + ux * a, az + uz * a], p1 = [ax + ux * b, az + uz * b];
      const ex = alongX ? 0 : T, ez = alongX ? T : 0;
      box(mat.white, Math.min(p0[0], p1[0]) - ex, Math.max(p0[0], p1[0]) + ex, y + y0, y + y1, Math.min(p0[1], p1[1]) - ez, Math.max(p0[1], p1[1]) + ez, tp + (y0 / h) * 0.03, tp + 0.05 + (y1 / h) * 0.02, 'grow', lvl, true);
    };
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1], q = holes.find(o => o[0] <= a + 1e-6 && o[1] >= b - 1e-6);
      if (q) { panel(a, b, 0, q[2]); panel(a, b, q[3], h); } else panel(a, b, 0, h);
    }
  }

  function windowX(x0, x1, y0, y1, z, t, lvl, bars = 2, frame = mat.louvre) {
    const f = 0.07;
    box(mat.glass, x0, x1, y0, y1, z - 0.02, z + 0.02, t, t + 0.03, 'pop', lvl);
    for (let i = 0; i <= bars; i++) {
      const x = x0 + ((x1 - x0 - f) * i) / bars;
      box(frame, x, x + f, y0, y1, z - 0.07, z + 0.07, t, t + 0.03, 'grow', lvl);
    }
    for (const y of [y0, y1 - f, y0 + (y1 - y0) * 0.68]) box(frame, x0, x1, y, y + f, z - 0.065, z + 0.065, t, t + 0.03, 'growx', lvl);
  }
  function windowZ(z0, z1, y0, y1, x, t, lvl) {
    const f = 0.07;
    box(mat.glass, x - 0.02, x + 0.02, y0, y1, z0, z1, t, t + 0.03, 'pop', lvl);
    for (const z of [z0, (z0 + z1 - f) / 2, z1 - f]) box(mat.louvre, x - 0.07, x + 0.07, y0, y1, z, z + f, t, t + 0.03, 'grow', lvl);
    for (const y of [y0, y1 - f]) box(mat.louvre, x - 0.065, x + 0.065, y, y + f, z0, z1, t, t + 0.03, 'growz', lvl);
  }
  // Lap siding on a front-facing wall
  function siding(x0, x1, y0, y1, z, t, lvl) {
    const n = Math.round((y1 - y0) / 0.24), h = (y1 - y0) / n;
    for (let i = 0; i < n; i++) box(mat.siding, x0, x1, y0 + i * h, y0 + i * h + h - 0.035, z, z + 0.07, t + i * 0.004, t + 0.03 + i * 0.004, 'growx', lvl);
  }

  /* ---------- 0. plot and setting out ---------- */

  const plot = new THREE.Mesh(new THREE.BoxGeometry(24, 0.5, 25), mat.earth);
  plot.position.set(0, -0.26, 1.5);
  metreUV(plot.geometry);
  const uGrass = { value: 0 };
  mat.earth.map = tex('soil', 3.2, true);
  mat.earth.onBeforeCompile = sh => {
    sh.uniforms.uGrass = uGrass; sh.uniforms.gMap = { value: tex('grass', 3, true) };
    sh.fragmentShader = 'uniform float uGrass; uniform sampler2D gMap;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      vec3 so = texture2D(map, vMapUv).rgb * (.75 + .6 * texture2D(map, vMapUv * .23).r) * 1.55;
      vec3 gr = texture2D(gMap, vMapUv * 1.05).rgb * vec3(.44, .9, .32) * 1.3;
      float ns = texture2D(gMap, vMapUv * .11).g + texture2D(gMap, vMapUv * .5).r * .4;
      diffuseColor.rgb *= mix(so, gr, smoothstep(0., .12, uGrass * 1.3 - ns));`);
  };
  plot.receiveShadow = true;
  root.add(plot);

  for (const [x, z] of [[-7.6, -5.8], [7.2, -5.8], [-7.6, 5.8], [7.2, 5.8], [-1.6, 5.8], [-1.6, -5.8]]) {
    const s = piece(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1).translate(0, 0.45, 0), mat.timber), 0.01, 0.06, 'drop');
    pieces.at(-1).t2 = 0.28; pieces.at(-1).t3 = 0.31;
    s.castShadow = true;
  }

  /* ---------- 1. foundation ---------- */

  const G = 0.5, F1 = 3.5, F1T = 3.72, F2 = 6.5, F2T = 6.72, F3 = 9.0;
  const cols = [[-6.7, -4.9], [-6.7, 0], [-6.7, 4.8], [-1.6, -4.9], [-1.6, 0], [-1.6, 4.8], [-1.6, 2.3], [2.4, -4.9], [2.4, -1.2], [2.4, 2.3], [6.3, -4.9], [6.3, -1.2], [6.3, 2.3]];
  cols.forEach(([x, z], i) => {
    const t = 0.1 + i * 0.004;
    box(mat.concrete, x - 0.6, x + 0.6, 0, 0.2, z - 0.6, z + 0.6, t, t + 0.03, 'grow');
    Object.assign(pieces.at(-1), { t2: 0.7, t3: 0.74 }); // backfilled
  });
  // plinth beams, then the plinth itself
  for (const z of [-4.9, 0, 2.3]) box(mat.concrete, -6.8, 6.4, 0.12, 0.42, z - 0.15, z + 0.15, 0.15, 0.185, 'growx');
  for (const x of [-6.7, -1.6, 2.4, 6.3]) box(mat.concrete, x - 0.15, x + 0.15, 0.12, 0.42, -4.9, x < 0 ? 4.8 : 2.3, 0.165, 0.2, 'growz');
  box(mat.slab, -6.95, 6.55, 0, G, -5.15, 2.55, 0.195, 0.235, 'grow', 0, true);
  box(mat.slab, -6.95, -1.45, 0, 0.18, 2.55, 5.05, 0.2, 0.24, 'grow', 0, true);

  /* ---------- 2. RCC frame ---------- */

  cols.forEach(([x, z], i) => {
    const y0 = z > 3 ? 0.18 : G, t = 0.24 + i * 0.0025;
    box(mat.slab, x - 0.12, x + 0.12, y0, F1, z - 0.12, z + 0.12, t, t + 0.035, 'grow');
  });
  box(mat.slab, -6.95, -1.45, F1, F1T, -5.15, 5.05, 0.3, 0.335, 'drop', 1, true);
  box(mat.slab, -1.45, 6.55, F1, F1T, -5.15, 2.55, 0.31, 0.345, 'drop', 1, true);
  box(mat.slab, -1.45, 7.9, F1, F1 + 0.18, 2.55, 4.9, 0.32, 0.355, 'drop', 1, true);
  for (const [x, z] of [[-5.3, -4.9], [1.3, -4.9], [-5.3, 3.2], [1.3, 3.2], [-5.3, -0.8], [6.3, -4.9], [6.3, 1.2], [1.3, 1.2]])
    box(mat.concrete, x - 0.12, x + 0.12, F1T, F2, z - 0.12, z + 0.12, 0.345, 0.375, 'grow', 1);
  box(mat.slab, -5.6, 1.6, F2, F2T, -5.15, 3.7, 0.37, 0.4, 'drop', 1, true);
  for (const [x, z] of [[-4.1, -4.9], [1, -4.9], [-4.1, 1.4], [1, 1.4]])
    box(mat.concrete, x - 0.12, x + 0.12, F2T, F3, z - 0.12, z + 0.12, 0.395, 0.42, 'grow', 1);

  /* ---------- 3. walls (bricks, then plaster at 0.70+) ---------- */

  const H1 = F1 - G, H2 = F2 - F1T, H3 = F3 - F2T;
  // ground floor
  wall(-1.6, 2.3, 6.3, 2.3, G, H1, [[1.5, 2.8, 0, 2.35], [4.4, 6.6, 0.75, 2.4]], 0, 0.42, 0.72);
  wall(-6.7, -4.9, 6.3, -4.9, G, H1, [[1.4, 3.2, 0.9, 2.3], [8.6, 10.8, 1.0, 2.3]], 0, 0.42, 0.7);
  wall(6.3, -4.9, 6.3, 2.3, G, H1, [[4.0, 6.0, 0.8, 2.3]], 0, 0.425, 0.71);
  wall(-6.7, -4.9, -6.7, 4.8, G, H1, [[1.3, 3.1, 0.9, 2.3]], 0, 0.425, 0.71);
  wall(-1.6, -4.9, -1.6, 4.8, G, H1, [[2.8, 3.9, 0, 2.2]], 0, 0.43, 0.71);
  wall(-6.7, 0, -1.6, 0, G, H1, [], 0, 0.43, 0.71);
  wall(2.4, -4.9, 2.4, -1.2, G, H1, [[1.6, 2.8, 0, 2.2]], 0, 0.435, 0.71);
  // first floor
  wall(-5.3, 3.2, 1.3, 3.2, F1T, H2, [], 1, 0.45, 0.73);
  wall(-5.3, -4.9, -5.3, 3.2, F1T, H2, [[3, 5, 0.8, 2.1]], 1, 0.45, 0.73);
  wall(1.3, 1.2, 1.3, 3.2, F1T, H2, [], 1, 0.455, 0.73);
  wall(-5.3, -4.9, 6.3, -4.9, F1T, H2, [[2, 4, 0.8, 2.1], [8, 10, 0.8, 2.1]], 1, 0.45, 0.72);
  wall(1.3, 1.2, 6.3, 1.2, F1T, H2, [], 1, 0.455, 0.735);
  wall(6.3, -4.9, 6.3, 1.2, F1T, H2, [[2, 4, 0.8, 2.1]], 1, 0.455, 0.73);
  // second floor
  wall(-4.1, 0.6, 1, 0.6, F2T, H3, [[1.7, 3.0, 0, 1.9], [3.4, 4.6, 0.3, 1.9]], 1, 0.475, 0.74);
  wall(-4.1, -4.9, -4.1, 1.4, F2T, H3, [], 1, 0.475, 0.74);
  wall(1, -4.9, 1, 1.4, F2T, H3, [[2, 3.6, 0.8, 1.8]], 1, 0.475, 0.74);
  wall(-4.1, -4.9, 1, -4.9, F2T, H3, [], 1, 0.475, 0.74);

  // Instanced bricks, animated on the GPU
  {
    const g = new THREE.BoxGeometry(1, BH - 0.02, BT).translate(0, BH / 2, 0);
    const n = bricks.length, aT = new Float32Array(n), aL = new Float32Array(n);
    const im = new THREE.InstancedMesh(g, mat.brick, n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    bricks.forEach((b, i) => {
      m4.compose(new THREE.Vector3(b.x, b.y, b.z), q.setFromAxisAngle(up, b.rot), new THREE.Vector3(b.w, 1, 1));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, c.setHSL(0.025 + rnd(0, 0.02), 0.45 + rnd(0, 0.15), 0.33 + rnd(0, 0.14)));
      aT[i] = b.t; aL[i] = b.lvl;
    });
    animateInstances(im, aT, aL, 0.022, 5);
    root.add(im);
    root.userData.bricks = im;
  }

  function animateInstances(im, aT, aL, dur, fall, wind = 0) {
    im.geometry.setAttribute('aT', new THREE.InstancedBufferAttribute(aT, 1));
    im.geometry.setAttribute('aL', new THREE.InstancedBufferAttribute(aL, 1));
    im.castShadow = im.receiveShadow = true;
    im.frustumCulled = false;
    const patch = shader => {
      shader.uniforms.uT = uT; shader.uniforms.uP = uP; shader.uniforms.uLift = uLift;
      shader.vertexShader = 'attribute float aT; attribute float aL; uniform float uP; uniform float uLift; uniform float uT;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float k = clamp((uP - aT) / ${dur.toFixed(4)}, 0., 1.);
         k = 1. - pow(1. - k, 3.);
         ${wind ? `transformed.xz += sin(uT * 1.9 + instanceMatrix[3].x * .9 + instanceMatrix[3].z * .7) * ${wind.toFixed(3)} * .22 * max(transformed.y, 0.);` : ''}
         transformed *= min(k * 1.6, 1.);
         transformed.y += (1. - k) * ${fall.toFixed(2)} + aL * uLift;`);
    };
    const key = () => `inst${dur}_${fall}_${wind}`;
    im.material.onBeforeCompile = patch;
    im.material.customProgramCacheKey = key;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = patch;
    depth.customProgramCacheKey = () => key() + 'd';
    im.customDepthMaterial = depth;
  }

  /* ---------- 4. roof, electrical, plumbing ---------- */

  box(mat.slab, 1.0, 6.7, F2, F2T, -5.15, 1.75, 0.585, 0.62, 'drop', 1, true);
  box(mat.slab, -4.4, 1.35, F3, F3 + 0.24, -5.15, 1.9, 0.6, 0.635, 'drop', 1, true);
  {
    const tank = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 24).translate(0, 0.85, 0), mat.dark);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.7, 0.22, 24).translate(0, 1.6, 0), mat.dark);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 1.8).translate(0, 0.1, 0), mat.concrete);
    tank.add(body, lid, base);
    tank.position.set(4.6, F2T, -3.2);
    piece(tank, 0.63, 0.67, 'drop', 1);
  }
  const pipes = [];
  function pipe(m, pts, t0, t1, lvl = 0) {
    const path = new THREE.CurvePath();
    for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...pts[i]), new THREE.Vector3(...pts[i + 1])));
    const g = new THREE.TubeGeometry(path, pts.length * 14, 0.035, 6);
    const o = new THREE.Mesh(g, m);
    root.add(o);
    pipes.push({ o, t0, t1, n: g.index.count, lvl });
  }
  const zf = 2.42, xr = 6.42;
  pipe(mat.wire, [[-1.2, 3.3, zf], [6.2, 3.3, zf]], 0.6, 0.64);
  pipe(mat.wire, [[1.9, 3.3, zf], [1.9, 1.5, zf]], 0.63, 0.65);
  pipe(mat.wire, [[5.6, 3.3, zf], [5.6, 1.2, zf]], 0.635, 0.655);
  pipe(mat.wire, [[-5, 6.2, 3.32], [1.1, 6.2, 3.32], [1.1, 4.4, 3.32]], 0.61, 0.65, 1);
  pipe(mat.wire, [[-4, 6.2, 3.32], [-4, 4.6, 3.32]], 0.63, 0.65, 1);
  pipe(mat.wire, [[-2, 6.2, 3.32], [-2, 5, 3.32]], 0.635, 0.655, 1);
  pipe(mat.water, [[xr, 6.4, -2.6], [xr, 0.7, -2.6], [xr, 0.7, 2.0]], 0.62, 0.67);
  pipe(mat.water, [[xr, 3.0, -2.6], [xr, 3.0, -4.4], [xr, 0.7, -4.4]], 0.64, 0.68);
  pipe(mat.water, [[1.7, 6.3, 1.32], [6.1, 6.3, 1.32], [6.1, 4.4, 1.32]], 0.63, 0.67, 1);
  pipe(mat.water, [[-1.3, 0.8, zf], [-0.5, 0.8, zf], [-0.5, 2.6, zf]], 0.65, 0.68);

  /* ---------- 5. finishing ---------- */

  // garage portal
  box(mat.white, -7.05, -6.45, 0.05, 3.9, 4.6, 5.45, 0.74, 0.78, 'grow', 0, true);
  box(mat.white, -2.65, -1.35, 0.05, 3.9, 4.6, 5.45, 0.745, 0.785, 'grow', 0, true);
  box(mat.white, -7.05, -1.35, 3.1, 3.9, 4.6, 5.45, 0.76, 0.79, 'growx', 1, true);
  for (let i = 0; i < 13; i++) box(mat.louvre, -6.45, -2.65, 0.32 + i * 0.212, 0.44 + i * 0.212, 4.95, 5.05, 0.79 + i * 0.002, 0.82 + i * 0.002, 'growx');
  // first-floor framed volume with siding
  box(mat.white, -5.75, -5.2, F1T, F2T + 0.28, 3.0, 4.15, 0.75, 0.785, 'grow', 1, true);
  box(mat.white, 1.15, 1.7, F1T, F2T + 0.28, 3.0, 4.15, 0.755, 0.79, 'grow', 1, true);
  box(mat.white, -5.75, 1.7, F2 - 0.15, F2T + 0.28, 3.0, 4.15, 0.77, 0.8, 'growx', 1, true);
  siding(-5.2, 1.15, 4.0, 6.35, 3.36, 0.775, 1);
  // right wing: siding parapet, planter, timber screen
  box(mat.white, 1.7, 6.6, F1T, 5.15, 2.2, 2.4, 0.75, 0.78, 'grow', 1, true);
  siding(1.72, 6.5, 3.85, 5.1, 2.4, 0.785, 1);
  box(mat.white, 6.35, 6.9, F1T, 5.6, -5.05, 2.55, 0.76, 0.79, 'grow', 1, true);
  box(mat.white, 3.0, 5.7, 4.35, 5.0, 2.4, 3.05, 0.8, 0.825, 'pop', 1, true);
  for (let i = 0; i < 7; i++) box(mat.timber, 1.75, 6.3, 4.6 + i * 0.27, 4.6 + i * 0.27 + 0.24, 1.35, 1.43, 0.8 + i * 0.003, 0.83 + i * 0.003, 'growx', 1);
  // second-floor portal
  box(mat.white, -4.55, -3.95, F2T, F3 + 0.4, 0.6, 2.35, 0.765, 0.8, 'grow', 1, true);
  box(mat.white, 0.95, 1.5, F2T, F3 + 0.4, 0.6, 2.35, 0.77, 0.805, 'grow', 1, true);
  box(mat.white, -4.55, 1.5, F3 - 0.1, F3 + 0.4, 0.6, 2.35, 0.785, 0.815, 'growx', 1, true);
  siding(-3.95, -2.6, F2T, F3 - 0.12, 0.8, 0.79, 1);
  box(mat.white, -2.6, 0.95, F2T, F2T + 0.75, 2.05, 2.25, 0.79, 0.82, 'grow', 1, true);
  // fascia on the porch canopy
  box(mat.white, -1.35, 8.0, F1 - 0.04, F1 + 0.26, 4.8, 5.0, 0.78, 0.81, 'growx', 1);
  box(mat.white, 7.8, 8.0, F1 - 0.04, F1 + 0.26, 2.4, 5.0, 0.79, 0.82, 'growz', 1);
  // porch: granite steps, timber pier, door
  box(mat.granite, -1.35, 4.6, 0, 0.5, 2.55, 4.1, 0.8, 0.82, 'grow', 0, true);
  box(mat.granite, -1.35, 4.6, 0, 0.33, 4.1, 4.5, 0.81, 0.83, 'grow');
  box(mat.granite, -1.35, 4.6, 0, 0.17, 4.5, 4.9, 0.815, 0.835, 'grow');
  box(mat.white, 5.7, 6.15, 0, F1, 3.9, 4.35, 0.76, 0.8, 'grow', 0, true);
  box(mat.timber, 5.05, 5.5, 0.1, F1, 2.45, 2.9, 0.81, 0.84, 'grow', 0);
  const door = new THREE.Group();
  {
    const add = (m, w, h, d, x, y, z) => { const o = new THREE.Mesh(metreUV(new THREE.BoxGeometry(w, h, d)), m); o.position.set(x, y, z); door.add(o); };
    add(mat.door, 1.3, 2.35, 0.09, 0.65, 1.175, 0);
    for (let i = 0; i < 9; i++) add(mat.dark, 0.26, 0.06, 0.1, 0.95, 0.53 + i * 0.16, 0);
    add(mat.steel, 0.045, 1.0, 0.05, 0.14, 1.2, 0.09);
    door.position.set(-0.1, G, 2.3);
    piece(door, 0.83, 0.86, 'grow');
  }
  // door frame
  box(mat.timber, -0.18, -0.1, G, G + 2.43, 2.12, 2.48, 0.825, 0.85, 'grow'); box(mat.timber, 1.2, 1.28, G, G + 2.43, 2.12, 2.48, 0.825, 0.85, 'grow'); box(mat.timber, -0.18, 1.28, G + 2.35, G + 2.43, 2.12, 2.48, 0.83, 0.85, 'growx');
  windowX(2.8, 5.0, G + 0.75, G + 2.4, 2.32, 0.83, 0);
  windowX(-5.3, -3.5, G + 0.9, G + 2.3, -4.92, 0.83, 0);
  windowX(1.9, 4.1, G + 1.0, G + 2.3, -4.92, 0.83, 0);
  windowZ(-0.9, 1.1, G + 0.8, G + 2.3, 6.32, 0.83, 0);
  windowZ(-3.6, -1.8, G + 0.9, G + 2.3, -6.72, 0.83, 0);
  windowZ(-1.9, 0.1, F1T + 0.8, F1T + 2.1, -5.32, 0.835, 1);
  windowZ(-2.9, -0.9, F1T + 0.8, F1T + 2.1, 6.32, 0.835, 1);
  windowX(-3.3, -1.3, F1T + 0.8, F1T + 2.1, -4.92, 0.835, 1);
  windowX(2.7, 4.7, F1T + 0.8, F1T + 2.1, -4.92, 0.835, 1);
  windowX(-2.4, -1.1, F2T, F2T + 1.9, 0.62, 0.84, 1);
  windowX(-0.7, 0.5, F2T + 0.3, F2T + 1.9, 0.62, 0.84, 1);
  windowZ(-2.9, -1.3, F2T + 0.8, F2T + 1.8, 1.02, 0.84, 1);
  // downlights under canopies
  for (const [x, y, z] of [[-0.6, F1 - 0.05, 4], [1.6, F1 - 0.05, 4], [3.8, F1 - 0.05, 4], [6.8, F1 - 0.05, 4], [-2.2, F3 - 0.14, 1.4], [-0.8, F3 - 0.14, 1.4], [0.4, F3 - 0.14, 1.4], [-4.4, F2 - 0.18, 3.75], [-2, F2 - 0.18, 3.75], [0.4, F2 - 0.18, 3.75], [-5.6, 3.06, 5.2], [-4.5, 3.06, 5.2], [-3.4, 3.06, 5.2]])
    piece(place(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12), mat.lamp), x, y, z), 0.86, 0.88, 'pop', 1);

  function place(o, x, y, z) { o.position.set(x, y, z); return o; }

  /* ---------- interior (seen when the upper floors lift away) ---------- */

  const F = G + 0.03;
  box(mat.floor, -1.45, 6.15, G, F, -4.75, 2.15, 0.83, 0.86, 'growx');
  box(mat.floor, -6.55, -1.75, G, F, -4.75, -0.15, 0.83, 0.86, 'growx');
  const furn = (m, x0, x1, y0, y1, z0, z1, t = 0.88) => box(m, x0, x1, F + y0, F + y1, z0, z1, t, t + 0.03, 'pop');
  // living
  furn(mat.rug, -0.4, 2.6, 0, 0.03, -1.9, 0.5, 0.87);
  // Scanned furniture: [file, x, y, z, turn, scale, appears at]
  const MODELS = [
    ['sofa_03', -0.75, F, -0.6, Math.PI / 2, 1, 0.885], ['sofa_03', 0.9, F, -2.75, 0, 0.92, 0.89], ['modern_coffee_table_01', 0.9, F, -0.7, 0, 1.15, 0.895],
    ['modern_arm_chair_01', -2.4, F, -1.2, -2.2, 0.95, 0.9], ['dining_table', 4.5, F, 0.5, 0, 0.8, 0.885],
    ['dining_chair_02', 4.05, F, -0.35, 0, 1, 0.89], ['dining_chair_02', 4.95, F, -0.35, 0, 1, 0.892], ['dining_chair_02', 4.05, F, 1.35, Math.PI, 1, 0.894], ['dining_chair_02', 4.95, F, 1.35, Math.PI, 1, 0.896],
    ['modern_arm_chair_01', 2.6, G, 3.2, 0.25, 0.95, 0.895], ['modern_arm_chair_01', 3.85, G, 3.2, -0.25, 0.95, 0.9],
    ['potted_plant_04', -0.75, G, 3.0, 0, 3.2, 0.9], ['potted_plant_04', 1.75, G, 2.9, 1, 3.2, 0.902], ['potted_plant_04', 2.05, F, 1.85, 2, 3.6, 0.904],
    ['cement_bag', 7.9, 0, 6.9, 0.3, 1.1, 0.3, 0.7], ['cement_bag', 7.9, 0.2, 6.9, 0.6, 1.1, 0.305, 0.7], ['cement_bag', 7.3, 0, 7.0, 1.9, 1.1, 0.31, 0.7],
  ];
  function addModels(lib) {
    for (const [name, x, y, z, turn, sc, t, gone] of MODELS) {
      if (!lib[name]) continue;
      const g = new THREE.Group(), o = lib[name].clone();
      o.scale.multiplyScalar(sc); o.rotation.y = turn; g.add(o); g.position.set(x, y, z);
      piece(g, t, t + 0.03, 'pop');
      if (gone) Object.assign(pieces.at(-1), { t2: gone, t3: gone + 0.03 });
    }
  }
  furn(mat.dark, 2.6, 2.95, 0, 0.45, -0.9, 1.4); furn(mat.granite, 2.82, 2.88, 0.7, 1.6, -0.6, 1.1, 0.9);
  // dining and kitchen
  furn(mat.siding, 2.6, 6.1, 0, 0.86, -4.7, -4.1); furn(mat.granite, 2.6, 6.1, 0.86, 0.92, -4.7, -4.05, 0.89);
  furn(mat.siding, 5.55, 6.1, 0, 0.86, -4.1, -1.6); furn(mat.granite, 5.5, 6.1, 0.86, 0.92, -4.1, -1.6, 0.89);
  furn(mat.white, 3.3, 4.8, 0, 0.9, -2.9, -2.2); furn(mat.timber, 3.2, 4.9, 0.9, 0.97, -3.0, -2.1, 0.89);
  // bedroom
  furn(mat.timber, -5.4, -3.2, 0.1, 0.35, -4.6, -2.2); furn(mat.linen, -5.3, -3.3, 0.35, 0.6, -4.5, -2.25, 0.89);
  furn(mat.rug, -5.32, -3.28, 0.5, 0.63, -3.2, -2.23, 0.9); furn(mat.timber, -5.5, -3.1, 0.1, 1.2, -4.72, -4.6);
  for (const x of [-4.95, -3.75]) furn(mat.white, x - 0.35, x + 0.35, 0.6, 0.74, -4.4, -3.95, 0.9);
  furn(mat.timber, -6.5, -5.95, 0, 2.2, -1.9, -0.25); 
  // pendant lamps
  for (const [x, z] of [[3.6, -2.5], [4.5, -2.5], [1.1, -0.6], [4.5, 0.5]])
    piece(place(new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), mat.lamp), x, F + 2.05, z), 0.9, 0.93, 'pop');

  // car behind the louvres
  {
    const car = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(-1.9, 0.35); s.lineTo(1.95, 0.35); s.quadraticCurveTo(2.05, 0.75, 1.85, 0.85); s.lineTo(1.0, 0.98); s.quadraticCurveTo(0.5, 1.5, 0.0, 1.5); s.lineTo(-1.0, 1.5); s.quadraticCurveTo(-1.6, 1.45, -1.85, 0.95); s.lineTo(-1.9, 0.35);
    const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3 }).translate(0, 0, -0.75), mat.car);
    car.add(b);
    for (const x of [-1.2, 1.2]) for (const z of [-0.78, 0.78]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 20).rotateX(Math.PI / 2), mat.granite); w.position.set(x, 0.36, z); car.add(w); }
    car.position.set(-4.4, 0.18, 2.6);
    piece(car, 0.88, 0.94, 'slide');
  }

  /* ---------- 6. garden and handover ---------- */

  // stone pavers with grass joints
  {
    const list = [];
    for (let r = 0; r < 11; r++) for (let x = -10.8; x < 10.8; x += 1.75) {
      const px = x + (r % 2) * 0.87, z = 5.95 + r * 0.7;
      if (px < 10.8) list.push([px, z]);
    }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.07, 0.48).translate(0, 0.03, 0), mat.paver, list.length);
    const m4 = new THREE.Matrix4();
    list.forEach(([x, z], i) => im.setMatrixAt(i, m4.makeTranslation(x, 0, z)));
    animateInstances(im, new Float32Array(list.map(([x, z]) => 0.87 + (z - 6) * 0.004 + Math.abs(x) * 0.002)), new Float32Array(list.length), 0.025, 1.2);
    root.add(im);
  }
  // compound wall
  box(mat.compound, -11.8, -11.55, 0, 1.7, -10.8, 9.5, 0.84, 0.88, 'growz');
  box(mat.compound, 11.55, 11.8, 0, 1.7, -10.8, 9.5, 0.84, 0.88, 'growz');
  box(mat.compound, -11.8, 11.8, 0, 1.7, -10.95, -10.7, 0.84, 0.88, 'growx');

  // A tuft of folded leaves, lit as if it were a soft round mass
  function leafCluster() {
    const pos = [], nor = [], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < 16; i++) {
      v.set(rnd(-1, 1), rnd(-0.8, 1), rnd(-1, 1)).normalize();
      a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).cross(v).normalize(); b.crossVectors(v, a).addScaledVector(v, 0.5).normalize();
      const c = v.clone().multiplyScalar(rnd(0.45, 0.95)), L = rnd(0.55, 0.85), w = L * 0.3;
      const tip = c.clone().addScaledVector(b, L), mid = c.clone().addScaledVector(b, L * 0.45).addScaledVector(v, -0.07);
      const l = c.clone().addScaledVector(b, L * 0.45).addScaledVector(a, w), r = c.clone().addScaledVector(b, L * 0.45).addScaledVector(a, -w);
      for (const q of [c, l, mid, l, tip, mid, c, mid, r, mid, tip, r]) { pos.push(q.x, q.y, q.z); nor.push(v.x, v.y + 0.35, v.z); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
  }

  // leaves: hanging creepers, hedges, planter and the flowering bonsai
  {
    const pts = [];
    const strand = (x, y, z, len, lvl) => { for (let d = 0; d < len; d += 0.13) pts.push([x + rnd(-0.1, 0.1), y - d, z + rnd(-0.06, 0.1), rnd(0.13, 0.22), lvl]); };
    for (let x = -4.4; x < 0.6; x += 0.13) strand(x, 4.0 + rnd(-0.05, 0.1), 5.5 - (x > -1.35 ? 0.4 : 0), rnd(0.15, 0.95) * (0.5 + 0.5 * Math.sin((x + 5) * 0.6)), 1);
    for (let x = 2.2; x < 6.8; x += 0.14) strand(x, F2T + 0.12, 1.8, rnd(0.1, 0.6), 1);
    for (let x = 3.1; x < 5.65; x += 0.11) for (let k = 0; k < 3; k++) pts.push([x, 5.05 + rnd(0, 0.45), 2.72 + rnd(-0.2, 0.2), rnd(0.12, 0.2), 1]);
    const clump = (cx, cz, r, n, h) => { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), q = Math.sqrt(rnd()) * r; pts.push([cx + Math.cos(a) * q, rnd(0.08, h) * (1 - (q / r) * 0.5), cz + Math.sin(a) * q, rnd(0.14, 0.27), 0]); } };
    clump(-3.9, 5.9, 1.4, 60, 0.6); clump(6.9, 4.6, 1.1, 55, 0.7); clump(-8.9, 4.5, 1.2, 45, 0.9); clump(9.7, 3.0, 1.3, 50, 1.0); clump(-10.3, -2, 1.1, 40, 1); clump(10.2, -3, 1.1, 40, 1.1); clump(-9, 8.5, 0.9, 25, 0.6);
    for (let i = 0; i < 55; i++) { const a = rnd(0, 6.283), e = rnd(-0.4, 1); pts.push([-3.7 + Math.cos(a) * 0.95 * Math.sqrt(1 - e * e * 0.6), 1.75 + e * 0.5, 6.1 + Math.sin(a) * 0.7, rnd(0.16, 0.28), 0]); }
    const im = new THREE.InstancedMesh(leafCluster(), mat.leaf, pts.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    pts.forEach(([x, y, z, s], i) => {
      m4.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, rnd(0, 6)), new THREE.Vector3(s, s, s));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, i > pts.length - 56 && rnd() > 0.55 ? c.setHSL(rnd(0.95, 0.99), 0.75, 0.42) : c.setHSL(rnd(0.22, 0.29), rnd(0.4, 0.6), rnd(0.16, 0.3)));
    });
    animateInstances(im, new Float32Array(pts.map(() => 0.88 + rnd(0, 0.07))), new Float32Array(pts.map(p => p[4])), 0.05, 0, 0.5);
    root.add(im);
    piece(new THREE.Mesh(mergeGeometries([bar([-3.7, 0, 6.1], [-3.5, 0.8, 6.1], 0.14, 0.1), bar([-3.5, 0.8, 6.1], [-3.95, 1.6, 6.05], 0.1, 0.05), bar([-3.5, 0.8, 6.1], [-3.2, 1.6, 6.2], 0.08, 0.04)]), mat.trunk), 0.87, 0.91, 'grow');
  }

  // coconut palms
  const crowns = [];
  function frondGeometry(n, wide = 1) {
    const pos = [], L = 3.3;
    const pt = t => [0, 0.75 * Math.sin(t * 2.1) - 1.75 * t * t, t * L];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.4) / n, a = pt(t), b = pt(t + (0.55 * wide) / n), w = 0.95 * Math.sin(Math.PI * (0.14 + t * 0.8)) + 0.06, dr = 0.3 + rnd(0, 0.3);
      for (const s of [-1, 1]) {
        const m = [a[0] + s * w * 0.55, a[1] - 0.12 * w, a[2] + 0.26], e = [a[0] + s * w * 0.95, a[1] - dr * w - 0.12, a[2] + 0.46], m2 = [m[0], m[1] - 0.01, m[2] + 0.055];
        pos.push(...a, ...b, ...m, ...b, ...m2, ...m, ...m, ...m2, ...e);
      }
      const c = pt(t + 0.06);
      pos.push(a[0] - 0.035, a[1], a[2], a[0] + 0.035, a[1], a[2], ...c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }
  const frond = frondGeometry(small ? 22 : 34);
  const crownOf = (f0, count) => mergeGeometries(Array.from({ length: count }, (_, i) => {
    const f = f0.clone(); f.rotateX(rnd(-0.8, 0.35)); f.rotateY((i / count) * Math.PI * 2 + rnd(-0.15, 0.15)); return f;
  }));
  for (const [x, z, h, t] of [[10.3, -5, 9.6, 0.88], [-7.9, -8, 10.5, 0.885], [9.4, 1.2, 8.8, 0.89], [8.4, -8.2, 11, 0.895], [1.5, -9, 11.8, 0.9], [-3.5, -9.4, 12.4, 0.905]]) {
    const g = new THREE.Group(), lean = rnd(-0.9, 0.9), seg = [];
    const at = k => [lean * k * k, h * k, lean * 0.4 * k * k];
    for (let i = 0; i < 6; i++) seg.push(bar(at(i / 6), at((i + 1) / 6), 0.2 - i * 0.015, 0.185 - i * 0.015, 11));
    g.add(new THREE.Mesh(mergeGeometries(seg), mat.trunk));
    const crown = new THREE.Mesh(crownOf(frond, 21), mat.palm);
    crown.position.set(...at(1));
    g.add(crown);
    for (let i = 0; i < 5; i++) { const n = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), mat.trunk); const a = i * 1.26; n.position.set(at(1)[0] + Math.cos(a) * 0.26, h - 0.2, at(1)[2] + Math.sin(a) * 0.26); g.add(n); }
    g.position.set(x, 0, z);
    crowns.push({ o: crown, s: rnd(0, 6) });
    piece(g, t, t + 0.05, 'pop');
  }

  /* ---------- temporary works: scaffold and tower crane ---------- */

  {
    const g = [];
    for (let x = -7.6; x <= 8.4; x += 2) for (const z of [5.9, 6.8]) g.push(bar([x, 0, z], [x, 9, z], 0.045));
    for (let y = 1.8; y <= 9; y += 1.8) {
      for (const z of [5.9, 6.8]) g.push(bar([-7.8, y, z], [8.6, y, z], 0.035));
      for (let x = -7.6; x <= 8.4; x += 2) g.push(bar([x, y, 5.9], [x, y, 6.8], 0.03));
      g.push(new THREE.BoxGeometry(16.2, 0.05, 0.6).translate(0.4, y + 0.06, 6.35).toNonIndexed());
    }
    const m = new THREE.Mesh(mergeGeometries(g.map(q => (q.index ? q.toNonIndexed() : q))), mat.steel);
    piece(m, 0.44, 0.52, 'grow');
    Object.assign(pieces.at(-1), { t2: 0.585, t3: 0.625 });
  }
  const crane = new THREE.Group(), slew = new THREE.Group();
  let hook, cable, load;
  {
    const H = 17, w = 0.5, mast = [];
    for (const sx of [-w, w]) for (const sz of [-w, w]) mast.push(bar([sx, 0, sz], [sx, H, sz], 0.07));
    for (let y = 0; y < H; y += 1) { const s = y % 2 ? 1 : -1; for (const o of [-w, w]) { mast.push(bar([-w * s, y, o], [w * s, y + 1, o], 0.035)); mast.push(bar([o, y, -w * s], [o, y + 1, w * s], 0.035)); } }
    const tower = new THREE.Mesh(mergeGeometries(mast), mat.crane);
    const jib = [], J = 17;
    for (const z of [-0.4, 0.4]) jib.push(bar([-5, 0, z], [J, 0, z], 0.055));
    jib.push(bar([0, 1, 0], [J, 0.7, 0], 0.05));
    for (let x = 0; x < J; x += 1) for (const z of [-0.4, 0.4]) { jib.push(bar([x, 0, z], [x + 0.5, 0.95, 0], 0.028)); jib.push(bar([x + 0.5, 0.95, 0], [x + 1, 0, z], 0.028)); }
    jib.push(bar([0, 0, 0], [0, 3, 0], 0.14), bar([0, 3, 0], [11, 0.85, 0], 0.03), bar([0, 3, 0], [-4.8, 0, 0], 0.03));
    const arm = new THREE.Mesh(mergeGeometries(jib), mat.crane);
    const weight = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1), mat.concrete); weight.position.set(-4.4, -0.6, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1, 1.1, 0.9), mat.linen); cab.position.set(0.9, -0.6, 0.6);
    cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 4).translate(0, -0.5, 0), mat.dark);
    hook = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 0.35), mat.crane);
    load = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.1), mat.concrete);
    slew.add(arm, weight, cab, cable, hook, load);
    slew.position.y = H;
    crane.add(tower, slew);
    crane.position.set(-9.6, 0, -7.2);
    piece(crane, 0.11, 0.2, 'grow');
    Object.assign(pieces.at(-1), { t2: 0.74, t3: 0.8 });
  }

  /* ---------- blueprint lines ---------- */

  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false, fog: false }));
  lines.frustumCulled = false;
  root.add(lines);
  const lineCount = linePos.length / 3;

  /* ---------- update ---------- */

  const cConc = new THREE.Color(0xb4b0a8), cWhite = new THREE.Color(0xffffff);

  const farCrown = crownOf(frondGeometry(12, 1.7), 17).translate(0.5, 9, 0);
  const farTrunk = mergeGeometries([bar([0, 0, 0], [0.12, 4.5, 0], 0.19, 0.15, 6), bar([0.12, 4.5, 0], [0.5, 9, 0], 0.15, 0.12, 6)]);
  const site = createSite(root, { mat, palmGeometry: farCrown, trunkGeometry: farTrunk, animateInstances, small });

  function update(st, time) {
    const { p, lift, draw, line: lineAlpha } = st;
    uT.value = time; uGrass.value = span(p, 0.82, 0.93);
    door.rotation.y = -1.75 * st.door;
    uP.value = p; uLift.value = lift * 4;
    for (const o of pieces) {
      let k = span(p, o.t0, o.t1);
      let out = 0;
      if (o.t2 !== null) out = span(p, o.t2, o.t3);
      const y = o.y + o.lvl * lift;
      const vis = k > 0 && out < 1 && !(o.lvl && lift > 24);
      o.obj.visible = vis;
      if (!vis) continue;
      const e = outCubic(k), s = Math.max(0.001, (o.kind === 'pop' ? outBack(k) : e) * (1 - out));
      if (o.kind === 'grow') o.obj.scale.y = s;
      else if (o.kind === 'growx') o.obj.scale.x = s;
      else if (o.kind === 'growz') o.obj.scale.z = s;
      else if (o.kind === 'pop') o.obj.scale.setScalar(s);
      else if (o.kind === 'drop') o.obj.scale.setScalar(Math.max(0.001, Math.min(1, k * 4) * (1 - out)));
      o.obj.position.y = y + (o.kind === 'drop' ? (1 - e) * 7 : 0);
      if (o.kind === 'slide') o.obj.position.z = o.z + (1 - e) * 9;
    }
    for (const q of pipes) {
      const k = span(p, q.t0, q.t1);
      q.o.visible = k > 0 && p < 0.84 && lift < 1;
      q.o.geometry.setDrawRange(0, Math.floor((q.n * k) / 36) * 36);
    }
    // Bricks are sealed behind plaster once finishing is done
    root.userData.bricks.visible = p > 0.41 && p < 0.82;
    mat.slab.color.lerpColors(cConc, cWhite, span(p, 0.72, 0.8));
    // Crane swings loads across while the frame goes up
    const a = p * 40 + time * 0.22;
    slew.rotation.y = -0.75 + Math.sin(a) * 0.55;
    const reach = 11 + Math.sin(a * 0.7) * 3.5, dropLen = 4.5 + Math.cos(a * 1.3) * 2;
    cable.position.set(reach, 0, 0); cable.scale.y = dropLen;
    hook.position.set(reach, -dropLen, 0); load.position.set(reach, -dropLen - 0.7, 0);
    lines.visible = lineAlpha > 0.01;
    lines.material.opacity = lineAlpha;
    lg.setDrawRange(0, Math.floor((lineCount * draw) / 2) * 2);
    return site(p, time, st) || (p > 0.11 && p < 0.8);
  }

  const sway = t => { for (const c of crowns) { c.o.rotation.z = Math.sin(t * 0.8 + c.s) * 0.035; c.o.rotation.x = Math.cos(t * 0.6 + c.s) * 0.03; } };

  return { root, update, sway, mat, addModels, models: [...new Set(MODELS.map(m => m[0]))] };
}
