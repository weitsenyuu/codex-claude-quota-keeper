'use strict';
/* Shared by every page: markup, one-page-per-swipe moves, copy buttons and the light loop.
   app.js fills in `site`, then calls open(). */
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const root = document.documentElement, reel = $('#reel'), reduce = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8.4l2.7 2.6L12 5.4"/></svg>';
const code = (c) => `<div class="code"><code>${c}</code><button type="button" data-copy>${site.words().copy}</button></div>`;
const page = () => site.pages[step]?.id;
let step = -1, size = innerHeight, LAST = 0;

/* A page's story starts when it arrives and stops when it leaves. */
let acts = [], scene = 0;
const later = (f, ms) => acts.push(setTimeout(f, ms));
const hush = () => { acts.forEach(clearTimeout); acts = []; scene++; };
function glide(ms, f, done) {
  const mine = scene; let from = 0;
  requestAnimationFrame(function run(at) { if (mine !== scene) return; from ||= at; const x = clamp((at - from) / ms); f(x); if (x < 1) requestAnimationFrame(run); else done?.(); });
}

/* Light eases toward site.aim[id] and is drawn only while it is on screen. */
const lights = [], lit = {};
function kindle() {
  lights.length = 0;
  $$('canvas[data-light]').forEach((c) => { const draw = Light.start(c, site.scene, site.uniforms), box = c.parentElement; box.classList.toggle('plain', !draw); lights.push({ id: c.dataset.light, draw, box }); });
  for (const l of lights) { lit[l.id] ||= { ...site.aim[l.id] }; site.cast?.(l.id, lit[l.id], l.box); }
}
let clock = 0;
function burn(ms) {
  const dt = Math.min(.05, (ms - clock) / 1000 || 0); clock = ms;
  for (const l of lights) {
    const r = l.box.getBoundingClientRect(), to = site.aim[l.id]; if (!to || r.bottom < 1 || r.top > innerHeight - 1) continue;
    const s = lit[l.id], ease = reduce.matches ? 1 : 1 - Math.exp(-dt * (to.rate || 8)); for (const k in to) s[k] += (to[k] - s[k]) * ease;
    site.cast?.(l.id, s, l.box); l.draw?.(s, reduce.matches ? 2 : ms / 1000 % 600);
  }
  requestAnimationFrame(burn);
}

function render() {
  const w = site.words(); root.lang = site.lang(); document.title = site.title(); LAST = site.pages.length - 1;
  reel.innerHTML = site.pages.map((p) => `<section class="page ${p.tone || ''}" id="p-${p.id}" aria-label="${p.name()}"><div class="in">${p.html()}</div></section>`).join('');
  $('#front').innerHTML = `<header><button type="button" class="brand" data-go="0"><svg viewBox="0 0 24 24" aria-hidden="true">${site.mark}</svg>${site.brand}</button><span>${w.lang}<a href="${site.repo}">GitHub</a></span></header>
    <div class="bar" role="slider" tabindex="0" aria-label="${w.drag}" aria-valuemin="1" aria-valuemax="${LAST + 1}">${'<i></i>'.repeat(LAST + 1)}</div>`;
  const keep = Math.max(step, 0); step = -1; site.show(); kindle(); arrive(keep);
}

