// A napi titkosírás rövid videója (Reels / Shorts / TikTok, 1080×1920): három lap, balra lapozva.
//  1. Cirkuszi háttér: halvány lila és rózsaszín cikkelyek forognak (óramutató szerint) a középen
//     beugró kos körül; fölötte két sorban, enyhe ívben, ugrálva: KRIPTIKUS / REJTVÉNY; a kos
//     alatt a sorszám és a dátum, alatta napititkos.hu.
//  2. A mai rejtvény begépelődik; a zárójeles szám a végén megugrik és színt vált, majd egyesével
//     felugranak az üres betűdobozok. Fent a nehézségskála („Nehézség”,
//     5 egyre nagyobb kör, mint egy fordított hőmérő): gyorsan feltöltődik a rejtvény nehézségéig,
//     ott felpattan a szinthez tartozó emoji; amint visszaesett, alul felugrik a „Sikerült? Írd meg kommentben!”.
//  3. „Megoldásért és további napi rejtvényekért:” napititkos.hu
// Determinisztikus: window.seek(t) rajzol ki egy időpontot (a render.mjs kockánként hívja).
// A megfejtés nem kerül a videóba (az adatban sincs benne).
import { W, H } from './template.mjs';
import { SEASON_DAILY } from '../../lib/seasonPalettes.js';

// A cirkuszi kinézet témától függetlenül világos: lila és rózsaszín; december 1-25. között (a
// sapkás kossal) zöld és piros.
const PAL = {
  normal: { paper: '#FBF6FB', wedgeA: '#D7BFF2', wedgeB: '#F8B9D7', title: '#9B5FC9', date: '#E0559A', outline: '#16121E', card: '#FFFFFF', ink: '#1F1A2B', soft: '#5A5270', accent: '#8A3D74', tile: '#C9BDD9' },
  xmas: { paper: '#F4FAF4', wedgeA: '#BFE3C6', wedgeB: '#F5B8BE', title: '#C8323F', date: '#2E8B4A', outline: '#16121E', card: '#FFFFFF', ink: '#1F1A2B', soft: '#4D5E52', accent: '#B32B38', tile: '#B9D6C0' },
};

export function buildDailyHtml({ data, fonts, logo, grid = null, xmas = false, emoji = null }) {
  // alkalmi színek (lib/season.js; a régi true a karácsonyi)
  const C = SEASON_DAILY[xmas === true ? 'xmas' : xmas] || PAL.normal;
  // a kos képe: a kör (a kép alsó négyzete) a cikkelyek középpontjában; a sapka fölötte lóg ki
  const RAM = 480, ratio = logo.ratio || 1;
  const payload = JSON.stringify({ data, C, grid, emoji }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="hu"><head><meta charset="utf-8">
<style>
@font-face { font-family: 'Fredoka'; src: url(data:font/woff2;base64,${fonts.fredoka}) format('woff2'); font-weight: 300 700; }
@font-face { font-family: 'Nunito'; src: url(data:font/woff2;base64,${fonts.nunito}) format('woff2'); font-weight: 200 1000; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${C.paper}; }
body { font-family: 'Nunito', sans-serif; color: ${C.ink}; -webkit-font-smoothing: antialiased; }
#stage { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; }
#wedges { position: absolute; left: ${W / 2 - 1500}px; top: ${H / 2 - 1500}px; width: 3000px; height: 3000px; border-radius: 50%;
  background: ${C.wedges ? `repeating-conic-gradient(${C.wedges})` : `repeating-conic-gradient(${C.wedgeA} 0deg 15deg, ${C.wedgeB} 15deg 30deg)`}; }
#glow { position: absolute; inset: 0; background: radial-gradient(circle at 50% 50%, rgba(255,255,255,0.55) 0, rgba(255,255,255,0.12) 360px, rgba(255,255,255,0) 700px); }
svg.shine { position: absolute; overflow: visible; }
.page { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; }
.fredoka { font-family: 'Fredoka', sans-serif; font-weight: 700; }
/* 1. lap */
#ram, #p3 .ram3 { position: absolute; width: ${RAM}px; height: ${RAM * ratio}px; left: ${W / 2 - RAM / 2}px; top: ${H / 2 - RAM / 2 - RAM * (ratio - 1)}px;
  transform-origin: 50% ${RAM * (ratio - 1) + RAM / 2}px; }
#ram img { width: 100%; height: 100%; display: block; filter: drop-shadow(0 18px 30px rgba(90, 60, 110, 0.25)); }
.lt { position: absolute; left: 0; top: 0; width: 0; height: 0; }

/* 2. lap */
.card { position: absolute; left: 70px; width: 940px; padding: 56px 56px 60px; border-radius: 48px; background: ${C.card};
  box-shadow: 0 20px 50px rgba(90, 60, 110, 0.16); text-align: center; }
