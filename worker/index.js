// Backend for the website and the admin area. Runs on Cloudflare Workers with a D1 database.
const HOUR = 3600e3, SESSION = 12 * HOUR;
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const seal = async (salt, key) => { const k = await crypto.subtle.importKey('raw', enc.encode(salt), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, enc.encode(key))); };
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length); return d === 0; };

class Fail extends Error { constructor(status, message) { super(message); this.status = status; } }
const json = (data, status = 200) => new Response(status === 204 ? null : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

/* ---------- checks on everything that is saved ---------- */
const text = (max, need) => (v, n) => { v = v == null ? '' : String(v).trim(); if (need && !v) throw new Fail(400, `${n} is missing.`); if (v.length > max) throw new Fail(400, `${n} is too long.`); return v; };
const maybe = f => (v, n) => (v == null || v === '' ? null : f(v, n));
const whole = (lo, hi) => (v, n) => { v = Math.round(Number(v)); if (!(v >= lo && v <= hi)) throw new Fail(400, `${n} must be between ${lo} and ${hi}.`); return v; };
const oneOf = (...a) => (v, n) => { if (!a.includes(v)) throw new Fail(400, `${n} is not valid.`); return v; };
const flag = v => v === true;
const day = (v, n) => { if (!/^\d{4}-\d\d-\d\d$/.test(v) || isNaN(new Date(v))) throw new Fail(400, `${n} is not a date.`); return v; };
const link = (v, n) => { v = String(v ?? '').trim(); if (v && !/^https?:\/\/\S{3,1000}$/i.test(v)) throw new Fail(400, `${n} must start with https://`); return v; };
const photo = (v, n) => { if (!/^(\/api\/photos\/[0-9a-f]{32}|\/images\/[\w.-]+|https:\/\/\S{3,1000})$/.test(v)) throw new Fail(400, `${n} is not valid. Choose the photo again.`); return v; };
const list = (max, f) => (v, n) => { if (v == null) return []; if (!Array.isArray(v) || v.length > max) throw new Fail(400, `${n}: at most ${max}.`); return v.map(x => f(x, n)); };
const faq = (v, n) => ({ question: text(300, true)(v?.question, n), answer: text(2000, true)(v?.answer, n) });
const icon = (v, n) => text(300)(v, n);
const links = v => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).slice(0, 6).map(([k, u]) => [String(k).slice(0, 30), link(u, 'Link')]));

const KINDS = {
  projects: { title: [text(140, true), 'Project name'], location: [text(140, true), 'Location'], status: [oneOf('ongoing', 'completed'), 'Status'], category: [text(60, true), 'Type'], value: [text(40, true), 'Value'], phase: [maybe(text(80)), 'Phase'], startDate: [day, 'Start date'], endDate: [maybe(day), 'End date'], progress: [whole(0, 100), 'Progress'], description: [text(6000, true), 'Description'], imageUrl: [photo, 'Main photo'], images: [list(12, photo), 'Photos'], featured: [flag, 'Homepage'] },
  services: { title: [text(140, true), 'Service name'], description: [text(3000, true), 'Description'], features: [list(40, text(140, true)), 'What is included'], icon: [icon, 'Icon'], order: [whole(0, 9999), 'Position'] },
  team: { name: [text(100, true), 'Name'], role: [text(100, true), 'Role'], bio: [text(2000), 'About'], avatarUrl: [maybe(photo), 'Photo'], socialLinks: [links, 'Links'], order: [whole(0, 9999), 'Position'] },
  testimonials: { clientName: [text(100, true), 'Client name'], clientTitle: [text(140, true), 'About the client'], message: [text(3000, true), 'Review'], rating: [whole(1, 5), 'Stars'], avatarUrl: [maybe(photo), 'Photo'], featured: [flag, 'Featured'] },
};
const ENQUIRY = { name: [text(100, true), 'Name'], phone: [text(30, true), 'Phone'], email: [maybe(text(200)), 'Email'], message: [maybe(text(4000)), 'Message'] };
const line = text(400), para = text(3000), number = whole(0, 1e6);
const SETTINGS = { heroHeadline: line, heroSubtitle: line, overviewTitle: line, overviewDescription: para, totalProjects: number, completedProjects: number, happyClients: number, yearsExperience: number, teamSize: number, ownerPhone: line, officePhone: line, whatsappNumber: line, officeName: line, officeAddress: line, mapsUrl: link, googleReviewUrl: link, instagramUrl: link, galleryImages: list(24, photo), faqs: list(60, faq) };
function check(rules, body, part) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Fail(400, 'Nothing was sent.');
  const out = {}; for (const [k, r] of Object.entries(rules)) { if (part && !(k in body)) continue; const [f, n] = Array.isArray(r) ? r : [r, k]; out[k] = f(body[k], n); } return out;
}