/* #reel scrolls instead of the document, so a phone's address bar stays put and never resizes a page mid-swipe. */
function arrive(i) {
  if (i === step || !$('.page')) return; step = i; const tone = site.pages[i].tone;
  root.classList.toggle('onDark', tone === 'dark'); root.style.background = $('meta[name=theme-color]').content = { dark: '#08090b', ground: '#f3f4f6' }[tone] || '#ffffff';
  $$('.page').forEach((p, k) => { p.classList.toggle('on', k === i); p.inert = k !== i; });
  const bar = $('.bar'); [...bar.children].forEach((x, k) => x.classList.toggle('on', k === i)); bar.setAttribute('aria-valuenow', i + 1); bar.setAttribute('aria-valuetext', site.pages[i].name());
  hush(); site.arrive(page());
}
const go = (i, smooth = true) => { i = clamp(i, 0, LAST); reel.scrollTo({ top: i * size, behavior: smooth && !reduce.matches ? 'smooth' : 'instant' }); return i; };
let resizing = false, goal = -1, held = false, across = innerWidth;
reel.addEventListener('scroll', () => { if (!resizing) arrive(clamp(Math.round(reel.scrollTop / size), 0, LAST)); }, { passive: true });
addEventListener('resize', () => {
  if (!$('.page') || ($('.page').offsetHeight === size && innerWidth === across)) return;
  across = innerWidth; const at = step; resizing = true; size = $('.page').offsetHeight; go(at, false);
  requestAnimationFrame(() => { size = $('.page').offsetHeight; go(at, false); resizing = false; site.resize?.(); });
});
let wheelAt = 0, wheelBusy = 0;
addEventListener('wheel', (e) => {
  if (e.ctrlKey) return; e.preventDefault(); const t0 = performance.now(), fresh = t0 - wheelAt > 140; wheelAt = t0;
  if (Math.abs(e.deltaY) < 4 || t0 < wheelBusy || (!fresh && Math.abs(e.deltaY) < 60)) return; wheelBusy = t0 + 700; go(step + Math.sign(e.deltaY));
}, { passive: false });
addEventListener('keydown', (e) => {
  if (e.target.matches('input,select') || e.metaKey || e.altKey) return; const k = e.key;
  const d = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[k] ?? (e.target.matches('.bar') ? { ArrowRight: 1, ArrowLeft: -1 }[k] : 0) ?? 0;
  if (d) { e.preventDefault(); go(step + d); } else if (k === 'Home' || k === 'End') { e.preventDefault(); go(k === 'End' ? LAST : 0); }
});
const barTo = (x) => { const r = $('.bar').getBoundingClientRect(); return clamp(Math.floor((x - r.left - 8) / (r.width - 16) * (LAST + 1)), 0, LAST); };
addEventListener('pointerdown', (e) => { held = !!e.target.closest('.bar'); if (held) go(barTo(e.clientX)); });
addEventListener('pointermove', (e) => { if (held) { const i = barTo(e.clientX); if (i !== goal) { goal = i; go(i, false); } } });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { held = false; goal = -1; });

/* HTTP previews may lack the Clipboard API. When copying is refused, the command is left selected. */
async function copy(b) {
  const from = b.previousElementSibling, w = site.words(); let ok = false;
  try { await navigator.clipboard.writeText(from.textContent); ok = true; } catch { const s = getSelection(); s.selectAllChildren(from); try { ok = document.execCommand('copy'); } catch { /* select by hand */ } if (ok) s.removeAllRanges(); }
  b.textContent = ok ? w.copied : w.selected; clearTimeout(b.back); b.back = setTimeout(() => { b.textContent = w.copy; }, 1600);
}
function setLang(v) { const at = step; site.setLang(v); const u = new URL(location.href); v ? u.searchParams.set('lang', v) : u.searchParams.delete('lang'); try { history.replaceState(null, '', u); } catch { /* preview frame */ } render(); go(at, false); }
addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.go) go(+d.go); else if ('copy' in d) copy(b); else if (b.id === 'lang') setLang(b.value); else site.press?.(b, d);
});
addEventListener('input', (e) => { if (e.target.matches('input[type=range]')) { slide(e.target); hush(); site.drag?.(e.target); } });
addEventListener('change', (e) => { if (e.target.matches('select')) e.target.id === 'lang' ? setLang(e.target.value) : site.pick?.(e.target); });
const slide = (x) => x.style.setProperty('--at', (x.value - x.min) / (x.max - x.min));

/* Safari can run this before the stylesheet arrives. Measuring then gives the wrong page height, so wait for it. */
function open() {
  if (getComputedStyle(reel).position !== 'fixed') return void setTimeout(open, 16);
  render(); size = $('.page').offsetHeight; requestAnimationFrame(burn);
  const id = location.hash.slice(1), at = Math.max(site.pages.findIndex((p) => p.id === id), /^\d+$/.test(id) ? clamp(id - 1, 0, LAST) : 0); if (at > 0) go(at, false);
}
