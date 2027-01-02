// node tests/site.cjs [url]   Chromium and WebKit, every page, every language. Needs Playwright on NODE_PATH.
const path = require('path'), { chromium, webkit } = require('playwright');
const entry = process.argv[2] || 'file://' + path.resolve(__dirname, '../docs/index.html');
// The first four are iPhones inside Safari, where the address bar takes its share of the height.
const SIZES = [[402, 713], [390, 664], [375, 553], [430, 740], [390, 844], [320, 568], [844, 340], [844, 390], [720, 405], [820, 1180], [1280, 720], [1440, 900]], LANGS = ['zh-TW', 'en'];
const wait = (p, ms) => p.waitForTimeout(ms);
const until = async (p, f, arg) => { for (let i = 0; i < 80; i++) { if (await p.evaluate(f, arg)) return true; await wait(p, 50); } return false; };

/* Visible text that leaves the screen, sits under the header or page bar, or overlaps other text. */
const layout = () => {
  const page = document.querySelectorAll('.page')[step], bad = [], W = innerWidth, H = innerHeight, boxes = [];
  const bar = document.querySelector('.bar').getBoundingClientRect(), head = [...document.querySelectorAll('header button, header a')].map((x) => x.getBoundingClientRect());
  if (document.documentElement.scrollWidth > W) bad.push('sideways scroll');
  const walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, e = n.parentElement; if (!n.data.trim() || e.closest('.off,.gone,svg,option,.found') || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    for (const b of r.getClientRects()) {
      const s = n.data.trim().slice(0, 14), size = parseFloat(getComputedStyle(e).fontSize), slack = Math.max(0, (b.height - size * .76) / 2), box = { s, e, l: b.left, r: b.right, t: b.top + slack, b: b.bottom - slack };
      if (box.l < 3 || box.r > W - 3 || box.t < 2 || box.b > H - 2) bad.push('off screen: ' + s);
      if (box.b > bar.top + 12 && box.r > bar.left && box.l < bar.right) bad.push('under page bar: ' + s);
      if (head.some((h) => box.t < h.bottom - 12 && box.b > h.top + 12 && box.r > h.left && box.l < h.right)) bad.push('under header: ' + s);
      for (const o of boxes) if (o.e !== e && box.l < o.r - 1 && box.r > o.l + 1 && box.t < o.b - 1 && box.b > o.t + 1) bad.push(`overlap: ${s} / ${o.s}`);
      boxes.push(box);
    }
  }
  /* Objects must not touch the header, the page bar, or the text around them. */
  const things = [...page.querySelectorAll('.steps li,.list,.carry,.bit,.tube .shell,.said,.reply .lit,.verdict,.orb,.coal,.panel,.stage,.returns,.cuts,.lanes i,.rows,.pick,.found,.size,.payBtn,.chips button,.code button,.act,.switch,.pull,.mark,.dot')].map((e) => ({ e, r: e.getBoundingClientRect() })), name = (e) => (e.className || e.tagName) + ' ' + e.textContent.trim().slice(0, 10);
  const meet = (a, b, by = 0) => a.left < b.right + by && a.right > b.left - by && a.top < b.bottom + by && a.bottom > b.top - by;
  for (const { e, r } of things) {
    for (const h of head) if (meet(r, { left: h.left, right: h.right, top: h.top + 12, bottom: h.bottom - 12 }, 2)) bad.push('object on header: ' + name(e));
    if (meet(r, { left: bar.left, right: bar.right, top: bar.top + 15, bottom: bar.bottom - 15 }, 2)) bad.push('object on page bar: ' + name(e));
    if (r.top < 0 || r.bottom > H || r.left < 0 || r.right > W) bad.push('object off screen: ' + name(e));
    for (const b of boxes) if (!e.contains(b.e) && meet(r, { left: b.l, right: b.r, top: b.t, bottom: b.b }, 2)) bad.push(`object on text: ${name(e)} / ${b.s}`);
    for (const b of boxes) if (e.contains(b.e) && (b.t < r.top || b.b > r.bottom || b.r > r.right)) bad.push(`text leaves object: ${name(e)} / ${b.s}`);
    for (const o of things) if (o.e !== e && !e.contains(o.e) && !o.e.contains(e) && meet(r, o.r, -1)) bad.push(`objects overlap: ${name(e)} / ${name(o.e)}`);
  }
  for (const x of page.querySelectorAll('.found li,#when')) { const r = x.getBoundingClientRect(), p = x.parentElement.getBoundingClientRect(); if (x.offsetHeight > 42) bad.push('label wraps: ' + x.textContent); if (r.height && (r.bottom > p.bottom + 1 || r.top < p.top - 1)) bad.push('label cut off: ' + x.textContent); }
  for (const c of page.querySelectorAll('button,input,a,select')) { const r = c.getBoundingClientRect(); if (r.height < 39 || r.width < 39) bad.push(`small target ${Math.round(r.width)}x${Math.round(r.height)}: ${c.textContent || c.id}`); }
  return [...new Set(bad)];
};

