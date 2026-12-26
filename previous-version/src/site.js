// Everything alive around the house: crew, machines, dust, sparks, birds, plantation, grass.
import * as THREE from 'three';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (p, a, b) => clamp((p - a) / (b - a));
const ease = t => t * t * (3 - 2 * t);
let seed = 41;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createSite(root, { mat, palmGeometry, trunkGeometry, animateInstances, small }) {
  const M = (color, roughness = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  /* ---------- crew ---------- */

  // from/to: part of the build they work in. path: they walk it; act: what they do when standing
  const crew = [
    { t: [0.03, 0.12], path: [[-9, 0, 7.4], [8, 0, 7.6]], sp: 0.5 },
    { t: [0.05, 0.13], at: [3.6, 0, 6.6], face: 3.4, act: 'point' },
    { t: [0.09, 0.24], path: [[-8.4, 0, 6.6], [-8.4, 0, -4]], sp: 0.6, carry: 1 },
    { t: [0.1, 0.25], at: [-3.9, 0, 6.2], face: 3.1, act: 'hammer' },
    { t: [0.11, 0.25], at: [-0.4, 0, 3.6], face: 2.5, act: 'hammer' },
    { t: [0.13, 0.26], at: [7.9, 0, 1.2], face: 4.7, act: 'hammer' },
    { t: [0.24, 0.42], at: [2.4, 0.5, 3.0], face: 3.3, act: 'hammer' },
    { t: [0.25, 0.42], path: [[7.9, 0, 5.6], [-7.9, 0, 5.8]], sp: 0.7, carry: 1 },
    { t: [0.345, 0.46], at: [-3.4, 3.72, 4.2], face: 1.2, act: 'point' },
    { t: [0.35, 0.44], path: [[-6, 3.72, 4.4], [0.4, 3.72, 4.4]], sp: 0.5, carry: 1 },
    { t: [0.35, 0.45], at: [4.7, 3.72, 1.9], face: 3.6, act: 'hammer' },
    { t: [0.41, 0.6], at: [-0.8, 6.72, 2.6], face: 3.3, act: 'hammer' },
    { t: [0.44, 0.59], path: [[-6.6, 1.88, 6.35], [7.4, 1.88, 6.35]], sp: 0.55, carry: 1 },
    { t: [0.45, 0.59], at: [-3.6, 3.68, 6.2], face: 3.14, act: 'lay' },
    { t: [0.45, 0.59], at: [0.2, 3.68, 6.2], face: 3.14, act: 'lay' },
    { t: [0.46, 0.59], at: [4.4, 1.88, 6.2], face: 3.14, act: 'lay' },
    { t: [0.47, 0.59], path: [[6.4, 5.48, 6.35], [-5.8, 5.48, 6.35]], sp: 0.5, carry: 1 },
    { t: [0.43, 0.7], path: [[9.2, 0, 7.6], [2.4, 0, 7.4]], sp: 0.7, carry: 1 },
    { t: [0.6, 0.73], at: [3.2, 6.72, -2.2], face: 2.1, act: 'hammer' },
    { t: [0.61, 0.74], at: [7.1, 0, -1.6], face: 4.7, act: 'lay' },
    { t: [0.6, 0.72], at: [-1, 3.72, 4.1], face: 3.14, act: 'lay' },
    { t: [0.7, 0.87], at: [-4.6, 0, 6.3], face: 3.14, act: 'paint' },
    { t: [0.71, 0.87], at: [7.5, 0, 1.0], face: 4.7, act: 'paint' },
    { t: [0.73, 0.88], at: [2.0, 0.5, 3.4], face: 3.14, act: 'paint' },
    { t: [0.7, 0.87], path: [[-1, 0, 7.6], [9, 0, 7.6]], sp: 0.6, carry: 1 },
    // the family, on handover day
    { t: [0.93, 2], at: [3.5, 0.07, 7.3], face: 3.6, act: 'wave', home: 0xf2b134 },
    { t: [0.935, 2], at: [4.3, 0.07, 7.6], face: 3.5, act: 'idle', home: 0x7c2516 },
    { t: [0.94, 2], at: [3.9, 0.07, 8.1], face: 3.4, act: 'jump', home: 0xf4efe9, s: 0.62 },
  ];
  const n = crew.length;
  const inst = (g, m, count) => { const i = new THREE.InstancedMesh(g, m, count); i.castShadow = true; i.frustumCulled = false; root.add(i); return i; };
  const skin = M(0x8a5a3c, 0.8), cloth = M(0xffffff, 0.9), hat = M(0xffffff, 0.35);
  const torso = inst(new THREE.CapsuleGeometry(0.19, 0.36, 4, 10).scale(1, 1, 0.72).translate(0, 1.13, 0), cloth, n);
  const strip = inst(new THREE.CylinderGeometry(0.196, 0.196, 0.07, 12).scale(1, 1, 0.74).translate(0, 1.08, 0), M(0xf5f5ea, 0.4), n);
  const head = inst(new THREE.SphereGeometry(0.125, 14, 12).scale(0.9, 1.1, 1).translate(0, 1.58, 0), skin, n);
  const helmet = inst(new THREE.SphereGeometry(0.155, 14, 8, 0, 6.3, 0, 1.6).translate(0, 1.62, 0), hat, n);
  const brim = inst(new THREE.CylinderGeometry(0.2, 0.2, 0.018, 14).translate(0, 1.625, 0.03), hat, n);
  const leg = inst(new THREE.CapsuleGeometry(0.085, 0.66, 3, 8).translate(0, -0.42, 0), cloth, n * 2);
  const arm = inst(new THREE.CapsuleGeometry(0.058, 0.46, 3, 8).translate(0, -0.27, 0), cloth, n * 2);
  const board = inst(new THREE.BoxGeometry(0.75, 0.16, 0.3).translate(0, 1.92, 0), mat.brickPlain, n);
  const col = new THREE.Color();
  crew.forEach((w, i) => {
    const vest = w.home ?? [0xf2a51f, 0xf2a51f, 0xd8481e][i % 3];
    torso.setColorAt(i, col.set(vest)); helmet.setColorAt(i, col.set([0xffffff, 0xf2b134, 0xb93a1f][i % 3])); brim.setColorAt(i, col);
    for (const k of [0, 1]) { leg.setColorAt(i * 2 + k, col.set(w.home ? 0x3c3230 : [0x2c3440, 0x3e3a36, 0x4a3b30][i % 3])); arm.setColorAt(i * 2 + k, col.set(w.home ?? 0x51606e)); }
    w.ph = rnd(0, 6);
  });
  const base = new THREE.Matrix4(), part = new THREE.Matrix4(), out = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = V(1, 1, 1), pos = V(0, 0, 0), sc = V(1, 1, 1), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  function limb(mesh, i, x, y, rx, rz, ok) {
    if (!ok) return mesh.setMatrixAt(i, zero);
    part.compose(pos.set(x, y, 0), q.setFromEuler(e.set(rx, 0, rz)), one);
    mesh.setMatrixAt(i, out.multiplyMatrices(base, part));
  }
  function updateCrew(p, t, hide) {
    let any = false;
    crew.forEach((w, i) => {
      const k = Math.min(span(p, w.t[0], w.t[0] + 0.012), 1 - span(p, w.t[1] - 0.012, w.t[1])) * hide, on = k > 0.01;
      any ||= on && !w.home;
      let x, y, z, f, walk = 0, bob = 0, al = 0, ar = 0, lz = 0, rz = 0, lean = 0;
      const u = t * 1 + w.ph;
      if (w.path) {
        const [a, b] = w.path, len = Math.hypot(b[0] - a[0], b[2] - a[2]), c = ((u * w.sp * 1.9) / len) % 2, back = c > 1, m = back ? 2 - c : c;
        x = a[0] + (b[0] - a[0]) * m; y = a[1]; z = a[2] + (b[2] - a[2]) * m;
        f = Math.atan2(b[0] - a[0], b[2] - a[2]) + (back ? Math.PI : 0);
        walk = Math.sin(u * 6.2 * (w.sp + 0.5)) * 0.6; bob = Math.abs(Math.cos(u * 6.2 * (w.sp + 0.5))) * 0.035;
        al = -walk * 0.8; ar = walk * 0.8;
        if (w.carry) { al = ar = -2.75; }
      } else {
        [x, y, z] = w.at; f = w.face;
        if (w.act === 'hammer') { ar = -1.5 + Math.pow(Math.abs(Math.sin(u * 4)), 0.6) * -1.1; al = -0.9; lean = 0.32; }
        if (w.act === 'lay') { ar = -1.35 + Math.sin(u * 2.4) * 0.45; al = -1.35 + Math.cos(u * 2.4) * 0.35; f += Math.sin(u * 0.8) * 0.45; }
        if (w.act === 'paint') { ar = -2.1 + Math.sin(u * 2.6) * 0.75; al = -0.2; f += Math.sin(u * 0.5) * 0.3; }
        if (w.act === 'point') { ar = -1.55 + Math.sin(u) * 0.12; f += Math.sin(u * 0.45) * 0.7; }
        if (w.act === 'wave') { rz = 2.6 + Math.sin(u * 7) * 0.35; }
        if (w.act === 'jump') { bob = Math.abs(Math.sin(u * 4.2)) * 0.28; al = ar = -2.7; }
      }
      const s = (w.s ?? 1) * k;
      base.compose(pos.set(x, y + bob, z), q.setFromEuler(e.set(lean * 0.5, f, 0, 'YXZ')), sc.set(s, s, s)); e.order = 'XYZ';
      for (const m of [torso, head]) m.setMatrixAt(i, on ? base : zero);
      for (const m of [strip, helmet, brim]) m.setMatrixAt(i, on && !w.home ? base : zero);
      board.setMatrixAt(i, on && w.carry ? base : zero);
      limb(leg, i * 2, -0.1, 0.87, walk - lean * 0.5, 0, on); limb(leg, i * 2 + 1, 0.1, 0.87, -walk - lean * 0.5, 0, on);
      limb(arm, i * 2, 0.25, 1.38, al, 0.08 + lz, on); limb(arm, i * 2 + 1, -0.25, 1.38, ar, -0.08 - rz, on);
    });
    for (const m of [torso, strip, head, helmet, brim, leg, arm, board]) { m.visible = any || p > 0.9; m.instanceMatrix.needsUpdate = true; }
    return any;
  }

  /* ---------- machines ---------- */

  const yellow = M(0xe9a013, 0.42, { metalness: 0.15 }), black = M(0x1d1c1c, 0.75), glass = mat.glass, white = M(0xf1eee9, 0.4), oxide = M(0x8c2a17, 0.45);
  const cube = (g, m, w, h, d, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); return o; };
  const wheel = (g, x, y, z, r, w = 0.36) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 22).rotateX(Math.PI / 2), black); o.position.set(x, y, z); const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.02, 14).rotateX(Math.PI / 2), white); o.add(c); g.add(o); return o; };
  const group = () => { const g = new THREE.Group(); root.add(g); return g; };
  const shade = g => g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  // Excavator, arm reaches along +x
  const dig = group(), digTop = new THREE.Group(), boom = new THREE.Group(), stick = new THREE.Group(), bucket = new THREE.Group();
  for (const z of [-0.95, 0.95]) {
    const tr = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 2.5, 4, 14).rotateZ(Math.PI / 2).scale(1, 1, 0.62), black); tr.position.set(0, 0.42, z); dig.add(tr);
    for (let i = -2; i <= 2; i++) wheel(dig, i * 0.55, 0.38, z, 0.24, 0.54);
  }
  digTop.position.y = 0.95; dig.add(digTop);
  cube(digTop, yellow, 2.5, 0.75, 1.9, -0.5, 0.45, 0); cube(digTop, black, 0.4, 0.7, 1.9, -1.75, 0.42, 0);
  cube(digTop, yellow, 1.1, 1.35, 0.85, 0.35, 0.8, 0.52); cube(digTop, glass, 0.9, 0.75, 0.9, 0.42, 1.05, 0.52); cube(digTop, glass, 1.14, 0.7, 0.68, 0.36, 1.07, 0.52);
  boom.position.set(0.7, 0.5, -0.3); digTop.add(boom); cube(boom, yellow, 3.2, 0.36, 0.32, 1.5, 0, 0); cube(boom, white, 1.4, 0.1, 0.1, 1.1, -0.28, 0);
  stick.position.set(3.05, 0, 0); boom.add(stick); cube(stick, yellow, 2.1, 0.26, 0.24, 0.9, 0, 0);
  bucket.position.set(1.9, 0, 0); stick.add(bucket); cube(bucket, black, 0.7, 0.55, 0.85, 0.3, -0.12, 0);
  const soilLump = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), mat.soilPlain); soilLump.position.set(0.3, 0.12, 0); bucket.add(soilLump);
  shade(dig);

  // Concrete mixer, drives along x
  const mix = group(), drum = new THREE.Group();
  cube(mix, black, 6.4, 0.22, 1.0, 0, 0.78, 0); cube(mix, oxide, 1.6, 1.75, 2.0, 2.5, 1.72, 0); cube(mix, glass, 0.1, 0.72, 1.7, 3.29, 2.1, 0); cube(mix, glass, 0.8, 0.65, 2.02, 2.7, 2.1, 0); cube(mix, white, 0.12, 0.3, 1.9, 3.32, 0.98, 0);
  const wheels = [2.3, -1.2, -2.35].flatMap(x => [-0.88, 0.88].map(z => wheel(mix, x, 0.52, z, 0.52)));
  const dg = new THREE.LatheGeometry([[0, -2.1], [0.75, -2.05], [1.22, -0.6], [1.2, 0.4], [0.62, 2], [0.5, 2.05]].map(a => new THREE.Vector2(...a)), 26);
  drum.add(new THREE.Mesh(dg, white));
  for (let k = 0; k < 2; k++) {
    const pts = []; for (let i = 0; i <= 40; i++) { const y = -1.9 + i * 0.095, r = y < -0.6 ? 0.8 + (y + 1.9) * 0.34 : y < 0.4 ? 1.24 : 1.22 - (y - 0.4) * 0.36; pts.push(V(Math.cos(i * 0.26 + k * Math.PI) * r, y, Math.sin(i * 0.26 + k * Math.PI) * r)); }
    drum.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.055, 5), oxide));
  }
  const cradle = new THREE.Group(); cradle.position.set(-0.75, 2.25, 0); cradle.rotation.z = Math.PI / 2 - 0.24; cradle.add(drum); mix.add(cradle);
  cube(mix, black, 0.2, 1.2, 1.2, -2.9, 1.4, 0);
  shade(mix);

  // Pallets of blocks and cement for the crew
  const stock = group();
  for (const [x, z] of [[9.4, 8.6], [9.4, 7.1]]) { cube(stock, mat.timber, 1.3, 0.12, 1.1, x, 0.06, z); for (let y = 0; y < 4; y++) for (let a = 0; a < 2; a++) for (let b = 0; b < 4; b++) cube(stock, mat.brickPlain, 0.58, 0.19, 0.24, x - 0.31 + a * 0.62, 0.22 + y * 0.2, z - 0.4 + b * 0.27); }
  shade(stock);

  const drive = (p, a, b, c, d) => (1 - ease(span(p, a, b))) + ease(span(p, c, d));

  function updateMachines(p, t, hide) {
    const d = drive(p, 0.03, 0.085, 0.24, 0.29);
    dig.visible = p > 0.03 && p < 0.29 && hide > 0.5;
    if (dig.visible) {
      dig.position.set(3.2 + d * 24, 0, 9.3); dig.rotation.y = 1.45 - d * 0.0 + (d > 0.02 ? -1.45 : 0) * ease(clamp(d * 8));
      const c = (t * 0.16) % 1, down = ease(clamp(c < 0.3 ? c / 0.3 : c < 0.5 ? 1 : 1 - (c - 0.5) / 0.15)), turn = ease(span(c, 0.5, 0.72)) - ease(span(c, 0.85, 1));
      digTop.rotation.y = turn * -1.7;
      boom.rotation.z = 0.72 - down * 0.72; stick.rotation.z = -1.35 - down * 0.35 + 0.3; bucket.rotation.z = -0.9 - ease(span(c, 0.25, 0.5)) * 1.0 + ease(span(c, 0.72, 0.82)) * 1.9;
      soilLump.visible = c > 0.34 && c < 0.8;
    }
    const m = drive(p, 0.16, 0.22, 0.4, 0.46);
    mix.visible = p > 0.16 && p < 0.46 && hide > 0.5;
    if (mix.visible) {
      const x = p < 0.3 ? -5.6 - m * 30 : -5.6 - m * 30;
      mix.position.set(x, 0, 11.4); drum.rotation.y = t * 1.7;
      for (const w of wheels) w.rotation.z = -x / 0.52;
    }
    const s = Math.min(span(p, 0.3, 0.33), 1 - span(p, 0.68, 0.71));
    stock.visible = s > 0.01; stock.scale.set(1, Math.max(0.01, s), 1);
    return dig.visible || mix.visible;
  }

  /* ---------- dust and welding sparks ---------- */

  function particles(count, color, size, vert, blending) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(count * 3), r = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { a.set([rnd(-9, 9), 0, rnd(-6, 9)], i * 3); r.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('r', new THREE.BufferAttribute(r, 4));
    const u = { t: { value: 0 }, amt: { value: 0 }, at: { value: V(0, 0, 0) }, sz: { value: size }, c: { value: new THREE.Color(color) } };
    const o = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending,
      vertexShader: `attribute vec4 r; uniform float t, amt, sz; uniform vec3 at; varying float a; void main(){ vec3 p = position; ${vert} vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = sz * s * projectionMatrix[1][1] / -m.z; }`,
      fragmentShader: 'uniform vec3 c; varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c, a * pow(max(0., 1. - d), 1.6));\n#include <colorspace_fragment>\n }' }));
    o.frustumCulled = false; root.add(o);
    return { o, u };
  }
  const dust = particles(small ? 70 : 150, 0xe2bfa6, 1300, `float k = fract(t * (.05 + r.x * .06) + r.y); p.x += (k * 3. + sin(t * .4 + r.z * 6.) * .5); p.y = .2 + k * (1.4 + r.w * 3.2); float s = .8 + k * 2.6; a = sin(k * 3.1416) * .06 * amt;`, THREE.NormalBlending);
  const sparks = particles(90, 0xffd37a, 60, `float k = fract(t * 1.6 + r.x); float an = r.y * 6.283; float v = 1.2 + r.z * 2.2; p = at + vec3(cos(an) * v * k, r.w * 2.6 * k - 4.9 * k * k, sin(an) * v * k); float s = 1. - k * .5; a = (1. - k) * 3. * amt;`, THREE.AdditiveBlending);
  const welds = [[-6.7, 3.5, 4.8], [2.4, 3.5, 2.3], [-1.6, 3.5, 4.8], [1.3, 6.5, 3.2], [6.3, 6.5, 1.2]];
  const flash = new THREE.PointLight(0xbfdcff, 0, 7, 1.6); root.add(flash);

  /* ---------- birds ---------- */

  const nb = 13, bird = new THREE.InstancedMesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.34, 0, 0, -0.24, 1, 0, -0.16, 0, 0, 0.34, -1, 0, -0.16, 0, 0, -0.24], 3)), new THREE.MeshBasicMaterial({ color: 0x2a2320, side: THREE.DoubleSide }), nb);
  const bu = { t: { value: 0 } };
  bird.material.onBeforeCompile = s => { s.uniforms.t = bu.t; s.vertexShader = 'uniform float t;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += abs(position.x) * sin(t * 9. + instanceMatrix[3].x) * .6;'); };
  bird.frustumCulled = false; root.add(bird);

  /* ---------- plantation and grass ---------- */

  const grove = [];
  for (let i = 0; i < 400 && grove.length < (small ? 44 : 84); i++) {
    const a = rnd(0, 6.283), r = 24 + rnd() ** 0.8 * 78, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (Math.abs(a > 3.1416 ? a - 6.283 : a) < 1.72) continue; // keep the camera side open
    grove.push([x, z, rnd(0.75, 1.3), rnd(0, 6.283)]);
  }
  const trunks = new THREE.InstancedMesh(trunkGeometry, mat.trunk, grove.length), crowns = new THREE.InstancedMesh(palmGeometry, mat.palmFar, grove.length);
  for (const m of [trunks, crowns]) { m.frustumCulled = false; root.add(m); }
  let groveK = -1;
  function growGrove(k) {
    if (Math.abs(k - groveK) < 0.004) return; groveK = k;
    grove.forEach(([x, z, s, r], i) => {
      const u = s * Math.max(0.001, ease(clamp(k * 1.6 - (i % 10) * 0.06)));
      base.compose(pos.set(x, -0.5, z), q.setFromEuler(e.set(0, r, 0)), sc.set(u, u, u)); trunks.setMatrixAt(i, base); crowns.setMatrixAt(i, base);
    });
    trunks.instanceMatrix.needsUpdate = crowns.instanceMatrix.needsUpdate = true; trunks.visible = crowns.visible = k > 0.01;
  }

  {
    // One tuft = a few bent blades
    const pv = [], nv = [];
    for (let b = 0; b < 7; b++) {
      const a = rnd(0, 6.283), l = rnd(0.1, 0.2), h = rnd(0.13, 0.27), w = 0.014, ca = Math.cos(a), sa = Math.sin(a), ox = rnd(-0.12, 0.12), oz = rnd(-0.12, 0.12);
      const m = [ox + ca * l * 0.35, h * 0.62, oz + sa * l * 0.35], L = [ox - sa * w, 0, oz + ca * w], R = [ox + sa * w, 0, oz - ca * w], T = [ox + ca * l, h, oz + sa * l], ML = [m[0] - sa * w * 0.8, m[1], m[2] + ca * w * 0.8], MR = [m[0] + sa * w * 0.8, m[1], m[2] - ca * w * 0.8];
      pv.push(...L, ...R, ...MR, ...L, ...MR, ...ML, ...ML, ...MR, ...T); for (let i = 0; i < 9; i++) nv.push(0, 1, 0);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pv, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nv, 3));
    const list = [], want = small ? 2600 : 6500;
    while (list.length < want) {
      const x = rnd(-11.4, 11.4), z = rnd(-10.4, 13.6);
      if (x > -7.3 && x < 7.2 && z > -5.4 && z < 5.6) continue;
      if (z > 5.6 && (((z - 5.71) % 0.7) + 0.7) % 0.7 < 0.5 && rnd() > 0.05) continue;
      list.push([x, z]);
    }
    const im = new THREE.InstancedMesh(g, M(0xffffff, 0.9, { side: THREE.DoubleSide }), list.length);
    list.forEach(([x, z], i) => { const s = rnd(0.7, 1.25); base.compose(pos.set(x, 0, z), q.setFromEuler(e.set(0, rnd(0, 6), 0)), sc.set(s, s * (z > 5.6 ? 0.6 : 1), s)); im.setMatrixAt(i, base); im.setColorAt(i, col.setHSL(rnd(0.235, 0.3), rnd(0.42, 0.58), rnd(0.17, 0.29))); });
    animateInstances(im, new Float32Array(list.map(([x, z]) => 0.86 + rnd(0, 0.05) + (z + 10) * 0.001)), new Float32Array(list.length), 0.04, 0, 1.0);
    im.castShadow = false; root.add(im);
  }

  return function update(p, t, s) {
    const hide = 1 - s.plan;
    growGrove(hide);
    const busy = updateMachines(p, t, hide), a = updateCrew(p, t, hide * (s.lift > 1 ? 0 : 1));
    dust.u.t.value = sparks.u.t.value = bu.t.value = t;
    dust.u.amt.value = Math.min(span(p, 0.05, 0.09), 1 - span(p, 0.72, 0.8)) * hide; dust.o.visible = dust.u.amt.value > 0.01;
    const w = Math.min(span(p, 0.24, 0.26), 1 - span(p, 0.44, 0.46)) * hide, slot = Math.floor(t * 0.55), on = (t * 0.55) % 1 < 0.72;
    const at = welds[p < 0.36 ? slot % 3 : 3 + (slot % 2)];
    sparks.o.visible = w > 0.01 && on; sparks.u.amt.value = w; sparks.u.at.value.set(...at);
    flash.position.set(at[0], at[1], at[2] + 0.4); flash.intensity = sparks.o.visible ? (0.5 + 0.5 * Math.sin(t * 71) * Math.sin(t * 43)) * 26 * w : 0;
    bird.visible = hide > 0.5 && s.lift < 1;
    if (bird.visible) { for (let i = 0; i < nb; i++) { const u = t * 0.055 + i * 0.05 + (i % 3) * 0.02, r = 34 + (i % 4) * 2.6; base.compose(pos.set(Math.cos(u) * r, 17 + (i % 5) * 1.3 + Math.sin(u * 5) * 1.2, -26 + Math.sin(u) * r * 0.7), q.setFromEuler(e.set(0, -u, 0.25)), sc.setScalar(0.6)); bird.setMatrixAt(i, base); } bird.instanceMatrix.needsUpdate = true; }
    return busy || a;
  };
}
