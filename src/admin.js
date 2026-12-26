// Admin area. Every read and write goes to worker/index.js, which checks the login itself.
import { loginKey } from './key.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = u => (/^(https?:\/\/|\/|data:image\/(png|jpe?g|webp);)/i.test(String(u ?? '')) ? esc(u) : '');
const lines = v => String(v ?? '').split('\n').map(x => x.trim()).filter(Boolean);
const day = v => { const d = new Date(v); return isNaN(d) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); };

/* ---------- login and requests ---------- */
// The token lives only in this tab: closing the tab logs the admin out.
const KEY = 'anugraha_admin';
let token = sessionStorage.getItem(KEY);

class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
async function api(path, { method = 'GET', body } = {}) {
  let r;
  try {
    r = await fetch(path, {
      method, cache: 'no-store', signal: AbortSignal.timeout(90000),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new ApiError(0, e.name === 'TimeoutError'
      ? 'The server took too long to answer. Wait a minute, then try again.'
      : 'Could not reach the server. Check the internet connection and try again.');
  }
  if (r.ok) return r.status === 204 ? null : r.json().catch(() => null);
  const said = await r.json().then(j => j?.message ?? j?.error, () => '');
  if (r.status === 401 && token && path !== '/api/auth/login') { signOut('Your login has expired. Log in again.'); throw new ApiError(401, 'Your login has expired.'); }
  throw new ApiError(r.status, r.status === 413 ? 'The photos are too large for the server. Use fewer or smaller photos.'
    : typeof said === 'string' && said ? said : `The server could not do this (error ${r.status}).`);
}

function signOut(message = '') {
  token = null; sessionStorage.removeItem(KEY);
  for (const d of $$('dialog[open]')) d.close();
  $('#view').innerHTML = ''; $('#app').hidden = true; $('#login').hidden = false;
  const e = $('#login .error'); e.textContent = message; e.hidden = !message;
  $('#login [name=username]').focus();
}
$('#logout').onclick = async () => { if (!await canLeave($('#settings'))) return; api('/api/auth/logout', { method: 'POST' }).catch(() => {}); signOut(); };
$('#showPass').onchange = e => { $('#login [name=password]').type = e.target.checked ? 'text' : 'password'; };
$('#loginForm').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, b = $('.btn', f), err = $('.error', f), slow = setTimeout(() => { b.textContent = 'Still logging in…'; }, 5000);
  err.hidden = true; b.disabled = true; b.textContent = 'Logging in…';
  try {
    const username = f.username.value.trim(), r = await api('/api/auth/login', { method: 'POST', body: { username, key: await loginKey(username, f.password.value) } });
    if (!r?.token) throw new ApiError(0, 'The server did not accept this login.');
    token = r.token; sessionStorage.setItem(KEY, token); f.reset(); f.password.type = 'password'; start();
  } catch (x) {
    err.textContent = [400, 401, 403].includes(x.status) ? 'The username or password is wrong.' : x.status === 429 ? 'Too many tries. Wait a few minutes.' : x.message;
    err.hidden = false; f.password.select();
  } finally { clearTimeout(slow); b.disabled = false; b.textContent = 'Log in'; }
};

/* ---------- photos ---------- */
// Phone photos are several MB. Shrink them here so saving is quick and the website stays fast.
async function photo(file, side = 1600) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error(`${file.name}: choose a JPG, PNG or WEBP photo.`);
  let b; try { b = await createImageBitmap(file); } catch { throw new Error(`${file.name}: this photo could not be opened.`); }
  const k = Math.min(1, side / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); b.close();
  let data = c.toDataURL('image/jpeg', 0.82); if (data.length > 1500000) data = c.toDataURL('image/jpeg', 0.6);
  return (await api('/api/photos', { method: 'POST', body: { data } })).url;
}

