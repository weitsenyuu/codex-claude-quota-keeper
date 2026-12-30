'use strict';
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const root = document.documentElement;
const repo = 'https://github.com/weitsenyuu/codex-claude-quota-keeper';
let en = new URLSearchParams(location.search).get('lang') === 'en';
const t = (zh, english) => (en ? english : zh);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const paths = { down: 'M12 4v16m-6-6 6 6 6-6', external: 'M6 18 18 6M6 6h12v12', globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3c-6 5-6 13 0 18 6-5 6-13 0-18Z' };
const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n]}"/></svg>`;
const clock = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

/* Pages. at = first step, to = last step. */
const PAGES = [
  { id: 'open', at: 0, to: 0 }, { id: 'read', at: 1, to: 2, dark: true }, { id: 'early', at: 3, to: 4 }, { id: 'wake', at: 5, to: 5 },
  { id: 'safe', at: 6, to: 7, dark: true }, { id: 'start', at: 8, to: 8 }, { id: 'end', at: 9, to: 9 },
];
const LAST = 9, Z = { open: 1, read: 2, early: 3, wake: 4, safe: 5, start: 4, end: 3 };
const names = () => [t('開場', 'Opening'), t('看額度', 'Read'), t('每分鐘更新', 'Every minute'), t('預定時間', 'Scheduled'), t('提前重置', 'Early reset'), t('幾點開始', 'Start time'), t('什麼時候送', 'When it sends'), t('不確定就不送', 'When it waits'), t('安裝', 'Install'), t('限制', 'Limits')];

/* Example readings only, the same ones the README uses. */
const METERS = [['Codex', 300, 34, '#a47bff'], ['Codex', 10080, 24, '#a47bff'], ['Claude Code', 300, 12, '#ff9a5c'], ['Claude Code', 10080, 51, '#ff9a5c']];
const ring = (cls, name) => `<div class="dialRing ${cls}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" pathLength="100"/><circle cx="60" cy="60" r="52" pathLength="100"/></svg><div><b>0%</b><span>${name}</span></div></div>`;
const cmd = (c) => `<code>${c}</code><button type="button" data-copy="${c}">${t('複製', 'Copy')}</button>`;
const swap = (id, a, b) => `<div class="swap" id="${id}">${[a, b].map(([h, p], i) => `<div data-side="${i}"><h2>${h}</h2><p>${p}</p></div>`).join('')}</div>`;

