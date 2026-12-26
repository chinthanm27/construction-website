// Live 3D architect's model for the Architectural Design section. Plain WebGL2, no library.
// Solid boxes hide what is behind them; their edges are drawn as crisp lines in the shader.
import { BOXES } from './model-data.js';

const G = { site: 0, frame: 1, wall: 2, finish: 3, glass: 4, room: 5, car: 6, tree: 7, vastu: 8, dimHouse: 9, dimHigh: 10, dimSite: 11 }, N = 12, ALL = 13;
const house = { frame: ALL, wall: ALL, finish: ALL, glass: ALL, room: ALL, car: ALL, site: ALL }, plan = { frame: 1.75, wall: 1.75, finish: 1.75, glass: 1.75, room: 1.75, car: 1.75 };
// yaw, pitch in degrees; r = metres that must fit; at = what the camera looks at; cut = height each group is built up to
const VIEWS = {
  plan: { yaw: 0, pitch: 89.4, fov: 14, r: 7.8, at: [-.2, 0, .3], cut: { ...plan, dimHouse: ALL }, labels: ['rooms', 'width'] },
  elevation: { yaw: 0, pitch: 1.5, fov: 12, r: 8, at: [.3, 4.5, 0], cut: { ...house, dimHouse: ALL, dimHigh: ALL }, labels: ['width', 'height'] },
  exterior: { yaw: 34, pitch: 15, fov: 34, r: 9.2, at: [0, 4.3, 0], spin: 9, cut: { ...house, tree: ALL } },
  space: { yaw: -26, pitch: 46, fov: 30, r: 8, at: [-.2, .6, -.4], spin: 4, cut: { ...plan, site: .1 }, hl: ['room', 'car'], labels: ['rooms'] },
  vastu: { yaw: 0, pitch: 89.4, fov: 14, r: 9.6, at: [-.2, 0, 0], cut: { ...plan, vastu: ALL }, labels: ['compass'] },
  modern: { yaw: -30, pitch: 7, fov: 40, r: 7.9, at: [0, 4.3, 0], spin: 5, cut: house, hl: ['finish'] },
  structure: { yaw: 40, pitch: 20, fov: 32, r: 8.7, at: [0, 4.2, 0], spin: 10, cut: { frame: ALL }, hl: ['frame'] },
  approval: { yaw: 0, pitch: 89.4, fov: 14, r: 13.2, at: [0, 0, -.7], cut: { ...house, dimSite: ALL }, hl: ['site'], labels: ['site'] },
  landscape: { yaw: 28, pitch: 30, fov: 34, r: 12.2, at: [0, 3.2, -1], spin: 6, cut: { ...house, tree: ALL }, hl: ['tree', 'site'] },
  levels: { yaw: 34, pitch: 14, fov: 30, r: 11.6, at: [0, 7.6, 0], spin: 9, apart: 1, cut: { frame: ALL, wall: ALL, finish: ALL, glass: ALL, room: ALL, car: ALL } },
};
export const viewFor = t => { t = String(t).toLowerCase(); return /floor/.test(t) ? 'plan' : /elevation/.test(t) ? 'elevation' : /3d|exterior/.test(t) ? 'exterior' : /space/.test(t) ? 'space' : /vastu/.test(t) ? 'vastu' : /modern|contemp/.test(t) ? 'modern' : /struct/.test(t) ? 'structure' : /approv|permit/.test(t) ? 'approval' : /landsc|garden/.test(t) ? 'landscape' : /consult/.test(t) ? 'levels' : 'exterior'; };
const LABELS = {
  rooms: [['Bedroom', -4.2, 1.8, -3.2], ['Kitchen', 4.1, 1.8, -3.6], ['Living', .5, 1.8, -.6], ['Car porch', -4.3, 1.8, 2.6]],
  width: [['13.5 m', -.2, 0, 6.15]], height: [['9.4 m', 8.75, 4.7, 3]],
  compass: [['N', -.2, 2, -8.7], ['S', -.2, 2, 8.7], ['E', 8.5, 2, 0], ['W', -8.9, 2, 0]],
  site: [['23.6 m', 0, 0, 10.9], ['20.5 m', 12.9, 0, -.6]],
};

const VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec3 corner; layout(location=1) in float face; layout(location=2) in vec3 lo; layout(location=3) in vec3 hi; layout(location=4) in vec2 info; layout(location=5) in float flags;
layout(location=6) in vec3 at; layout(location=7) in vec4 ab;
uniform mat4 M; uniform float cut[${N}], hl[${N}], apart; uniform int mode;
out vec2 vAB; out vec2 vSize; out vec3 vN; out float vHl, vH, vCut, vG; flat out int vF; out vec3 vP;
void main(){
  int g=int(info.x+.5); vec3 p; vF=15; vG=info.x;
  if(mode==0){
    float c=cut[g]; vec3 h=vec3(hi.x,min(hi.y,c),hi.z); p=mix(lo,h,corner); vec3 s=h-lo,q=p-lo; int f=int(face+.5),a=f/2;
    vAB=a==0?q.yz:a==1?q.xz:q.xy; vSize=a==0?s.yz:a==1?s.xz:s.xy; vN=vec3(0); vN[a]=f%2==1?1.:-1.;
    vF=(int(flags)>>(f*4))&15; if(hi.y>c&&f==3) vF=15;
    vCut=c; if(c<=lo.y+.001){ gl_Position=vec4(2,2,2,1); return; }
  } else {
    p=at; vAB=ab.xy; vSize=ab.zw; vN=vec3(0,1,0); vCut=100.; g=${G.tree}; vG=${G.tree}.;
    if(mode==1){ float k=clamp(cut[g]/${ALL}.,0.,1.); p.y*=k; if(k<.01){ gl_Position=vec4(2,2,2,1); return; } }
  }
  vHl=mode==2?0.:hl[g]; vH=p.y; p.y+=info.y*apart*3.1; vP=p; gl_Position=M*vec4(p,1);
}`;
const FS = `#version 300 es
precision highp float; precision highp int;
in vec2 vAB; in vec2 vSize; in vec3 vN; in float vHl, vH, vCut, vG; flat in int vF; in vec3 vP; uniform int mode; uniform float px, ink; out vec4 o;
float line(float d,float w){ return 1.-smoothstep(w-.6,w+.6,d/max(fwidth(d),1e-5)); }
void main(){
  vec3 paper=vec3(.427,.118,.066), white=vec3(1,.965,.94), gold=vec3(.95,.67,.153);
  if(mode==2){ // ground: a drawing-sheet grid that fades out
    vec2 a=abs(fract(vP.xz-.5)-.5)/fwidth(vP.xz), b=abs(fract(vP.xz/5.-.5)-.5)/fwidth(vP.xz/5.); float d=length(vP.xz);
    float g=max((1.-smoothstep(0.,1.3,min(a.x,a.y)))*.1,(1.-smoothstep(0.,1.6,min(b.x,b.y)))*.2)*(1.-smoothstep(10.,34.,d)); float sh=.16*(1.-smoothstep(4.,13.,d))*ink; o=vec4(mix(paper*(1.-sh),white,g),1); return; }
  float e=0., w=px*mix(1.05,1.35,vHl);
  if((vF&1)!=0) e=max(e,line(vAB.x,w)); if((vF&2)!=0) e=max(e,line(vSize.x-vAB.x,w)); if((vF&4)!=0) e=max(e,line(vAB.y,w)); if((vF&8)!=0) e=max(e,line(vSize.y-vAB.y,w));
  float lit=.5+.5*dot(normalize(vN),normalize(vec3(.35,.8,.5)));
  vec3 fill=paper*mix(.62,1.5,lit); if(vG>3.5&&vG<4.5) fill=mix(fill,gold,.38);
  bool mark=vG>7.5; if(mark){ o=vec4(gold,1); return; }
  fill=mix(fill,gold*mix(.45,.95,lit),vHl*.62);
  float near=1.-smoothstep(0.,.22,vCut-vH); if(vCut<12.5&&vCut>1.9) { fill=mix(fill,gold,near*.8); }
  o=vec4(mix(fill,mix(white,vec3(1.,.9,.68),vHl),e*.94),1);
}`;

export function createModel(canvas, labelBox) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' }); if (!gl) return null;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  gl.useProgram(pr); const U = n => gl.getUniformLocation(pr, n), u = { M: U('M'), cut: U('cut'), hl: U('hl'), apart: U('apart'), mode: U('mode'), px: U('px'), ink: U('ink') };

  // Boxes of the house, then the marks drawn over it
  const inst = []; const add = (x0, x1, y0, y1, z0, z1, g, flags = 0xffffff) => inst.push(x0, y0, z0, x1, y1, z1, g, g > 6 || g === 0 ? 0 : y0 >= 6.3 ? 2 : y0 >= 3.05 ? 1 : 0, flags);
  for (let i = 0; i < BOXES.length; i += 8) { const b = BOXES.slice(i, i + 8); add(...b.slice(0, 6).map(v => v / 100), b[6], b[7]); }
  const bar = (x0, z0, x1, z1, y, g, t = .035) => add(Math.min(x0, x1) - t, Math.max(x0, x1) + t, y, y + .03, Math.min(z0, z1) - t, Math.max(z0, z1) + t, g);
  for (let i = 0; i < 4; i++) { const a = -7.2 + i * 4.67, c = -7 + i * 4.67; bar(a, -7, a, 7.01, 2, G.vastu); bar(-7.2, c, 6.81, c, 2, G.vastu); }
  bar(-6.95, 5.75, 6.55, 5.75, .02, G.dimHouse); for (const x of [-6.95, 6.55]) bar(x, 5.5, x, 6, .02, G.dimHouse);
  add(7.98, 8.05, 0, 9.4, 2.97, 3.03, G.dimHigh); for (const y of [0, 9.33]) add(7.75, 8.28, y, y + .07, 2.97, 3.03, G.dimHigh);
  bar(-11.8, 10.2, 11.8, 10.2, .02, G.dimSite, .05); for (const x of [-11.8, 11.8]) bar(x, 9.9, x, 10.5, .02, G.dimSite, .05); bar(12.3, -10.95, 12.3, 9.5, .02, G.dimSite, .05); for (const z of [-10.95, 9.5]) bar(12, z, 12.6, z, .02, G.dimSite, .05);
  const count = inst.length / 9;
  const cube = []; for (let f = 0; f < 6; f++) { const a = f >> 1, w = f & 1, [p, q] = [[1, 2], [0, 2], [0, 1]][a]; for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const c = [0, 0, 0]; c[a] = w; c[p] = s; c[q] = t; cube.push(...c, f); } }
  // Palms where the real garden has them: a trunk and ribbon fronds
  const quads = []; const quad = (a, b, c, d, w, h) => [[a, 0, 0], [b, w, 0], [c, w, h], [a, 0, 0], [c, w, h], [d, 0, h]].forEach(([p, s, t]) => quads.push(...p, s, t, w, h));
  quad([-90, -.02, -90], [90, -.02, -90], [90, -.02, 90], [-90, -.02, 90], 180, 180);
  const palm = (x, z, h, seed) => {
    for (const [dx, dz] of [[.13, 0], [0, .13]]) quad([x - dx, 0, z - dz], [x + dx, 0, z + dz], [x + dx * .7, h, z + dz * .7], [x - dx * .7, h, z - dz * .7], .26, h);
    for (let i = 0; i < 11; i++) { const a = seed + i * .571, L = 2.5 + .5 * Math.sin(seed * 9 + i * 2.3), ca = Math.cos(a), sa = Math.sin(a), pt = (t, s) => { const w = s * .3 * Math.sin(Math.PI * Math.min(1, t * .9 + .12)); return [x + ca * L * t - sa * w, h + .9 * Math.sin(t * 2.1) - 1.9 * t * t, z + sa * L * t + ca * w]; };
      for (let j = 0; j < 5; j++) quad(pt(j / 5, -1), pt(j / 5, 1), pt((j + 1) / 5, 1), pt((j + 1) / 5, -1), .6, L / 5); }
  };
  [[10.2, -5, 9.6], [-7.6, -7.9, 10], [9.2, .9, 8.4], [8.4, -8.2, 10.6], [.9, -9.5, 11], [-3, -9.3, 11.6], [-10, 1.5, 7.2], [-10.3, 6.6, 5.8]].forEach((p, i) => palm(...p, i * 1.7));
  for (let i = 0; i < 16; i++) { const left = i < 8, x = left ? -11.1 : 11.1, z = -9 + (i % 8) * 2.35, r = .5 + .16 * Math.sin(i * 4); for (let k = 0; k < 3; k++) { const a = k * 1.047, c = Math.cos(a) * r, s = Math.sin(a) * r; quad([x - c, 0, z - s], [x + c, 0, z + s], [x + c * .6, r * 1.7, z + s * .6], [x - c * .6, r * 1.7, z - s * .6], r * 2, r * 1.7); } }
  const buf = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); }, attr = (i, n, st, off, div) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st * 4, off * 4); if (div) gl.vertexAttribDivisor(i, 1); };
  const boxes = gl.createVertexArray(); gl.bindVertexArray(boxes); buf(cube); attr(0, 3, 4, 0); attr(1, 1, 4, 3); buf(inst); attr(2, 3, 9, 0, 1); attr(3, 3, 9, 3, 1); attr(4, 2, 9, 6, 1); attr(5, 1, 9, 8, 1);
  const flat = gl.createVertexArray(); gl.bindVertexArray(flat); buf(quads); attr(6, 3, 7, 0); attr(7, 4, 7, 3);
  gl.enable(gl.DEPTH_TEST);

  const marks = Object.entries(LABELS).flatMap(([set, list]) => list.map(([text, ...p]) => { const el = document.createElement('span'); el.textContent = text; labelBox.append(el); return { set, p, el }; }));
  const cut = new Float32Array(N), hl = new Float32Array(N), cam = { yaw: -20, pitch: 60, fov: 20, r: 9, x: 0, y: 0, z: 0, apart: 0 };
  let name = 'plan', since = 0, then = 0, turn = 0, tilt = 0, dead = false, W = 0, H = 0;
  canvas.addEventListener('webglcontextlost', () => { dead = true; });

  const api = {
    get ok() { return !dead; }, get view() { return name; },
    show(v) { if (v === name) return; const y = cam.yaw % 360; cam.yaw = y > 180 ? y - 360 : y < -180 ? y + 360 : y; name = v; since = 0; turn = tilt = 0; },
    // Start again from an empty sheet
    reset(v = 'plan') { name = v; since = 0; turn = tilt = 0; cut.fill(0); hl.fill(0); Object.assign(cam, { yaw: -24, pitch: 58, fov: 20, r: 10, x: 0, y: 0, z: 0, apart: 0 }); then = 0; },
    drag(dx, dy) { turn += dx * .35; tilt = Math.max(-30, Math.min(30, tilt + dy * .2)); },
    render(now, narrow, still) {
      if (dead) return; const dt = then ? Math.min(.05, (now - then) / 1000) : .016; then = now; since += dt;
      const d = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d); if (w !== W || h !== H) { W = canvas.width = w; H = canvas.height = h; gl.viewport(0, 0, w, h); }
      const v = VIEWS[name], k = still ? 1 : 1 - Math.exp(-dt * 3.1), slow = still ? 1 : 1 - Math.exp(-dt * 2.3), go = (key, to) => { cam[key] += (to - cam[key]) * k; };
      go('yaw', v.yaw + turn + (still ? 0 : (v.spin ?? 0) * Math.sin(since * .45) * 2)); go('pitch', Math.max(1, Math.min(89.4, v.pitch + tilt - (Math.abs(turn) > 4 && v.pitch > 80 ? 42 : 0)))); go('fov', v.fov); go('r', v.r); go('x', v.at[0]); go('y', v.at[1]); go('z', v.at[2]); go('apart', v.apart ?? 0);
      for (const [key, g] of Object.entries(G)) { // each group is built up, or lowered into the sheet
        const to = v.cut[key] ?? 0, gap = to - cut[g]; cut[g] = still || g > 7 ? to : cut[g] + Math.sign(gap) * Math.min(Math.abs(gap), Math.max(1.6, Math.abs(gap) * 2.6) * dt); hl[g] += ((v.hl?.includes(key) ? 1 : 0) - hl[g]) * slow;
      }
      // The card covers the left on wide screens and the bottom on phones: centre the model in what is left
      const ox = narrow ? 0 : .46, oy = narrow ? .3 : -.03, free = Math.min((narrow ? .94 : .52) * (W / H), narrow ? .62 : .84), rad = Math.PI / 180, f = 1 / Math.tan(cam.fov * rad / 2), dist = cam.r * f / free;
      const cy = Math.cos(cam.yaw * rad), sy = Math.sin(cam.yaw * rad), cp = Math.cos(cam.pitch * rad), sp = Math.sin(cam.pitch * rad), R = [cy, 0, -sy], Up = [-sy * sp, cp, -cy * sp], B = [sy * cp, sp, cy * cp], T = [cam.x, cam.y, cam.z];
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], near = Math.max(.5, dist - 45), far = dist + 90, zz = (far + near) / (near - far), zw = 2 * far * near / (near - far), fx = f * H / W;
      // clip = P * V, written out: x = fx*R·(p-T) + ox*w, w = dist - B·(p-T)
      const wr = [-B[0], -B[1], -B[2], dist + dot(B, T)], xr = [0, 1, 2, 3].map(i => (i < 3 ? R[i] * fx : -dot(R, T) * fx) + ox * wr[i]), yr = [0, 1, 2, 3].map(i => (i < 3 ? Up[i] * f : -dot(Up, T) * f) + oy * wr[i]), zr = [0, 1, 2, 3].map(i => -zz * wr[i] + (i === 3 ? zw : 0));
      const M = []; for (let c = 0; c < 4; c++) M.push(xr[c], yr[c], zr[c], wr[c]);
      gl.uniformMatrix4fv(u.M, false, M); gl.uniform1fv(u.cut, cut); gl.uniform1fv(u.hl, hl); gl.uniform1f(u.apart, cam.apart); gl.uniform1f(u.px, d * (narrow ? .8 : 1)); gl.uniform1f(u.ink, Math.min(1, cut[G.frame] / 4));
      gl.clearColor(.427, .118, .066, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.bindVertexArray(flat); gl.vertexAttrib2f(4, G.tree, 0); gl.uniform1i(u.mode, 2); gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.uniform1i(u.mode, 1); gl.drawArrays(gl.TRIANGLES, 6, quads.length / 7 - 6);
      gl.bindVertexArray(boxes); gl.uniform1i(u.mode, 0); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);
      const cw = canvas.clientWidth, ch = canvas.clientHeight, ready = since > .7 && Math.abs(turn) < 4;
      for (const m of marks) { const on = ready && !!v.labels?.includes(m.set); m.el.classList.toggle('on', on); if (!on) continue; const p = [...m.p, 1], q = a => a[0] * p[0] + a[1] * p[1] + a[2] * p[2] + a[3], iw = q(wr); m.el.style.transform = `translate(${((q(xr) / iw + 1) / 2 * cw).toFixed(1)}px,${((1 - q(yr) / iw) / 2 * ch).toFixed(1)}px) translate(-50%,-50%)`; }
    },
  };
  return api;
}