/* ---------- what can be managed ---------- */
const F = (key, label, type = 'text', o = {}) => ({ key, label, type, ...o });
const RES = {
  projects: {
    title: 'Projects', one: 'project', path: '/api/projects', name: 'title',
    note: 'Ongoing projects appear on the website by themselves. Completed ones appear when “Show on homepage” is ticked.',
    fields: [
      F('title', 'Project name', 'text', { required: true }), F('location', 'Location', 'text', { required: true }),
      F('status', 'Status', 'select', { options: [['ongoing', 'Ongoing'], ['completed', 'Completed']] }),
      F('category', 'Type', 'select', { options: ['Residential', 'Commercial', 'Industrial', 'Infrastructure', 'Renovation'].map(x => [x, x]) }),
      F('value', 'Value in rupees', 'text', { required: true, hint: 'For example 7600000', mode: 'numeric' }), F('phase', 'Current phase', 'text', { hint: 'For example Brickwork', empty: null }),
      F('startDate', 'Start date', 'date', { required: true }), F('endDate', 'End date', 'date', { empty: null }),
      F('progress', 'Progress', 'range'), F('description', 'Description', 'area', { required: true }),
      F('imageUrl', 'Main photo', 'photo', { required: true }), F('images', 'More photos', 'photos', { max: 12 }), F('featured', 'Show on homepage', 'check'),
    ],
    row: p => ({ img: p.imageUrl, title: p.title, sub: [p.location, p.category, p.status === 'ongoing' ? `${p.progress}% complete` : ''], tags: [p.status === 'ongoing' ? 'Ongoing' : 'Completed', p.featured && 'On homepage'] }),
  },
  services: {
    title: 'Services', one: 'service', path: '/api/services', name: 'title', note: 'The website background for each service is chosen from its name.',
    fields: [F('title', 'Service name', 'text', { required: true }), F('order', 'Position', 'number', { hint: 'Lower numbers come first' }), F('description', 'Description', 'area', { required: true }), F('features', 'What is included', 'lines', { hint: 'One per line' }), F('icon', '', 'keep', { start: 'Home' })],
    row: s => ({ title: s.title, sub: [s.description] }),
  },
  team: {
    title: 'Team', one: 'team member', path: '/api/team', name: 'name',
    fields: [F('name', 'Name', 'text', { required: true }), F('role', 'Role', 'text', { required: true }), F('order', 'Position', 'number', { hint: 'Lower numbers come first' }), F('bio', 'About', 'area'), F('avatarUrl', 'Photo', 'photo', { empty: null, side: 900 }), F('socialLinks', '', 'keep', { start: {} })],
    row: m => ({ img: m.avatarUrl, title: m.name, sub: [m.role] }),
  },
  testimonials: {
    title: 'Reviews', one: 'review', path: '/api/testimonials', name: 'clientName', note: 'Add only reviews that clients really gave.',
    fields: [F('clientName', 'Client name', 'text', { required: true }), F('clientTitle', 'About the client', 'text', { required: true, hint: 'For example Villa owner' }), F('rating', 'Stars', 'select', { number: true, start: 5, options: [5, 4, 3, 2, 1].map(n => [n, `${n} star${n > 1 ? 's' : ''}`]) }), F('message', 'Review', 'area', { required: true }), F('avatarUrl', 'Photo', 'photo', { empty: null, side: 600 }), F('featured', 'Show on homepage', 'check', { start: true })],
    row: t => ({ img: t.avatarUrl, title: t.clientName, sub: [`${t.rating} of 5 stars`, t.message], tags: [t.featured && 'On homepage'] }),
  },
};
const SETTINGS = [
  ['Homepage', [F('heroHeadline', 'Main heading'), F('heroSubtitle', 'Line under the heading'), F('overviewTitle', 'Overview heading'), F('overviewDescription', 'Overview text', 'area')]],
  ['Numbers on the homepage', [F('totalProjects', 'Projects', 'number'), F('completedProjects', 'Completed projects', 'number'), F('happyClients', 'Happy clients', 'number'), F('yearsExperience', 'Years of experience', 'number'), F('teamSize', 'Team size', 'number', { hint: 'Hidden on the website while it is 0' })]],
  ['Contact details', [F('ownerPhone', 'Owner phone', 'tel'), F('officePhone', 'Office phone', 'tel'), F('whatsappNumber', 'WhatsApp number', 'tel', { hint: 'With country code, for example 919743042978' }), F('officeName', 'Office name'), F('officeAddress', 'Office address'), F('mapsUrl', 'Google Maps link', 'url'), F('googleReviewUrl', 'Google review link', 'url'), F('instagramUrl', 'Instagram link', 'url')]],
  ['Gallery', [F('galleryImages', 'Gallery photos', 'photos', { max: 24 })]],
  ['Questions and answers', [F('faqs', 'Questions', 'faqs', { hint: 'One per line: question | answer' })]],
];