function render() {
  root.lang = en ? 'en' : 'zh-Hant'; document.title = 'Quota Keeper';
  $('#app').innerHTML = `
  <header><a class="brand" href="#1" data-go="0"><img src="mark.svg" alt="">Quota Keeper</a><div class="tools"><button id="lang" type="button">${icon('globe')}${en ? '中文' : 'EN'}</button><a href="${repo}">GitHub ${icon('external')}</a></div></header>
  <nav class="dots" aria-label="${t('頁面', 'Pages')}">${names().map((n, i) => `<button type="button" data-go="${i}" aria-label="${n}"><span>${n}</span></button>`).join('')}</nav>
  <div class="bar" role="slider" tabindex="0" aria-label="${t('拖曳換頁', 'Drag to change page')}" aria-valuemin="1" aria-valuemax="${LAST + 1}"><output></output><div class="track">${PAGES.slice(1).map((g) => `<b style="left:${g.at / LAST * 100}%"></b>`).join('')}<div class="progress"></div><i class="knob"></i></div></div>
  <main>
  <section class="page" id="p-open"><div class="in two"><div class="say">
      <h1>${t('額度回來了，<br>你<em>還在等。</em>', 'Your quota is back.<br><em>You’re still waiting.</em>')}</h1>
      <p class="up" style="--d:4">${t('每分鐘查一次兩家的額度，一重置就看得到。', 'Checks your Codex and Claude Code limits every minute, so you see a reset when it happens.')}</p></div>
      <div class="show dials" aria-hidden="true">${ring('r0', 'Codex')}${ring('r1', 'Claude Code')}</div>
      <button type="button" class="hint" data-go="1">${t('往下滑', 'Scroll')} ${icon('down')}</button></div></section>
  <section class="page" id="p-read"><div class="in two"><div class="say">
      ${swap('s-read', [t('一個指令，<br>四個數字。', 'One command.<br>Four numbers.'), t('兩家的 5 小時和一週額度，用了多少、什麼時候重置，一次看完。', 'The 5-hour and weekly limits of both tools: how much is used and when each one resets.')],
        [t('每分鐘，<br>自己再查一次。', 'Then it looks again,<br>every minute.'), t('查 Codex 不會呼叫模型。查 Claude Code 用的是還在實驗的 /usage。', 'Reading Codex never calls a model. Claude Code is read through /usage, which is still experimental.')])}</div>
      <div class="show meters"><code>quota_keeper.py status --provider both<svg class="tick" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="12"/><circle cx="15" cy="15" r="12" pathLength="100"/></svg></code>
      ${METERS.map(([n, w, v, c], i) => `<div class="meter" style="--c:${c};--n:${i};--v:${v / 100}"><span>${n}<small>${w === 300 ? t('5 小時', '5 hours') : t('一週', '1 week')}</small></span><b>${v}%</b><i></i></div>`).join('')}
      <small class="example">${t('示意數字，已使用的比例', 'Example figures, share used')}</small></div></div></section>
  <section class="page" id="p-early"><div class="in two"><div class="say">
      ${swap('s-early', [t('說好 14:00<br>才重置。', 'The reset is due<br>at 14:00.'), t('你看著時間，先停下手上的工作。', 'So you watch the clock and put the work down.')],
        [t('結果 11:20<br>就歸零了。', 'It came back<br>at 11:20.'), t('用量突然下降，重置時間也往後跳。兩件事同時發生，它就標出「可能提前重置」。', 'Usage drops and the next reset time moves later. When both happen, it reports a possible early reset.')])}</div>
      <div class="show" id="chart" role="img" aria-label="${t('用量一路上升，在 11:20 突然歸零', 'Usage climbs, then falls to zero at 11:20')}"></div></div></section>
  <section class="page" id="p-wake"><div class="in two"><div class="say">
      <h2 class="up">${t('你還沒開工，<br>時間先開始算。', 'Start the clock<br>before you do.')}</h2>
      <p class="up" style="--d:1">${t('有些時候，新的 5 小時要等你送出第一句才開始。打開自動開始，它會在重置後替你送一句很短的話。', 'A new 5-hour window may only begin with your first message. Turn on auto-start and it sends one short message after a reset.')}</p>
      <p class="up" style="--d:2">${t('預設是關的。這一句是真的請求，會用掉一點額度。', 'It is off by default. That message is a real request and uses a little quota.')}</p></div>
      <div class="show lanes"><div class="start"><output id="shown" for="begin"></output><input id="begin" type="range" min="360" max="660" step="15" value="555" aria-label="${t('你幾點開始用', 'When you start working')}"></div>
      <div class="lane" style="--c:#cf5a35"><span>${t('等你開工才算', 'Starts with you')}<b id="late"></b></span><i id="laneLate"></i></div>
      <div class="lane" style="--c:#6a35e0"><span>${t('重置後自動開始', 'Starts by itself')}<b>11:00</b></span><i style="--from:0;--len:${5 / 10}"></i></div>
      <div class="hours" aria-hidden="true"><span>06:00</span><span>11:00</span><span>16:00</span></div>
      <div id="sooner" aria-live="polite"></div><small class="example">${t('示例：額度在 06:00 重置。右邊是下一次重置的時間。', 'Example: the quota resets at 06:00. Times on the right are the next reset.')}</small></div></div></section>
  <section class="page" id="p-safe"><div class="in two"><div class="say">
      ${swap('s-safe', [t('四件事都對，<br>才送一次。', 'Four checks.<br>One message.'), t('同一次重置最多送一句，沒收到回應也不會再送。', 'At most one message per reset. No reply does not mean another try.')],
        [t('有一件不確定，<br>就不送。', 'One doubt,<br>and it waits.'), t('讀不到數字時，它會說讀不到，不會當成還有額度。', 'When a number cannot be read, it says so. It never assumes there is quota left.')])}</div>
      <div class="show say"><ul class="checks" style="width:100%">${[[t('連續兩次都看到，新的 5 小時還沒開始', 'Two readings in a row show the window has not started')], [t('這一週還有額度', 'There is weekly quota left'), 1], [t('這次重置還沒送過', 'Nothing was sent for this reset yet')], [t('沒有設定 API 金鑰', 'No API key is set')]].map(([x, odd], i) => `<li class="${odd ? 'odd' : ''}" style="--n:${i}"><s aria-hidden="true">✓</s>${x}</li>`).join('')}</ul><div class="send"></div></div></div></section>
  <section class="page" id="p-start"><div class="in"><h2 class="up">${t('裝好，直接問 AI。', 'Install. Then just ask.')}</h2><div class="steps">
      <div class="up" style="--d:1"><b>${t('1. 安裝 skill', '1. Install the skill')}</b>${cmd('npx skills add weitsenyuu/codex-claude-quota-keeper')}</div>
      <div class="up" style="--d:2"><b>${t('2. 問剩多少', '2. Ask what is left')}</b><q>${t('用 quota-keeper 看我的 Codex 和 Claude Code 還剩多少額度。', 'Use quota-keeper to show my remaining Codex and Claude Code quota.')}</q></div>
      <div class="up" style="--d:3"><b>${t('3. 要它一直看著', '3. Keep an eye on it')}</b><q>${t('用 quota-keeper 每分鐘監控兩家，先別自動開始。', 'Use quota-keeper to monitor both every minute. Leave auto-start off.')}</q></div></div>
      <p class="up" style="--d:4">${t('需要 macOS 或 Linux、Python 3.9 以上，還有已經登入的 Codex 或 Claude Code。安裝指令要有 Node.js。紀錄只存在你的電腦，不收集密碼和金鑰。', 'Needs macOS or Linux, Python 3.9 or later, and a signed-in Codex or Claude Code. The install command needs Node.js. Records stay on your computer. It collects no passwords or keys.')}</p></div></section>
  <section class="page" id="p-end"><div class="in"><h2>${t('先說清楚。', 'Before you use it.')}</h2><div class="four">
      ${[[t('額度不會變多', 'No extra quota'), t('它不能繞過限制，只讓你早點知道。', 'It cannot get around a limit. It tells you sooner.')], [t('自動開始要用額度', 'Auto-start costs a little'), t('Codex 只支援 Plus 和 Pro。有些設定可能另外收費，先確認。', 'Codex needs Plus or Pro. Some setups may be billed, so check first.')], [t('Claude 可能讀不到', 'Claude may stop reading'), t('/usage 的畫面改版後，可能要等更新。', 'A change to the /usage screen can break it.')], [t('還是預覽版', 'A preview'), t('公開版的自動開始，還沒在真的重置後驗證過。', 'Auto-start in this release is not yet proven on a real reset.')]].map(([b, p]) => `<div><b>${b}</b><p>${p}</p></div>`).join('')}</div>
      <div class="foot"><a class="primary" href="${repo}">GitHub ${icon('external')}</a><small>${t('MIT 授權 · 與 OpenAI、Anthropic 無關', 'MIT License · Not affiliated with OpenAI or Anthropic')}</small></div></div></section>
  </main>`;
  $$('.page').forEach((el) => { el.style.zIndex = Z[el.id.slice(2)]; });
  step = -1; showStart(); fit();
}

