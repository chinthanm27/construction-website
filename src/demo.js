// Practice mode only (npm run demo). Answers the site's API calls from this browser, so nothing reaches the
// real server. vite.config.js adds this file in demo mode; it is never part of the normal build.
import { content } from './data.js';
import { loginKey } from './key.js';
const USER = 'admin', PASS = 'practice-only', TOKEN = 'practice';

const db = new Promise((ok, no) => { const r = indexedDB.open('anugraha-practice', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, run) => { const s = (await db).transaction('kv', mode), q = run(s.objectStore('kv')); return new Promise((ok, no) => { s.oncomplete = () => ok(q.result); s.onerror = s.onabort = () => no(s.error); }); };
const fresh = () => structuredClone({
  settings: content.settings, projects: [...content.projects, ...content.ongoing].map(p => ({ progress: p.status === 'completed' ? 100 : 0, images: [], phase: null, ...p })),
  services: content.services.map((s, i) => ({ icon: 'Home', order: i + 1, ...s })), team: content.team.map((m, i) => ({ order: i + 1, socialLinks: {}, ...m })),
  testimonials: content.testimonials.map(t => ({ featured: true, avatarUrl: null, ...t })), callbacks: [],
});
const reply = (status, data) => new Response(status === 204 ? null : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

let line = Promise.resolve(); // one request at a time, so two saves cannot overwrite each other
async function answer(path, method, body, auth) {
  if (path === '/api/auth/login') return body.username === USER && body.key === await loginKey(USER, PASS) ? reply(200, { token: TOKEN }) : reply(401, { message: 'Wrong login' });
  const all = (await tx('readonly', s => s.get('all'))) ?? fresh(), save = () => tx('readwrite', s => s.put(all, 'all'));
  const add = (list, x) => { const n = { ...x, id: Math.max(0, ...list.map(i => i.id)) + 1, createdAt: new Date().toISOString() }; list.push(n); return n; };
  if (path === '/api/public/callbacks' && method === 'POST') { const n = add(all.callbacks, { ...body, status: 'pending' }); await save(); return reply(201, n); }
  if (path === '/api/site') return reply(200, { ...all, callbacks: undefined, projects: all.projects.filter(p => p.featured), ongoing: all.projects.filter(p => p.status === 'ongoing') });
  const [, , kind, id] = path.split('/');
  if (kind === 'photos') return reply(201, { url: body.data }); // practice photos stay inside the record
  if (kind === 'auth' || kind === 'backup') return reply(400, { message: 'Not available in practice mode.' });
  if ((method !== 'GET' || kind === 'callbacks') && auth !== `Bearer ${TOKEN}`) return reply(401, { message: 'Log in first' });
  if (kind === 'settings') { if (method === 'PUT') { all.settings = body; await save(); } return reply(200, all.settings); }
  const list = all[kind]; if (!Array.isArray(list)) return reply(404, { message: 'Not found' });
  if (method === 'GET') return reply(200, id === 'featured' ? list.filter(p => p.featured) : id === 'ongoing' ? list.filter(p => p.status === 'ongoing') : ['services', 'team'].includes(kind) ? list.sort((a, b) => a.order - b.order) : list);
  if (method === 'POST') { const n = add(list, kind === 'projects' ? { slug: `practice-${Date.now()}`, ...body } : body); await save(); return reply(201, n); }
  const i = list.findIndex(x => String(x.id) === id); if (i < 0) return reply(404, { message: 'Not found' });
  if (method === 'DELETE') { list.splice(i, 1); await save(); return reply(204); }
  Object.assign(list[i], body); await save(); return reply(200, list[i]);
}
const real = window.fetch.bind(window);
window.fetch = (url, o = {}) => {
  if (!String(url).startsWith('/api/')) return real(url, o);
  const job = line.then(() => answer(new URL(url, location.href).pathname, o.method ?? 'GET', o.body ? JSON.parse(o.body) : null, new Headers(o.headers).get('Authorization')));
  line = job.catch(() => {}); return job;
};

if (document.getElementById('login')) {
  const b = document.createElement('div'); b.setAttribute('role', 'note');
  b.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:4;background:#fff;color:#2a120d;border:1px solid #dcc9c1;border-radius:4px;padding:8px 12px;font-size:14px;display:flex;gap:12px;align-items:center';
  b.innerHTML = '<span>Practice mode: saved only in this browser</span><button type="button" style="min-height:32px;padding:0 10px;font:inherit;border:1px solid #a58d84;border-radius:4px;background:#fff;cursor:pointer">Start over</button>';
  b.querySelector('button').onclick = async () => { if (confirm('Remove everything you added in practice mode?')) { await tx('readwrite', s => s.delete('all')); location.reload(); } };
  document.body.append(b);
}