/* ---------- database ---------- */
const row = r => ({ ...JSON.parse(r.data), id: r.id, createdAt: r.created_at });
const all = async (db, kind) => (await db.prepare('SELECT id, data, created_at FROM records WHERE kind = ? ORDER BY id').bind(kind).all()).results.map(row);
const one = async (db, kind, id) => { const r = await db.prepare('SELECT id, data, created_at FROM records WHERE kind = ? AND id = ?').bind(kind, id).first(); if (!r) throw new Fail(404, 'This was already deleted.'); return row(r); };
const settings = async db => JSON.parse((await db.prepare('SELECT data FROM settings WHERE id = 1').first())?.data ?? '{}');
const photosIn = x => [...new Set(JSON.stringify(x ?? null).match(/\/api\/photos\/[0-9a-f]{32}/g) ?? [])].map(u => u.slice(12));
// Photos belong to the record that shows them: keep the new ones, remove the ones no longer shown
function photoChanges(db, before, after) {
  const a = photosIn(before), b = photosIn(after);
  return [...b.filter(x => !a.includes(x)).map(x => db.prepare('UPDATE photos SET used = 1 WHERE id = ?').bind(x)), ...a.filter(x => !b.includes(x)).map(x => db.prepare('DELETE FROM photos WHERE id = ?').bind(x))];
}
// Allows `most` tries per person in the given time. Addresses are stored only as a hash and removed after a day.
async function limit(db, req, what, most, ms, add = true) {
  const who = `${what}:${(await sha(`${what}|${req.headers.get('CF-Connecting-IP') ?? 'local'}`)).slice(0, 24)}`, now = Date.now();
  const n = (await db.prepare('SELECT count(*) AS n FROM hits WHERE who = ? AND at > ?').bind(who, now - ms).first()).n;
  if (n >= most) throw new Fail(429, 'Too many tries. Wait a few minutes, then try again.');
  const hit = () => db.batch([db.prepare('INSERT INTO hits (who, at) VALUES (?, ?)').bind(who, now), db.prepare('DELETE FROM hits WHERE at < ?').bind(now - 24 * HOUR)]);
  if (add) await hit(); return hit;
}
async function admin(db, req) {
  const t = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('Authorization') ?? '')?.[1];
  const s = t && await db.prepare('SELECT hash, username FROM sessions WHERE hash = ? AND expires > ?').bind(await sha(t), Date.now()).first();
  if (!s) throw new Fail(401, 'Log in first.'); return s;
}
const verify = async (db, username, key) => {
  const a = await db.prepare('SELECT salt, hash FROM admins WHERE username = ?').bind(username).first();
  return same(await seal(a?.salt ?? 'none', key), a?.hash ?? '0'.repeat(64)) && !!a;
};
const isKey = k => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k);