async function run(type, args) {
  const errors = [], browser = await type.launch({ args }), name = type.name();
  const ok = (v, what) => { if (!v) errors.push(what); };
  const open = async (w, h, query = '', motion = 'reduce') => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: motion }), p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push('page error ' + e.message)); p.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text()));
    p.on('request', (r) => { if (!/^(blob|data|about):/.test(r.url()) && !r.url().startsWith(new URL('.', entry).href)) errors.push('external request ' + r.url()); });
    await p.goto(entry + query); await p.evaluate(() => document.fonts.ready); ok(await until(p, () => !!document.querySelector('.page.on')), 'page not built'); return p;
  };
  const look = async ([w, h, lang]) => {
    const p = await open(w, h, '?lang=' + lang), last = await p.evaluate(() => LAST);
    for (let i = 0; i <= last; i++) { await p.evaluate((i) => go(i, false), i); ok(await until(p, (i) => step === i, i), `page ${i} not reached`); await wait(p, 120); const bad = await p.evaluate(layout); if (bad.length) errors.push(`${w}x${h} ${lang} page ${i + 1}: ${bad.join('; ')}`); }
    await p.context().close();
  };
  // Nothing but the chosen parts may move by itself once a page is on screen.
  const still = async () => {
    const p = await open(402, 713, '', 'no-preference'), last = await p.evaluate(() => LAST), spots = () => [...document.querySelectorAll('.page.on :is(h1,h2,.copy p,.switch,.chips,.pull,.list,.code button)')].map((e) => Math.round(e.getBoundingClientRect().top));
    for (let i = 0; i <= last; i++) { await p.evaluate((i) => go(i, false), i); await until(p, (i) => step === i, i); await wait(p, 200); const was = await p.evaluate(spots); await wait(p, 2600); const now = await p.evaluate(spots); ok(JSON.stringify(was) === JSON.stringify(now), `page ${i + 1} moves by itself: ${was} / ${now}`); }
    await p.context().close();
  };
  const use = async () => {
    const p = await open(390, 844, '?lang=zh-TW'), last = await p.evaluate(() => LAST), at = (i) => until(p, (i) => step === i && Math.abs(reel.scrollTop - i * size) < 2, i), to = async (id) => { const i = await p.evaluate((id) => go(site.pages.findIndex((x) => x.id === id), false), id); ok(await at(i), 'reach ' + id); await wait(p, 100); }, text = (s) => p.locator(s).innerText();
    await p.keyboard.press('ArrowDown'); ok(await at(1), 'arrow key'); await p.mouse.move(200, 500); await p.mouse.wheel(0, 200); ok(await at(2), 'wheel'); await p.keyboard.press('End'); ok(await at(last), 'end key');
    const b = await p.locator('.bar').boundingBox(); await p.mouse.move(b.x + b.width - 18, b.y + 22); await p.mouse.down(); await p.mouse.move(b.x + 18, b.y + 22, { steps: 8 }); await p.mouse.up(); ok(await at(0), 'drag bar');
    await p.click('#lang'); ok(await p.evaluate(() => document.documentElement.lang === 'en' && step === 0), 'language keeps the page'); await p.click('#lang');
    await to('early'); await p.click('[data-early="1"]'); ok(await p.evaluate(() => document.querySelector('#early').classList.contains('early')), 'early reset');
    await to('wake'); for (const [v, want] of [[360, '11:00'], [555, '14:15'], [660, '16:00']]) { await p.locator('#begin').fill(String(v)); ok(await text('#late') === want, 'start time ' + v); }
    await to('safe'); await p.click('[data-sure="0"]'); ok(/讀不到/.test(await text('#checks .last')), 'unreadable waits');
    await to('start'); await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); document.execCommand = () => false; });
    const button = p.locator('.page.on [data-copy]').first(), before = await button.boundingBox(); await button.click(); ok(await until(p, () => String(getSelection()) === document.querySelector('.page.on code').textContent), 'command stays selected when copying is refused'); ok((await button.boundingBox()).x === before.x, 'copy button stays put');
    const here = await p.evaluate(() => step); await p.setViewportSize({ width: 844, height: 390 }); await wait(p, 300); ok(await p.evaluate((i) => step === i && Math.abs(reel.scrollTop - i * innerHeight) < 2, here), 'rotate keeps the page'); await p.context().close();
  };
  // Safari may run the script before a slow stylesheet arrives. Page heights must still be right.
  const slow = async () => {
    const docs = path.resolve(__dirname, '../docs'), server = require('http').createServer((q, a) => { const f = path.join(docs, path.normalize(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); setTimeout(() => require('fs').readFile(f, (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(f)] || 'application/octet-stream' }); a.end(d); }), f.endsWith('.css') ? 500 : 0); });
    await new Promise((y) => server.listen(0, '127.0.0.1', y));
    for (const hash of ['', '#start']) { const q = await browser.newPage({ viewport: { width: 402, height: 713 } }); await q.goto(`http://127.0.0.1:${server.address().port}/${hash}`, { waitUntil: 'commit' }); ok(await until(q, () => !!document.querySelector('.page.on')), 'slow stylesheet: page not built'); await wait(q, 300);
      ok(await q.evaluate((h) => { const i = Math.max(0, site.pages.findIndex((x) => '#' + x.id === h)); return size === innerHeight && step === i && Math.abs(reel.scrollTop - i * size) < 2; }, hash), 'slow stylesheet ' + hash + ': wrong page height or position'); await q.close(); }
    server.close();
  };
  const jobs = [use, still, slow, ...SIZES.flatMap(([w, h]) => LANGS.map((l) => () => look([w, h, l])))];
  await Promise.all([1, 2, 3, 4].map(async () => { while (jobs.length) try { await jobs.shift()(); } catch (e) { errors.push('stopped: ' + e.message.split('\n')[0]); } })); await browser.close();
  console.log(`${name} ${errors.length ? 'FAIL\n  ' + errors.join('\n  ') : 'PASS'} (every page, ${SIZES.length} sizes, ${LANGS.length} languages, controls)`); return errors.length;
}
Promise.all([run(chromium, process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : []), run(webkit)]).then((n) => process.exit(n.some(Boolean) ? 1 : 0));