.clue { font-size: 64px; line-height: 1.4; font-weight: 800; color: ${C.ink}; }
.clue .ghost { opacity: 0; }
.clue .en { display: inline-block; white-space: nowrap; color: ${C.soft}; transform-origin: 50% 70%; }
.tiles { display: flex; flex-wrap: wrap; justify-content: center; gap: 40px 46px; margin-top: 50px; }
.word { display: flex; gap: 12px; }
.tile { border: 6px solid ${C.tile}; border-radius: 22px; background: ${C.paper}; }
/* nehézségskála (2. lap teteje) */
#lvlLabel { position: absolute; left: 0; width: 100%; text-align: center; font-size: 76px; color: ${C.accent}; -webkit-text-stroke: 12px #fff; paint-order: stroke fill; transform-origin: 50% 60%; }
.lvl-track, .lvl-fill { position: absolute; height: 30px; border-radius: 15px; }
.lvl-track { background: #fff; box-shadow: 0 0 0 6px ${C.tile}, 0 10px 24px rgba(90, 60, 110, 0.14); }
.lvl-fill { background: ${C.title}; transform-origin: 0 50%; }
.lvl-dot { position: absolute; border-radius: 50%; background: #fff; box-shadow: 0 0 0 6px ${C.tile}, 0 10px 24px rgba(90, 60, 110, 0.14); }
.lvl-dot i { position: absolute; inset: 0; border-radius: 50%; background: ${C.title}; transform: scale(0); }
#lvlEmoji { position: absolute; left: 0; top: 0; width: 109px; height: 109px; /* = EMO_S */ filter: drop-shadow(0 14px 22px rgba(60, 40, 80, 0.3)); }
#ask { position: absolute; left: 0; width: 100%; text-align: center; font-size: 100px; line-height: 1.05; color: ${C.accent}; -webkit-text-stroke: 14px #fff; paint-order: stroke fill; }
#ask small { display: block; font-size: 70px; -webkit-text-stroke: 12px #fff; }
/* a sorszám és a dátum a főlapon: ugyanaz a stílus, mint a „Sikerült? Írd meg kommentben!” */
#p1date { position: absolute; left: 0; width: 100%; text-align: center; white-space: nowrap; color: ${C.date}; -webkit-text-stroke: 14px #fff; paint-order: stroke fill; transform-origin: 50% 60%; }
/* 3. lap */
#p3 .ram3 img { width: 100%; height: 100%; filter: drop-shadow(0 18px 30px rgba(90, 60, 110, 0.25)); }
#p1 .holder, #p3 .holder { position: absolute; left: ${W / 2}px; width: 0; height: 0; }
#cursor { position: absolute; left: 0; top: 0; width: 96px; height: 120px; transform-origin: 8px 6px; filter: drop-shadow(0 6px 10px rgba(0,0,0,0.25)); }
</style></head>
<body><div id="stage"><div id="wedges"></div><div id="glow"></div></div>
<script>window.__P = ${payload}; window.__LOGO = ${JSON.stringify(logo)};</script>
<script>${RUNTIME}</script>
</body></html>`;
}

const RUNTIME = String.raw`
(function () {
const P = window.__P, C = P.C, D = P.data, LOGO = window.__LOGO;
const W = ${W}, H = ${H};
const stage = document.getElementById('stage');
const wedges = document.getElementById('wedges');
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const prog = (t, a, d) => clamp((t - a) / d);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
// rugalmas (bouncy) beugrás: túllő, majd visszarezeg
const elastic = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -9 * x) * Math.sin((x * 10 - 0.75) * (2 * Math.PI) / 3) + 1);
// címsor-beugrás: 0,15-ről gyorsan kb. 1,35-ig nő, majd rugalmasan visszaáll 1-re
const titlePop = (x) => (x <= 0 ? 0.15 : x >= 1 ? 1 : x < 0.3 ? 0.15 + 1.2 * easeOut(x / 0.3) : 1 + 0.35 * Math.exp(-6 * (x - 0.3)) * Math.cos((x - 0.3) * 13));
const escT = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// ütemrács: a jelenetváltások és a beugrások ütemre esnek (gyorsabbak lehetnek, lassabbak nem)
const G = P.grid && P.grid.period > 0.25 ? P.grid : null;
const q = (d) => { if (!G) return d; const p = G.period; if (d >= p) return Math.floor(d / p + 1e-6) * p; let s = p; while (s / 2 >= d - 1e-6 && s > p / 8) s /= 2; return s; };
const qUp = (d) => (G ? Math.ceil(d / G.period - 1e-6) * G.period : d);
const atBeat = (t) => { if (!G) return t; const k = Math.ceil((t - G.offset) / G.period - 1e-6); return Math.max(0, k * G.period + G.offset); };

// ---------------------------------------------------------------- 1. lap
const p1 = el('div', 'page'); p1.id = 'p1'; stage.appendChild(p1);
const ram = el('div'); ram.id = 'ram'; const ramImg = new Image(); ramImg.src = LOGO.src; ram.appendChild(ramImg); p1.appendChild(ram);
const RCX = W / 2, RCY = H / 2; // a kos a forgó cikkelyek középpontjában
// Ív: a középpontja jóval a kos alatt van, így a felirat csak enyhén hajlik (mintha ölelné a kost).
const ARC = { cx: RCX, cy: RCY + 560 };
const lines = [
  { text: 'KRIPTIKUS', size: 170, baseY: 470, t0: 0.08 },
  { text: 'REJTVÉNY', size: 120, baseY: 625, t0: 0.28 },
];
const letters = [];
const meas = document.createElement('canvas').getContext('2d');
// „Fényes” címfelirat (a VAG Rounded Next Shine stílusában, a Fredokával): lila betű vastag sötét
// körvonallal és a bal felső belső élén fehér csillanással (a lila réteg kissé jobbra-le tolva,
// a betű alakjára vágva).
const NS = 'http://www.w3.org/2000/svg';
let clipN = 0;
function shine(text, size, fill) {
  meas.font = '700 ' + size + 'px Fredoka';
  const w = meas.measureText(text).width, pad = size * 0.22;
  const SW = w + pad * 2, base = pad + size * 0.92, SH = base + pad + size * 0.12;
  const mkSvg = () => { const v = document.createElementNS(NS, 'svg'); v.setAttribute('class', 'shine'); v.setAttribute('width', SW); v.setAttribute('height', SH); return v; };
  // két réteg: a körvonal alul, a betű felül, így egymás mellett a betűk körvonala nem vág bele a
  // szomszéd betűbe
  const out = mkSvg(); const svg = mkSvg();
  const mk = (attrs) => { const t = document.createElementNS(NS, 'text'); t.textContent = text; t.setAttribute('x', pad); t.setAttribute('y', base); t.setAttribute('font-family', 'Fredoka'); t.setAttribute('font-weight', '700'); t.setAttribute('font-size', size); for (const k in attrs) t.setAttribute(k, attrs[k]); return t; };
  const id = 'sh' + clipN++;
  const defs = document.createElementNS(NS, 'defs'); const cp = document.createElementNS(NS, 'clipPath'); cp.setAttribute('id', id); cp.appendChild(mk({})); defs.appendChild(cp); svg.appendChild(defs);
  out.appendChild(mk({ fill: C.outline, stroke: C.outline, 'stroke-width': size * 0.17, 'stroke-linejoin': 'round' }));
  svg.appendChild(mk({ fill: '#FFFFFF' }));
  const g = document.createElementNS(NS, 'g'); g.setAttribute('clip-path', 'url(#' + id + ')');
  g.appendChild(mk({ fill, transform: 'translate(' + (size * 0.035).toFixed(1) + ' ' + (size * 0.045).toFixed(1) + ')' }));
  svg.appendChild(g);
  return { svg, out, w: SW, h: SH, base, pad, tw: w };
}
// a betűk helye a betűtípus betöltése után számolható (a szélességük kell hozzá)
const outLayer = el('div'); const faceLayer = el('div'); p1.appendChild(outLayer); p1.appendChild(faceLayer);
function buildLetters() {
for (const L of lines) {
  // soronként egy-egy réteg (körvonal és betű), hogy a sor egyben, a közepéről ugorjon be (mint a kos)
  const lineO = el('div', 'page'), lineF = el('div', 'page');
  for (const d of [lineO, lineF]) d.style.transformOrigin = ARC.cx + 'px ' + (L.baseY - L.size * 0.35) + 'px';
  outLayer.appendChild(lineO); faceLayer.appendChild(lineF);
  L.parts = [lineO, lineF];
  meas.font = '700 ' + L.size + 'px Fredoka';
  const R = ARC.cy - L.baseY;
  const chars = Array.from(L.text);
  const ws = chars.map((c) => meas.measureText(c).width + L.size * 0.02);
  const total = ws.reduce((a, b) => a + b, 0);
  let acc = -total / 2;
  chars.forEach((c, i) => {
    const mid = acc + ws[i] / 2; acc += ws[i];
    const th = mid / R; // radián
    const wrap = el('div', 'lt');
    wrap.style.left = (ARC.cx + R * Math.sin(th)) + 'px';
    wrap.style.top = (ARC.cy - R * Math.cos(th)) + 'px';
    wrap.style.transform = 'rotate(' + th + 'rad)';
    const sh = shine(c, L.size, C.title);
    const wrapO = wrap.cloneNode(false);
    for (const [v, w] of [[sh.out, wrapO], [sh.svg, wrap]]) {
      v.style.left = (-sh.pad - sh.tw / 2) + 'px'; v.style.top = (-sh.base) + 'px';
      v.style.transformOrigin = (sh.pad + sh.tw / 2) + 'px ' + sh.base + 'px';
      w.appendChild(v);
    }
    L.parts[0].appendChild(wrapO); L.parts[1].appendChild(wrap);
  });
}
}
// a kos alatt a sorszám és a dátum (más színnel), alatta napititkos.hu (a cím színével)
const dateEl = el('div', 'fredoka', escT((D.dayNumber ? '#' + D.dayNumber + ' · ' : '') + (D.longDate || D.huDate || ''))); dateEl.id = 'p1date';
dateEl.style.top = (RCY + 240 + 30) + 'px'; p1.appendChild(dateEl);
const siteEl = el('div', 'holder'); siteEl.style.top = (RCY + 240 + 225) + 'px'; p1.appendChild(siteEl);
const p1Words = [];

// ---------------------------------------------------------------- 2. lap
const p2 = el('div', 'page'); stage.appendChild(p2);
const card = el('div', 'card');
const clue = el('div', 'clue');
card.appendChild(clue);
const clueText = (D.tokens || []).map((t) => t.t).join('').trim();
const enText = String(D.enumeration || '').trim();
const typedSpan = el('span'); clue.appendChild(typedSpan);
const enSpan = el('span', 'en', escT(enText)); clue.appendChild(document.createTextNode(' ')); clue.appendChild(enSpan);
const nums = (enText.match(/\d+/g) || []).map(Number).filter((n) => n > 0 && n < 30);
const tilesEl = el('div', 'tiles'); card.appendChild(tilesEl);
const nTiles = nums.reduce((a, b) => a + b, 0);
// a dobozméret a leghosszabb szóhoz igazodik (egy szó mindig egy sorban marad); hosszú szónál
// kisebb köz, és a lekerekítés / keret a mérettel arányos, hogy kis dobozok is négyzetesek maradjanak
const maxLen = Math.max(1, ...nums);
const tgap = maxLen > 10 ? 8 : 12;
const ts = Math.min(110, Math.floor((828 - tgap * (maxLen - 1)) / maxLen));
const tiles = [];
for (const n of nums) {
  const w = el('div', 'word');
  w.style.gap = tgap + 'px';
  for (let i = 0; i < n; i++) {
    const t = el('div', 'tile');
    t.style.width = t.style.height = ts + 'px';
    t.style.borderRadius = Math.round(ts * 0.2) + 'px';
    t.style.borderWidth = Math.max(4, Math.round(ts * 0.06)) + 'px';
    w.appendChild(t);
    tiles.push(t);
  }
  tilesEl.appendChild(w);
}
p2.appendChild(card);
const ask = el('div', 'fredoka'); ask.id = 'ask'; ask.innerHTML = 'Sikerült?<small>Írd meg kommentben!</small>'; p2.appendChild(ask);
// nehézségskála: „Nehézség”, alatta 5 kör egy csövön, a végén a legnagyobb (fordított hőmérő)
const LVL = P.emoji && D.difficulty >= 1 && D.difficulty <= 5 ? D.difficulty : 0;
const LVL_Y = 385, LVL_R = [32, 35, 38, 42, 46], LVL_X = [0, 1, 2, 3, 4].map((i) => W / 2 - 330 + i * 165 + 18);
const lvlDots = [];
let lvlLabel = null, lvlTrack = null, lvlFill = null, lvlEmoji = null;
if (LVL) {
  lvlLabel = el('div', 'fredoka', 'Nehézség'); lvlLabel.id = 'lvlLabel'; lvlLabel.style.top = '190px'; p2.appendChild(lvlLabel);
  // az emoji egy, a skála közepénél alul levágott dobozban van, a skála mögött: így a skála mögül
  // bukkan elő, és mögé esik vissza
  const emoBox = el('div'); emoBox.style.cssText = 'position:absolute;left:0;top:0;width:' + W + 'px;height:' + LVL_Y + 'px;overflow:hidden;';
  lvlEmoji = new Image(); lvlEmoji.id = 'lvlEmoji'; lvlEmoji.src = P.emoji; emoBox.appendChild(lvlEmoji); p2.appendChild(emoBox);
  lvlTrack = el('div', 'lvl-track'); lvlFill = el('div', 'lvl-fill');
  for (const e of [lvlTrack, lvlFill]) { e.style.left = LVL_X[0] + 'px'; e.style.width = (LVL_X[4] - LVL_X[0]) + 'px'; e.style.top = (LVL_Y - 15) + 'px'; p2.appendChild(e); }
  LVL_X.forEach((x, i) => {
    const d = el('div', 'lvl-dot'); const r = LVL_R[i];
    d.style.left = (x - r) + 'px'; d.style.top = (LVL_Y - r) + 'px'; d.style.width = d.style.height = (2 * r) + 'px';
    const f = document.createElement('i'); d.appendChild(f); p2.appendChild(d);
    lvlDots.push({ d, f });
  });
}

// ---------------------------------------------------------------- 3. lap
const p3 = el('div', 'page'); p3.id = 'p3'; stage.appendChild(p3);
const ram3 = el('div', 'ram3'); const ram3Img = new Image(); ram3Img.src = LOGO.src; ram3.appendChild(ram3Img); p3.appendChild(ram3);
// felül két sorban „Megoldásért és további napi rejtvényekért:”, alul napititkos.hu (a címlap
// betűstílusában); a kurzor a napititkos.hu-ra kattint
const RAM_TOP = RCY - 240 - 480 * ((LOGO.ratio || 1) - 1);
const lead = el('div', 'holder'); lead.style.top = (RAM_TOP - 150) + 'px'; p3.appendChild(lead);
const lead2 = el('div', 'holder'); lead2.style.top = (RAM_TOP - 40) + 'px'; p3.appendChild(lead2);
const url = el('div', 'holder'); url.style.top = (RCY + 240 + 170) + 'px'; p3.appendChild(url);
const cursor = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); cursor.id = 'cursor';
cursor.setAttribute('viewBox', '0 0 24 30');
cursor.innerHTML = '<path d="M2 1 L2 23 L7.5 17.8 L11.3 26.6 L15.2 25 L11.5 16.3 L19 16.3 Z" fill="#fff" stroke="#16121E" stroke-width="1.6" stroke-linejoin="round"/>';
p3.appendChild(cursor);
const leadSh = []; let urlSh = null;
function buildP1Words() {
  // a dátum betűmérete: 96 px, ha kifér, különben kisebb (a fehér körvonallal együtt)
  meas.font = '700 96px Fredoka';
  const dw = meas.measureText(dateEl.textContent).width + 28;
  dateEl.style.fontSize = Math.min(96, Math.floor(96 * (W - 70) / dw)) + 'px';
  for (const [holder, text, size, fill] of [[siteEl, 'napititkos.hu', 82, C.title]]) {
    const sh = shine(text, size, fill);
    for (const v of [sh.out, sh.svg]) {
      v.style.left = (-sh.w / 2) + 'px'; v.style.top = (-sh.base) + 'px';
      v.style.transformOrigin = (sh.w / 2) + 'px ' + (sh.base - size * 0.35) + 'px';
      holder.appendChild(v);
    }
    p1Words.push(sh);
  }
}
function buildP3() {
  for (const [holder, text, size0] of [[lead, 'Megoldásért és további', 92], [lead2, 'napi rejtvényekért:', 92], [url, 'napititkos.hu', 132]]) {
    let size = size0, sh = shine(text, size, C.title);
    if (sh.w > W - 80) { size = Math.floor(size * (W - 80) / sh.w); sh = shine(text, size, C.title); }
    for (const v of [sh.out, sh.svg]) {
      v.style.left = (-sh.w / 2) + 'px'; v.style.top = (-sh.base) + 'px';
      v.style.transformOrigin = (sh.w / 2) + 'px ' + (sh.base - size * 0.35) + 'px';
      holder.appendChild(v);
    }
    if (holder === url) urlSh = sh; else leadSh.push(sh);
  }
}

// ---------------------------------------------------------------- elrendezés és idővonal
// a kártya függőlegesen középen (a kérdéssel együtt), a szöveg mérete a hosszhoz igazítva
function layout() {
  typedSpan.textContent = clueText; // teljes szöveggel mérünk, hogy gépelés közben ne ugráljon
  let fs = clueText.length <= 50 ? 72 : clueText.length <= 90 ? 64 : 56;
  for (; fs >= 40; fs -= 2) { clue.style.fontSize = fs + 'px'; if (card.offsetHeight <= 980) break; }
  const total = card.offsetHeight + 60 + 190; // a kérdés két sora
  const top = Math.max(LVL ? 510 : 380, Math.round((H - total) / 2) - (LVL ? 0 : 40));
  card.style.top = top + 'px';
  ask.style.top = (top + card.offsetHeight + 60) + 'px';
}

const TYPE_CPS = 50;
const SWIPE = q(0.7);
// ütemre kerekítés a legközelebbi ütemhez (a lapozásnál ne csússzon sokat későbbre)
const nearBeat = (t) => { if (!G) return t; const k = Math.round((t - G.offset) / G.period); return Math.max(0, k * G.period + G.offset); };
// 1 mp-re minden címsor kint van, a címlap még fél mp-ig áll, 3,5 mp-re a 2. lap a helyén
const T1 = Math.max(1.9, nearBeat(3.5 - SWIPE)); // lapozás a 2. lapra (a címlap 3,5 mp-ig áll)
// a gépelés azonnal indul, amint a fehér kártya megáll
const typeAt = T1 + SWIPE * 0.9;
const typeEnd = typeAt + Array.from(clueText).length / TYPE_CPS;
const enAt = typeEnd + 0.05;                 // a zárójeles szám megjelenik és megugrik
const EN_JUMP = 0.5;                         // a szám ugrása (utána leérkezik)
// a dobozok a szám ugrásával együtt, gyorsan egymás után ugranak fel (legfeljebb 0,6 mp alatt)
const TILE_D = 0.22;
const tilesAt = enAt;
const tileStep = nTiles > 1 ? Math.min(0.06, (0.6 - TILE_D) / (nTiles - 1)) : 0;
const tilesEnd = tilesAt + Math.max(0, nTiles - 1) * tileStep + TILE_D;
// olvasási idő a gépelés kezdetétől (kb. 18 karakter/mp + 0,3 mp); a várakozás a „Meg tudod
// oldani?” előtt van, utána a skála már egyből jön
const readEnd = typeAt + 0.3 + (clueText.length + enText.length + 18) / 18;
// nehézségskála fél másodperccel a rejtvény kiírása (a dobozok) után: a felirat és a körök beugranak,
// a töltés körönként halad a szintig, ott a skála mögül kipattan az emoji (felfelé lassul, lefelé
// gyorsulva esik vissza mögé); eltűnése után fél mp-cel felugrik a „Sikerült? Írd meg kommentben!”
const LV_IN = 0.45, LV_STEP = 0.17, EMO_UP = 0.45, EMO_S = 109, EMO_H = 280; // EMO_S: az emoji mérete (a CSS-ben is)
const lvAt = LVL ? tilesEnd + 0.5 : 0;
const fillAt = lvAt + LV_IN;                       // az 1. kör ekkor telik meg
const dotAt = (i) => fillAt + i * LV_STEP;
const emoAt = LVL ? dotAt(LVL - 1) + 0.12 : 0;     // az emoji felpattan
const askAt = LVL ? emoAt + 2 * EMO_UP + 0.5 : tilesEnd + 0.5; // az emoji eltűnése után fél mp-cel
// a rejtvény annyi ideig van a képernyőn, mint eddig (olvasási idő + a skála), de a kérdés
// után legalább 1,5 mp
const T2 = atBeat(Math.max(askAt + 1.5, Math.max(tilesEnd, readEnd) + 0.3 + (askAt - lvAt))); // lapozás a 3. lapra
// 3. lap: a kurzor odamegy a napititkos.hu-hoz és rákattint, az megugrik
const P3 = T2 + SWIPE;
const curFrom = P3 + q(0.6), curTo = curFrom + 0.9, clickAt = curTo + 0.25;
const END = atBeat(clickAt + 1.6);

function typed(t) {
  const ch = Array.from(clueText);
  const n = Math.max(0, Math.min(ch.length, Math.floor((t - typeAt) * TYPE_CPS)));
  if (typedSpan.dataset.n === String(n)) return;
  typedSpan.dataset.n = String(n);
  typedSpan.innerHTML = escT(ch.slice(0, n).join('')) + (n < ch.length ? '<span class="ghost">' + escT(ch.slice(n).join('')) + '</span>' : '');
}

window.seek = function (t) {
  // forgó cirkuszi háttér (óramutató szerint), finom lüktetéssel
  wedges.style.transform = 'rotate(' + (t * 14).toFixed(3) + 'deg)';
  // lapozás balra
  const s1 = easeInOut(prog(t, T1, SWIPE)), s2 = easeInOut(prog(t, T2, SWIPE));
  p1.style.transform = 'translateX(' + (-W * s1).toFixed(1) + 'px)';
  p2.style.transform = 'translateX(' + (W * (1 - s1) - W * s2).toFixed(1) + 'px)';
  p3.style.transform = 'translateX(' + (W * (1 - s2)).toFixed(1) + 'px)';
  p1.style.visibility = s1 >= 1 ? 'hidden' : 'visible';
  p2.style.visibility = s1 <= 0 || s2 >= 1 ? 'hidden' : 'visible';
  p3.style.visibility = s2 <= 0 ? 'hidden' : 'visible';

  // 1. lap: a kos beugrik, utána nem mozog
  const rp = prog(t, 0.02, 0.8);
  ram.style.transform = rp >= 1 ? 'none' : 'scale(' + elastic(rp).toFixed(4) + ')';
  // a két címsor egyben, a közepéről ugrik be, mint a kos: kicsiből nagyon nagyra, majd vissza
  // a rendes méretre (rugalmasan), utána mozdulatlan
  for (const L of lines) {
    const p = prog(t, L.t0, 0.8);
    for (const d of L.parts || []) {
      d.style.opacity = clamp(p * 6);
      d.style.transform = p >= 1 ? 'none' : 'scale(' + titlePop(p).toFixed(4) + ')';
    }
  }
  const dpp = prog(t, 0.48, 0.55);
  dateEl.style.opacity = clamp(dpp * 3); dateEl.style.transform = dpp >= 1 ? 'none' : 'scale(' + elastic(dpp).toFixed(4) + ')';
  p1Words.forEach((sh, k) => {
    const dp = prog(t, 0.66 + k * 0.25, 0.55);
    for (const v of [sh.svg, sh.out]) { v.style.opacity = clamp(dp * 3); v.style.transform = dp >= 1 ? 'none' : 'scale(' + elastic(dp).toFixed(4) + ')'; }
  });

  // 2. lap: gépelés, a szám megugrik és színt vált, majd a dobozok felugranak
  typed(t);
  const ep = prog(t, enAt, EN_JUMP);
  enSpan.style.opacity = t >= enAt ? '1' : '0';
  enSpan.style.transform = 'translateY(' + (-Math.sin(Math.PI * clamp(ep)) * 40).toFixed(1) + 'px) scale(' + (1 + 0.35 * Math.sin(Math.PI * clamp(ep))).toFixed(4) + ')';
  enSpan.style.color = ep > 0.35 ? C.accent : C.soft;
  tiles.forEach((tl, k) => {
    const p = prog(t, tilesAt + k * tileStep, TILE_D);
    tl.style.opacity = clamp(p * 3);
    tl.style.transform = 'translateY(' + ((1 - easeBack(p)) * 70).toFixed(1) + 'px) scale(' + (0.5 + 0.5 * easeBack(p)).toFixed(4) + ')';
  });
  const ap = prog(t, askAt, 0.7);
  ask.style.opacity = clamp(ap * 3);
  ask.style.transform = 'scale(' + elastic(ap).toFixed(4) + ')';
  if (LVL) {
    const lp = prog(t, lvAt, 0.55);
    lvlLabel.style.opacity = clamp(lp * 4);
    lvlLabel.style.transform = lp >= 1 ? 'none' : 'scale(' + elastic(lp).toFixed(4) + ')';
    const tp = easeOut(prog(t, lvAt + 0.1, 0.3));
    lvlTrack.style.opacity = tp; lvlTrack.style.transform = 'scaleX(' + tp.toFixed(4) + ')';
    lvlTrack.style.transformOrigin = '50% 50%';
    lvlDots.forEach(({ d, f }, i) => {
      const dp = prog(t, lvAt + 0.1 + i * 0.05, 0.4);
      d.style.opacity = clamp(dp * 4);
      d.style.transform = dp >= 1 ? 'none' : 'scale(' + elastic(dp).toFixed(4) + ')';
      // a töltés elérte a kört: kitelik, egy kicsit megugrik
      const fp = i < LVL ? prog(t, dotAt(i), 0.3) : 0;
      f.style.transform = 'scale(' + (fp > 0 ? Math.min(1, easeBack(fp)).toFixed(4) : 0) + ')';
      if (fp > 0 && fp < 1) d.style.transform = 'scale(' + (1 + 0.18 * Math.sin(Math.PI * fp)).toFixed(4) + ')';
    });
    // a cső töltése az 1. körtől a szintig, körről körre (egyenletesen)
    let fx = 0;
    if (t >= fillAt && LVL > 1) fx = clamp((t - fillAt) / ((LVL - 1) * LV_STEP)) * (LVL_X[LVL - 1] - LVL_X[0]);
    lvlFill.style.width = fx.toFixed(1) + 'px';
    lvlFill.style.opacity = t >= fillAt ? '1' : '0';
    // emoji: ferde hajítás felfelé (lassul), majd gyorsulva esik (a lappal együtt el is tűnik)
    const et = t - emoAt;
    if (et < 0) lvlEmoji.style.opacity = '0';
    else {
      const g = 2 * EMO_H / (EMO_UP * EMO_UP), v0 = g * EMO_UP;
      const y = Math.max(0, v0 * et - g * et * et / 2); // a kiindulási ponthoz képest, felfelé pozitív
      const cx = LVL_X[LVL - 1], cy = LVL_Y + EMO_S / 2 + 4; // indulás: teljesen a skála mögött
      const rot = (et - EMO_UP) * (LVL % 2 ? 22 : -22);
      lvlEmoji.style.opacity = et > 2 * EMO_UP ? '0' : '1';
      lvlEmoji.style.transform = 'translate(' + (cx - EMO_S / 2).toFixed(1) + 'px,' + (cy - EMO_S / 2 - y).toFixed(1) + 'px) rotate(' + rot.toFixed(2) + 'deg)';
    }
  }

  // 3. lap
  const r3 = prog(t, T2 + SWIPE * 0.5, 0.9);
  ram3.style.transform = 'scale(' + elastic(r3).toFixed(4) + ')';
  leadSh.forEach((sh, k) => {
    const lp = prog(t, T2 + SWIPE * 0.7 + k * 0.15, 0.6);
    for (const v of [sh.svg, sh.out]) { v.style.opacity = clamp(lp * 3); v.style.transform = lp >= 1 ? 'none' : 'scale(' + elastic(lp).toFixed(4) + ')'; }
  });
  if (urlSh) {
    const up = prog(t, T2 + SWIPE * 0.9, 0.6);
    // kattintásra megugrik egy kicsit
    const cj = prog(t, clickAt, 0.45);
    const jump = Math.sin(Math.PI * cj) * 34, sc = 1 + Math.sin(Math.PI * cj) * 0.07;
    for (const v of [urlSh.svg, urlSh.out]) {
      v.style.opacity = clamp(up * 3);
      v.style.transform = up < 1 ? 'scale(' + elastic(up).toFixed(4) + ')' : 'translateY(' + (-jump).toFixed(1) + 'px) scale(' + sc.toFixed(4) + ')';
    }
  }
  // kurzor: jobbról lentről a napititkos.hu közepe felé, ott kattint
  const cm = easeInOut(prog(t, curFrom, curTo - curFrom));
  const x0 = 980, y0 = 1840, x1 = W / 2 + 110, y1 = RCY + 240 + 140;
  const press = t >= clickAt && t < clickAt + 0.09 ? 0.84 : 1; // lenyomás - felengedés (a hanggal együtt)
  cursor.style.opacity = t < curFrom ? '0' : '1';
  cursor.style.transform = 'translate(' + (x0 + (x1 - x0) * cm).toFixed(1) + 'px,' + (y0 + (y1 - y0) * cm).toFixed(1) + 'px) scale(' + press + ')';
};

window.READY = (async () => {
  await document.fonts.ready;
  await Promise.all([ramImg, ram3Img, ...(lvlEmoji ? [lvlEmoji] : [])].map((im) => (im.complete ? null : new Promise((r) => { im.onload = r; im.onerror = r; }))));
  buildLetters();
  buildP1Words();
  buildP3();
  layout();
  // a borítókép az 1. lap (renderReel: TIMELINE.main - 1,2 mp, de legalább 3 mp)
  window.TIMELINE = { main: T1, swipe2: T2, end: END, cover: Math.max(1.3, T1 - 0.05) };
  // hanghatások (render.mjs keveri a zenéhez), mind pattanás, csak más mélységben:
  // - 1. lap: soronként egy mély pattanás (KRIPTIKUS, REJTVÉNY, dátum, napititkos.hu), soronként
  //   kicsit eltérő mélységgel;
  // - 2. lap: a rejtvény szövegénél szavanként egy közepesen mély pattanás (a szó első betűjénél),
  //   enyhén változó magassággal; a dobozoknál a megszokott, magasabb pattanás;
  // - a betűszám, a „Sikerült? Írd meg kommentben!” és a 3. lap sorai is (lásd lent);
  // - 3. lap: egérkattintás a napititkos.hu-n.
  const sfx = [];
  const LINE_F = [190, 213, 179, 201];
  [lines[0].t0, lines[1].t0, 0.48, 0.66].forEach((t0, k) => sfx.push({ t: t0 + 0.03, kind: 'pop', f: LINE_F[k] }));
  {
    const chars = Array.from(clueText);
    const WORD_F = [290, 305, 280, 298, 285, 310];
    let w = 0;
    chars.forEach((c, i) => {
      if (c !== ' ' && (i === 0 || chars[i - 1] === ' ')) sfx.push({ t: typeAt + (i + 1) / TYPE_CPS, kind: 'pop', f: WORD_F[w++ % WORD_F.length] });
    });
  }
  for (let k = 0; k < nTiles; k++) sfx.push({ t: tilesAt + k * tileStep + 0.03, kind: 'pop', i: k });
  // a többi szöveges sor is pattan, soronként kicsit eltérő mélységgel: a betűszám ugrása, a
  // „Sikerült? Írd meg kommentben!”, a záró lap két sora és a napititkos.hu
  sfx.push({ t: enAt + 0.03, kind: 'pop', f: 240 });
  sfx.push({ t: askAt + 0.03, kind: 'pop', f: 205 });
  if (LVL) {
    // nehézségskála: a felirat pattan, majd körönként egyre magasabb buborékpattanás, végül az emoji
    sfx.push({ t: lvAt + 0.03, kind: 'pop', f: 225 });
    for (let i = 0; i < LVL; i++) sfx.push({ t: dotAt(i) + 0.02, kind: 'pop', f: 300 + i * 70 });
    sfx.push({ t: emoAt + 0.02, kind: 'pop', f: 260 });
  }
  [0, 1].forEach((k) => sfx.push({ t: T2 + SWIPE * 0.7 + k * 0.15 + 0.03, kind: 'pop', f: [186, 198][k] }));
  sfx.push({ t: T2 + SWIPE * 0.9 + 0.03, kind: 'pop', f: 175 });
  sfx.push({ t: clickAt, kind: 'click' });
  window.SFX = sfx;
  window.seek(0);
  return END;
})();
})();
`;
