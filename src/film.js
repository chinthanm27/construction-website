// Plays the rendered film like a video you can scrub. Frames arrive as short H.264 groups that the
// browser decodes ahead of the playhead, so every picture is a real, sharp frame.
// Positions are in rendered frames: 0–200 is the build, 200–280 the walk indoors.
export const BUILT = 200, LAST = 280;
const ahead = 18, behind = 3; // decoded pictures kept around the playhead; each is about 8 MB of graphics memory

class Clip {
  constructor(url) { this.url = url; this.packets = []; this.pics = new Map(); this.pending = new Set(); this.copies = []; this.heads = []; this.got = 0; }

  async load(onGroup) {
    // A long film comes in parts (hosting allows 25 MB a file); they are read one after another as one stream
    const urls = [this.url].flat(); let rd = null;
    const read = async () => {
      for (;;) {
        if (!rd) { const u = urls.shift(); if (!u) return { done: true }; const r = await fetch(u); if (!r.ok) throw new Error(u); rd = r.body.getReader(); }
        const got = await rd.read(); if (!got.done) return got; rd = null;
      }
    };
    let buf = new Uint8Array(0), n = 0;
    const need = async k => { // read until k bytes are buffered
      const parts = [buf]; let have = buf.length;
      while (have < k) { const { done, value } = await read(); if (done) throw new Error('short file'); parts.push(value); have += value.length; }
      if (parts.length > 1) { buf = new Uint8Array(have); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; } }
    };
    await need(4); const hl = new DataView(buf.buffer, buf.byteOffset).getUint32(0, true);
    await need(4 + hl); this.head = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + hl))); buf = buf.subarray(4 + hl);
    const { sizes, gop } = this.head; this.n = sizes.length;
    this.makeDecoder();
    for (let g = 0; g < this.n; g += gop) {
      const part = sizes.slice(g, g + gop), sum = part.reduce((a, b) => a + b, 0);
      await need(sum); let o = 0;
      for (const s of part) { this.packets.push(buf.slice(o, o + s)); o += s; }
      buf = buf.subarray(sum); this.got = this.packets.length; onGroup?.(this.got / this.n);
      await new Promise(r => setTimeout(r)); // let the page draw between groups
    }
  }
  makeDecoder() {
    const { codec, w, h } = this.head;
    this.dec = new VideoDecoder({
      output: f => {
        const i = Math.round(f.timestamp / 1000);
        if (this.pics.has(i) || !this.close(i)) { f.close(); return; }
        this.copies.push(createImageBitmap(f).then(b => { if (this.close(i) && !this.pics.has(i)) this.pics.set(i, b); else b.close(); }, () => {}).finally(() => f.close()));
      },
      error: () => { this.broken = (this.broken || 0) + 1; if (this.broken < 4) this.makeDecoder(); },
    });
    // On laptops with built-in graphics, decoding on the graphics chip holds up drawing the page. The processor has room to spare.
    this.dec.configure({ codec, codedWidth: w, codedHeight: h, hardwareAcceleration: this.broken ? 'no-preference' : 'prefer-software', optimizeForLatency: false });
  }
  close(i) { return this.heads.some(([h, d]) => i > h - (d < 0 ? ahead : behind) - 1 && i < h + (d < 0 ? behind : ahead) + 1); }
  // Most urgent group first: under the playhead, then the one it is heading for
  next() {
    const { gop } = this.head, order = [];
    for (const [h] of this.heads) order.push(Math.floor(Math.round(h) / gop));
    for (const [h, d] of this.heads) { const s = d < 0 ? -1 : 1, z = Math.floor((h + s * ahead) / gop); for (let g = Math.floor(Math.round(h) / gop); s * (z - g) >= 0; g += s) order.push(g); } // every group on the way, none skipped
    for (const g of order) {
      if (g < 0 || g * gop >= this.got) continue;
      const end = Math.min(this.n, (g + 1) * gop);
      for (let i = g * gop; i < end; i++) if (this.close(i) && !this.pics.has(i) && !this.pending.has(i)) return [g * gop, end];
    }
    return null;
  }
  async run() {
    if (this.running) return; this.running = true;
    for (let job; (job = this.next());) {
      let [i, end] = job;
      // Nothing past the last picture still wanted needs decoding
      while (end > i + 1 && !this.close(end - 1)) end--;
      for (let k = i; k < end; k++) this.pending.add(k);
      try {
        for (; i < end; i++)
          this.dec.decode(new EncodedVideoChunk({ type: i % this.head.gop ? 'delta' : 'key', timestamp: i * 1000, data: this.packets[i] }));
        await this.dec.flush();
        await Promise.all(this.copies); this.copies = [];
      } catch { await new Promise(r => setTimeout(r, 60)); }
      this.pending.clear();
    }
    this.running = false;
  }
  // heads: positions about to be drawn, with their direction of travel
  aim(heads) {
    if (!this.head) return;
    this.heads = heads.map(([f, d]) => [Math.min(this.n - 1, Math.max(0, f * this.head.per)), d]);
    for (const [i, b] of this.pics) if (!this.close(i) && b !== this.shown) { b.close(); this.pics.delete(i); }
    if (this.heads.length) this.run();
  }
  // Hand the unpacked pictures back; they are unpacked again when next needed
  release() { this.heads = []; this.shown = null; for (const b of this.pics.values()) b.close(); this.pics.clear(); }
  // How far the camera has moved from picture `at` towards position f: [scale, x, y]
  glide(f) {
    const t = Math.min(this.n - 1, Math.max(0, f * this.head.per)), d = t - this.at;
    if (Math.abs(d) < 0.02 || Math.abs(d) > 1) return null;
    const [s, x, y] = this.head.mv[d > 0 ? this.at : this.at - 1];
    if (d > 0) return [1 + (s - 1) * d, x * d, y * d];
    const k = 1 + (1 / s - 1) * -d; return [k, (-x / s) * -d, (-y / s) * -d];
  }
  pick(f) { // the decoded picture nearest to f
    if (!this.head) return null;
    const t = f * this.head.per, r = Math.min(this.n - 1, Math.round(t)); let best = this.pics.get(r) && r;
    if (best === undefined) { let d = 1e9; for (const i of this.pics.keys()) if (Math.abs(i - t) < d) { d = Math.abs(i - t); best = i; } }
    this.at = best; return (this.shown = best === undefined ? null : this.pics.get(best));
  }
}