/* ---------- forms ---------- */
function field(f, v) {
  if (f.type === 'keep') return '';
  const id = `f-${f.key}`, hint = f.hint ? `<small id="${id}-h">${f.hint}</small>` : '';
  const a = `id="${id}" name="${f.key}" ${f.required ? 'required' : ''} ${f.hint ? `aria-describedby="${id}-h"` : ''}`;
  const top = `<label for="${id}">${f.label}${f.required ? '' : ' <i>optional</i>'}</label>`;
  if (f.type === 'check') return `<label class="check wide"><input type="checkbox" ${a} ${v ? 'checked' : ''}>${f.label}</label>`;
  if (f.type === 'select') return `<div>${top.replace(' <i>optional</i>', '')}<select ${a}>${f.options.map(([k, n]) => `<option value="${k}" ${String(v) === String(k) ? 'selected' : ''}>${n}</option>`).join('')}</select>${hint}</div>`;
  if (f.type === 'range') return `<div class="wide"><label for="${id}">${f.label}: <output>${Number(v) || 0}</output>%</label><input type="range" min="0" max="100" ${a} value="${Number(v) || 0}"></div>`;
  if (['area', 'lines', 'faqs'].includes(f.type)) return `<div class="wide">${top}<textarea rows="${f.type === 'area' ? 5 : 7}" ${a}>${esc(f.type === 'lines' ? (v ?? []).join('\n') : f.type === 'faqs' ? (Array.isArray(v) ? v : []).map(q => `${q.question} | ${q.answer}`).join('\n') : v)}</textarea>${hint}</div>`;
  if (f.type === 'photo' || f.type === 'photos') return `<div class="wide photos" data-photos="${f.key}"><span class="lab">${f.label}${f.required ? '' : ' <i>optional</i>'}</span><div class="thumbs"></div><label class="btn plain">Choose ${f.type === 'photo' ? 'photo' : 'photos'}<input type="file" accept="image/jpeg,image/png,image/webp" ${f.type === 'photos' ? 'multiple' : ''}></label></div>`;
  return `<div>${top}<input type="${f.type}" ${f.mode ? `inputmode="${f.mode}"` : ''} ${f.type === 'number' ? 'min="0" step="1"' : ''} ${a} value="${esc(f.type === 'date' ? String(v ?? '').slice(0, 10) : v)}">${hint}</div>`;
}

