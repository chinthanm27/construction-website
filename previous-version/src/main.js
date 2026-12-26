import Lenis from 'lenis';
import { createStage } from './stage.js';
import { STAGES } from './house.js';
import { API, content, loadLive } from './data.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const cap = s => { s = String(s ?? ''); return s.charAt(0).toUpperCase() + s.slice(1); };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// Only allow web and inline-image addresses from the API
const safe = u => (/^(https?:\/\/|\/|data:image\/)/i.test(String(u ?? '')) ? esc(u) : '');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('js');

let data = content;

/* ---------- content ---------- */

const rupees = v => (/^\d+$/.test(v) ? '₹' + Number(v).toLocaleString('en-IN') : esc(v));
const month = d => { const t = new Date(d + 'T00:00'); return isNaN(t) ? '' : t.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); };
const wa = text => `https://wa.me/${data.settings.whatsappNumber.replace(/\D/g, '')}${text ? '?text=' + encodeURIComponent(text) : ''}`;
let filter = 'All';
// Photos open like the slatted screens on the house
const SLATS = `<i class="slats" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<b style="--i:${i}"></b>`).join('')}</i>`;
for (const el of $$('[data-slats]')) el.insertAdjacentHTML('beforeend', SLATS);

function projectHTML(p, i) {
  const [intro, ...rest] = String(p.description).split('\n').map(s => s.trim()).filter(Boolean);
  const specs = [...rest.map(s => s.replace(/^-\s*/, '').replace(/,(?=\S)/g, ', ').replace(/\.$/, '')), ...(p.features ?? []), ...(p.amenities ?? [])];
  const when = p.status === 'completed' ? `Completed ${month(p.endDate || p.startDate)}` : `Started ${month(p.startDate)}`;
  const ask = wa(`Hello ANUGRAHA CONSTRUCTIONS,\nI am interested in the project: ${p.title}.\nLocation: ${p.location}.\nPlease share more details.`);
  return `<article class="project ${i === 0 ? 'big' : 'small'}">
    <div class="shot"><div class="louvre reveal"><img src="${safe(p.imageUrl)}" alt="${esc(p.title)}, ${esc(p.location)}" loading="lazy">${SLATS}</div></div>
    <div class="facts"><div>
      <h3>${esc(p.title)}</h3>
      <p class="price">${rupees(p.value)}</p>
      <p class="meta">${esc(p.category)}, ${esc(p.location)}. ${when}.</p>
      <p>${esc(cap(intro))}</p>
      <a class="btn" href="${ask}" target="_blank" rel="noopener">Ask about this project</a>
    </div>${specs.length ? `<ul class="specs reveal">${specs.map((s, i) => `<li style="--i:${i}">${esc(cap(s))}</li>`).join('')}</ul>` : ''}</div>
  </article>`;
}

function renderProjects() {
  const kinds = ['All', 'Residential', 'Commercial', 'Ongoing', 'Completed'];
  $('#filters').innerHTML = kinds.map(k => `<button aria-pressed="${k === filter}" data-k="${k}">${k}</button>`).join('');
  const list = data.projects.filter(p => filter === 'All' || p.category === filter || p.status === filter.toLowerCase());
  $('#projectList').innerHTML = list.length ? list.map(projectHTML).join('') : `<p class="empty">No ${filter.toLowerCase()} projects have been published yet.</p>`;
}

const PAINTS = [['#5d5a5c', 'Slate'], ['#8c2a17', 'Red oxide'], ['#d99a2b', 'Marigold'], ['#4c5b3c', 'Areca green'], ['#d8cdbf', 'Lime wash']];
let paint = 0;

function render() {
  const s = data.settings;
  for (const el of $$('[data-set]')) if (typeof s[el.dataset.set] === 'string') el.textContent = s[el.dataset.set];
  for (const el of $$('[data-href]')) if (/^https?:/.test(s[el.dataset.href])) el.href = s[el.dataset.href];
  for (const el of $$('[data-tel]')) { const n = s[el.dataset.tel + 'Phone']; el.href = 'tel:' + n.replace(/[^\d+]/g, ''); if ('text' in el.dataset) el.textContent = n; }
  $('#wa').href = wa();
  $('#address').textContent = `${s.officeName}, ${s.officeAddress}`;
  const stats = [['Projects', s.totalProjects], ['Completed projects', s.completedProjects], ['Happy clients', s.happyClients], ['Years of excellence', s.yearsExperience], ['Team', s.teamSize]].filter(([, v]) => v > 0);
  $('#stats').innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd data-n="${Number(v)}">${Number(v)}</dd><span class="bricks reveal" aria-hidden="true">${Array.from({ length: Math.min(60, v) }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</span></div>`).join('');

  renderProjects();
  $('#ongoingList').innerHTML = data.ongoing.length
    ? data.ongoing.map(p => `<article class="job"><img src="${safe(p.imageUrl)}" alt="" loading="lazy"><div><h3>${esc(p.title)}</h3><p>${esc(p.location)}. ${esc(p.phase ?? 'Execution')}, ${Number(p.progress)}% complete.</p><div class="meter"><i style="width:${clamp(Number(p.progress), 0, 100)}%"></i></div></div></article>`).join('')
    : '<p class="empty">No ongoing projects have been published yet. Call us for current site updates.</p>';

  $('#serviceList').innerHTML = data.services.map(v => {
    const kind = serviceKind(v.title);
    return `<article class="service" data-kind="${kind}"><div><h3>${esc(v.title)}</h3><p>${esc(v.description)}</p>
      <ul>${(v.features ?? []).map((f, i) => `<li style="--i:${i}">${esc(f)}</li>`).join('')}</ul>
      ${kind === 'renovate' ? `<div class="paint" role="group" aria-label="Siding colour"><span>Try a colour on the house</span>${PAINTS.map(([c, n], i) => `<button style="background:${c}" data-paint="${i}" aria-label="${n}" aria-pressed="${i === paint}"></button>`).join('')}</div>` : ''}
    </div></article>`;
  }).join('');

  const run = data.services.flatMap(v => v.features ?? []).map(f => `<span>${esc(f)}</span>`).join('');
  $('#marquee').innerHTML = `<div>${run}</div><div aria-hidden="true">${run}</div>`;

  $('#teamList').innerHTML = data.team.map(m => `<article class="member"><div class="louvre reveal"><img src="${safe(m.avatarUrl)}" alt="" loading="lazy">${SLATS}</div><div><h3>${esc(m.name)}</h3><b>${esc(m.role)}</b><p>${esc(cap(m.bio))}</p></div></article>`).join('');
  $('#team').hidden = !data.team.length;

  $('#reviewList').innerHTML = data.testimonials.map(t => `<article class="review"><div class="stars" role="img" aria-label="${Number(t.rating)} out of 5 stars">${'★'.repeat(clamp(Number(t.rating), 0, 5))}</div>
    <blockquote>${esc(t.message).split(/\s+/).map(w => `<span>${w}</span>`).join(' ')}</blockquote><p><b>${esc(cap(t.clientName))}</b>, ${esc(t.clientTitle)}</p></article>`).join('');

  const g = Array.isArray(s.galleryImages) ? s.galleryImages.filter(u => safe(u)) : [];
  $('#gallery').hidden = !g.length;
  $('#galleryList').innerHTML = g.map((u, i) => `<img src="${safe(u)}" alt="Construction gallery photo ${i + 1}" loading="lazy">`).join('');
  const q = Array.isArray(s.faqs) ? s.faqs.filter(f => f?.question && f?.answer) : [];
  $('#faqs').hidden = !q.length;
  $('#faqList').innerHTML = q.map(f => `<details><summary>${esc(f.question)}</summary><p>${esc(f.answer)}</p></details>`).join('');
  observe();
}