export function createFilm(canvas, onProgress) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const kind = innerWidth / innerHeight < 0.8 ? 'm' : 'd', base = `/film/${kind}/`;
  const stills = {}, last = {};
  const still = name => {
    if (!stills[name]) { stills[name] = {}; fetch(`${base}${name}.webp`).then(r => (r.ok ? r.blob() : Promise.reject())).then(createImageBitmap).then(b => { stills[name].b = b; }).catch(() => {}); }
    return stills[name].b;
  };
  const video = 'VideoDecoder' in window;
  const orbit = new Clip(`${base}orbit.bin`), film = new Clip(kind === 'd' ? [`${base}film.0.bin`, `${base}film.1.bin`] : `${base}film.bin`);
  const loaded = !video ? new Promise(ok => { onProgress(1); setTimeout(ok, 300); still('110'); }) : (async () => {
    let filmPart = 0, orbitPart = 0; const tell = () => onProgress(Math.min(1, orbitPart * 0.75 + Math.min(1, filmPart * 8) * 0.25));
    await orbit.load(k => { orbitPart = k; tell(); });
    const all = film.load(k => { filmPart = k; tell(); }); all.catch(() => {});
    // Start once the opening can play and the first stage is in
    await new Promise(ok => { const t = setInterval(() => { orbit.aim([[24, 1]]); if (filmPart > 0.12 && orbit.pics.size > 5) { clearInterval(t); ok(); } }, 60); setTimeout(() => { clearInterval(t); ok(); }, 9000); });
  })().catch(() => {});

  function paint(b, alpha, v, clip, g) {
    if (!b || alpha <= 0) return;
    const W = canvas.width, H = canvas.height, k = Math.max(W / b.width, H / b.height) * v.zoom, w = b.width * k, h = b.height * k;
    const x = (W - w) * Math.min(1, Math.max(0, 0.5 + v.x)), y = (H - h) * Math.min(1, Math.max(0, 0.5 + v.y));
    ctx.save();
    if (clip) { ctx.beginPath(); ctx.rect(0, clip[0] * H, W, (clip[1] - clip[0]) * H); ctx.clip(); }
    ctx.globalAlpha = Math.min(1, alpha);
    // Whole-pixel placement keeps one film pixel on one screen pixel
    if (Math.abs(k - 1) < 0.002) ctx.drawImage(b, Math.round(x), Math.round(y)); else ctx.drawImage(b, x, y, w, h);
    if (g) { // same sharp picture, carried along the camera's path; the copy beneath fills the edges
      const s = g[0], gw = w * s, gh = h * s;
      ctx.drawImage(b, x + w / 2 + g[1] * w - gw / 2, y + h / 2 + g[2] * h - gh / 2, gw, gh);
    }
    ctx.restore();
    if (clip) { const e = clip[0] > 0.001 ? clip[0] : clip[1]; if (e > 0.001 && e < 0.999) { ctx.fillStyle = '#f2ab27'; ctx.fillRect(0, e * H - 2, W, 4); } }
  }

  function resize() {
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, (kind === 'd' ? 1920 : 1080) / r.width);
    canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d); ctx.imageSmoothingQuality = 'high';
  }
  resize();

  // The film follows the scroll like a projector: whole pictures only, always in order, on an even beat.
  // The beat (pictures per 1/60 s) changes in steps and only when clearly needed. A beat that keeps changing looks like shaking.
  const BEATS = [1 / 6, 1 / 4, 1 / 2, 1, 2];
  let cur = 0, beat = 0, phase = 0, owed = 0, then = 0, facing = 1;
  function follow(f) {
    const { per } = film.head, goal = Math.min(film.n - 1, Math.max(0, f * per)), now = performance.now();
    owed += Math.min(100, now - then) / (1000 / 60); then = now;
    let ticks = Math.round(owed); owed -= ticks;
    if (Math.abs(goal - cur) > 300) { cur = Math.round(goal); phase = 0; return cur / per; } // a menu jump
    for (; ticks > 0; ticks--) {
      const gap = goal - cur, far = Math.abs(gap), want = far * 0.1;
      if (far < 0.6) { beat = 0; phase = 0; break; }
      if (Math.sign(gap) !== facing) { facing = Math.sign(gap); beat = 0; phase = 0; }
      while (beat < BEATS.length - 1 && want > BEATS[beat + 1]) beat++;
      while (beat > 0 && want < BEATS[beat] * 0.55) beat--;
      phase += BEATS[beat];
      const step = Math.min(Math.floor(phase + 1e-6), Math.round(far)); if (step < 1) continue;
      // Wait for a picture that is not unpacked yet rather than show another one in its place
      if (!film.pics.has(cur + facing * step)) { phase = 1; if (far < 60 || film.pics.size) break; }
      phase -= step; cur += facing * step;
    }
    film.facing = facing; return cur / per;
  }
  // Phones have fewer pictures, so there the last one glides along the camera's path in between
  let was = -1, rest = 0, pos = 0, last_ = 0;
  function settle(f) {
    if (!film.head) return f;
    if (film.head.per >= 2) return follow(f);
    const now = performance.now(), dt = Math.min(50, now - last_); last_ = now;
    const { per } = film.head, moved = Math.abs(f - was) > 0.003; was = f; rest = moved ? 0 : rest + 1;
    const goal = rest > 3 ? Math.round(f * per) / per : f, gap = goal - pos;
    if (Math.abs(gap) > 150) return (pos = goal);
    const most = 0.1 * dt;
    return (pos = Math.abs(gap) < 0.004 ? goal : pos + Math.min(most, Math.max(-most, gap * (1 - Math.exp(-dt / 45)))));
  }

  return {
    loaded, resize, still,
    get debug() { return { film, orbit }; },
    at: null, // the film position now on screen, while a single film shot is showing
    // shots: [{ f } film | { o } opening arc 0–48 | { still }, alpha, clip], painted in order
    render(shots, v) {
      if (video) {
        const only = shots.filter(([q, a]) => a > 0 && !q.still && q.f !== undefined);
        this.at = null;
        if (only.length === 1) { const q = only[0], now = this.at = settle(q[0].f); shots = shots.map(s => (s === q ? [{ f: now }, ...q.slice(1)] : s)); }
        const heads = { f: [], o: [] };
        for (const [q, a] of shots) if (a > 0) for (const key of ['f', 'o']) if (!q.still && q[key] !== undefined) { const n = heads[key].length, id = key + n; const was = last[id] ?? [0, 1], d = Math.sign(q[key] - was[0]) || was[1]; heads[key].push([q[key], d]); last[id] = [q[key], d]; }
        if (only.length === 1 && film.facing) heads.f[0][1] = film.facing;
        film.aim(heads.f); orbit.aim(heads.o);
      }
      for (const [q, alpha, clip] of shots) {
        if (alpha <= 0) continue;
        if (q.still) { const b = still(q.still); if (b) paint(b, alpha, v, clip); }
        else if (!video) { const f = q.f ?? BUILT, n = Math.round((f <= BUILT ? (f / BUILT) * 110 : 110 + ((f - BUILT) / 80) * 44) / 5) * 5; paint(still(String(Math.min(154, n)).padStart(3, '0')), alpha, v, clip); }
        else if (q.o !== undefined) {
          // The arc moves under two pixels a frame, so neighbours blend without ghosting
          const t = q.o * (orbit.head?.per ?? 1), a = orbit.pics.get(Math.floor(t)), b = orbit.pics.get(Math.ceil(t));
          if (a && b) { orbit.shown = a; paint(a, alpha, v, clip); if (b !== a) paint(b, alpha * (t % 1), v, clip); } else paint(orbit.pick(q.o), alpha, v, clip);
        } else { const at = q.f, b = film.pick(at); if (b) paint(b, alpha, v, clip, film.head.per >= 2 ? null : film.glide(at)); }
      }
    },
    // Each picture holds about 8 MB of graphics memory, so keep none while no film is on screen
    rest() { if (film.pics.size || orbit.pics.size) { film.release(); orbit.release(); } },
    warm(names) { names.forEach(still); },
    ctx,
  };
}