// Wires a form up and returns a function that reads it
function bind(form, fields, item) {
  const pics = {};
  for (const f of fields.filter(x => x.type.startsWith('photo'))) {
    const box = $(`[data-photos=${f.key}]`, form), one = f.type === 'photo';
    pics[f.key] = one ? [item[f.key]].filter(Boolean) : [...(Array.isArray(item[f.key]) ? item[f.key] : [])];
    const draw = () => { $('.thumbs', box).innerHTML = pics[f.key].map((u, i) => `<figure><img src="${safe(u)}" alt="${esc(f.label)} ${i + 1}"><button type="button" data-i="${i}" aria-label="Remove photo ${i + 1}">Remove</button></figure>`).join(''); };
    draw();
    $('.thumbs', box).onclick = e => { const b = e.target.closest('button'); if (b) { pics[f.key].splice(+b.dataset.i, 1); draw(); form.dataset.dirty = 1; } };
    $('input', box).onchange = async e => {
      const files = [...e.target.files]; e.target.value = ''; form.dataset.busy = 1;
      try {
        for (const x of files) {
          if (!one && pics[f.key].length >= f.max) { toast(`You can add up to ${f.max} photos.`, true); break; }
          const u = await photo(x, f.side); if (one) pics[f.key] = [u]; else pics[f.key].push(u); draw(); form.dataset.dirty = 1;
        }
      } catch (x) { toast(x.message, true); } finally { delete form.dataset.busy; }
    };
  }
  form.addEventListener('input', e => { form.dataset.dirty = 1; if (e.target.type === 'range') $('output', e.target.parentElement).textContent = e.target.value; });
  return () => {
    const out = {};
    for (const f of fields) {
      if (f.type === 'keep') { out[f.key] = item[f.key] ?? f.start; continue; }
      if (f.type === 'photo') { out[f.key] = pics[f.key][0] ?? ('empty' in f ? f.empty : ''); if (f.required && !out[f.key]) throw new Error(`Add a ${f.label.toLowerCase()}.`); continue; }
      if (f.type === 'photos') { out[f.key] = pics[f.key]; continue; }
      const el = form.elements[f.key], v = f.type === 'check' ? el.checked : el.value.trim();
      if (f.required && !v) { el.focus(); throw new Error(`Fill in “${f.label}”.`); }
      if (f.type === 'url' && v && !/^https?:\/\//i.test(v)) { el.focus(); throw new Error(`“${f.label}” must start with https://`); }
      out[f.key] = f.type === 'number' || f.type === 'range' || f.number ? Math.round(Number(v) || 0) : f.type === 'lines' ? lines(v)
        : f.type === 'faqs' ? lines(v).map(l => { const [q, ...r] = l.split('|'); if (!q.trim() || !r.join('').trim()) throw new Error(`Write this as question | answer: “${l.slice(0, 50)}”`); return { question: q.trim(), answer: r.join('|').trim() }; })
        : v === '' && 'empty' in f ? f.empty : v;
    }
    return out;
  };
}

function toast(text, bad = false) {
  const t = $('#toast'), host = $('dialog[open]') ?? document.body; host.append(t);
  t.textContent = text; t.className = bad ? 'on bad' : 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = ''; }, bad ? 7000 : 3500);
}
const ask = (title, text, yes) => new Promise(ok => {
  const d = $('#confirm');
  d.innerHTML = `<h2 id="confirmTitle">${esc(title)}</h2><p>${esc(text)}</p><div class="acts"><button class="btn plain" value="no">Cancel</button><button class="btn danger" value="yes">${esc(yes)}</button></div>`;
  let r = false; $$('button', d).forEach(b => { b.onclick = () => { r = b.value === 'yes'; d.close(); }; });
  d.onclose = () => ok(r); d.showModal();
});
const canLeave = form => !form?.dataset.dirty || ask('Leave without saving?', 'Your changes on this form will be lost.', 'Leave');

/* ---------- pages ---------- */
const view = $('#view');
const TABS = [['projects', 'Projects'], ['enquiries', 'Enquiries'], ['services', 'Services'], ['team', 'Team'], ['testimonials', 'Reviews'], ['settings', 'Site details']];
$('#tabs').innerHTML = TABS.map(([k, n]) => `<a href="#${k}">${n}</a>`).join('');
let ticket = 0, here = '';