function serviceKind(t) {
  t = String(t).toLowerCase();
  return /interior/.test(t) ? 'interior' : /renov|remodel/.test(t) ? 'renovate' : /architect|design|plan/.test(t) ? 'plan' : /construct|build/.test(t) ? 'construct' : 'orbit';
}

$('#stageCopy').innerHTML = STAGES.map(s => `<div><h2>${s.name}</h2><p>${s.text}</p></div>`).join('');
$('#stageList').innerHTML = STAGES.map((s, i) => `<li><button data-stage="${i}" aria-label="${s.name}">${s.name}</button></li>`).join('');

/* ---------- small motions ---------- */

// Headings rise word by word from behind a line, like courses being laid
function splitWords(el) {
  if (el.dataset.split === el.textContent) return;
  const text = el.textContent; el.dataset.split = text; el.setAttribute('aria-label', text);
  if (!/^H[1-6]$/.test(el.tagName)) el.setAttribute('role', 'text');
  el.innerHTML = text.split(/\s+/).map((w, i) => `<span class="w" aria-hidden="true"><span style="--i:${i}">${esc(w)}</span></span>`).join(' ');
  el.classList.add('words');
}
let seen;
function observe() {
  if (!calm) $$('h1, .solid h2, .services-title h2, .card h2').forEach(splitWords);
  seen?.disconnect();
  seen = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    seen.unobserve(e.target);
    e.target.classList.add('in');
    if (e.target.dataset.n && !calm) count(e.target);
  }), { threshold: 0.12 });
  $$('.reveal:not(.in), .words:not(.in), [data-n]').forEach(el => seen.observe(el));
}
function count(el) {
  const n = +el.dataset.n, t0 = performance.now();
  const step = t => { const k = clamp((t - t0) / 1300); el.textContent = Math.round(n * (1 - (1 - k) ** 4)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/* ---------- 3D choreography ---------- */

const S = o => ({ p: 1, lift: 0, draw: 1, line: 0, plan: 0, day: 1, dusk: 0, az: 0.42, el: 0.13, dist: 40, tx: 0, ty: 4.4, tz: 0, sx: 0.22, sy: 0, fov: 32, door: 0, fit: 1, ...o });
const PLAN = { plan: 1, day: 0 }, narrow = () => innerWidth <= 860;
const BUILD = [
  S({ p: 0.0, draw: 0.1, line: 0.95, ...PLAN, az: 0.75, el: 0.62, dist: 46 }),
  S({ p: 0.1, line: 0.95, ...PLAN, az: 0.6, el: 0.5, dist: 45 }),
  S({ p: 0.24, line: 0.4, az: 0.35, el: 0.42, dist: 39, ty: 2.4 }),
  S({ p: 0.42, line: 0.06, az: -0.3, el: 0.24, dist: 50, ty: 6 }),
  S({ p: 0.58, az: 0.4, el: 0.18, dist: 43, ty: 4.6 }),
  S({ p: 0.7, az: 0.85, el: 0.24, dist: 41, ty: 4.6 }),
  S({ p: 0.87, az: -0.18, el: 0.12, dist: 37 }),
  S({ p: 1, az: 0.3, el: 0.1, dist: 36 }),
];
// Up the steps, through the door, into the living room
const WALK = [
  S({ az: 0.04, el: 0.035, dist: 17, tx: 0.55, ty: 2.0, tz: 0, sx: 0, fov: 40, fit: 0.4, door: 0.05 }),
  S({ az: 0, el: 0.01, dist: 5, tx: 0.55, ty: 2.02, tz: 0, sx: 0, fov: 54, fit: 0, door: 1 }),
  S({ az: -0.42, el: 0.07, dist: 4.2, tx: 1.9, ty: 1.65, tz: -2.4, sx: 0, fov: 62, fit: 0, door: 1 }),
];
const HERO = S({ az: 0.36, el: 0.085, dist: 37, ty: 4.6 });
const KINDS = {
  interior: S({ lift: 26, az: 0.38, el: 0.92, dist: 32, ty: 0.5, tx: -0.2, tz: -0.6 }),
  construct: S({ p: 0.52, az: -0.42, el: 0.22, dist: 50, ty: 6.2 }),
  plan: S({ p: 0, line: 0.95, ...PLAN, az: 0.62, el: 0.4, dist: 42 }),
  renovate: S({ az: -0.12, el: 0.1, dist: 34 }),
  orbit: S({ az: 1.1, el: 0.2, dist: 40 }),
};
const DUSK = S({ day: 0, dusk: 1, az: 0.3, el: 0.07, dist: 37 });

const SEGS = STAGES.length + 2; // the last two are the walk indoors
let keys = [], covers = [], buildTop = 0, buildLen = 1, stageAt = [];
function measure() {
  const vh = innerHeight, y = el => el.getBoundingClientRect().top + scrollY;
  const b = $('#build');
  buildTop = y(b); buildLen = b.offsetHeight - vh;
  keys = [{ y: 0, s: HERO }, { y: vh * 0.12, s: HERO }];
  // Build stages: most scroll goes to moving, a little to holding
  stageAt = STAGES.map((_, i) => buildTop + (buildLen * i) / SEGS);
  BUILD.forEach((s, i) => keys.push({ y: buildTop + (buildLen * i * 0.98) / SEGS, s }));
  WALK.forEach((s, i) => keys.push({ y: buildTop + (buildLen * (7 + [0.75, 1.35, 1.95][i])) / SEGS, s }));
  const arts = $$('.service'), st = y($('.services-title'));
  keys.push({ y: buildTop + buildLen + vh, s: WALK[2] }, { y: st, s: S({ az: -0.35, el: 0.16, dist: 42, sx: 0.25 }) });
  for (const a of arts) {
    const c = narrow() ? y(a) + a.offsetHeight * 0.32 : y(a) + a.offsetHeight / 2 - vh / 2, h = vh * 0.24, s = KINDS[a.dataset.kind];
    keys.push({ y: c - h, s }, { y: c + h, s: { ...s, az: s.az + 0.16 } });
  }
  const ct = y($('#contact'));
  keys.push({ y: ct - vh, s: DUSK }, { y: ct + $('#contact').offsetHeight, s: { ...DUSK, az: 0.05, dist: 34 } });
  // Stretches where the canvas is fully hidden by solid bands
  const solids = $$('.solid:not([hidden]), body > footer').map(e => [y(e), y(e) + e.offsetHeight]).sort((a, c) => a[0] - c[0]);
  covers = [];
  for (const q of solids) { const l = covers.at(-1); if (l && q[0] <= l[1] + 2) l[1] = Math.max(l[1], q[1]); else covers.push([...q]); }
}
const smooth = t => t * t * (3 - 2 * t);
function stateAt(y) {
  let i = 0;
  while (i < keys.length - 2 && y > keys[i + 1].y) i++;
  const a = keys[i], b = keys[i + 1];
  const raw = clamp((y - a.y) / Math.max(1, b.y - a.y)), t = smooth(raw), o = {};
  const inBuild = y > buildTop && y < buildTop + buildLen;
  for (const k in a.s) o[k] = a.s[k] + (b.s[k] - a.s[k]) * (k === 'p' && inBuild ? raw : t);
  return o;
}

let stage = null;
const bar = $('#load');
try { stage = createStage($('#scene'), k => { bar.style.transform = `scaleX(${k})`; }); } catch (e) { console.warn('3D unavailable', e); document.body.classList.add('noscene'); }

render();
measure();

const lenis = calm ? null : new Lenis({ lerp: 0.1, anchors: { offset: 0 } });
const goTo = y => (lenis ? lenis.scrollTo(y, { duration: 1.6 }) : scrollTo(0, y));

const drag = { yaw: 0, to: 0, on: false, x: 0 }, mouse = { x: 0, y: 0, sx: 0, sy: 0 };
$('#home').addEventListener('pointerdown', e => { if (!e.target.closest('a,button')) { drag.on = true; drag.x = e.clientX; if (e.pointerType === 'mouse') e.preventDefault(); } });
addEventListener('pointermove', e => {
  mouse.x = e.pointerType === 'mouse' ? e.clientX / innerWidth - 0.5 : 0; mouse.y = e.pointerType === 'mouse' ? e.clientY / innerHeight - 0.5 : 0;
  if (drag.on) { drag.to -= (e.clientX - drag.x) * 0.006; drag.x = e.clientX; }
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { drag.on = false; });

let t0 = Infinity;
const born = performance.now();
stage?.loaded.then(() => { t0 = performance.now(); document.body.classList.add('ready'); });
const started = scrollY < innerHeight * 0.5 && !calm;
const pin = $('.pin'), copies = $$('#stageCopy > div'), items = $$('#stageList li');
let current = -2, mx = 0, lastY = 0;

function frame(now) {
  lenis?.raf(now);
  const y = scrollY, vh = innerHeight, time = now / 1000;

  // Stage captions
  const f = ((y - buildTop) / buildLen) * SEGS;
  const i = f < -0.25 ? -1 : Math.min(STAGES.length - 1, Math.max(0, Math.floor(f)));
  const inside = f > STAGES.length + 0.35;
  pin.classList.toggle('inside', inside); pin.classList.toggle('home', f > STAGES.length + 1.35);
  if (i !== current) {
    current = i;
    copies.forEach((c, j) => { c.classList.toggle('on', j === i); c.classList.toggle('past', j < i); });
    items.forEach((c, j) => c.classList.toggle('on', j === i));
  }
  if (f > -1 && f < STAGES.length + 1) items.forEach((c, j) => c.style.setProperty('--k', clamp(f - j)));

  // Lines of the review light up as they are read
  if (!calm) for (const r of $$('.review blockquote')) {
    const b = r.getBoundingClientRect();
    if (b.bottom < -50 || b.top > vh) continue;
    const k = clamp((vh * 0.88 - b.top) / (vh * 0.42 + b.height * 0.5)), sp = r.children;
    for (let j = 0; j < sp.length; j++) sp[j].classList.toggle('lit', j / sp.length < k);
  }
  // Slow parallax inside framed photos
  if (!calm) for (const im of $$('.big .shot img, .overview img')) {
    const b = im.parentElement.getBoundingClientRect();
    if (b.bottom > 0 && b.top < vh) im.style.transform = `translateY(${-clamp((vh - b.top) / (vh + b.height)) * 10.5}%)`;
  }
  if (!calm) {
    // The big photo grows to the screen edges; service cards swing in; the band runs with scroll speed
    for (const el of $$('.big .shot')) { const b = el.getBoundingClientRect(); if (b.top < vh && b.bottom > 0) el.style.setProperty('--in', `${(1 - smooth(clamp((vh - b.top) / (vh * 0.75)))) * 16}%`); }
    for (const el of $$('.service > div')) { const b = el.parentElement.getBoundingClientRect(), k = smooth(clamp((vh * 0.95 - b.top - b.height * 0.22) / (vh * 0.42))); el.style.setProperty('--k', k); el.classList.toggle('on', k > 0.45); }
    const m = $('.marquee'), mb = m.getBoundingClientRect();
    if (mb.top < vh && mb.bottom > 0) { mx -= 1.1 + Math.abs(y - lastY) * 0.12; const w = m.firstElementChild.firstElementChild?.offsetWidth || 1; if (-mx > w) mx += w; m.firstElementChild.style.transform = `translateX(${mx}px)`; }
  }
  $('#progress').style.transform = `scaleX(${clamp(y / (document.documentElement.scrollHeight - vh))})`;
  lastY = y;

  if (stage && !document.hidden && !covers.some(([a, b]) => y >= a && y + vh <= b)) {
    const s = stateAt(y);
    // Until the materials arrive the house exists only as a drawing; then it assembles itself once
    const k = clamp((now - t0 - 200) / 7600);
    if (!stage.isReady() || (started && k < 1 && y < buildTop)) {
      const e = 0.05 + 0.95 * (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2), pl = stage.isReady() ? 1 - smooth(clamp(k / 0.22)) : 1;
      s.p = Math.min(s.p, stage.isReady() ? e : 0); s.line = Math.max(s.line, 0.95 * (1 - clamp(k / 0.45)));
      s.draw = Math.min(s.draw, smooth(clamp((now - born) / 2600)) || 0.001);
      if (pl > s.plan) { s.plan = pl; s.day = (1 - pl) * (s.dusk > 0.5 ? 0 : 1); s.dusk *= 1 - pl; }
      s.door = 0;
      if (y < vh) { const q = 1 - smooth(k); s.az += q * 1.15; s.el += q * 0.26; s.dist += q * 9; }
    }
    drag.yaw += (drag.to - drag.yaw) * 0.08; mouse.sx += (mouse.x - mouse.sx) * 0.04; mouse.sy += (mouse.y - mouse.sy) * 0.04;
    s.az += drag.yaw * clamp(1 - y / vh);
    if (!calm) { s.az -= mouse.sx * 0.12; s.el = Math.max(0.03, s.el + mouse.sy * 0.05); s.az += Math.sin(time * 0.18) * 0.03 * (1 - s.door); s.el += Math.sin(time * 0.13) * 0.008; }
    if (narrow()) { s.sx = 0; s.sy = narrowShift(y, vh) * (0.3 + 0.7 * s.fit); }
    stage.render(s, calm ? 3 : time);
  }
  requestAnimationFrame(frame);
}
// On phones the house sits below the text in the hero and build, above it elsewhere
function narrowShift(y, vh) {
  const sv = $('.service'), sy = sv ? sv.getBoundingClientRect().top + y : 1e9;
  const u = smooth(clamp((y - sy + vh * 0.5) / (vh * 0.5)));
  return -0.17 + u * 0.33;
}
requestAnimationFrame(frame);

/* ---------- interaction ---------- */

document.addEventListener('click', e => {
  const k = e.target.closest('[data-k]'), st = e.target.closest('[data-stage]'), pt = e.target.closest('[data-paint]');
  if (k) { filter = k.dataset.k; renderProjects(); $$('#projectList .reveal').forEach(r => r.classList.add('in')); measure(); $(`[data-k="${filter}"]`).focus(); }
  if (st) goTo(stageAt[+st.dataset.stage] + (buildLen / SEGS) * 0.75);
  if (pt) { paint = +pt.dataset.paint; stage?.setPaint(PAINTS[paint][0]); $$('[data-paint]').forEach((b, i) => b.setAttribute('aria-pressed', i === paint)); }
  if (e.target.closest('#nav a')) toggle(false);
  if (e.target.closest('[data-play]')) {
    // Plays the whole build like a film; any scroll or key press hands control back
    const end = buildTop + buildLen, from = Math.max(scrollY, buildTop);
    if (lenis) lenis.scrollTo(end, { duration: Math.max(6, (38 * (end - from)) / buildLen), easing: t => t }); else scrollTo(0, buildTop);
  }
});
const toggle = v => { $('#menu').setAttribute('aria-expanded', v); $('#nav').classList.toggle('open', v); };
$('#menu').addEventListener('click', () => toggle($('#menu').getAttribute('aria-expanded') !== 'true'));
addEventListener('keydown', e => { if (e.key === 'Escape') toggle(false); });

// Photo tilts towards the pointer
if (!calm) $('#projectList').addEventListener('pointermove', e => {
  const s = e.target.closest('.small .shot'); if (!s || e.pointerType !== 'mouse') return;
  const b = s.getBoundingClientRect();
  s.style.setProperty('--ry', `${((e.clientX - b.left) / b.width - 0.5) * 16}deg`); s.style.setProperty('--rx', `${(0.5 - (e.clientY - b.top) / b.height) * 12}deg`);
});

const links = $$('#nav a').map(a => [a, $(a.getAttribute('href'))]);
const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(([a, t]) => a.classList.toggle('on', t === e.target)); }), { rootMargin: '-45% 0px -50%' });
links.forEach(([, t]) => spy.observe(t));

$('#form').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, note = $('#formNote'), btn = $('#send'), v = Object.fromEntries(new FormData(form));
  btn.disabled = true; btn.textContent = 'Sending…'; note.textContent = '';
  try {
    const r = await fetch(`${API}/api/public/callbacks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v), signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(r.status);
    form.reset(); note.textContent = 'Thank you. Our team will reach out soon.';
  } catch {
    note.textContent = 'Your request did not go through. ';
    const a = document.createElement('a');
    a.href = wa(`Hello ANUGRAHA CONSTRUCTIONS,\nName: ${v.name}\nPhone: ${v.phone}\n${v.message}`); a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Send it on WhatsApp instead';
    note.append(a);
  }
  btn.disabled = false; btn.textContent = 'Request callback';
});

/* ---------- keep measurements right ---------- */

let lastW = innerWidth;
for (const n of ['wheel', 'touchstart', 'keydown']) addEventListener(n, () => { if (lenis?.isScrolling === 'smooth' && n !== 'wheel') lenis.scrollTo(scrollY, { immediate: true }); }, { passive: true });
addEventListener('resize', () => { if (innerWidth !== lastW || !narrow()) { lastW = innerWidth; stage?.resize(); } measure(); });
new ResizeObserver(measure).observe(document.querySelector('main'));
document.fonts?.ready.then(measure);

loadLive().then(next => {
  if (JSON.stringify(next) === JSON.stringify(data)) return;
  data = next; render(); measure();
}).catch(() => {});
