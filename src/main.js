import Lenis from 'lenis';
import { BUILT, LAST, createFilm } from './film.js';
import { createModel, viewFor } from './model.js';
import { content, loadLive } from './data.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const cap = s => { s = String(s ?? ''); return s.charAt(0).toUpperCase() + s.slice(1); };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// Only allow web and inline-image addresses from the API
const safe = u => (/^(https?:\/\/|\/|data:image\/)/i.test(String(u ?? '')) ? esc(u) : '');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('js');

let data = content;

// `at` is how much of the house exists when each stage begins
const STAGES = [
  { at: 0.0, name: 'Site survey & planning', text: 'The plot is measured and the building is set out before any ground is broken.' },
  { at: 0.09, name: 'Foundation & structural works', text: 'Footings and plinth go in first. Everything above depends on them.' },
  { at: 0.24, name: 'RCC framed construction', text: 'Reinforced concrete columns and slabs rise floor by floor to carry the load.' },
  { at: 0.42, name: 'Brickwork & masonry', text: 'Walls are laid course by course, leaving openings for each door and window.' },
  { at: 0.6, name: 'Roofing, electrical & plumbing', text: 'The roof closes. Conduits, water lines and the overhead tank are fitted before any plaster.' },
  { at: 0.72, name: 'Painting & finishing', text: 'Plaster, siding, timber, glass and paint turn a structure into a house.' },
  { at: 0.87, name: 'Final handover', text: 'Paving, planting and lights. The keys are yours.' },
];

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