async function load(title, note, action, get, draw) {
  const mine = ++ticket;
  view.innerHTML = `<div class="head"><div><h1>${title}</h1>${note ? `<p>${note}</p>` : ''}</div>${action ?? ''}</div><div id="body"><p class="wait">Loading…</p></div>`;
  const body = $('#body'), slow = setTimeout(() => { if (mine === ticket) body.innerHTML = '<p class="wait">Loading… This is taking longer than usual.</p>'; }, 5000);
  try { const d = await get(); if (mine === ticket) draw(body, d); }
  catch (e) { if (mine === ticket && token) { body.innerHTML = `<div class="fail"><p>${esc(e.message)}</p><button class="btn plain">Try again</button></div>`; $('button', body).onclick = route; } }
  finally { clearTimeout(slow); }
}

function listPage(key) {
  const R = RES[key];
  load(R.title, R.note, `<button class="btn" id="add">Add ${R.one}</button>`, () => api(R.path), (body, items) => {
    items = Array.isArray(items) ? items : [];
    if (key === 'services' || key === 'team') items.sort((a, b) => a.order - b.order);
    const draw = () => {
      const q = ($('#find')?.value ?? '').toLowerCase(), hit = items.filter(x => !q || JSON.stringify(R.row(x)).toLowerCase().includes(q));
      $('#rows').innerHTML = hit.map(x => { const r = R.row(x); return `<li>${'img' in r ? (safe(r.img) ? `<img src="${safe(r.img)}" alt="" loading="lazy">` : '<span class="noimg"></span>') : ''}<div><h2>${esc(r.title)}</h2><p>${r.sub.filter(Boolean).map(esc).join(', ')}</p>${(r.tags ?? []).filter(Boolean).map(t => `<b class="tag">${t}</b>`).join('')}</div><div class="acts"><button class="btn plain" data-edit="${x.id}" aria-label="Edit ${esc(r.title)}">Edit</button><button class="btn plain del" data-del="${x.id}" aria-label="Delete ${esc(r.title)}">Delete</button></div></li>`; }).join('')
        || `<li class="none">${q ? 'Nothing matches your search.' : `Nothing here yet. Use “Add ${R.one}” to start.`}</li>`;
    };
    body.innerHTML = `${items.length > 5 ? `<input id="find" type="search" placeholder="Search" aria-label="Search ${R.title.toLowerCase()}">` : ''}<ul id="rows" class="rows"></ul>`;
    draw(); if ($('#find')) $('#find').oninput = draw;
    $('#rows').onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      const x = items.find(i => String(i.id) === (b.dataset.edit ?? b.dataset.del)); if (!x) return;
      if (b.dataset.edit) return edit(R, x);
      if (!await ask(`Delete “${x[R.name]}”?`, 'It will be removed from the website. This cannot be undone.', 'Delete')) return;
      b.disabled = true;
      try { await api(`${R.path}/${x.id}`, { method: 'DELETE' }); items = items.filter(i => i !== x); draw(); toast('Deleted.'); }
      catch (err) { b.disabled = false; if (token) toast(err.message, true); }
    };
  });
  $('#add').onclick = () => edit(R, null);
}

function edit(R, item) {
  const d = $('#editor'), start = item ?? Object.fromEntries(R.fields.map(f => [f.key, f.start ?? (f.options ? f.options[0][0] : undefined)]));
  d.innerHTML = `<form novalidate><h2 id="editorTitle">${item ? 'Edit' : 'Add'} ${R.one}</h2><div class="grid">${R.fields.map(f => field(f, start[f.key])).join('')}</div><p class="error" role="alert" hidden></p><div class="acts"><button type="button" class="btn plain" data-x>Cancel</button><button class="btn">Save</button></div></form>`;
  const form = $('form', d), read = bind(form, R.fields, start), err = $('.error', form), save = $('.acts .btn:not(.plain)', form);
  const leave = async () => { if (!save.disabled && await canLeave(form)) d.close(); };
  $('[data-x]', d).onclick = leave; d.oncancel = e => { e.preventDefault(); leave(); };
  form.onsubmit = async e => {
    e.preventDefault(); err.hidden = true; if (save.disabled) return;
    try {
      if (form.dataset.busy) throw new Error('Wait for the photos to finish loading.');
      const body = read(); save.disabled = true; save.textContent = 'Saving…';
      await api(item ? `${R.path}/${item.id}` : R.path, { method: item ? 'PATCH' : 'POST', body });
      d.close(); toast('Saved. The website now shows this.'); route();
    } catch (x) { err.textContent = x.message; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); }
    finally { save.disabled = false; save.textContent = 'Save'; }
  };
  d.showModal();
}

