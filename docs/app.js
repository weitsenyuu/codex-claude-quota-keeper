'use strict';
let en = new URLSearchParams(location.search).get('lang') === 'en', begin = 555, early = false, sure = true;
const t = (zh, english) => (en ? english : zh);
const clockText = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/* Example figures: share used, and when each one resets. */
const GAUGES = [['Codex', 0, 93, '14:00'], ['Codex', 1, 24, '1/7'], ['Claude Code', 0, 12, '15:10'], ['Claude Code', 1, 51, '1/6']];

const site = {
  brand: 'Quota Keeper', mark: '<path d="M12 3.5a8.5 8.5 0 1 1-8.5 8.5"/><path d="M5.6 6.4l.01 0"/>', repo: 'https://github.com/weitsenyuu/codex-claude-quota-keeper',
  lang: () => (en ? 'en' : 'zh-Hant'), setLang: (v) => { en = v === 'en'; }, title: () => 'Quota Keeper',
  words: () => ({ lang: `<button id="lang" type="button" value="${en ? '' : 'en'}">${en ? '中文' : 'English'}</button>`, drag: t('拖曳換頁', 'Drag to change page'), copy: t('複製', 'Copy'), copied: t('已複製', 'Copied'), selected: t('已選取', 'Selected') }),
  uniforms: ['cx', 'cy', 'rad', 'left', 'power'], aim: { open: { cx: 200, cy: 200, rad: 120, left: .07, power: .7, rate: 5 } },
  scene: `vec3 scene(vec2 p){
    vec2 q=p-vec2(cx,cy); float r=length(q), a=atan(q.x,-q.y)/6.28318; a=a<0.?a+1.:a; float thick=rad*.05;
    float on=abs(r-rad), full=step(.995,left), ang=left*6.28318; vec2 tip=rad*vec2(sin(ang),-cos(ang)), root0=vec2(0.,-rad);
    float arc=(a<=left||full>.5)?on:min(length(q-tip),length(q-root0)), d=arc-thick;
    float lead=exp(-pow(length(q-tip)/(rad*.75),2.)), lamp=.55+.45*max(lead,.75*full)+.18*sin(a*12.566+time*.5)*full, air=.66+.68*fbm(q/rad*2.3-q/max(r,1.)*time*.14);
    vec3 near=vec3(.66,.5,1.), mid=vec3(.36,.16,.92), deep=vec3(.13,.04,.36), c=vec3(.031,.033,.04);
    c+=vec3(.075,.07,.1)*smoothstep(1.,-1.,on-thick)+vec3(.05,.045,.07)*smoothstep(1.4,0.,abs(on-thick));
    c+=(near*.8*fade(d,5.)+mid*.75*fade(d,rad*.12)*air+deep*.95*fade(d,rad*.55)*air)*lamp*power;
    vec3 core=mix(vec3(1.,.985,1.),near*1.1,.55*smoothstep(-thick,0.,d)*(1.-lamp*.4));
    return mix(c,core*(.8+.25*lamp),smoothstep(.8,-.8,d));}`,
  pages: [
    { id: 'open', tone: 'dark', name: () => t('開場', 'Opening'), html: () => `<canvas data-light="open"></canvas><div class="orb" id="orb" aria-hidden="true"><b><span id="pct" style="all:unset">7</span><small>%</small></b><span>${t('Codex 還剩', 'Codex left')}</span></div>
      <div class="when" aria-hidden="true"><span>${t('預定 14:00 重置', 'Due to reset at 14:00')}</span><b id="when"></b></div>
      <div class="copy"><h1>${t('額度回來了，<br>你還在等。', 'Your quota is back. <br>You’re still waiting.')}</h1><p>${t('每分鐘查一次 Codex 和 Claude Code 的額度，提前重置也看得到。', 'Checks Codex and Claude Code every minute, so you see a reset soon after it happens.')}</p></div>` },
    { id: 'read', name: () => t('看額度', 'Read'), html: () => `<div class="copy"><h2>${t('一個指令，<br>四個數字。', 'One command, four numbers.')}</h2><p>${t('兩家的 5 小時和一週額度，用了多少、什麼時候重置。開著監看，每分鐘再查一次。', 'The 5-hour and weekly limits of both tools, and when each one resets. Leave it watching and it looks again every minute.')}</p></div>
      <div class="object"><div class="panel"><code>quota_keeper.py status --provider both</code>${GAUGES.map(([n, w, v, r], i) => `<div class="gauge${i ? '' : ' hot'}" style="--v:${v / 100};--i:${i}"><div>${n}<span>${w ? t('一週', 'weekly') : t('5 小時', '5-hour')}</span><b>${v}%</b><em>${r}</em></div><i></i></div>`).join('')}</div></div>` },
    { id: 'early', tone: 'dark', name: () => t('提前重置', 'Early reset'), html: () => `<div class="copy"><h2>${t('說好 14:00，<br>結果 11:20 就回來了。', 'Due at 14:00. It came back at 11:20.')}</h2><p>${t('用量突然下降，重置時間也往後跳。兩件事同時發生，它就標出「可能提前重置」。', 'Usage drops and the next reset moves later. When both happen at once, it flags a possible early reset.')}</p>
      <div class="switch" role="group" aria-label="${t('時間', 'Time')}"><button type="button" data-early="0">${t('預定', 'Planned')}</button><button type="button" data-early="1">${t('實際', 'Actual')}</button></div></div>
      <div class="object" id="early"><div class="trace" role="img" aria-label="${t('用量一路上升，在 11:20 突然歸零', 'Usage climbs, then drops to zero at 11:20')}"><svg viewBox="0 0 440 100" preserveAspectRatio="none"><path class="base" d="M0 100H440"/><path d="M0 100C28 90 46 82 66 72S104 44 118 26S134 11 140 7"/><path class="due was2" d="M300 0V100"/><g class="after"><path class="due" d="M440 0V100"/><path class="hot" d="M140 7L141.5 100C158 97 176 90 194 80"/></g></svg>
      <i class="dot lit"></i><span class="axis first" style="left:0">09:00</span><span class="axis now" style="left:31.8%">11:20</span><span class="axis" style="left:68.2%">14:00</span><span class="tag was" style="left:68.2%">${t('預定重置', 'Planned reset')}</span><span class="tag now late last" style="left:100%">${t('下次改到 16:20', 'Next one: 16:20')}</span></div></div>` },
    { id: 'wake', tone: 'ground', name: () => t('自動開始', 'Auto-start'), html: () => `<div class="copy"><h2>${t('你還沒開工，<br>時間先開始算。', 'Start the clock before you do.')}</h2><p>${t('有時候，新的 5 小時要等你送出第一句才開始。打開後，它會在重置後替你送一句很短的話。預設是關的，會用掉一點額度。', 'A new 5-hour window may only begin with your first message. Turn this on and it sends a very short one after a reset. Off by default, and it uses a little quota.')}</p></div>
      <div class="object"><div class="lanes"><div class="lane"><div><span>${t('等你開工才算', 'Starts with you')}</span><b id="late"></b></div><i id="laneLate"></i></div><div class="lane auto"><div><span>${t('重置後自動開始', 'Starts by itself')}</span><b>11:00</b></div><i style="--from:0"></i></div>
      <div class="hours" aria-hidden="true"><span>06:00</span><span>11:00</span><span>16:00</span></div><p class="sooner" id="sooner" aria-live="polite"></p>
      <label class="pull"><span>${t('你幾點開始用', 'When you start')}<b id="shown"></b></span><input type="range" id="begin" min="360" max="660" step="15" value="${begin}"></label></div></div>` },
    { id: 'safe', tone: 'ground', name: () => t('什麼時候送', 'When it sends'), html: () => `<div class="copy"><h2>${t('有一件不確定，<br>就不送。', 'One doubt, and it waits.')}</h2><p>${t('同一次重置最多送一句，沒收到回應也不會再送。', 'At most one message per reset. No reply does not mean another try.')}</p>
      <div class="switch" role="group" aria-label="${t('結果', 'Result')}"><button type="button" data-sure="1">${t('都確定', 'All clear')}</button><button type="button" data-sure="0">${t('讀不到', 'Unreadable')}</button></div></div>
      <div class="object"><ol class="steps" id="checks">${[t('連續兩次看到，新的 5 小時還沒開始', 'Two readings show it has not started'), t('這次重置還沒送過', 'Nothing sent for this reset yet'), t('沒有設定 API 金鑰', 'No API key is set')].map((x, i) => `<li style="--i:${i}"><i>${TICK}</i><b>${x}</b></li>`).join('')}<li class="last" style="--i:3"><i></i><b></b></li></ol></div>` },
    { id: 'start', tone: 'ground', name: () => t('安裝', 'Install'), html: () => `<div class="copy"><h2>${t('裝好，直接問 AI。', 'Install. Then just ask.')}</h2></div><div class="list">
      <div><b>${t('安裝 skill', 'Install the skill')}</b>${code('npx skills add weitsenyuu/codex-claude-quota-keeper')}</div>
      <div><b>${t('問剩多少', 'Ask what is left')}</b><q>${t('「用 quota-keeper 看我的 Codex 和 Claude Code 還剩多少額度。」', '“Use quota-keeper to show my remaining Codex and Claude Code quota.”')}</q></div>
      <div><b>${t('要它一直看著', 'Keep an eye on it')}</b><q>${t('「用 quota-keeper 每分鐘監控兩家，先別自動開始。」', '“Use quota-keeper to monitor both every minute. Leave auto-start off.”')}</q></div></div>
      <p class="note">${t('需要 macOS 或 Linux、Python 3.9 以上，還有已經登入的 Codex 或 Claude Code。安裝指令要有 Node.js。', 'Needs macOS or Linux, Python 3.9 or later, and a signed-in Codex or Claude Code. The install command needs Node.js.')}</p>` },
    { id: 'end', name: () => t('限制', 'Limits'), html: () => `<div class="copy"><h2>${t('用之前，先知道。', 'Good to know first.')}</h2></div><div class="list">${[
      [t('額度不會變多', 'No extra quota'), t('它不能繞過限制，只讓你早點知道。', 'It cannot get around a limit. It tells you sooner.')],
      [t('自動開始要用額度', 'Auto-start costs a little'), t('Codex 只支援 Plus 和 Pro。有些設定可能另外收費，先確認。', 'Codex needs Plus or Pro. Some setups may be billed, so check first.')],
      [t('Claude 可能讀不到', 'Claude may stop reading'), t('用的是還在實驗的 /usage，畫面改版後可能要等更新。', 'It reads /usage, which is experimental. A change to that screen can break it.')],
      [t('還是預覽版', 'Still a preview'), t('自動開始還沒在真的重置後驗證過。', 'Auto-start is not yet proven on a real reset.')],
    ].map(([b, p]) => `<div><b>${b}</b><p>${p}</p></div>`).join('')}</div><div class="links"><a class="act" href="${site.repo}">${t('看 GitHub', 'View on GitHub')}</a><p class="note">${t('MIT 授權，與 OpenAI、Anthropic 無關', 'MIT License. Not affiliated with OpenAI or Anthropic')}</p></div>` },
  ],
  show() { spot(); showLeft(reduce.matches ? 1 : 0); showEarly(early || reduce.matches); showBegin(); showSure(sure); $$('input[type=range]').forEach(slide); },
  resize: () => spot(),
  arrive(id) {
    if (reduce.matches) return;
    if (id === 'open') { spot(); showLeft(0); later(() => glide(1500, (x) => showLeft(1 - (1 - x) ** 3)), 2000); }
    if (id === 'early') { showEarly(false); later(() => showEarly(true), 1500); } else showEarly(false);
    if (id === 'safe') { showSure(true); later(() => { $('#checks').classList.add('fast'); }, 1700); } else $('#checks').classList.remove('fast');
  },
  drag(x) { begin = +x.value; showBegin(); },
  press(b, d) { if (d.early) { hush(); showEarly(!!+d.early); } if (d.sure) { $('#checks').classList.add('fast'); showSure(!!+d.sure); } },
};
/* The shader draws the ring where the layout left room for it. */
function spot() { const r = $('#orb').getBoundingClientRect(), b = $('#p-open').getBoundingClientRect(), at = { rad: r.width / 2 * .84, cx: r.left - b.left + r.width / 2, cy: r.top - b.top + r.height / 2 }; Object.assign(site.aim.open, at); if (lit.open) Object.assign(lit.open, at); }
function showLeft(x) {
  Object.assign(site.aim.open, { left: .07 + .93 * x, power: .62 + .5 * x, rate: x > 0 && x < 1 ? 40 : 5 }); $('#pct').textContent = Math.round(7 + 93 * x);
  const w = $('#when'); w.classList.toggle('lit', x > 0); w.textContent = x > 0 ? t('11:20 就回來了', 'Back at 11:20') : t('現在 11:19', 'Now 11:19');
}
function showEarly(on) { early = on; $('#early').classList.toggle('early', on); $$('[data-early]').forEach((b) => b.setAttribute('aria-pressed', !!+b.dataset.early === on)); }
function showBegin() {
  const late = begin - 360, h = Math.floor(late / 60), m = late % 60; $('#shown').textContent = clockText(begin); $('#late').textContent = clockText(begin + 300); $('#laneLate').style.setProperty('--from', late / 600);
  const gap = t([h && `${h} 小時`, m && `${m} 分`].filter(Boolean).join(' '), [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ')); $('#sooner').textContent = late ? t(`下一次重置，早 ${gap}。`, `Next reset comes ${gap} sooner.`) : t('你 06:00 就開工，兩邊一樣。', 'You start at 06:00, so it is the same.');
}
function showSure(on) {
  sure = on; const x = $('#checks .last'); x.classList.toggle('ok', on); $('i', x).innerHTML = on ? TICK : '?';
  $('b', x).innerHTML = on ? t('這一週還有額度<small>四件都對，送一句</small>', 'There is weekly quota left<small>All four are true. One message goes</small>') : t('這一週的額度讀不到<small>不當成還有，繼續等</small>', 'Weekly quota cannot be read<small>It never assumes. It waits</small>');
  $$('[data-sure]').forEach((b) => b.setAttribute('aria-pressed', !!+b.dataset.sure === on));
}
open();