/* Opening: both dials fill to the limit, then empty at once. */
let dialRun = 0;
function dials() {
  const mine = ++dialRun, rings = $$('.dialRing'), set = (el, v) => { el.style.setProperty('--v', v); el.querySelector('b').textContent = v + '%'; };
  if (reduce.matches) { rings.forEach((el) => set(el, 0)); return; }
  rings.forEach((el, i) => {
    el.classList.remove('free'); el.style.setProperty('--v', 0); void el.offsetWidth; el.style.setProperty('--v', 100);
    const begin = performance.now() + i * 120;
    requestAnimationFrame(function tick(now) {
      if (mine !== dialRun) return;
      const x = clamp((now - begin) / 1500); el.querySelector('b').textContent = Math.round(x * x * (3 - 2 * x) * 100) + '%';
      if (x < 1) requestAnimationFrame(tick); else setTimeout(() => { if (mine === dialRun) { el.classList.add('free'); set(el, 0); } }, 900 + i * 500);
    });
  });
}

/* Live readings creep up while the minute dial turns. */
let live = 0;
function liveMeters(on) {
  clearInterval(live); $('#p-read').classList.toggle('live', on);
  const add = [0, 0, 0, 0], put = () => $$('.meter').forEach((el, i) => { const v = METERS[i][2] + add[i]; el.style.setProperty('--v', v / 100); el.querySelector('b').textContent = v + '%'; });
  put(); if (!on || reduce.matches) return;
  let n = 0; live = setInterval(() => { n++; if (n > 8) { clearInterval(live); return; } add[0] += 2; add[2] += 1; if (n % 4 === 0) { add[1]++; add[3]++; } put(); }, 3000);
}