/* ---------- requests ---------- */
async function api(req, env, ctx, url) {
  const db = env.DB, m = req.method, path = url.pathname, [, , kind, id, extra] = path.split('/');
  const body = async max => { const t = await req.text(); if (t.length > max) throw new Fail(413, 'This is too large.'); try { return JSON.parse(t); } catch { throw new Fail(400, 'This could not be read.'); } };

  // Open to everyone
  if (path === '/api/site' && m === 'GET') {
    const [s, rows] = await Promise.all([settings(db), db.prepare("SELECT id, kind, data, created_at FROM records WHERE kind <> 'callbacks' ORDER BY id").all()]);
    const of = k => rows.results.filter(r => r.kind === k).map(row), p = of('projects'), order = (a, b) => a.order - b.order;
    return json({ settings: s, projects: p.filter(x => x.featured), ongoing: p.filter(x => x.status === 'ongoing'), services: of('services').sort(order), team: of('team').sort(order), testimonials: of('testimonials').filter(x => x.featured) });
  }
  if (kind === 'photos' && id && m === 'GET') {
    const cache = caches.default, hit = await cache.match(req); if (hit) return hit;
    const p = /^[0-9a-f]{32}$/.test(id) && await db.prepare('SELECT data FROM photos WHERE id = ?').bind(id).first(); if (!p) throw new Fail(404, 'Photo not found.');
    const cut = p.data.indexOf(','), raw = atob(p.data.slice(cut + 1)), b = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
    const r = new Response(b, { headers: { 'Content-Type': p.data.slice(5, p.data.indexOf(';')), 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
    ctx.waitUntil(cache.put(req, r.clone())); return r;
  }
  if (path === '/api/public/callbacks' && m === 'POST') {
    const b = await body(20000), v = check(ENQUIRY, b); if ((v.phone.match(/\d/g) ?? []).length < 8) throw new Fail(400, 'Check the phone number.');
    await limit(db, req, 'enquiry', 5, HOUR);
    await db.prepare("INSERT INTO records (kind, data, created_at) VALUES ('callbacks', ?, ?)").bind(JSON.stringify({ ...v, status: 'pending' }), new Date().toISOString()).run(); return json({ ok: true }, 201);
  }
  if (path === '/api/auth/login' && m === 'POST') {
    const b = await body(2000), miss = await limit(db, req, 'login', 8, HOUR / 4, false), username = String(b?.username ?? '').trim().toLowerCase();
    if (!isKey(b?.key) || !await verify(db, username, b.key)) { await miss(); throw new Fail(401, 'The username or password is wrong.'); }
    const token = random(32), now = Date.now();
    await db.batch([db.prepare('INSERT INTO sessions (hash, username, expires) VALUES (?, ?, ?)').bind(await sha(token), username, now + SESSION), db.prepare('DELETE FROM sessions WHERE expires < ?').bind(now)]);
    return json({ token });
  }

  // Everything below needs a login
  const me = await admin(db, req);
  if (path === '/api/auth/logout' && m === 'POST') { await db.prepare('DELETE FROM sessions WHERE hash = ?').bind(me.hash).run(); return json(null, 204); }
  if (path === '/api/auth/password' && m === 'POST') {
    const b = await body(2000), miss = await limit(db, req, 'login', 8, HOUR / 4, false);
    if (!isKey(b?.key) || !isKey(b?.next)) throw new Fail(400, 'Fill in both passwords.');
    if (!await verify(db, me.username, b.key)) { await miss(); throw new Fail(403, 'The current password is wrong.'); }
    const salt = random(16);
    await db.batch([db.prepare('UPDATE admins SET salt = ?, hash = ? WHERE username = ?').bind(salt, await seal(salt, b.next), me.username), db.prepare('DELETE FROM sessions WHERE username = ? AND hash <> ?').bind(me.username, me.hash)]); return json(null, 204);
  }
  if (path === '/api/auth/me' && m === 'GET') return json({ username: me.username });
  if (path === '/api/settings') {
    if (m === 'GET') return json(await settings(db));
    if (m === 'PUT') { const old = await settings(db), v = check(SETTINGS, await body(200000), true); await db.batch([db.prepare('INSERT INTO settings (id, data) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data').bind(JSON.stringify(v)), ...photoChanges(db, old, v)]); return json(v); }
  }
  if (path === '/api/photos' && m === 'POST') {
    const { data } = await body(1800000) ?? {}; if (typeof data !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{100}/.test(data)) throw new Fail(400, 'This is not a photo.');
    const pid = random(16), now = Date.now();
    await db.batch([db.prepare('INSERT INTO photos (id, data, created_at) VALUES (?, ?, ?)').bind(pid, data, new Date(now).toISOString()), db.prepare('DELETE FROM photos WHERE used = 0 AND created_at < ?').bind(new Date(now - 24 * HOUR).toISOString())]);
    return json({ url: `/api/photos/${pid}` }, 201);
  }
  if (path === '/api/backup' && m === 'GET') return json({ made: new Date().toISOString(), settings: await settings(db), records: (await db.prepare('SELECT id, kind, data, created_at FROM records ORDER BY id').all()).results.map(r => ({ kind: r.kind, ...row(r) })), photos: (await db.prepare('SELECT id FROM photos WHERE used = 1').all()).results.map(p => p.id) });

  const rules = KINDS[kind]; if (extra !== undefined || (!rules && kind !== 'callbacks')) throw new Fail(404, 'Not found.');
  if (!id) {
    if (m === 'GET') return json(await all(db, kind));
    if (m === 'POST' && rules) {
      const v = check(rules, await body(200000)), at = new Date().toISOString(); if (kind === 'projects') v.slug = `${v.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'project'}-${random(3)}`;
      const [r] = await db.batch([db.prepare('INSERT INTO records (kind, data, created_at) VALUES (?, ?, ?) RETURNING id').bind(kind, JSON.stringify(v), at), ...photoChanges(db, null, v)]); return json({ ...v, id: r.results[0].id, createdAt: at }, 201);
    }
  } else if (/^\d{1,12}$/.test(id)) {
    if (m === 'PATCH') {
      const { id: n, createdAt, ...old } = await one(db, kind, +id), b = await body(200000), v = { ...old, ...(rules ? check(rules, b, true) : { status: oneOf('pending', 'contacted', 'resolved')(b?.status, 'Status') }) };
      await db.batch([db.prepare('UPDATE records SET data = ? WHERE id = ? AND kind = ?').bind(JSON.stringify(v), n, kind), ...photoChanges(db, old, v)]); return json({ ...v, id: n, createdAt });
    }
    if (m === 'DELETE') { const old = await one(db, kind, +id); await db.batch([db.prepare('DELETE FROM records WHERE id = ? AND kind = ?').bind(+id, kind), ...photoChanges(db, old, null)]); return json(null, 204); }
  }
  throw new Fail(404, 'Not found.');
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await api(req, env, ctx, url); }
    catch (e) { if (e instanceof Fail) return json({ message: e.message }, e.status); console.error(e); return json({ message: 'Something went wrong on the server. Try again.' }, 500); }
  },
};