const PAINTS = [['#5d5a5c', 'Slate'], ['#8c2a17', 'Red oxide', 'oxide'], ['#d99a2b', 'Marigold', 'marigold'], ['#4c5b3c', 'Areca green', 'green'], ['#d8cdbf', 'Lime wash', 'lime']];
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
      <ul>${(v.features ?? []).map((f, i) => `<li style="--i:${i}">${kind === 'plan' ? `<button type="button" data-view="${viewFor(f)}" aria-pressed="false">${esc(f)}</button>` : esc(f)}</li>`).join('')}</ul>
      ${kind === 'plan' ? '<p class="hint">Choose a line to see it on the model. Drag the model to turn it.</p>' : ''}
      ${kind === 'renovate' ? `<div class="paint" role="group" aria-label="Cladding colour"><span>Try a colour on the house</span>${PAINTS.map(([c, n], i) => `<button style="background:${c}" data-paint="${i}" aria-label="${n}" aria-pressed="${i === paint}"></button>`).join('')}</div>` : ''}
    </div>${kind === 'plan' ? '<div class="turn" aria-hidden="true"></div>' : ''}</article>`;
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

$('#stageCopy').innerHTML = STAGES.map(s => `<div><h2 aria-label="${s.name}">${s.name.split(' ').map((w, i) => `<span class="w" aria-hidden="true"><span style="--i:${i}">${w}</span></span>`).join(' ')}</h2><p>${s.text}</p></div>`).join('');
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

/* ---------- film choreography ---------- */

const narrow = () => innerWidth <= 860;
const ARC = { arc: true, zoom: 1 };
const KINDS = {
  plan: { still: 'line', zoom: 1.12, x: -0.46 },
  construct: { f: 88, to: 122, zoom: 1 },
  interior: { f: 252, to: LAST, zoom: 1 },
  renovate: { arc: true, paint: true, zoom: 1.12, x: -0.46 },
  orbit: { f: 140, to: 170, zoom: 1 },
};
const SEGS = STAGES.length + 2; // the last two are the walk indoors
let keys = [], covers = [], buildTop = 0, buildLen = 1, stageAt = [], overTop = 1e9;
function measure() {
  const vh = innerHeight, y = el => el.getBoundingClientRect().top + scrollY;
  const b = $('#build');
  buildTop = y(b); buildLen = b.offsetHeight - vh;
  stageAt = STAGES.map((_, i) => buildTop + (buildLen * i) / SEGS);
  const seg = n => buildTop + (buildLen * n) / SEGS;
  keys = STAGES.map((s, i) => ({ y: stageAt[i], s: { f: s.at * BUILT, zoom: 1 } }));
  keys.push({ y: seg(6.8), s: { f: BUILT, zoom: 1 } }, { y: seg(7.05), s: { f: BUILT, zoom: 1 } }, { y: seg(8.8), s: { f: LAST, zoom: 1 } }, { y: seg(SEGS) + vh, s: { f: LAST, zoom: 1.06 } });
  const st = y($('.services-title'));
  keys.push({ y: st - vh, s: { f: 201, zoom: 1 } }, { y: st + vh * 0.5, s: { f: 214, zoom: 1 } });
  for (const a of $$('.service')) {
    const c = narrow() ? y(a) + a.offsetHeight * 0.32 : y(a) + a.offsetHeight / 2 - vh / 2, h = vh * 0.4, s = KINDS[a.dataset.kind];
    keys.push({ y: c - h, s }, { y: c + h, s: s.to ? { ...s, f: s.to } : { ...s, zoom: s.zoom + 0.05 } });
  }
  overTop = y($('.overview'));
  const ct = y($('#contact'));
  keys.push({ y: ct - vh, s: { ...ARC, zoom: 1.08, x: -0.46 } }, { y: ct + $('#contact').offsetHeight, s: { ...ARC, zoom: 1.14, x: -0.46 } });
  // Stretches where the canvas is fully hidden by solid bands
  const solids = $$('.solid:not([hidden]), body > footer').map(e => [y(e), y(e) + e.offsetHeight]).sort((a, c) => a[0] - c[0]);
  covers = [];
  for (const q of solids) { const l = covers.at(-1); if (l && q[0] <= l[1] + 2) l[1] = Math.max(l[1], q[1]); else covers.push([...q]); }
}
const smooth = t => t * t * (3 - 2 * t);
// Progress through the build in stages. While the film is still catching up with a quick scroll,
// this follows the picture on screen, so a caption never names a stage that is not showing yet.
function segAt(y) {
  const f = ((y - buildTop) / buildLen) * SEGS, at = film?.at;
  if (at == null || f < 0 || f > SEGS) return f;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1]; if (a.y >= buildTop + buildLen || b.s.f === undefined) break;
    if (y <= b.y) { const goal = a.s.f + (b.s.f - a.s.f) * clamp((y - a.y) / (b.y - a.y)); if (Math.abs(goal - at) < 4) return f; break; }
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1]; if (b.s.f > a.s.f && at >= a.s.f && at <= b.s.f) return ((a.y + (b.y - a.y) * ((at - a.s.f) / (b.s.f - a.s.f)) - buildTop) / buildLen) * SEGS;
    if (a.y >= buildTop + buildLen) break;
  }
  return f;
}
// "Play the build": where the page should be now. The film runs at a constant 30 pictures a second.
let playing = null;
function playAt(now) {
  let ms = now - playing.t, from = playing.y;
  if (from < buildTop) { const d = 2600 * (1 - from / buildTop) + 200; if (ms < d) return from + (buildTop - from) * smooth(ms / d); ms -= d; from = buildTop; }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1]; if (b.y <= from) continue; if (a.y >= buildTop + buildLen) break;
    const y0 = Math.max(a.y, from), y1 = Math.min(b.y, buildTop + buildLen), share = (y1 - y0) / (b.y - a.y);
    const d = Math.max(b.s.f === a.s.f ? 700 : 0, Math.abs(b.s.f - a.s.f) * share * (1000 / 15));
    if (ms < d) return y0 + (y1 - y0) * (ms / d);
    ms -= d;
  }
  return null;
}
// From the opening to the first stage: the drawing is pulled down over the house, then lifts off an empty plot
function openingAt(y) {
  const q = clamp(y / buildTop), down = smooth(clamp((q - 0.12) / 0.36)), up = smooth(clamp((q - 0.56) / 0.36));
  const line = { still: 'line' };
  if (up > 0) return { shots: [[line, 1], [{ f: 0 }, 1, [1 - up, 1]]], zoom: 1, x: 0, live: 0 };
  return { shots: down > 0 ? [[{ o: 24 }, 1], [line, 1, [0, down]]] : [[{ o: 24 }, 1]], zoom: 1, x: 0, live: 1 - smooth(clamp(q / 0.12)) };
}
function shotAt(y) {
  if (y < buildTop) return openingAt(y);
  let i = 0;
  while (i < keys.length - 2 && y > keys[i + 1].y) i++;
  const a = keys[i], b = keys[i + 1], raw = clamp((y - a.y) / Math.max(1, b.y - a.y)), t = smooth(raw);
  const zoom = a.s.zoom + (b.s.zoom - a.s.zoom) * t, x = narrow() ? 0 : (a.s.x ?? 0) + ((b.s.x ?? 0) - (a.s.x ?? 0)) * t;
  if (y < buildTop + buildLen) return { shots: [[{ f: a.s.f + (b.s.f - a.s.f) * raw }, 1]], zoom, x, live: 0 };
  const colour = PAINTS[paint][2], pick = s => (s.still ? { still: s.still } : s.paint && colour ? { still: colour } : s.arc ? { o: 24 } : { f: s.f });
  const p = pick(a.s), q = pick(b.s), live = 1;
  if (p.f !== undefined && q.f !== undefined && Math.abs(p.f - q.f) < 60) return { shots: [[{ f: p.f + (q.f - p.f) * (a.s.to || b.s.to ? raw : t) }, 1]], zoom, x, live };
  const same = p.still === q.still && p.f === q.f && p.o === q.o;
  return { shots: same ? [[p, 1]] : [[p, 1], [q, smooth(clamp((raw - 0.25) / 0.5))]], zoom, x, live };
}

// Warm specks in the air; they stream past when the page moves
const motes = Array.from({ length: narrow() ? 22 : 46 }, () => ({ x: Math.random(), y: Math.random(), z: 0.25 + Math.random() * 0.75, p: Math.random() * 6.3 }));
let glow = null;
function drawMotes(ctx, time, dy, k) {
  if (!glow) {
    glow = document.createElement('canvas'); glow.width = glow.height = 64;
    const g = glow.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgb(255 226 170 / 1)'); r.addColorStop(0.25, 'rgb(255 196 110 / .55)'); r.addColorStop(1, 'rgb(255 170 80 / 0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.globalCompositeOperation = 'lighter';
  for (const m of motes) {
    m.y -= (0.00035 + dy * 0.00022) * m.z; m.x += Math.sin(time * 0.4 + m.p) * 0.00022 + 0.0001 * m.z;
    if (m.y < -0.03) m.y += 1.06; if (m.y > 1.03) m.y -= 1.06; if (m.x > 1.03) m.x -= 1.06;
    const s = (5 + 15 * m.z * m.z) * (W / 1920 + 0.35);
    ctx.globalAlpha = k * (0.22 + 0.4 * (0.5 + 0.5 * Math.sin(time * 1.3 + m.p * 3))) * m.z;
    ctx.drawImage(glow, m.x * W - s / 2, m.y * H - s / 2, s, s * (1 + Math.min(3, Math.abs(dy) * 0.05)));
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

let film = null;
const veil = $('#veil');
let loadedK = 0;
try { film = createFilm($('#scene'), k => { loadedK = k; }); } catch (e) { console.warn('Film unavailable', e); document.body.classList.add('noscene', 'ready'); }

render();
measure();

const lenis = calm ? null : new Lenis({ lerp: 0.12, anchors: { offset: 0 } });
const goTo = y => (lenis ? lenis.scrollTo(y, { duration: 1.6 }) : scrollTo(0, y));

const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', e => { const m = e.pointerType === 'mouse'; mouse.x = m ? e.clientX / innerWidth - 0.5 : 0; mouse.y = m ? e.clientY / innerHeight - 0.5 : 0; });

let t0 = Infinity;
const born = performance.now(), quick = calm || scrollY > innerHeight * 0.5;
if (quick) veil.classList.add('quick'); else lenis?.stop();
film?.loaded.then(() => setTimeout(() => {
  t0 = performance.now(); document.body.classList.add('ready'); lenis?.start();
  setTimeout(() => { veil.hidden = true; }, quick ? 500 : 2800);
}, quick ? 0 : Math.max(0, 1900 - (performance.now() - born))));
const pin = $('.pin'), copies = $$('#stageCopy > div'), items = $$('#stageList li');
const shadeEl = $('#shade'), titleEl = $('.services-title'), heroCopy = $('#home');
let shadeK = 1, current = -2, mx = 0, lastY = 0, fade = 1, fadeFrom = 0;

function frame(now) {
  if (playing) { const y = playAt(now); if (y === null) playing = null; else lenis.scrollTo(y, { immediate: true, force: true }); }
  lenis?.raf(now);
  if (t0 === Infinity || now - t0 < 400) { const k = Math.min(loadedK, (now - born) / 1700); veil.style.setProperty('--k', k); $('#pct').textContent = Math.round(k * 100); }
  const y = scrollY, vh = innerHeight, time = now / 1000;

  // Stage captions
  const f = segAt(y);
  const i = f < -0.25 ? -1 : Math.min(STAGES.length - 1, Math.max(0, Math.floor(f)));
  const inside = f > STAGES.length + 0.35;
  pin.classList.toggle('inside', inside); pin.classList.toggle('home', f > STAGES.length + 1.35);
  if (i !== current) {
    current = i;
    copies.forEach((c, j) => { c.classList.toggle('on', j === i); c.classList.toggle('past', j < i); });
    items.forEach((c, j) => c.classList.toggle('on', j === i));
  }
  if (f > -1 && f < STAGES.length + 1) items.forEach((c, j) => c.style.setProperty('--k', clamp(f - j)));

  // Below the film only: reading positions is slow and would steal time from the build
  const past = y + vh > overTop;
  // Lines of the review light up as they are read
  if (!calm && past) for (const r of $$('.review blockquote')) {
    const b = r.getBoundingClientRect();
    if (b.bottom < -50 || b.top > vh) continue;
    const k = clamp((vh * 0.88 - b.top) / (vh * 0.42 + b.height * 0.5)), sp = r.children;
    for (let j = 0; j < sp.length; j++) sp[j].classList.toggle('lit', j / sp.length < k);
  }
  // Slow parallax inside framed photos
  if (!calm && past) for (const im of $$('.big .shot img, .overview img')) {
    const b = im.parentElement.getBoundingClientRect();
    if (b.bottom > 0 && b.top < vh) im.style.transform = `translateY(${-clamp((vh - b.top) / (vh + b.height)) * 10.5}%)`;
  }
  if (!calm && past) {
    // The big photo grows to the screen edges; service cards swing in; the band runs with scroll speed
    for (const el of $$('.big .shot')) { const b = el.getBoundingClientRect(); if (b.top < vh && b.bottom > 0) el.style.setProperty('--in', `${(1 - smooth(clamp((vh - b.top) / (vh * 0.75)))) * 16}%`); }
    for (const el of $$('.service > div:not(.turn)')) { const b = el.parentElement.getBoundingClientRect(), k = smooth(clamp((vh * 0.95 - b.top - b.height * 0.22) / (vh * 0.42))); el.style.setProperty('--k', k); el.classList.toggle('on', k > 0.45); }
    const m = $('.marquee'), mb = m.getBoundingClientRect();
    if (mb.top < vh && mb.bottom > 0) { mx -= 1.1 + Math.abs(y - lastY) * 0.12; const w = m.firstElementChild.firstElementChild?.offsetWidth || 1; if (-mx > w) mx += w; m.firstElementChild.style.transform = `translateX(${mx}px)`; }
  }
  document.body.classList.toggle('onfilm', !!film && y + 60 < overTop);
  // One shade behind the text, eased in and out with the scene
  const oq = clamp(y / buildTop);
  const want = y < buildTop ? Math.max(1 - oq / 0.3, clamp((oq - 0.75) / 0.25)) : y < buildTop + buildLen + vh ? (inside ? 0 : 1) : clamp(titleEl.getBoundingClientRect().bottom / vh * 1.4);
  shadeK += (want - shadeK) * 0.12; if (Math.abs(want - shadeK) > 0.002) shadeEl.style.opacity = shadeK.toFixed(3);
  if (y < vh * 1.3 && !calm) { heroCopy.style.setProperty('--away', clamp(1 - (oq - 0.03) / 0.13)); }
  $('#progress').style.transform = `scaleX(${clamp(y / (document.documentElement.scrollHeight - vh))})`;
  const dy = clamp(y - lastY, -90, 90); lastY = y;

  if (film && !document.hidden && !covers.some(([a, b]) => y >= a && y + vh <= b)) {
    const s = shotAt(y);
    const seen = showModel(s, y, now);
    const live = calm ? 0 : s.live * smooth(clamp((now - t0 - 2600) / 2500)); // hold still until the opening has finished
    if (fade < 1) { fade = clamp((now - fadeFrom) / 700); const z = s.shots.at(-1); if (z[0].o !== undefined || PAINTS.some(p => p[2] && p[2] === z[0].still)) { z[1] = fade; s.shots.unshift([before, 1]); } }
    mouse.sx += (mouse.x - mouse.sx) * 0.045;
    // The camera drifts around the house and follows the pointer
    const swing = clamp(Math.sin(time * 0.3) * 0.62 + mouse.sx * 0.9, -1, 1) * live;
    for (const q of s.shots) if (q[0].o !== undefined) q[0] = { o: 24 + 23.5 * swing };
    if (seen < 1) film.render(s.shots, { zoom: s.zoom, x: s.x, y: 0 }); else film.rest();
    if (!calm && t0 < now && seen < 1) drawMotes(film.ctx, time, dy, s.shots.some(q => q[0].still === 'line') ? 0 : clamp((now - t0 - 1500) / 1500) * (s.shots[0][0].f > 225 ? 0.35 : 1));
  } else {
    film?.rest();
    if (wasSeen) { wasSeen = 0; modelEl.style.opacity = marksEl.style.opacity = 0; modelEl.style.visibility = 'hidden'; }
  }
  requestAnimationFrame(frame);
}
/* ---------- live 3D architect's model ---------- */
const modelEl = $('#model'), marksEl = $('#marks');
let model, wasSeen = 0, tour = { on: true, i: 0, at: 0 };
const press = b => { $$('[data-view]').forEach(x => x.setAttribute('aria-pressed', x === b)); if (b) model?.show(b.dataset.view); };
// Swaps the flat drawing for the model in the services and returns how much of the screen it has (0 to 1)
function showModel(s, y, now) {
  const at = y > buildTop + buildLen ? s.shots.findIndex(q => q[0].still === 'line') : -1;
  if (at >= 0 && model === undefined) { try { model = createModel(modelEl, marksEl); } catch (e) { console.warn('3D model unavailable', e); model = null; } }
  if (!model?.ok) { if (wasSeen) { wasSeen = 0; modelEl.style.opacity = marksEl.style.opacity = 0; modelEl.style.visibility = 'hidden'; } return 0; }
  const k = at < 0 ? 0 : s.shots.length === 1 ? 1 : at === 0 ? 1 - s.shots[1][1] : s.shots[at][1];
  if (k > 0) {
    if (!wasSeen) { model.reset(); tour = { on: !calm, i: 0, at: 0 }; press($('[data-view]')); }
    if (k < 1) s.shots = s.shots.filter((q, i) => i !== at).map(q => [q[0], 1]);
    // Until the visitor chooses, walk through the list one line at a time
    if (tour.on && k > 0.9) { tour.at ||= now; if (now - tour.at > 4600) { const all = $$('[data-view]'); tour.at = now; tour.i = (tour.i + 1) % all.length; press(all[tour.i]); } }
    model.render(now, narrow(), calm);
  }
  if (k !== wasSeen) { modelEl.style.opacity = marksEl.style.opacity = k; modelEl.style.visibility = k ? 'visible' : 'hidden'; wasSeen = k; }
  return k;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) { tour.on = false; press(b); } });
document.addEventListener('pointerover', e => { const b = e.pointerType === 'mouse' && e.target.closest('[data-view]'); if (b) { tour.on = false; press(b); } });
document.addEventListener('pointerdown', e => {
  const t = e.target.closest('.turn'); if (!t || !model || e.button) return;
  let x = e.clientX, y = e.clientY; tour.on = false; t.setPointerCapture(e.pointerId);
  const move = m => { model.drag(x - m.clientX, m.pointerType === 'mouse' ? m.clientY - y : 0); x = m.clientX; y = m.clientY; };
  t.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) t.addEventListener(n, () => t.removeEventListener('pointermove', move), { once: true });
});

addEventListener('pagehide', () => film?.rest());
document.addEventListener('visibilitychange', () => { if (document.hidden) film?.rest(); });
let before = { o: 24 };
requestAnimationFrame(frame);

/* ---------- interaction ---------- */

document.addEventListener('click', e => {
  const k = e.target.closest('[data-k]'), st = e.target.closest('[data-stage]'), pt = e.target.closest('[data-paint]');
  if (k) { filter = k.dataset.k; renderProjects(); $$('#projectList .reveal').forEach(r => r.classList.add('in')); measure(); $(`[data-k="${filter}"]`).focus(); }
  if (st) goTo(stageAt[+st.dataset.stage] + (buildLen / SEGS) * 0.75);
  if (pt) { before = PAINTS[paint][2] ? { still: PAINTS[paint][2] } : { o: 24 }; paint = +pt.dataset.paint; fade = 0; fadeFrom = performance.now(); $$('[data-paint]').forEach((b, i) => b.setAttribute('aria-pressed', i === paint)); }
  if (e.target.closest('#nav a')) toggle(false);
  if (e.target.closest('[data-play]')) {
    // Plays the whole build like a film; any scroll or key press hands control back
    if (lenis) { lenis.scrollTo(scrollY, { immediate: true }); playing = { t: performance.now(), y: scrollY > buildTop + buildLen * 0.95 ? 0 : scrollY }; } else scrollTo(0, buildTop);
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

film?.warm(['line']);
film?.loaded.then(() => setTimeout(() => film.warm([...PAINTS.map(p => p[2]).filter(Boolean)]), 4000));

const links = $$('#nav a').map(a => [a, $(a.getAttribute('href'))]);
const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(([a, t]) => a.classList.toggle('on', t === e.target)); }), { rootMargin: '-45% 0px -50%' });
links.forEach(([, t]) => spy.observe(t));

$('#form').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, note = $('#formNote'), btn = $('#send'), v = Object.fromEntries(new FormData(form));
  btn.disabled = true; btn.textContent = 'Sending…'; note.textContent = '';
  try {
    const r = await fetch('/api/public/callbacks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v), signal: AbortSignal.timeout(60000) });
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
for (const n of ['wheel', 'touchstart', 'keydown']) addEventListener(n, () => { playing = null; if (lenis?.isScrolling === 'smooth' && n !== 'wheel') lenis.scrollTo(scrollY, { immediate: true }); }, { passive: true });
addEventListener('resize', () => { if (innerWidth !== lastW || !narrow()) { lastW = innerWidth; film?.resize(); } measure(); });
new ResizeObserver(measure).observe(document.querySelector('main'));
document.fonts?.ready.then(measure);

loadLive().then(next => {
  if (JSON.stringify(next) === JSON.stringify(data)) return;
  data = next; render(); measure();
}).catch(() => {});