/* Usage over a morning. q = 0: up to 11:20. q = 1: the drop and what follows. */
let chart = null;
function drawChart() {
  const box = $('#chart'), w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
  const from = 540, to = 1020, top = 34, base = h - 34, x = (m) => (m - from) / (to - from) * w, y = (v) => base - (base - top) * v / 100;
  const pts = [[540, 0], [575, 11], [610, 19], [640, 36], [665, 58], [680, 74]], after = [[680, 74], [682, 0], [720, 5], [760, 16]];
  const line = (a) => a.map(([m, v], i) => (i ? 'L' : 'M') + x(m).toFixed(1) + ',' + y(v).toFixed(1)).join('');
  const mark = (m, cls, color, label) => `<g class="${cls}"><line x1="${x(m)}" x2="${x(m)}" y1="${top - 6}" y2="${base}" stroke="${color}" stroke-width="2.5" stroke-dasharray="6 7"/><text x="${clamp(x(m), 44, w - 44)}" y="${top - 14}" text-anchor="middle" style="fill:${color}">${label}</text></g>`;
  box.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="0" x2="${w}" y1="${base}" y2="${base}" stroke="#30204633"/>
    ${[540, 680, 840, 980].map((m) => `<text x="${clamp(x(m), 20, w - 20)}" y="${h - 10}" text-anchor="middle">${clock(m)}</text>`).join('')}
    <path d="${line(pts)}L${x(680)},${base}L0,${base}Z" fill="#6a35e01f"/>
    <path d="${line(pts)}" fill="none" stroke="#6a35e0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <path id="drop" d="${line(after)}" pathLength="100" fill="none" stroke="#e0502b" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="100 200"/>
    <circle id="tip" r="10" fill="#fff" stroke="#6a35e0" stroke-width="5"/>
    ${mark(840, 'was', '#5c586b', t('預定 14:00', 'Due 14:00'))}${mark(980, 'now', '#c23d1b', t('改到 16:20', 'Now 16:20'))}</svg>`;
  chart = { drop: $('#drop'), tip: $('#tip') }; paintChart(flat ? 1 : clamp(position() - 3));
}
function paintChart(q) {
  if (!chart) return;
  chart.drop.style.strokeDashoffset = 100 - q * 100; chart.drop.style.opacity = q > .01 ? 1 : 0;
  const at = chart.drop.getPointAtLength(chart.drop.getTotalLength() * q); chart.tip.setAttribute('cx', at.x); chart.tip.setAttribute('cy', at.y); chart.tip.setAttribute('stroke', q > .02 ? '#e0502b' : '#6a35e0');
  $('#chart').style.setProperty('--q', q); $('#chart').style.setProperty('--q2', clamp(q * 2 - 1));
}

/* Next reset, with and without auto-start. The quota came back at 06:00. */
let begin = 555;
function showStart() {
  $('#begin').value = begin; $('#shown').textContent = clock(begin); $('#late').textContent = clock(begin + 300);
  $('#begin').setAttribute('aria-valuetext', clock(begin));
  $('#laneLate').style.cssText = `--from:${(begin - 360) / 600};--len:.5`;
  const d = begin - 360, h = Math.floor(d / 60), m = d % 60;
  $('#sooner').textContent = !d ? t('你一重置就開工，兩邊一樣。', 'You start right at the reset. No difference.') : t(`下一次重置，早 ${h ? h + ' 小時' : ''}${h && m ? ' ' : ''}${m ? m + ' 分' : ''}。`, `The next reset comes ${h ? h + ' h' : ''}${h && m ? ' ' : ''}${m ? m + ' min' : ''} sooner.`);
}
const side = (id, second) => $$(`#${id} [data-side]`).forEach((s) => s.toggleAttribute('data-off', second !== (s.dataset.side === '1')));
function doubt(on) {
  $('#p-safe').classList.toggle('doubt', on); $('.checks .odd s').textContent = on ? '?' : '✓';
  $('.checks .odd').lastChild.textContent = on ? t('這一週的額度讀不到', 'Weekly quota cannot be read') : t('這一週還有額度', 'There is weekly quota left');
  $('.send').textContent = on ? t('不送，繼續等', 'Not sent. Keep waiting.') : t('送出一句', 'Send one message');
}

/* Scroll position to picture */
let step = -1, size = 1, flat = false;
const position = () => clamp(scrollY / size, 0, LAST);
function paint() {
  if (flat) return;
  const p = position(), calm = reduce.matches, soft = (x) => x * x * (3 - 2 * x);
  for (const g of PAGES) {
    const el = $('#p-' + g.id), s = el.style, i = clamp(p - g.at + 1), x = clamp(p - g.to), shown = p > g.at - 1 && p < g.to + 1;
    s.visibility = shown ? 'visible' : 'hidden'; if (!shown) continue;
    s.transform = s.clipPath = s.borderRadius = ''; s.opacity = 1;
    if (calm) { s.opacity = i < 1 ? i : 1; continue; }
    if (g.id === 'open') s.setProperty('--x', x);
    if (g.id === 'read') { if (i < 1) s.clipPath = `circle(${soft(i) * 76}% at 50% 50%)`; if (x) s.transform = `scale(${1 - x * .1})`; }
    if (g.id === 'early') { if (i < 1) s.transform = `translateX(${(1 - i) * 100}%)`; if (x) s.transform = `translateX(${-x * 35}%)`; }
    if (g.id === 'wake') { if (i < 1) { s.transform = `translateY(${(1 - i) * 100}%)`; s.borderRadius = '44px 44px 0 0'; } if (x) s.transform = `scale(${1 - x * .08})`; }
    if (g.id === 'safe') { if (i < 1) s.clipPath = `inset(${(1 - soft(i)) * 50}% 0)`; if (x) { s.transform = `scale(${1 - soft(x) * .74}) rotate(${-soft(x) * 8}deg)`; s.clipPath = `inset(0 round ${x * 90}px)`; s.opacity = 1 - clamp(x * 1.7 - .7); } }
    if (g.id === 'start' && x) s.transform = `translateY(${-x * 100}%)`;
    if (g.id === 'end' && i < 1) s.transform = `translateY(${(1 - i) * 18}%)`;
  }
  paintChart(calm ? +(p > 3.5) : clamp(p - 3));
  $('.bar').style.setProperty('--p', p / LAST);
  const now = Math.round(p); if (now !== step) arrive(now);
}
function arrive(n) {
  const before = step; step = n; const g = PAGES.find((q) => n >= q.at && n <= q.to);
  PAGES.forEach((q) => { const el = $('#p-' + q.id); el.classList.toggle('on', q === g); el.inert = q !== g; });
  const bar = $('.bar'); bar.setAttribute('aria-valuenow', n + 1); bar.setAttribute('aria-valuetext', names()[n]); $('.bar output').textContent = `${n + 1}/${LAST + 1} ${names()[n]}`; bar.classList.toggle('dark', !!g.dark);
  $('header').classList.toggle('dark', !!g.dark); $('.dots').classList.toggle('dark', !!g.dark);
  $$('.dots button').forEach((b, i) => (i === n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  side('s-read', n >= 2); side('s-early', n >= 4); side('s-safe', n >= 7); doubt(n >= 7);
  if (n === 0) dials();
  if (n === 2 || before === 2 || before < 0) liveMeters(n === 2);
}
function fit() {
  const was = flat; flat = innerHeight < 540; root.classList.toggle('flat', flat); root.classList.toggle('steps-js', matchMedia('(pointer: fine)').matches);
  size = $('.stop').offsetHeight || innerHeight;
  if (flat) {
    PAGES.forEach((g) => { const el = $('#p-' + g.id); el.classList.add('on'); el.inert = false; });
    side('s-read', false); side('s-early', true); side('s-safe', false); doubt(false); liveMeters(false); step = -1;
  } else { if (was) step = -1; paint(); }
  drawChart();
}

/* Moving: touch uses the browser's own snapping. Wheel, trackpad and keys move exactly one page. */
let moving = 0, target = 0;
function go(n) {
  n = clamp(n, 0, LAST);
  if (flat) { $('#p-' + PAGES.find((q) => n >= q.at && n <= q.to).id).scrollIntoView(); return; }
  if (reduce.matches) { scrollTo(0, n * size); root.style.scrollSnapType = ''; return; }
  const from = scrollY, to = n * size, begin = performance.now(), mine = ++moving, time = Math.min(1500, 850 + 90 * (Math.abs(n - position()) - 1)); target = n;
  root.style.scrollSnapType = 'none';
  const ease = (x) => (x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  requestAnimationFrame(function tick(at) {
    if (mine !== moving) return;
    const x = clamp((at - begin) / time); scrollTo(0, from + (to - from) * ease(x));
    if (x < 1) requestAnimationFrame(tick); else { moving = 0; root.style.scrollSnapType = ''; }
  });
}
let lastWheel = 0, lastSize = 0, spent = false, sum = 0;
addEventListener('wheel', (e) => {
  if (flat || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  e.preventDefault();
  const now = performance.now(), d = e.deltaY * (e.deltaMode === 1 ? 32 : 1), a = Math.abs(d);
  if (now - lastWheel > 160 || (!moving && a > lastSize * 1.7 + 6)) { spent = false; sum = 0; }   // a new swipe, not the tail of the last one
  lastWheel = now; lastSize = a;
  if (moving || spent) return;
  sum += d; if (Math.abs(sum) < 24) return;
  spent = true; go(Math.round(position()) + Math.sign(sum));
}, { passive: false });
addEventListener('keydown', (e) => {
  if (e.target.classList?.contains('bar') && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); go((moving ? target : Math.round(position())) + (e.key === 'ArrowRight' ? 1 : -1)); return; }
  if (flat || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input')) return;
  const by = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key] ?? (e.key === ' ' && !e.target.closest('button,a') ? (e.shiftKey ? -1 : 1) : 0);
  if (by) { e.preventDefault(); go((moving ? target : Math.round(position())) + by); }
  if (e.key === 'Home') { e.preventDefault(); go(0); } if (e.key === 'End') { e.preventDefault(); go(LAST); }
});
addEventListener('touchstart', () => { if (moving) { moving = 0; root.style.scrollSnapType = ''; } }, { passive: true });
addEventListener('scroll', paint, { passive: true });
addEventListener('resize', () => { const keep = step, was = size; fit(); if (!flat && size !== was && keep >= 0) scrollTo(0, keep * size); });
let scrubbing = false;
/* The bar at the bottom: drag to look through the pages, let go to land on the nearest one. */
const scrub = (e) => { const b = $('.track').getBoundingClientRect(); scrollTo(0, clamp((e.clientX - b.left) / b.width) * LAST * size); };
document.addEventListener('pointerdown', (e) => {
  const bar = e.target.closest?.('.bar'); if (!bar || e.button) return;
  e.preventDefault(); try { bar.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  moving = 0; scrubbing = true; bar.classList.add('held'); root.style.scrollSnapType = 'none'; scrub(e);
});
document.addEventListener('pointermove', (e) => { if (scrubbing) scrub(e); });
for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => { if (!scrubbing) return; scrubbing = false; $('.bar').classList.remove('held'); go(Math.round(position())); });

document.addEventListener('input', (e) => { if (e.target.id === 'begin') { begin = +e.target.value; showStart(); } });
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button,a'); if (!b) return;
  if (b.dataset.go) { e.preventDefault(); go(+b.dataset.go); }
  if (b.dataset.copy) {
    let ok = false; try { await navigator.clipboard.writeText(b.dataset.copy); ok = true; } catch { getSelection().selectAllChildren(b.previousElementSibling); }
    b.textContent = ok ? t('已複製', 'Copied') : t('已選取', 'Selected'); setTimeout(() => { b.textContent = t('複製', 'Copy'); }, 1600);
  }
  if (b.id === 'lang') {
    en = !en; try { const u = new URL(location.href); if (en) u.searchParams.set('lang', 'en'); else u.searchParams.delete('lang'); history.replaceState(null, '', u); } catch { /* preview frame */ }
    render(); $('#lang').focus({ preventScroll: true });
  }
});
document.body.insertAdjacentHTML('beforeend', `<div aria-hidden="true">${'<div class="stop"></div>'.repeat(LAST + 1)}</div>`);
render();
