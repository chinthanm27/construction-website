// Renderer, light, sky, terrain and camera. main.js hands it a state each frame.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createHouse } from './house.js';

const C = h => new THREE.Color(h);
// Three moods, blended by weight: plan (drawing board), day, dusk
const PLAN = C(0x7c2516);
const MOODS = {
  plan: { haze: PLAN, sun: C(0xffffff), si: 1.2, hemi: 1, env: 0.3, glow: 0 },
  day: { haze: C(0xbccbd6), sun: C(0xffe6c4), si: 4.1, hemi: 0.75, env: 0.6, glow: 0 },
  dusk: { haze: C(0x8a5f62), sun: C(0xff9a62), si: 0.9, hemi: 0.35, env: 0.55, glow: 1.5 },
};
const NAMES = ['plan', 'day', 'dusk'];

export function createStage(canvas, onProgress = () => {}) {
  const small = innerWidth < 860;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  /* ---------- loading ---------- */

  const manager = new THREE.LoadingManager();
  const base = import.meta.env.BASE_URL + '3d/';
  const loader = new THREE.TextureLoader(manager), cache = {};
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  function tex(name, size, colour, rx = 0, ry = 0) {
    const key = [name, size, rx, ry].join();
    if (cache[key]) return cache[key];
    const t = loader.load(base + name + '.webp');
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx || 1 / size, ry || 1 / size);
    t.anisotropy = aniso;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    return (cache[key] = t);
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.2, 900);
  scene.fog = new THREE.Fog(0xffffff, 60, 170);

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  const sunDir = new THREE.Vector3(-19, 23, 21);
  sun.position.copy(sunDir);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -19, near: 5, far: 80 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 2.2;
  const hemi = new THREE.HemisphereLight(0xfff3e4, 0xa87a58, 1);
  scene.add(sun, hemi);
  const lamps = [[-4.4, 2.6, 4.2, 22], [1.6, 3.0, 4.1, 26], [5.8, 3.0, 4.2, 14], [-1.4, 8.3, 1.6, 12], [-1.9, 6.2, 4.4, 9]].map(([x, y, z, i]) => {
    const l = new THREE.PointLight(0xffb066, 0, 13, 1.8);
    l.position.set(x, y, z); l.userData.i = i; scene.add(l); return l;
  });
  const indoor = new THREE.PointLight(0xffd2a0, 0, 12, 1.5);
  indoor.position.set(1.6, 2.9, -0.4); scene.add(indoor);

  /* ---------- sky ---------- */

  const skyTex = n => { const t = loader.load(base + `sky_${n}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };
  const dayT = skyTex('day'), duskT = skyTex('dusk');
  const w3 = { value: new THREE.Vector3(1, 0, 0) }, drift = { value: 0 };
  const skyU = { day: { value: dayT }, dusk: { value: duskT }, w: w3, drift, plan: { value: PLAN }, haze: { value: C(0) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 32), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D day, dusk; uniform vec3 w, plan, haze; uniform float drift; varying vec3 d;
      void main(){ vec3 n = normalize(d); float u = atan(n.z, n.x) / 6.28318530718 + .5; float v = max(0., asin(n.y) / 1.5707963); float sv = min(v * 1.5, .998);
        vec2 dx = vec2(0.);
        vec3 a = textureGrad(day, vec2(u + .02 + drift, sv), dx, dx).rgb, b = textureGrad(dusk, vec2(u + .47 + drift * .5, sv), dx, dx).rgb;
        vec3 c = plan * w.x + pow(a, vec3(.92)) * 1.06 * w.y + pow(b, vec3(1.55)) * vec3(1.15, .95, .95) * w.z;
        c = mix(c, haze, smoothstep(.075, 0., v) * .8);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -10; sky.frustumCulled = false;
  scene.add(sky);

  /* ---------- terrain ---------- */

  const ground = new THREE.Mesh(new THREE.CircleGeometry(420, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 1, map: tex('grass', 1, true) }));
  ground.material.onBeforeCompile = sh => {
    sh.uniforms.soil = { value: tex('soil', 1, true) };
    sh.vertexShader = 'varying vec2 vXZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vXZ = position.xz;');
    sh.fragmentShader = 'varying vec2 vXZ; uniform sampler2D soil;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      vec3 g1 = texture2D(map, vXZ * .23).rgb, g2 = texture2D(map, vXZ * .037 + .3).rgb, g3 = texture2D(map, vXZ * .009).rgb;
      vec3 s1 = texture2D(soil, vXZ * .19).rgb * (.6 + texture2D(soil, vXZ * .043).r) * 1.6;
      float m = smoothstep(.34, .5, texture2D(map, vXZ * .0061 + .17).r * .6 + g3.r * .5 + (1. - smoothstep(12., 30., length(vXZ - vec2(0., 8.)))) * .07);
      // a laterite track runs past the plot
      float track = smoothstep(2.6, 1.6, abs(vXZ.y - 17.5 - sin(vXZ.x * .05) * 2.));
      diffuseColor.rgb = mix(g1 * (.55 + g2 * 1.1) * vec3(.4, .86, .3) * 1.55, s1, max(m * .3, track));`);
  };
  ground.position.y = -0.5; ground.receiveShadow = true;
  scene.add(ground);

  // Forested ridges fading into haze
  const hills = [[330, 44, 5, 0.72], [215, 23, 13, 0.42]].map(([r, h, s, haze]) => {
    const n = 480, pos = [], idx = [], uv = [], rings = 6;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const y = h * (0.55 + 0.25 * Math.sin(a * 5 + s) + 0.15 * Math.sin(a * 11 + s * 2) + 0.06 * Math.sin(a * 27 + s) + 0.03 * Math.sin(a * 71 + s) + 0.018 * Math.sin(a * 143 + s * 3));
      for (let k = 0; k <= rings; k++) { const q = k / rings; pos.push(Math.cos(a) * (r + q * h * 1.3), -3 + Math.sin(q * 1.57) * (y + 3) + Math.sin(a * 63 + k * 2) * q * 0.9, Math.sin(a) * (r + q * h * 1.3)); uv.push(i * 0.1, q * 1.6); }
      if (i < n) for (let k = 0; k < rings; k++) { const p = i * (rings + 1) + k, z = p + rings + 1; idx.push(p, p + 1, z, p + 1, z + 1, z); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const u = { haze: skyU.haze, k: { value: haze }, lit: { value: 1 } };
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex('forest', 1, true), side: THREE.DoubleSide, fog: false, toneMapped: false }));
    m.material.onBeforeCompile = sh => { sh.uniforms.haze = u.haze; sh.uniforms.hk = u.k; sh.uniforms.lit = u.lit; sh.fragmentShader = 'uniform vec3 haze; uniform float hk, lit;\n' + sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = mix(texture2D(map, vMapUv).rgb * vec3(.36, .72, .4) * lit, haze, hk);'); };
    m.userData = { u, haze }; scene.add(m); return m;
  });

  // The drawing board covers the land while the house is only lines
  const board = new THREE.Mesh(new THREE.CircleGeometry(800, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { a: { value: 0 }, c: { value: PLAN } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float a; uniform vec3 c; varying vec3 w;
      float ln(vec2 p, float s){ vec2 q = p / s; vec2 g = abs(fract(q - .5) - .5) / fwidth(q); return 1. - min(min(g.x, g.y), 1.); }
      void main(){ float f = smoothstep(56., 6., length(w.xz)); gl_FragColor = vec4(mix(c, vec3(1.), (ln(w.xz, 1.) * .1 + ln(w.xz, 5.) * .3) * f), a);
      #include <colorspace_fragment>
      }`,
  }));
  board.position.y = 0.015; board.renderOrder = 1;
  scene.add(board);

  const house = createHouse(tex, small);
  scene.add(house.root);

  // Soft halos round the lamps at dusk
  const halo = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,205,140,.9)'); g.addColorStop(0.25, 'rgba(255,170,90,.3)'); g.addColorStop(1, 'rgba(255,150,70,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const m = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
    for (const [a, y, z] of [[-0.6, 3.4, 4], [1.6, 3.4, 4], [3.8, 3.4, 4], [6.8, 3.4, 4], [-2.2, 8.8, 1.5], [-0.8, 8.8, 1.5], [0.4, 8.8, 1.5], [-4.4, 6.25, 3.8], [-2, 6.25, 3.8], [0.4, 6.25, 3.8]]) { const s = new THREE.Sprite(m); s.position.set(a, y, z); s.scale.setScalar(1.5); scene.add(s); }
    return m;
  })();

  /* ---------- loading: models and environment light ---------- */

  const gltf = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder), lib = {};
  for (const n of house.models) gltf.load(base + n + '.glb', g => { lib[n] = g.scene; }, undefined, () => {});
  const envs = {};
  let ready = false;
  manager.onProgress = (_, a, b) => onProgress(a / b);
  const done = new Promise(res => { manager.onLoad = res; });
  const loaded = done.then(async () => {
    const pm = new THREE.PMREMGenerator(renderer);
    for (const [n, t] of [['day', dayT], ['dusk', duskT]]) {
      // Sky above, laterite and grass bounce below
      const s = new THREE.Scene(), u = { value: t };
      s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { t: u, off: { value: n === 'day' ? 0.02 : 0.47 } },
        vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'uniform sampler2D t; uniform float off; varying vec3 d; void main(){ vec3 n = normalize(d); vec3 c = textureLod(t, vec2(atan(n.z, n.x) / 6.2831853 + .5 + off, clamp(asin(n.y) / 1.0471976, .01, .99)), 0.).rgb; c = c * c * 1.6 + c * .7; c = mix(c, vec3(dot(c, vec3(.33))) * vec3(1.05, 1., .94), .6); gl_FragColor = vec4(n.y < 0. ? mix(vec3(.3, .24, .17), c, .15) : c, 1.); }' })));
      envs[n] = pm.fromScene(s, 0.02).texture;
    }
    pm.dispose();
    house.addModels(lib);
    await renderer.compileAsync(scene, camera).catch(() => {});
    ready = true;
  });

  /* ---------- size and render ---------- */

  let W = 1, H = 1, dpr = Math.min(devicePixelRatio || 1, 1.75);
  function resize() {
    W = innerWidth; H = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
  }
  const mix = (key, w, out) => { out.setRGB(0, 0, 0); NAMES.forEach((n, i) => { const c = MOODS[n][key]; out.r += c.r * w[i]; out.g += c.g * w[i]; out.b += c.b * w[i]; }); return out; };
  const num = (key, w) => NAMES.reduce((a, n, i) => a + MOODS[n][key] * w[i], 0);
  const target = new THREE.Vector3();
  let lastP = -1, lastLift = -1, lastDoor = -1, slow = 0, last = 0, frame = 0;

  function render(s, time) {
    const w = [s.plan, s.day, s.dusk];
    frame++;
    w3.value.set(...w); drift.value = time * 0.00045;
    mix('haze', w, skyU.haze.value); scene.fog.color.copy(skyU.haze.value);
    mix('sun', w, sun.color); sun.intensity = num('si', w); hemi.intensity = num('hemi', w);
    scene.environment = envs[s.dusk > 0.5 ? 'dusk' : 'day'] ?? null; scene.environmentIntensity = num('env', w);
    const glow = num('glow', w);
    house.mat.glass.emissiveIntensity = glow * 0.5; house.mat.lamp.emissiveIntensity = 0.4 + glow * 2.4;
    for (const l of lamps) l.intensity = s.dusk * l.userData.i;
    indoor.intensity = Math.max(s.door * 9, s.dusk * 14); halo.opacity = s.dusk; halo.visible = s.dusk > 0.01;
    board.material.uniforms.a.value = s.plan; board.visible = s.plan > 0.004;
    for (const h of hills) { h.visible = s.plan < 0.995; h.userData.u.k.value = Math.max(h.userData.haze, s.plan); h.userData.u.lit.value = 1 - s.dusk * 0.6; }

    const moving = house.update(s, time);
    house.sway(time);
    // Shadows follow the build at once, and the crew every third frame
    if (Math.abs(s.p - lastP) > 0.0004 || Math.abs(s.lift - lastLift) > 0.01 || Math.abs(s.door - lastDoor) > 0.004 || (moving && frame % 3 === 0)) { renderer.shadowMap.needsUpdate = true; lastP = s.p; lastLift = s.lift; lastDoor = s.door; }

    const aspect = W / H, fit = 1 + (Math.max(1, 1.45 / aspect) ** 0.82 - 1) * s.fit, d = s.dist * fit;
    camera.aspect = aspect; camera.fov = s.fov;
    scene.fog.near = d + 25; scene.fog.far = d + 330;
    target.set(s.tx, s.ty, s.tz);
    camera.position.set(target.x + Math.sin(s.az) * Math.cos(s.el) * d, target.y + Math.sin(s.el) * d, target.z + Math.cos(s.az) * Math.cos(s.el) * d);
    camera.lookAt(target);
    camera.setViewOffset(W, H, -s.sx * W, s.sy * H, W, H);
    sky.position.copy(camera.position);
    renderer.render(scene, camera);

    // Drop resolution if the device cannot keep up
    const dt = time - last; last = time;
    if (dt > 0.03 && dt < 0.5) slow++; else slow = Math.max(0, slow - 1);
    if (slow > 40 && dpr > 0.75) { dpr = Math.max(0.75, dpr * 0.85); slow = 0; resize(); }
  }

  resize();
  return { render, resize, loaded, isReady: () => ready, setPaint: c => house.mat.siding.color.set(c), info: renderer.info };
}