const STATES = [['pending', 'New'], ['contacted', 'Contacted'], ['resolved', 'Done']];
function enquiriesPage() {
  load('Enquiries', 'People who filled in the form on the website.', '', () => api('/api/callbacks'), (body, items) => {
    items = (Array.isArray(items) ? items : []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const draw = () => {
      body.innerHTML = `<ul class="rows">${items.map(c => `<li class="ask"><div><h2>${esc(c.name)}</h2><p>${day(c.createdAt)}</p><p><a href="tel:${esc(String(c.phone).replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a>${c.email ? ` <a href="mailto:${encodeURIComponent(c.email)}">${esc(c.email)}</a>` : ''}</p>${c.message ? `<p class="msg">${esc(c.message)}</p>` : ''}</div><div class="acts"><select data-id="${c.id}" aria-label="Status for ${esc(c.name)}">${STATES.map(([k, n]) => `<option value="${k}" ${c.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn plain del" data-del="${c.id}" aria-label="Delete enquiry from ${esc(c.name)}">Delete</button></div></li>`).join('') || '<li class="none">No enquiries yet.</li>'}</ul>`;
    };
    draw();
    body.onchange = async e => {
      const s = e.target.closest('select'); if (!s) return; const c = items.find(i => String(i.id) === s.dataset.id); s.disabled = true;
      try { await api(`/api/callbacks/${c.id}`, { method: 'PATCH', body: { status: s.value } }); c.status = s.value; toast('Status saved.'); }
      catch (x) { s.value = c.status; if (token) toast(x.message, true); } finally { s.disabled = false; }
    };
    body.onclick = async e => {
      const b = e.target.closest('[data-del]'); if (!b) return; const c = items.find(i => String(i.id) === b.dataset.del);
      if (!await ask(`Delete the enquiry from ${c.name}?`, 'Their phone number and message will be lost. This cannot be undone.', 'Delete')) return;
      try { await api(`/api/callbacks/${c.id}`, { method: 'DELETE' }); items = items.filter(i => i !== c); draw(); toast('Deleted.'); } catch (x) { if (token) toast(x.message, true); }
    };
  });
}

function settingsPage() {
  load('Site details', 'Text, numbers and contact details shown on the website.', '', () => api('/api/settings'), (body, s) => {
    const fields = SETTINGS.flatMap(x => x[1]);
    body.innerHTML = `<form id="settings" novalidate>${SETTINGS.map(([t, fs]) => `<fieldset><legend>${t}</legend><div class="grid">${fs.map(f => field(f, s?.[f.key])).join('')}</div></fieldset>`).join('')}<div class="acts bar"><p class="error" role="alert" hidden></p><button class="btn">Save site details</button></div></form>${ACCOUNT}`; account();
    const form = $('#settings'), read = bind(form, fields, s ?? {}), err = $('.error', form), save = $('.bar .btn', form);
    form.onsubmit = async e => {
      e.preventDefault(); err.hidden = true;
      try {
        if (form.dataset.busy) throw new Error('Wait for the photos to finish loading.');
        const mine = read(); save.disabled = true; save.textContent = 'Saving…';
        // This call replaces the whole record, so start from the newest copy and keep anything not on this page.
        // A number left blank that was never set stays unset.
        const now = await api('/api/settings') ?? {};
        for (const f of fields) if (f.type === 'number' && form.elements[f.key].value === '') { if (now[f.key] == null) delete mine[f.key]; }
        await api('/api/settings', { method: 'PUT', body: { ...now, ...mine } });
        delete form.dataset.dirty; toast('Saved. The website now shows this.');
      } catch (x) { err.textContent = x.message; err.hidden = false; }
      finally { save.disabled = false; save.textContent = 'Save site details'; }
    };
  });
}

const ACCOUNT = `<form id="pass" class="account" novalidate><h2>Change password</h2><div class="grid"><input type="text" name="username" autocomplete="username" hidden>
  <div><label for="p-old">Current password</label><input id="p-old" type="password" autocomplete="current-password"></div><div></div>
  <div><label for="p-new">New password</label><input id="p-new" type="password" autocomplete="new-password" aria-describedby="p-h"><small id="p-h">At least 10 characters</small></div><div><label for="p-again">New password again</label><input id="p-again" type="password" autocomplete="new-password"></div></div>
  <p class="error" role="alert" hidden></p><button class="btn plain">Change password</button></form>
  <section class="account"><h2>Backup</h2><p>Download everything, including photos and enquiries. The file holds customers’ phone numbers, so keep it private.</p><button type="button" class="btn plain" id="backup">Download backup</button></section>`;
function account() {
  const f = $('#pass'), err = $('.error', f), b = $('.btn', f);
  f.onsubmit = async e => {
    e.preventDefault(); err.hidden = true; const [old, next, again] = ['#p-old', '#p-new', '#p-again'].map(s => $(s).value);
    try {
      if (!old) throw new Error('Fill in the current password.'); if (next.length < 10) throw new Error('Use at least 10 characters for the new password.'); if (next !== again) throw new Error('The two new passwords are different.');
      b.disabled = true; const { username } = await api('/api/auth/me');
      await api('/api/auth/password', { method: 'POST', body: { key: await loginKey(username, old), next: await loginKey(username, next) } }); f.reset(); toast('Password changed. Other devices have been logged out.');
    } catch (x) { err.textContent = x.message; err.hidden = false; } finally { b.disabled = false; }
  };
  $('#backup').onclick = async e => {
    const b = e.target; b.disabled = true;
    try {
      const all = await api('/api/backup'), photos = {};
      for (const [i, id] of all.photos.entries()) { b.textContent = `Photo ${i + 1} of ${all.photos.length}…`; const r = await fetch(`/api/photos/${id}`); if (!r.ok) throw new Error('A photo could not be downloaded. Try again.'); const p = await r.blob(); photos[id] = await new Promise(ok => { const d = new FileReader(); d.onload = () => ok(d.result); d.readAsDataURL(p); }); }
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...all, photos })], { type: 'application/json' })); a.download = `anugraha-backup-${all.made.slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (x) { if (token) toast(x.message, true); } finally { b.disabled = false; b.textContent = 'Download backup'; }
  };
}

async function route() {
  if (!token) return;
  const want = TABS.some(t => t[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'projects';
  if (want !== here && !await canLeave($('#settings'))) { history.replaceState(null, '', `#${here}`); return; }
  here = want;
  for (const a of $$('#tabs a')) if (a.hash === `#${want}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  if (want === 'enquiries') enquiriesPage(); else if (want === 'settings') settingsPage(); else listPage(want);
}
addEventListener('hashchange', route);
addEventListener('beforeunload', e => { if ($('form[data-dirty]:not(#loginForm)') && ($('#editor').open || $('#settings'))) e.preventDefault(); });
$('#editor').addEventListener('close', () => { document.body.append($('#toast')); $('#editor').innerHTML = ''; });

function start() { $('#login').hidden = true; $('#app').hidden = false; route(); }
if (token) start(); else signOut();
